import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { choose } from "./support/app";
import { expect, login, open, test } from "./support/fixtures";
import { ratesAsked } from "./support/rates";
import { seedBasic, seedTrip, todayNoon } from "./support/seed";

/**
 * Il cambio di oggi (#308): la prima spesa in una valuta propone gli euro da un servizio esterno, che
 * qui è finto (`support/rates.ts`). Gli scenari custodiscono due cose: che al servizio non arrivi
 * niente di chi viaggia, e che la spesa si scriva come prima quando il cambio non arriva o arriva tardi.
 *
 * Controprove:
 *   c1 · `proposeAmount()` senza `todayRate`: cadono «la prima spesa» e i tre col cambio trattenuto,
 *        sugli euro proposti;
 *   c2 · la `fetch` di `api/cambio` senza `next.revalidate`: cade «la prima spesa», sulla richiesta in più;
 *   c3 · senza `signal`: cade «il servizio che tace», la route non risponde;
 *   c4 · senza `isTripCurrency()` e `isCurrency()`: cade «solo le nostre valute», su `XXX`;
 *   c5 · `unrated` che non guarda `lastRate`: cade «con una spesa o dei contanti»;
 *   c6 · `awaitingRate` sempre falso: cadono «mentre il cambio arriva» e «una valuta lasciata», su «lo
 *        scrivi dopo»;
 *   c7 · la riga degli euro nei dettagli solo quando c'è: cade «mentre il cambio arriva», sulle posizioni;
 *   c8 · il cambio che arrivando azzera ciò che è scritto, e poi `makeWay()` tolta (3031,50): cade «ciò
 *        che si scrive a mano»;
 *   c9 · `useTodayRate()` con un cambio solo per tutte le valute: cade «una valuta lasciata»;
 *   c10 · la frase della carta anche a chi non ha pagato con la carta: cade «la prima spesa».
 */
const NO_RATE = "Quanto ti è costata lo scrivi dopo";
const expenseOf = (page: Page) => page.getByRole("dialog", { name: "Nuova spesa" });
const euros = (page: Page) => expenseOf(page).getByLabel("Importo in euro");
const next = (page: Page) => expenseOf(page).getByRole("button", { name: "Continua" });
const save = (page: Page) => expenseOf(page).getByRole("button", { name: "Salva spesa" });

/** Un viaggio senza spese, in una valuta di cui non c'è ancora un cambio. */
async function newTrip(a: TestAccount, currency: string) {
	const s = await seedBasic(a);
	const trip = randomUUID();
	await a.rest("POST", "rpc/save_trip", {
		p_trip_id: trip,
		p_name: "Giappone",
		p_start_date: todayNoon(3).slice(0, 10),
		p_end_date: null,
		p_currency: currency,
		p_people: [{ id: randomUUID(), name: "Anna" }],
		p_pay_account_id: s.accounts.principale,
	});
	return trip;
}

/** Il pannello della spesa nuova, con l'importo scritto. */
async function openExpense(page: Page, trip: string, amount = "1200") {
	await open(page, `/viaggi/${trip}?spesa=nuova`);
	await expect(expenseOf(page).locator('[data-amount="typed"]')).toBeVisible();
	await page.keyboard.type(amount);
}

const savedAmounts = async (a: TestAccount) =>
	(await a.rest<{ amount: number }[]>("GET", "trip_expenses?select=amount&order=created_at")).map((e) => Number(e.amount));

/** Le risposte del cambio trattenute, una per valuta: `release()` ne lascia andare una e aspetta che arrivi. */
async function holdRates(page: Page, rates: Record<string, number>) {
	const gates: Record<string, () => void> = {};
	const asked: string[] = [];
	await page.route("**/api/cambio?*", async (route) => {
		const currency = new URL(route.request().url()).searchParams.get("da") ?? "";
		asked.push(currency);
		await new Promise<void>((resolve) => (gates[currency] = resolve));
		await route.fulfill({ json: { rate: rates[currency] } });
	});
	const held = (currency: string) => expect.poll(() => currency in gates, `il cambio di ${currency} è stato chiesto`).toBe(true);
	return {
		asked,
		held,
		release: async (currency: string) => {
			await held(currency);
			const arrived = page.waitForResponse((r) => r.url().includes(`da=${currency}`));
			gates[currency]();
			delete gates[currency];
			await arrived;
		},
	};
}

