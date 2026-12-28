import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { choose } from "./support/app";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip, todayNoon } from "./support/seed";

/**
 * Quanto posso ancora spendere (#312): budget, limiti, promemoria, il viaggio da soli e le
 * due colonne del computer.
 *
 * Controprove:
 *   b1 · `trip.spent` che somma `amount` e non la mia parte: cade il primo test su 880;
 *   b2 · `allowance()` che divide per i giorni meno uno: cade su «al giorno»;
 *   b3 · `spendingScale()` che ignora i limiti: cade sulla tacca;
 *   b4 · `useInstantChange()` rifiutata e nessun `setError`: cade «una spunta rifiutata»;
 *   b5 · `before` sempre falso in `TripDetailClient`: cade «prima di partire»;
 *   b6 · `send()` senza `lost`: cade «ciò che il server rifiuta»;
 *   b7 · `trip.closed ? trip.start_date` tolto da `TripSpending`: cade «chiuso senza ritorno»;
 *   b8 · `done()` solo senza errori in `saveTrip()`: cade «salvato il viaggio ma non il budget»;
 *   b9 · `hasComparison()` che conta tutte le righe, o sempre vera: cade «una categoria sola»;
 *   b10 · `!before` tolto da «Chiudi il viaggio»: cade «prima di partire non si chiude».
 */
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const glass = (page: Page, name: string) => page.getByRole("region", { name, exact: true }).filter({ visible: true });
const flat = (text: string) => text.replace(/\s+/g, " ");
const visible = (page: Page, role: "checkbox" | "button", name: string | RegExp) => page.getByRole(role, { name, exact: typeof name === "string" }).filter({ visible: true });

async function plainTrip(a: TestAccount, pay: string, from: number, to: number, people: string[] = [], currency = "JPY") {
	const id = randomUUID();
	await a.rest("POST", "rpc/save_trip", {
		p_trip_id: id,
		p_name: "Giappone",
		p_start_date: todayNoon(from).slice(0, 10),
		p_end_date: todayNoon(to).slice(0, 10),
		p_currency: currency,
		p_people: people.map((name) => ({ id: randomUUID(), name })),
		p_pay_account_id: pay,
	});
	return id;
}

test("il budget dice quanto resta e quanto al giorno, e un limite quanto resta per il cibo", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await expect(glass(page, "Hai speso")).toContainText("20");

	await page.getByRole("button", { name: "Decidi quanto spendere" }).click();
	const edit = sheet(page, "Modifica viaggio");
	await edit.getByLabel("Quanto vuoi spendere").fill("900");
	await edit.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(edit).toHaveCount(0);
	// 900 meno la mia parte: non meno i 60 che ho pagato per tutti.
	const left = glass(page, "Puoi ancora spendere");
	await expect.poll(async () => flat(await left.innerText())).toMatch(/€ 880 ?,00/);
	await expect(left).toContainText("Spesi € 20,00");
	// Senza una data di ritorno i giorni non si contano.
	await expect(left).not.toContainText("Al giorno");
	const [plan] = await account.rest<{ trip_id: string; month: string | null }[]>("GET", "budget_plans?select=trip_id,month");
	expect(plan).toEqual({ trip_id: trip, month: null });

	// Il ritorno fra quattro giorni: oggi compreso sono cinque, e il viaggio ne dura otto.
	const people = await account.rest<{ id: string; name: string | null; is_me: boolean }[]>("GET", `trip_people?trip_id=eq.${trip}&select=id,name,is_me&order=position`);
	await account.rest("POST", "rpc/save_trip", {
		p_trip_id: trip,
		p_name: "Giappone",
		p_start_date: todayNoon(3).slice(0, 10),
		p_end_date: todayNoon(-4).slice(0, 10),
		p_currency: "JPY",
		p_people: people.filter((p) => !p.is_me).map(({ id, name }) => ({ id, name })),
		p_pay_account_id: s.accounts.principale,
	});
	await page.reload();
	await expect(left).toContainText("Al giorno, fino al");
	await expect(left).toContainText("€ 176,00");

	await page.getByRole("button", { name: "Metti un limite" }).click();
	const limit = sheet(page, "Un limite");
	await choose(limit, "Categoria", "Ristoranti");
	await limit.getByLabel("Non più di").fill("25");
	await limit.getByRole("button", { name: "Al giorno" }).click();
	await expect(limit.getByText("In tutto fanno € 200,00.")).toBeVisible();
	await limit.getByRole("button", { name: "Salva limite" }).click();
	await expect(limit).toHaveCount(0);
	const row = page.getByRole("button", { name: /^Ristoranti/ });
	await expect(row).toContainText("€ 20,00");
	await expect(row).toContainText("Limite € 200,00 · restano € 180,00");
	// La barra è 20 su 200, non piena: la scala è il limite, e la tacca sta in fondo.
	const bar = () =>
		row.locator("span.relative:has(> span.absolute)").evaluate((el) => {
			const at = (node: Element) => Math.round(((node.getBoundingClientRect().right - el.getBoundingClientRect().left) / el.getBoundingClientRect().width) * 100);
			return { fill: at(el.firstElementChild!.firstElementChild!), mark: at(el.lastElementChild!) };
		});
	await expect.poll(bar).toEqual({ fill: 10, mark: 100 });

	await row.click();
	const change = sheet(page, "Modifica limite");
	await change.getByLabel("Non più di").fill("2");
	await change.getByRole("button", { name: "Salva modifiche" }).or(change.getByRole("button", { name: "Salva limite" })).click();
	await expect(change).toHaveCount(0);
	await expect(row).toContainText("Limite € 16,00 · € 4,00 di troppo");
});

