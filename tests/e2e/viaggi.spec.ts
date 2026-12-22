import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { analisiFlow, choose, field, homeFlow } from "./support/app";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip, todayNoon } from "./support/seed";

/**
 * Le schermate di un viaggio (#305, scheda `docs/design/schede/viaggi.md`). I numeri sono
 * quelli del «caso di prova» di `docs/progetti/viaggi/modello.md`, ridotto alla cena.
 *
 * Controprove:
 *   s1 · `proposeAmount()` che restituisce sempre `null`: il primo test cade su «come
 *        l'ultima spesa»;
 *   s2 · `valid` senza `shares !== null`: «importi diversi» cade sul bottone spento;
 *   s3 · `useOpenMovement()` che apre sempre `openEditModal`: cade «un movimento apre la sua spesa»;
 *   s4 · `closePanel()` che non toglie `?spesa=`: lo stesso test cade sull'indirizzo;
 *   s5 · il `redirect` tolto da `/conti/[id]`: cade «il conto collegato porta al viaggio»;
 *   s6 · `confirmed` che è solo `accountId !== null`: cade «il conto archiviato»;
 *   s7 · `TripSheet` senza `if (!mounted.current) return`: cade «chiuso mentre salva»;
 *   s8 · le valute di `TripExpenseSheet` che partono da `currency`: cade «una terza valuta»;
 *   s9 · `proposeAmount()` che non guarda i contanti: cade «i contanti cambiati»;
 *   s10 · `isDuplicatePress()` tolta da `AmountKeypad`: cade «un tocco doppio»;
 *   s11 · `written.saved && fromCash` tolto da `TripExpenseSheet`: cade «una spesa spostata sui contanti».
 */
const glass = (page: Page, name: string) => page.getByRole("region", { name, exact: true }).filter({ visible: true });
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const addExpense = (page: Page) => page.getByRole("button", { name: "Aggiungi spesa" }).filter({ visible: true });
const flat = (text: string) => text.replace(/\s+/g, " ");

test("dal viaggio nuovo alla cena divisa per tre, e la spesa dopo propone gli euro", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);

	// Sul telefono si entra da Conti.
	await open(page, "/conti");
	await page.getByRole("link", { name: "Nessun viaggio in corso" }).click();
	await page.getByRole("button", { name: "Nuovo viaggio" }).click();
	const trip = sheet(page, "Nuovo viaggio");
	await trip.getByLabel("Nome", { exact: true }).fill("Giappone");
	await choose(trip, "Valuta del viaggio", "Yen giapponese · JPY");
	await trip.getByRole("button", { name: "Aggiungi", exact: true }).click();
	await trip.getByLabel("Nome di chi parte con te").fill("Anna");
	await page.keyboard.press("Enter");
	// Un nome scritto e non aggiunto vale lo stesso.
	await trip.getByLabel("Nome di chi parte con te").fill("Marco");
	await trip.getByRole("button", { name: "Conto principale" }).click();
	await trip.getByRole("button", { name: "Crea viaggio" }).click();
	await expect(page).toHaveURL(/\/viaggi\/[0-9a-f-]{36}$/);
	await expect(page.getByRole("heading", { level: 1, name: "Giappone" })).toBeVisible();
	await expect(page.getByText(/Tu, Anna, Marco/)).toBeVisible();

	await addExpense(page).click();
	const first = sheet(page, "Nuova spesa");
	await page.keyboard.type("10200");
	await expect(first.getByText("Quanto ti è costata lo scrivi dopo")).toBeVisible();
	await first.getByRole("button", { name: "Continua" }).click();
	// Senza un cambio da cui partire gli euro si scrivono, e finché mancano non si salva.
	await expect(first.getByRole("button", { name: "Salva spesa" })).toBeDisabled();
	await first.getByLabel("Importo in euro").fill("60");
	await expect(first.getByText(/20,00 a testa/)).toBeVisible();
	await choose(first, "Categoria", "Ristoranti");
	await first.getByLabel("Nota", { exact: true }).fill("Cena");
	await first.getByRole("button", { name: "Salva spesa" }).click();
	await expect(first).toHaveCount(0);

	await expect.poll(async () => flat(await glass(page, "Ti devono").innerText())).toContain("40");
	const row = page.getByRole("button", { name: /Cena/ });
	await expect(row).toContainText("Pagato da te · in 3");
	await expect(row).toContainText("60,00");
	await expect(row).toContainText("JPY 10.200");
	const spese = await account.rest<{ amount: number; account_id: string }[]>(
		"GET",
		"transactions?type=eq.spesa&trip_expense_id=not.is.null&select=amount,account_id",
	);
	expect(spese, "nei movimenti solo la mia parte").toHaveLength(1);
	expect(Number(spese[0].amount)).toBe(20);

	// La seconda, con lo stesso cambio: bastano «Continua» e «Salva spesa».
	await addExpense(page).click();
	await page.keyboard.type("1700");
	await expect(first.getByText("come l'ultima spesa")).toBeVisible();
	await expect(first.getByText("€ 10,00")).toBeVisible();
	await first.getByRole("button", { name: "Continua" }).click();
	await first.getByRole("button", { name: "Salva spesa" }).click();
	await expect(first).toHaveCount(0);
	await expect.poll(async () => flat(await glass(page, "Ti devono").innerText())).toContain("46");
	const expenses = await account.rest<{ category_id: string; account_id: string }[]>(
		"GET",
		"trip_expenses?original_amount=eq.1700&select=category_id,account_id",
	);
	expect(expenses).toEqual([{ category_id: s.cat("Ristoranti"), account_id: s.accounts.principale }]);
});