test("la prima spesa in una valuta propone gli euro col cambio di oggi, e il servizio riceve due valute e un giorno", async ({ page, account }) => {
	const trip = await newTrip(account, "THB");
	await login(page, account);
	const answer = page.waitForResponse((r) => r.url().includes("/api/cambio"));
	await openExpense(page, trip);
	const expense = expenseOf(page);
	await expect(expense.getByText("€ 30,84", { exact: true })).toBeVisible();
	await expect(expense.getByText("cambio di oggi", { exact: true })).toBeVisible();
	expect((await answer).headers()["cache-control"], "né il browser né la rete ne tengono una copia").toBe("private, no-store");

	await next(page).click();
	await expect(expense.getByText("€ 30,84 · cambio di oggi")).toBeVisible();
	await expect(euros(page)).toHaveValue("30,84");
	// La carta è mia, e solo se ho pagato io.
	const byCard = expense.getByText("Dal cambio di riferimento di oggi. La tua carta può usarne uno un po' diverso");
	const payer = expense.getByRole("radiogroup", { name: "Chi ha pagato" });
	await expect(byCard).toBeVisible();
	await payer.getByRole("radio", { name: "Anna" }).click();
	await expect(expense.getByText("Dal cambio di riferimento di oggi. Se è diverso, correggilo.")).toBeVisible();
	await expect(byCard).toHaveCount(0);
	await payer.getByRole("radio", { name: "Tu" }).click();
	await expect(byCard).toBeVisible();
	await choose(expense, "Categoria", "Ristoranti");
	await save(page).click();
	await expect(expense).toHaveCount(0);
	expect(await savedAmounts(account)).toEqual([30.84]);

	// Due richieste di fila, e la seconda la risponde la cache del server. A coppie, finché una riesce:
	// ogni salvataggio la svuota (`revalidatePath("/", "layout")`), e gli altri scenari salvano intanto.
	await expect(async () => {
		const before = ratesAsked("THB").length;
		for (let i = 0; i < 2; i++) expect(await (await page.request.get("/api/cambio?da=THB&a=EUR")).json()).toEqual({ rate: 0.0257 });
		expect(ratesAsked("THB").length - before, "richieste arrivate al servizio").toBeLessThan(2);
	}).toPass({ timeout: 10_000 });

	const asked = ratesAsked("THB");
	const day = new Date().toISOString().slice(0, 10);
	expect([...new Set(asked.map((r) => `${r.method} ${r.url}`))]).toEqual([`GET /v2/rate/THB/EUR?date=${day}`]);
	// Per elenco: un'intestazione in più, di Next o nostra, va guardata prima di lasciarla uscire.
	expect(Object.keys(asked[0].headers).sort()).toEqual(
		["accept", "accept-encoding", "accept-language", "connection", "host", "sec-fetch-mode", "user-agent"],
	);
	expect(asked[0].headers["user-agent"]).toBe("node");
	expect(asked[0].headers["accept-language"]).toBe("*");
});