test("prima di partire si scrivono le cose da ricordare e i regali, uno dopo l'altro", async ({ page, account }) => {
	const s = await seedBasic(account);
	const trip = await plainTrip(account, s.accounts.principale, -12, -20, ["Anna"]);
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await expect(page.getByText(/^Mancano 1[12] giorni · Tu, Anna$/)).toBeVisible();

	const remember = page.getByRole("textbox", { name: "Aggiungi una cosa" }).filter({ visible: true });
	await remember.fill("Passaporto");
	await page.keyboard.press("Enter");
	await expect(remember).toHaveValue("");
	await remember.fill("Adattatore");
	await page.keyboard.press("Enter");
	await page.getByRole("textbox", { name: "Aggiungi un regalo per l'andata" }).filter({ visible: true }).fill("Caffè in grani");
	await visible(page, "button", "Aggiungi").click();
	await expect(visible(page, "checkbox", "Caffè in grani")).toBeVisible();
	await visible(page, "checkbox", "Passaporto").click();
	await expect(visible(page, "checkbox", "Passaporto")).toBeChecked();

	// A chi va il regalo, dal suo pannello: un nome scritto e non confermato vale.
	await visible(page, "button", "Caffè in grani").click();
	const gift = sheet(page, "Regalo");
	await gift.getByRole("button", { name: "Aggiungi un nome" }).click();
	await gift.getByLabel("Nome", { exact: true }).fill("Yuki");
	await gift.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(gift).toHaveCount(0);
	await expect(page.getByText("Per Yuki").filter({ visible: true })).toBeVisible();
	await expect
		.poll(async () => account.rest("GET", "trip_tasks?select=kind,title,person,done&order=title"))
		.toEqual([
			{ kind: "ricordare", title: "Adattatore", person: null, done: false },
			{ kind: "regalo", title: "Caffè in grani", person: "Yuki", done: false },
			{ kind: "ricordare", title: "Passaporto", person: null, done: true },
		]);
	// Una cosa fatta resta al suo posto, la prima.
	await page.reload();
	await expect(visible(page, "checkbox", /./)).toHaveText(["", "", ""]);
	expect(await visible(page, "checkbox", /./).evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")))).toEqual([
		"Passaporto",
		"Adattatore",
		"Caffè in grani",
	]);
});