test("importi diversi: finché la somma non torna non si salva", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, expense } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: /Cena di gruppo/ }).click();
	const edit = sheet(page, "Modifica spesa");
	await edit.getByRole("button", { name: "Importi diversi" }).click();
	await edit.getByLabel("La parte di Anna").fill("5100");
	await edit.getByLabel("La parte di Marco").fill("5100");
	// La somma torna, ma io ho la spunta e nessuna parte: si dice cosa manca.
	await expect(edit.getByText("Scrivi la tua parte, o togli la spunta.")).toBeVisible();
	await expect(edit.getByRole("button", { name: "Salva modifiche" })).toBeDisabled();
	await edit.getByLabel("La tua parte").fill("2550,5");
	await expect(edit.getByRole("alert")).toBeVisible();
	await edit.getByLabel("La tua parte").fill("2550");
	await expect(edit.getByRole("alert")).toHaveCount(0);
	await edit.getByLabel("La parte di Marco").fill("");
	await expect(edit.getByText("Mancano JPY 2550 da assegnare.")).toBeVisible();
	await edit.getByLabel("La parte di Marco").fill("1550");
	const save = edit.getByRole("button", { name: "Salva modifiche" });
	await expect(edit.getByText("Mancano JPY 1000 da assegnare.")).toBeVisible();
	await expect(save).toBeDisabled();
	await edit.getByLabel("La parte di Marco").fill("2550");
	await expect(edit.getByText("Assegnati tutti i JPY 10.200.")).toBeVisible();
	await save.click();
	await expect(edit).toHaveCount(0);
	const shares = await account.rest<{ amount: number }[]>("GET", `trip_shares?expense_id=eq.${expense}&select=amount&order=amount`);
	expect(shares.map((x) => Number(x.amount))).toEqual([15, 15, 30]);
	await expect.poll(async () => flat(await glass(page, "Ti devono").innerText())).toContain("45");
});