for (const [currency, how] of [
	["VND", "che tace"],
	["LKR", "fermo"],
	["KHR", "che risponde altro"],
]) {
	test(`con il servizio ${how} gli euro si scrivono, e la spesa si salva come prima`, async ({ page, account }) => {
		const trip = await newTrip(account, currency);
		await login(page, account);
		const answer = page.waitForResponse((r) => r.url().includes("/api/cambio"));
		await openExpense(page, trip);
		const expense = expenseOf(page);
		// Al browser arriva «non c'è», mai che cosa ha detto il servizio.
		expect(await (await answer).json()).toEqual({ rate: null });
		await expect(expense.getByText(NO_RATE)).toBeVisible();
		await next(page).click();
		await expect(euros(page)).toHaveValue("");
		await expect(expense.getByText("Quanto ti è stato addebitato. La prossima volta lo propongo io.")).toBeVisible();
		await expect(save(page)).toBeDisabled();
		await euros(page).fill("31,50");
		await save(page).click();
		await expect(expense).toHaveCount(0);
		expect(await savedAmounts(account)).toEqual([31.5]);
		expect(ratesAsked(currency), "il servizio è stato chiamato davvero").toHaveLength(1);
	});
}

test("con una spesa o dei contanti in quella valuta il cambio di oggi non si chiede", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await login(page, account);
	const asked: URL[] = [];
	page.on("request", (r) => {
		const url = new URL(r.url());
		if (url.pathname === "/api/cambio") asked.push(url);
	});
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: /^Contanti/ }).click();
	const exchange = page.getByRole("dialog", { name: "Ho cambiato dei soldi" });
	await exchange.getByLabel("Quanto hai dato").fill("200");
	await exchange.getByLabel("Quanto hai ricevuto").fill("32000");
	await exchange.getByRole("button", { name: "Salva cambio" }).click();
	await expect(exchange).toHaveCount(0);

	await openExpense(page, trip, "1700");
	const expense = expenseOf(page);
	await expect(expense.getByText("come l'ultima spesa")).toBeVisible();
	await next(page).click();
	await expense.getByRole("button", { name: "Contanti", exact: true }).click();
	await expect(expense.getByText("€ 10,63 · dai tuoi contanti")).toBeVisible();
	await expense.getByRole("button", { name: "Carta", exact: true }).click();
	await expect(expense.getByText("€ 10,00 · come l'ultima spesa")).toBeVisible();
	expect(asked).toEqual([]);

	// Da un conto mai usato con gli yen invece sì: se no lo zero di prima non direbbe niente.
	await expense.getByRole("button", { name: "Cambia", exact: true }).click();
	await choose(expense, "Conto", "Revolut");
	await expect.poll(() => asked.length).toBe(1);
	expect([...asked[0].searchParams]).toEqual([["da", "JPY"], ["a", "EUR"]]);
});

test("mentre il cambio arriva non si dice che manca, e quando arriva niente si sposta", async ({ page, account }) => {
	const trip = await newTrip(account, "THB");
	await login(page, account);
	const rates = await holdRates(page, { THB: 0.025 });
	const expense = expenseOf(page);
	const tops = (...names: string[]) =>
		Promise.all(names.map(async (name) => (await expense.getByText(name, { exact: true }).filter({ visible: true }).first().boundingBox())!.y));

	// Nel primo passo: le valute, gli importi rapidi, il tastierino.
	await openExpense(page, trip);
	await rates.held("THB");
	await expect(expense.getByText(NO_RATE)).toHaveCount(0);
	const pad = ["Altra valuta", "Continua", "7"];
	const before = await tops(...pad);
	await rates.release("THB");
	await expect(expense.getByText("€ 30,00", { exact: true })).toBeVisible();
	expect(await tops(...pad)).toEqual(before);

	// Nei dettagli: il cambio è di nuovo in viaggio, perché il pannello è un altro.
	await openExpense(page, trip);
	await next(page).click();
	await rates.held("THB");
	await expect(expense.getByText("Quanto ti è stato addebitato.", { exact: true })).toBeVisible();
	const details = ["Chi ha pagato", "Per chi", "Categoria", "Importo in euro"];
	const waiting = await tops(...details);
	await rates.release("THB");
	await expect(euros(page)).toHaveValue("30");
	expect(await tops(...details)).toEqual(waiting);
});