test("in viaggio i promemoria hanno la loro pagina, e ciò che il server rifiuta non si perde", async ({ page, account }) => {
	const s = await seedBasic(account);
	const trip = await plainTrip(account, s.accounts.principale, 2, -5);
	await account.rest("POST", "trip_tasks", [
		{ user_id: account.id, trip_id: trip, kind: "ricordare", title: "Fare il cambio", done: false },
	]);
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await expect(page.getByRole("link", { name: /Da ricordare/ })).toContainText("0 su 1");
	await page.getByRole("link", { name: /Da ricordare/ }).click();
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}/promemoria$`));
	const task = page.getByRole("checkbox", { name: "Fare il cambio" });
	await expect(task).toBeVisible();

	await page.route(`**/viaggi/${trip}/promemoria*`, async (route) => {
		if (route.request().method() === "POST") await route.fulfill({ status: 500, body: "guasto" });
		else await route.continue();
	});
	await task.click();
	await expect(page.getByRole("alert").filter({ hasText: "Non è stato possibile salvare" })).toBeVisible();
	await expect(task, "la spunta rifiutata torna com'era").not.toBeChecked();
	// Due di fila, come si scrive una lista: prima la seconda si perdeva.
	const add = page.getByRole("textbox", { name: "Aggiungi una cosa" });
	for (const title of ["Caricatore", "Adattatore"]) {
		await add.fill(title);
		await page.keyboard.press("Enter");
	}
	await expect(page.getByText("Non salvati: Caricatore, Adattatore")).toBeVisible();
	await expect(page.getByRole("checkbox")).toHaveCount(1);

	await page.unroute(`**/viaggi/${trip}/promemoria*`);
	await page.getByRole("button", { name: "Riprova" }).click();
	await expect(page.getByRole("checkbox", { name: "Caricatore" })).toBeVisible();
	await expect(page.getByRole("checkbox", { name: "Adattatore" })).toBeVisible();
	await expect(page.getByText(/^Non salvati/)).toHaveCount(0);
	await task.click();
	await expect(task).toBeChecked();
	await expect.poll(async () => account.rest("GET", "trip_tasks?done=is.true&select=title")).toEqual([{ title: "Fare il cambio" }]);
	await page.getByRole("link", { name: "Indietro" }).or(page.getByRole("button", { name: "Indietro" })).first().click();
	await expect(page.getByRole("link", { name: /Da ricordare/ })).toContainText("1 su 3");
});

test("da soli il viaggio non parla di gruppo", async ({ page, account }) => {
	const s = await seedBasic(account);
	const trip = await plainTrip(account, s.accounts.principale, 0, -3, [], "EUR");
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await expect(glass(page, "Hai speso")).toBeVisible();
	await expect(page.getByRole("button", { name: /Con il gruppo/ })).toHaveCount(0);
	await visible(page, "button", "Aggiungi spesa").click();
	const expense = sheet(page, "Nuova spesa");
	await page.keyboard.type("12");
	await expense.getByRole("button", { name: "Continua" }).click();
	await expect(expense.getByText("Con cosa hai pagato")).toBeVisible();
	await expect(expense.getByText("Chi ha pagato")).toHaveCount(0);
	await expect(expense.getByText("Per chi")).toHaveCount(0);
	await choose(expense, "Categoria", "Ristoranti");
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);
	await expect.poll(async () => flat(await glass(page, "Hai speso").innerText())).toMatch(/€ 12 ?,00/);
	await page.getByRole("button", { name: /Chiudi il viaggio/ }).click();
	await expect(page.getByText("Viaggio chiuso: si legge, non si cambia.")).toBeVisible();
});

test("una categoria sola non ha la barra: sembrerebbe un limite raggiunto", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	const row = (name: string) => page.getByRole("region", { name: "Le tue spese" }).getByRole("button", { name: new RegExp(`^${name}`) });
	const bar = (name: string) => row(name).locator("span.relative > div");
	await expect(row("Ristoranti")).toContainText("€ 20,00");
	await expect(bar("Ristoranti")).toHaveCount(0);

	// Un limite al giorno, senza data di ritorno, non ha un totale con cui confrontarla.
	await account.rest("POST", "rpc/save_trip_plan_row", { p_trip_id: trip, p_id: randomUUID(), p_side: "voci", p_amount: 10, p_per_day: true, p_category_id: s.cat("Alimentari"), p_label: null });
	await page.reload();
	await expect(row("Alimentari")).toContainText("€ 10,00 al giorno");
	await expect(bar("Ristoranti")).toHaveCount(0);
	await expect(bar("Alimentari")).toHaveCount(0);

	// Con la seconda spesa c'è, e le barre tornano a tutte e due.
	await account.rest("POST", "rpc/save_trip_expense", {
		p_expense_id: randomUUID(),
		p_trip_id: trip,
		p_kind: "spesa",
		p_date: todayNoon(),
		p_payer_id: people[0],
		p_original_amount: 5,
		p_currency: "EUR",
		p_amount: 5,
		p_split: "uguali",
		p_shares: [{ person_id: people[0] }],
		p_account_id: s.accounts.principale,
		p_category_id: s.cat("Alimentari"),
	});
	await page.reload();
	await expect(row("Alimentari")).toContainText("€ 5,00");
	await expect(bar("Alimentari")).toHaveCount(1);
	await expect(bar("Ristoranti")).toHaveCount(1);
});

test("prima di partire non si chiude: il comando arriva il giorno della partenza", async ({ page, account }) => {
	const s = await seedBasic(account);
	const abroad = await plainTrip(account, s.accounts.principale, -12, -20, ["Anna"]);
	const home = await plainTrip(account, s.accounts.principale, -12, -20, ["Anna"], "EUR");
	const leaving = await plainTrip(account, s.accounts.principale, 0, -8, ["Anna"]);
	const close = page.getByRole("button", { name: /Chiudi il viaggio/ });
	const more = page.getByRole("heading", { name: "Altro" });
	await login(page, account);
	await open(page, `/viaggi/${abroad}`);
	await expect(page.getByText(/^Mancano 1[12] giorni · Tu, Anna$/)).toBeVisible();
	await expect(close).toHaveCount(0);
	await expect(more, "vuota, la sezione sparisce col suo titolo").toHaveCount(0);

	// Nella mia valuta resta il cambio, che ha solo questo posto.
	await open(page, `/viaggi/${home}`);
	await expect(page.getByText(/^Mancano 1[12] giorni · Tu, Anna$/)).toBeVisible();
	await expect(more).toBeVisible();
	await expect(page.getByRole("button", { name: /Ho cambiato dei soldi/ })).toBeVisible();
	await expect(close).toHaveCount(0);

	await open(page, `/viaggi/${leaving}`);
	await expect(close).toBeEnabled();
	await expect(close).toContainText("Siete pari: si può chiudere");
});

test("il grafico di un viaggio chiuso senza ritorno si ferma all'ultima spesa", async ({ page, account }) => {
	const s = await seedBasic(account);
	const trip = randomUUID();
	await account.rest("POST", "rpc/save_trip", {
		p_trip_id: trip,
		p_name: "Lisbona",
		p_start_date: todayNoon(90).slice(0, 10),
		p_end_date: null,
		p_currency: "EUR",
		p_people: [],
		p_pay_account_id: s.accounts.principale,
	});
	const [me] = await account.rest<{ id: string }[]>("GET", `trip_people?trip_id=eq.${trip}&select=id`);
	for (const [ago, amount] of [[90, 30], [87, 12]]) {
		await account.rest("POST", "rpc/save_trip_expense", {
			p_expense_id: randomUUID(),
			p_trip_id: trip,
			p_kind: "spesa",
			p_date: todayNoon(ago),
			p_payer_id: me.id,
			p_original_amount: amount,
			p_currency: "EUR",
			p_amount: amount,
			p_split: "uguali",
			p_shares: [{ person_id: me.id }],
			p_account_id: s.accounts.principale,
			p_category_id: s.cat("Ristoranti"),
		});
	}
	await account.rest("POST", "rpc/close_trip", { p_trip_id: trip, p_closed: true });
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	const spending = page.getByRole("region", { name: "Le tue spese" });
	// Il giorno dell'ultima spesa, non una settimana fra dodici.
	const day = new Intl.DateTimeFormat("it-IT", { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${todayNoon(87).slice(0, 10)}T12:00:00Z`));
	await expect(spending.getByText(day, { exact: true })).toBeVisible();
	await expect(spending).toContainText("€ 12,00");
});