test("i rimborsi pareggiano, e solo allora il viaggio si chiude e si riapre", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	const close = page.getByRole("button", { name: /Chiudi il viaggio/ });
	await expect(close).toBeDisabled();
	await expect(close).toContainText("Restano € 40,00 da pareggiare");

	for (const who of ["Anna", "Marco"]) {
		await page.getByRole("button", { name: `${who} → Tu` }).first().click();
		const refund = sheet(page, "Rimborso");
		await refund.getByRole("button", { name: "Salva rimborso" }).click();
		await expect(refund).toHaveCount(0);
	}
	await expect(glass(page, "Siete pari")).toBeVisible();
	await expect(page.getByRole("heading", { name: "Per pareggiare" })).toHaveCount(0);
	// Un rimborso non è un'entrata: la mia parte resta 20, e il conto torna a 1480.
	const [balance] = await account.rest<{ balance: number }[]>("GET", `account_balances?id=eq.${s.accounts.principale}&select=balance`);
	expect(Number(balance.balance)).toBe(1480);

	await close.click();
	await expect(page.getByText("Viaggio chiuso: si legge, non si cambia.")).toBeVisible();
	await expect(addExpense(page)).toHaveCount(0);
	await expect(page.getByRole("button", { name: /Cena di gruppo/ })).toHaveCount(0);
	await page.getByRole("button", { name: /Riapri il viaggio/ }).click();
	await expect(addExpense(page)).toBeVisible();
});

test("un movimento apre la sua spesa, e da lì si cambia", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, expense } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await page.getByRole("button", { name: /Cena di gruppo/ }).filter({ visible: true }).click();
	const edit = sheet(page, "Modifica spesa");
	await expect(edit).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}\\?spesa=${expense}$`));
	await edit.getByLabel("Nota", { exact: true }).fill("Izakaya");
	await edit.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(edit).toHaveCount(0);
	// L'istruzione è eseguita: ricaricando, il pannello non torna.
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}$`));
	await page.reload();
	await expect(page.getByRole("button", { name: /Izakaya/ })).toBeVisible();
	await expect(edit).toHaveCount(0);
	// Movimenti ricorda la sua lista (#148): deve averla buttata.
	await page.getByRole("link", { name: "Movimenti" }).filter({ visible: true }).click();
	await expect(page.getByRole("button", { name: /Izakaya/ }).filter({ visible: true })).toBeVisible();

	// E si elimina, con i suoi movimenti.
	await open(page, `/viaggi/${trip}?spesa=${expense}`);
	await edit.getByRole("button", { name: "Elimina", exact: true }).click();
	await edit.getByRole("button", { name: "Elimina spesa" }).click();
	await expect(edit).toHaveCount(0);
	await expect(page.getByText("Ancora nessuna spesa")).toBeVisible();
	expect(await account.rest("GET", "transactions?trip_expense_id=not.is.null&select=id")).toEqual([]);
});