test("ciò che si scrive a mano resta, anche se il cambio arriva dopo", async ({ page, account }) => {
	const trip = await newTrip(account, "THB");
	await login(page, account);
	const rates = await holdRates(page, { THB: 0.025 });
	await openExpense(page, trip);
	await rates.held("THB");
	await next(page).click();
	await euros(page).fill("31,50");
	await rates.release("THB");
	// Che sia arrivato lo dice il primo passo, dove la proposta resta tale.
	await expenseOf(page).getByRole("button", { name: "Indietro" }).click();
	await expect(expenseOf(page).getByText("cambio di oggi", { exact: true })).toBeVisible();
	await next(page).click();
	await expect(euros(page)).toHaveValue("31,50");

	// E chi è già nel campo, ancora vuoto: le sue cifre prendono il posto della proposta.
	await openExpense(page, trip);
	await next(page).click();
	await euros(page).click();
	await rates.release("THB");
	await expect(euros(page)).toHaveValue("30");
	await page.keyboard.type("31,50");
	await expect(euros(page)).toHaveValue("31,50");
	await save(page).click();
	await expect(expenseOf(page)).toHaveCount(0);
	expect(await savedAmounts(account)).toEqual([31.5]);
});

test("il cambio di una valuta lasciata non finisce in quella a cui si è passati", async ({ page, account }) => {
	const trip = await newTrip(account, "THB");
	await login(page, account);
	const rates = await holdRates(page, { THB: 0.025, MYR: 0.2 });
	await openExpense(page, trip);
	const expense = expenseOf(page);
	await rates.held("THB");
	await expense.getByRole("button", { name: "Altra valuta" }).click();
	await page.getByRole("option", { name: "Ringgit malese · MYR" }).click();
	await rates.held("MYR");
	// Il primo ad arrivare è quello lasciato, e qui si sta ancora aspettando il ringgit. Che sia arrivato a
	// schermo non si vede: gli si dà il tempo di sbagliare, e si guarda una volta sola. Riprovando, un
	// cambio sbagliato sparirebbe da sé quando il pannello smette di aspettare.
	await rates.release("THB");
	await page.waitForTimeout(500);
	expect(await expense.getByText("cambio di oggi", { exact: true }).count(), "i baht non danno il prezzo ai ringgit").toBe(0);
	expect(await expense.getByText(NO_RATE).count(), "si sta ancora aspettando").toBe(0);
	await rates.release("MYR");
	await expect(expense.getByText("€ 240,00", { exact: true })).toBeVisible();
	// Tornando ai baht il loro c'è già, e non si richiede.
	await expense.getByRole("button", { name: "Scrivi in baht thailandesi" }).click();
	await expect(expense.getByText("€ 30,00", { exact: true })).toBeVisible();
	expect(rates.asked).toEqual(["THB", "MYR"]);
});

test("la route del cambio prende solo le nostre valute, e solo da chi è entrato", async ({ page, account, request }) => {
	await seedBasic(account);
	await login(page, account);
	const status = async (query: string) => (await page.request.get(`/api/cambio?${query}`)).status();
	for (const query of ["", "da=PLN", "da=PLN&a=PLN", "da=EUR&a=EUR", "da=XXX&a=EUR", "da=pln&a=EUR", "da=PLN%2FUSD%3Fx%3D&a=EUR", "da=PLN&a=..%2Flatest"]) {
		expect(await status(query), query).toBe(400);
	}
	const out = await request.get("/api/cambio?da=PLN&a=EUR", { maxRedirects: 0 });
	// Il proxy rimanda a /welcome prima che la route risponda: il suo 401 qui non si prova.
	expect([307, 401]).toContain(out.status());
	expect(ratesAsked().filter((r) => /PLN|XXX|latest/i.test(r.url))).toEqual([]);
	// Con le stesse due valute, chi è entrato ci arriva.
	expect(await status("da=PLN&a=EUR")).toBe(200);
	expect(ratesAsked("PLN")).toHaveLength(1);
});