test("salvato il viaggio ma non il budget, lo dice, e il viaggio c'è", async ({ page, account }) => {
	const s = await seedBasic(account);
	const other = await plainTrip(account, s.accounts.principale, 0, -3, [], "EUR");
	// L'id della riga del budget è già preso da un altro viaggio: il database la rifiuta.
	const taken = randomUUID();
	await account.rest("POST", "rpc/save_trip_plan_row", { p_trip_id: other, p_id: taken, p_side: "soldi", p_amount: 5, p_per_day: false, p_category_id: null, p_label: null });
	await login(page, account);
	await open(page, "/viaggi");
	// `newUuid()` parte da questi byte: ogni id del pannello sarà quello.
	await page.evaluate((bytes) => {
		crypto.getRandomValues = ((array: Uint8Array) => (array.set(bytes), array)) as typeof crypto.getRandomValues;
	}, [...Buffer.from(taken.replaceAll("-", ""), "hex")]);
	await page.getByRole("button", { name: "Nuovo viaggio" }).filter({ visible: true }).click();
	const create = sheet(page, "Nuovo viaggio");
	await create.getByLabel("Dove vai").fill("Islanda");
	await create.getByLabel("Quanto vuoi spendere").fill("700");
	await create.getByRole("button", { name: "Crea viaggio" }).click();
	await expect(create.getByRole("alert")).toHaveText("Il viaggio è salvato, il budget no. Riprova.");
	await create.getByRole("button", { name: "Chiudi", exact: true }).click();
	await expect(create).toHaveCount(0);
	await expect(page.getByRole("link", { name: /Islanda/ })).toBeVisible();
});

test("sul computer i soldi stanno accanto alle spese, e i promemoria sotto @desktop", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, "/viaggi");
	await page.getByRole("link", { name: /Giappone/ }).filter({ visible: true }).click();
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}$`));
	const box = async (locator: ReturnType<Page["getByRole"]>) => (await locator.filter({ visible: true }).boundingBox())!;
	const money = await box(page.getByRole("region", { name: "Hai speso" }));
	const spending = await box(page.getByRole("heading", { name: "Le tue spese" }));
	const remember = await box(page.getByRole("heading", { name: "Da ricordare" }));
	expect(Math.abs(money.y - spending.y)).toBeLessThan(30);
	expect(spending.x).toBeGreaterThan(money.x + money.width);
	expect(remember.x).toBeLessThan(spending.x);
	expect(remember.y).toBeGreaterThan(money.y + money.height);
	// Le due liste sono già qui: la strada per la loro pagina serve solo sul telefono.
	await expect(page.getByRole("heading", { name: "Promemoria" }).filter({ visible: true })).toHaveCount(0);
});