test("dalla home la spesa nuova, e il conto collegato porta al viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, account: linked } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, "/");
	const row = page.getByRole("region", { name: "Viaggi" });
	await expect(row).toContainText("Ti devono € 40,00");
	// L'occhio copre anche lei.
	await page.getByRole("button", { name: "Mostra o nascondi gli importi" }).click();
	await expect(row).not.toContainText("40,00");
	await row.getByRole("link", { name: "Aggiungi spesa" }).click();
	await expect(sheet(page, "Nuova spesa")).toBeVisible();

	await open(page, `/conti/${linked}`);
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}$`));
});

test("chi ha delle spese non si toglie, e il viaggio si elimina con tutto", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: "Modifica", exact: true }).click();
	const edit = sheet(page, "Modifica viaggio");
	await edit.getByRole("button", { name: "Togli Anna" }).click();
	await expect(edit.getByText("Chi ha già delle spese nel viaggio non si può togliere.")).toBeVisible();
	await expect(edit.getByRole("button", { name: "Togli Anna" })).toBeVisible();
	await edit.getByRole("button", { name: /Elimina viaggio/ }).click();
	await expect(edit.getByText(/Va via 1 voce del viaggio/)).toBeVisible();
	await edit.getByRole("button", { name: "Elimina viaggio" }).click();
	await expect(page).toHaveURL(/\/viaggi$/);
	await expect(page.getByText("Ancora nessun viaggio")).toBeVisible();
	expect(await account.rest("GET", "trips?select=id")).toEqual([]);
	expect(await account.rest("GET", "transactions?trip_expense_id=not.is.null&select=id")).toEqual([]);
});

test("sul computer il viaggio sta accanto all'elenco @desktop", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, "/viaggi");
	const rail = page.getByRole("navigation", { name: "Viaggi" });
	await expect(rail.getByRole("link", { name: /Giappone/ })).toHaveAttribute("aria-current", "page");
	await expect(glass(page, "Ti devono")).toBeVisible();
	// Due colonne: il vetro e «Per pareggiare» partono alla stessa altezza.
	const left = await glass(page, "Ti devono").boundingBox();
	const right = await page.getByRole("heading", { name: "Per pareggiare" }).filter({ visible: true }).boundingBox();
	expect(Math.abs((left?.y ?? 0) - (right?.y ?? 999))).toBeLessThan(30);
	await rail.getByRole("link", { name: /Giappone/ }).click();
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}$`));
	await expect(rail).toBeVisible();
});

test("il conto archiviato non si propone, e finché i conti non arrivano non si salva", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await account.rest("PATCH", `accounts?id=eq.${s.accounts.principale}`, { archived: true });
	await login(page, account);
	await open(page, `/viaggi/${trip}`);

	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route("**/rest/v1/accounts*", async (route) => {
		await held;
		await route.continue();
	});
	await addExpense(page).click();
	const sheetNew = sheet(page, "Nuova spesa");
	await page.keyboard.type("1700");
	await sheetNew.getByRole("button", { name: "Continua" }).click();
	// Non 10, che è già la proposta: riscriverla non sarebbe un importo mio.
	await sheetNew.getByLabel("Importo in euro").fill("11");
	const save = sheetNew.getByRole("button", { name: "Salva spesa" });
	await expect(save, "il conto proposto non è ancora confermato").toBeDisabled();
	release();
	await expect(save).toBeEnabled();
	await save.click();
	await expect(sheetNew).toHaveCount(0);
	const [saved] = await account.rest<{ account_id: string }[]>("GET", "trip_expenses?original_amount=eq.1700&select=account_id");
	expect(saved.account_id).not.toBe(s.accounts.principale);
});

test("il pannello del viaggio chiuso mentre salva non chiude la spesa aperta dopo", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: "Modifica", exact: true }).click();
	const edit = sheet(page, "Modifica viaggio");
	await edit.getByLabel("Nome", { exact: true }).fill("Giappone d'autunno");

	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route(`**/viaggi/${trip}*`, async (route) => {
		if (route.request().method() === "POST") await held;
		await route.continue();
	});
	await edit.getByRole("button", { name: "Salva modifiche" }).click();
	await edit.getByRole("button", { name: "Chiudi", exact: true }).click();
	await expect(edit).toHaveCount(0);
	await addExpense(page).click();
	const expense = sheet(page, "Nuova spesa");
	await page.keyboard.type("1700");
	const answered = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/viaggi/${trip}`));
	release();
	await (await answered).finished();
	// Il salvataggio è arrivato a schermo, e la spesa è ancora lì con il suo importo.
	await expect(page.getByRole("heading", { level: 1, name: "Giappone d'autunno", includeHidden: true })).toHaveCount(1);
	await expect(expense.getByText("€ 10,00")).toBeVisible();
});

test("correggendo una spesa in una terza valuta si torna sempre alla sua", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const id = randomUUID();
	await account.rest("POST", "rpc/save_trip_expense", {
		p_expense_id: id,
		p_trip_id: trip,
		p_kind: "spesa",
		p_date: todayNoon(),
		p_payer_id: people[0],
		p_original_amount: 120,
		p_currency: "CNY",
		p_amount: 15,
		p_split: "uguali",
		p_shares: people.map((person_id) => ({ person_id })),
		p_account_id: s.accounts.principale,
		p_category_id: s.cat("Ristoranti"),
		p_notes: "Scalo",
	});
	await login(page, account);
	await open(page, `/viaggi/${trip}?spesa=${id}`);
	const edit = sheet(page, "Modifica spesa");
	await edit.getByRole("button", { name: /Cambia importo/ }).click();
	await edit.getByRole("button", { name: "Scrivi in yen giapponesi" }).click();
	await edit.getByRole("button", { name: "Scrivi in euro" }).click();
	await edit.getByRole("button", { name: "Scrivi in yuan cinesi" }).click();
	// Il cambio proposto è quello di questa spesa, e lo dice.
	await expect(edit.getByText("€ 15,00", { exact: true })).toBeVisible();
	await expect(edit.getByText("al cambio di questa spesa", { exact: true })).toBeVisible();
});

/*
 * Il «caso di prova» del modello (§ 2), con le cinque spese: le stesse cifre in quattro
 * pagine. Due schermate non possono rispondere diversamente alla stessa domanda.
 */
test("il caso di prova dà le stesse cifre in home, Conti, Analisi e nel viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	// La cena c'è già: 60,00 pagata da me per tre.
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const [me, anna, marco] = people;
	const add = (notes: string, payer: string, original: number, currency: string, amount: number, who: string[]) =>
		account.rest("POST", "rpc/save_trip_expense", {
			p_expense_id: randomUUID(),
			p_trip_id: trip,
			p_kind: "spesa",
			p_date: todayNoon(),
			p_payer_id: payer,
			p_original_amount: original,
			p_currency: currency,
			p_amount: amount,
			p_split: "uguali",
			p_shares: who.map((person_id) => ({ person_id })),
			p_account_id: payer === me ? s.accounts.principale : null,
			p_category_id: s.cat("Ristoranti"),
			p_notes: notes,
		});
	await add("Alloggio", anna, 540, "EUR", 540, people);
	await add("Treno", marco, 15300, "JPY", 90, people);
	await add("Museo", me, 6800, "JPY", 40, [me, anna]);
	await add("Pranzo", me, 1700, "JPY", 10, [me]);
	await login(page, account);

	await open(page, `/viaggi/${trip}`);
	const text = flat(await page.locator("body").innerText());
	expect(text).toContain("Speso dal gruppo € 740,00");
	expect(text).toContain("La tua parte € 260,00");
	expect(flat(await glass(page, "Devi al gruppo").innerText())).toContain("150");
	await expect(page.getByRole("button", { name: /Tu → Anna/ })).toContainText("150,00");
	await expect(page.getByRole("button", { name: /Marco → Anna/ })).toContainText("140,00");
	await expect(page.getByRole("button", { name: /Pranzo/ })).toContainText("solo per te");
	// In euro non c'è un importo d'origine da ripetere.
	await expect(page.getByRole("button", { name: /Alloggio/ })).not.toContainText("EUR");

	// Le uscite sono la mia parte: 260, non i 110 che ho pagato né i 740 del gruppo.
	await open(page, "/?conto=");
	expect(await homeFlow(page)).toBe(-260);
	const home = (await page.getByRole("region", { name: "Saldo e flusso" }).innerText()).replace(/\s+/g, "");
	expect(home, "1800 meno la mia parte").toContain("€1540,00");
	await expect(page.getByRole("region", { name: "Viaggi" })).toContainText("Devi € 150,00");
	await open(page, "/analisi?conto=");
	expect(await analisiFlow(page)).toBe(-260);

	await open(page, "/conti");
	const conti = flat(await page.locator("body").innerText());
	expect(conti, "dal conto sono usciti i 110 pagati").toMatch(/Conto principale € 1\.?390,00/);
	expect(conti).toMatch(/Giappone .*€ 150,00 devi al gruppo/);
});

/*
 * L'esempio del modello (§ 3): 200 € per 32.000 yen, commissioni comprese. Il saldo del conto
 * dei contanti è un calcolo indipendente dagli euro rimasti mostrati nel viaggio.
 */
test("i contanti cambiati danno il prezzo alle spese, e un prelievo non è una spesa", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const [cash] = await account.rest<{ id: string }[]>("POST", "accounts", [
		{ user_id: account.id, name: "Busta", type: "contanti", initial_balance: 0 },
	]);
	const balance = async () =>
		Number((await account.rest<{ balance: number }[]>("GET", `account_balances?id=eq.${cash.id}&select=balance`))[0].balance);
	await login(page, account);
	await open(page, `/viaggi/${trip}`);

	const exchange = sheet(page, "Ho cambiato dei soldi");
	const change = async (given: string, received: string) => {
		await page.getByRole("button", { name: /Ho cambiato dei soldi/ }).click();
		await exchange.getByLabel("Quanto hai dato").fill(given);
		await exchange.getByLabel("Quanto hai ricevuto").fill(received);
	};
	await change("200", "32000");
	await expect(exchange.getByText("1 € = 160 JPY")).toBeVisible();
	await expect(exchange.getByRole("button", { name: /Dove stanno i contanti/ })).toContainText("Busta");
	await exchange.getByRole("button", { name: "Salva cambio" }).click();
	await expect(exchange).toHaveCount(0);
	const left = glass(page, "Contanti rimasti");
	await expect(left).toContainText("JPY 32.000");
	await expect(left).toContainText("200,00");
	expect(await balance()).toBe(200);

	// Una spesa da 8.000 pagata coi contanti: 50 €, e lo dice.
	const spend = async (amount: string) => {
		await addExpense(page).click();
		await page.keyboard.type(amount);
		await sheet(page, "Nuova spesa").getByRole("button", { name: "Continua" }).click();
		if ((await field(sheet(page, "Nuova spesa"), "Da quale conto").innerText()).includes("Busta")) return;
		await choose(sheet(page, "Nuova spesa"), "Da quale conto", "Busta");
	};
	const expense = sheet(page, "Nuova spesa");
	await spend("8000");
	await expect(expense.getByText("Restano JPY 32.000.")).toBeVisible();
	await expect(expense.getByText("€ 50,00 · dai tuoi contanti")).toBeVisible();
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);
	await expect(left).toContainText("JPY 24.000");
	await expect(left).toContainText("150,00");
	expect(await balance()).toBe(150);

	// Un secondo cambio, a un altro tasso, si mescola e non tocca la spesa già scritta.
	await change("100", "17000");
	await exchange.getByRole("button", { name: "Salva cambio" }).click();
	await expect(exchange).toHaveCount(0);
	await expect(left).toContainText("JPY 41.000");
	await expect(left).toContainText("250,00");
	const [first] = await account.rest<{ amount: number }[]>("GET", "trip_expenses?original_amount=eq.8000&select=amount");
	expect(Number(first.amount)).toBe(50);

	// Più dei contanti segnati: avvisa e non blocca.
	await spend("50000");
	await expect(expense.getByText("Restano JPY 41.000: forse manca un cambio da segnare.")).toBeVisible();
	await expect(expense.getByRole("button", { name: "Salva spesa" })).toBeEnabled();
	await expense.getByRole("button", { name: "Chiudi", exact: true }).click();
	await expect(expense).toHaveCount(0);

	// Gli ultimi: zero contanti, zero euro, e la sezione sparisce.
	await spend("41000");
	await expect(expense.getByText("€ 250,00 · dai tuoi contanti")).toBeVisible();
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);
	await expect(left).toHaveCount(0);
	expect(await balance()).toBe(0);

	// I due cambi hanno spostato 300 €, e nelle uscite c'è solo la mia parte delle tre spese.
	await open(page, "/?conto=");
	expect(await homeFlow(page)).toBeCloseTo(-(20 + 16.67 + 83.34), 2);

	// Un cambio si riapre dalla sua riga, e si elimina.
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: /Soldi cambiati/ }).first().click();
	const edit = sheet(page, "Modifica cambio");
	await edit.getByRole("button", { name: "Elimina", exact: true }).click();
	await edit.getByRole("button", { name: "Elimina cambio" }).click();
	await expect(edit).toHaveCount(0);
	await expect(left).toContainText("Forse manca un cambio da segnare");
});

test("una spesa spostata sui contanti prende il loro prezzo, e ciò che si scrive a mano resta", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const [cash] = await account.rest<{ id: string }[]>("POST", "accounts", [
		{ user_id: account.id, name: "Busta", type: "contanti", initial_balance: 0 },
	]);
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: /Ho cambiato dei soldi/ }).click();
	const exchange = sheet(page, "Ho cambiato dei soldi");
	await exchange.getByLabel("Quanto hai dato").fill("200");
	await exchange.getByLabel("Quanto hai ricevuto").fill("32000");
	await exchange.getByRole("button", { name: "Salva cambio" }).click();
	await expect(exchange).toHaveCount(0);

	// Più dei contanti, e nessuna spesa fatta da lì: il prezzo viene dal cambio, e lo dice.
	await addExpense(page).click();
	const fresh = sheet(page, "Nuova spesa");
	await page.keyboard.type("50000");
	await fresh.getByRole("button", { name: "Continua" }).click();
	await choose(fresh, "Da quale conto", "Busta");
	await expect(fresh.getByLabel("Importo in euro")).toHaveValue("312,50");
	await expect(fresh.getByText("Dall'ultimo cambio di contanti. Se è diverso, correggilo.")).toBeVisible();
	await fresh.getByRole("button", { name: "Chiudi", exact: true }).click();
	await expect(fresh).toHaveCount(0);

	// 10.200 JPY segnati sulla carta a 60 €: coi contanti ne valgono 63,75.
	await page.getByRole("button", { name: /Cena/ }).click();
	const edit = sheet(page, "Modifica spesa");
	const euros = edit.getByLabel("Importo in euro");
	await expect(euros).toHaveValue("60");
	await choose(edit, "Da quale conto", "Busta");
	await expect(euros).toHaveValue("63,75");
	await euros.fill("60");
	await expect(euros, "ciò che si scrive a mano resta").toHaveValue("60");
	await edit.getByRole("button", { name: "Chiudi", exact: true }).click();
	await expect(edit).toHaveCount(0);

	await page.getByRole("button", { name: /Cena/ }).click();
	await choose(edit, "Da quale conto", "Busta");
	await edit.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(edit).toHaveCount(0);
	await expect(glass(page, "Contanti rimasti")).toContainText("JPY 21.800");
	const [{ balance }] = await account.rest<{ balance: number }[]>("GET", `account_balances?id=eq.${cash.id}&select=balance`);
	expect(Number(balance)).toBe(136.25);
});

test("un tocco doppio sul tastierino scrive una cifra sola, due tocchi veri due", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}?spesa=nuova`);
	const typed = sheet(page, "Nuova spesa").locator('[data-amount="typed"]');
	const five = sheet(page, "Nuova spesa").getByRole("button", { name: "5", exact: true });
	const click = () => five.evaluate((el) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
	await five.evaluate((el) => {
		for (let i = 0; i < 2; i++) el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
	});
	await expect(typed).toHaveText(/JPY\s*5$/);
	await page.waitForTimeout(150);
	await click();
	await expect(typed).toHaveText(/JPY\s*55$/);
});
