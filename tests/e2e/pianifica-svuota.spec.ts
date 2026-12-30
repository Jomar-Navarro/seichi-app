import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip, type Seeded } from "./support/seed";

/**
 * `/pianifica` (#373): «Svuota il piano». Ciò che resta si legge dal database, non dallo schermo.
 *
 * Controprove (che cosa togliere per vederli rossi):
 *   v1 · solo questo mese: in `clearPlan` togliere `.eq("id", …)` dal piano che si elimina: se ne
 *        vanno anche marzo e il viaggio;
 *   v2 · «Non manca niente»: in `clear()` non chiamare `filling.forget()`;
 *   v3 · rifiutato: in `clear()` non chiamare `failed()` nel `catch`: nessuna frase, e il fuoco si perde;
 *   v4 · ciò che non è salvato: in `clear()` non toccare le righe libere (`hideDrafts`, `setDrafts`): la
 *        tabella non si svuota; senza `setAddErrors({})` l'errore di prima ricompare;
 *   v5 · rifatto altrove: in `clearPlan` eliminare sempre il piano: la ripetizione di Next porta via la
 *        riga nuova; eliminare le righe e lasciare il piano: porta via quelle copiate di nuovo;
 *   v6 · sopra la barra: in `PlanClear` togliere `scrollIntoView`: cade «se il server rifiuta»;
 *   v7 · in `openSheet` non togliere `clearFailed`: lì la frase resta mentre si fa altro.
 */

test.use({ hasTouch: true });

const MARCH = "/pianifica?mese=2097-03";
const APRIL = "/pianifica?mese=2097-04";

/** Il piano di un mese, scritto sotto RLS: «Paga» di 2000, «Alimentari» di 500, «Regalo» libera di 40. */
async function seedPlan(a: TestAccount, seed: Seeded, month: string) {
	const [plan] = await a.rest<{ id: string }[]>("POST", "budget_plans", { user_id: a.id, month: `${month}-01` });
	await addRow(a, plan.id, "soldi", "entrata", "Paga", 2000, null, 0);
	await addRow(a, plan.id, "voci", "spesa", "Alimentari", 500, seed.cat("Alimentari"), 1);
	await addRow(a, plan.id, "voci", "spesa", "Regalo", 40, null, 2);
}

const addRow = (a: TestAccount, plan: string, side: string, type: string, label: string, amount: number, category: string | null, position: number) =>
	a.rest("POST", "budget_plan_rows", { user_id: a.id, plan_id: plan, side, type, label, amount, category_id: category, per_day: false, position });

/** Le righe di un mese. Si cercano dal mese: svuotandolo se ne va anche il piano, e poi ne nasce un altro. */
async function labels(a: TestAccount, month: string) {
	const [plan] = await a.rest<{ id: string }[]>("GET", `budget_plans?month=eq.${month}-01&select=id`);
	if (!plan) return [];
	const rows = await a.rest<{ label: string }[]>("GET", `budget_plan_rows?plan_id=eq.${plan.id}&select=label&order=position`);
	return rows.map((r) => r.label);
}

const ask = (page: Page) => page.getByRole("button", { name: "Svuota il piano", exact: true });
const question = (page: Page, month: string) =>
	page.getByRole("group", { name: `Togliere tutte le righe di ${month}? I tuoi budget e i movimenti non cambiano.` });
const confirm = (page: Page, month: string) => question(page, month).getByRole("button", { name: "Svuota il piano" });
/** Sopra la barra in basso, che sul telefono copre il fondo della pagina. */
const aboveNav = async (page: Page, target: Locator) => {
	const nav = (await page.getByRole("navigation").filter({ visible: true }).first().boundingBox())!;
	await expect.poll(async () => { const box = await target.boundingBox(); return box !== null && box.y >= 0 && box.y + box.height <= nav.y; }).toBe(true);
};
const startButton = (page: Page) => page.getByRole("button", { name: "Inizia da zero" });

test("un tocco e una conferma svuotano questo mese, e solo questo; poi si ricomincia come da nuovo", async ({ page, account }) => {
	const seed = await seedBasic(account);
	await seedPlan(account, seed, "2097-03");
	await seedPlan(account, seed, "2097-04");
	const { trip } = await seedTrip(account, seed.accounts.principale, seed.cat("Ristoranti"));
	await account.rest("POST", "rpc/save_trip_plan_row", { p_trip_id: trip, p_id: randomUUID(), p_side: "soldi", p_amount: 900, p_per_day: false, p_category_id: null, p_label: "Budget" });
	await account.rest("POST", "rpc/set_budget", { p_category_id: seed.cat("Alimentari"), p_period: "mensile", p_amount: 300, p_today: "2026-01-10" });
	const others = () =>
		Promise.all([
			labels(account, "2097-03"),
			account.rest("GET", `budget_plan_rows?trip_id=eq.${trip}&select=label,amount`),
			account.rest("GET", "budgets?select=category_id,amount,period&order=id"),
			account.rest("GET", "transactions?select=id,amount&order=id"),
		]);
	const before = await others();
	expect(before.map((rows) => (rows as unknown[]).length > 0), "c'è qualcosa da non toccare").toEqual([true, true, true, true]);
	await login(page, account);
	await open(page, APRIL);
	// Alimentari è già nel piano: «Compila» non ha niente da aggiungere, e lo dice.
	await page.getByRole("button", { name: /Compila da ricorrenti e budget/ }).click();
	const nothing = page.getByRole("paragraph").filter({ hasText: "Non manca niente" });
	await expect(nothing).toBeVisible();

	await ask(page).click();
	await question(page, "aprile").getByRole("button", { name: "Annulla" }).click();
	await expect(question(page, "aprile")).toHaveCount(0);
	expect(await labels(account, "2097-04")).toEqual(["Paga", "Alimentari", "Regalo"]);

	await ask(page).click();
	await confirm(page, "aprile").click();
	await expect(page.getByRole("heading", { name: "Aprile non ha ancora un piano" })).toBeVisible();
	await expect(startButton(page)).toBeFocused();
	await expect(page.getByRole("status").filter({ hasText: "Piano svuotato." })).toHaveCount(1);
	await expect(nothing, "in un mese vuoto sarebbe falso").toHaveCount(0);
	expect(await labels(account, "2097-04")).toEqual([]);
	expect(await others()).toEqual(before);

	await open(page, APRIL);
	await expect(startButton(page)).toBeVisible();
	await page.getByRole("button", { name: /Compila da ricorrenti e budget/ }).click();
	await expect(page.getByRole("button", { name: /Alimentari/ })).toBeVisible();
	await expect.poll(() => labels(account, "2097-04")).toEqual(["Alimentari"]);

	await ask(page).click();
	await confirm(page, "aprile").click();
	await page.getByRole("button", { name: /Copia il piano di marzo/ }).click();
	await expect(page.getByRole("button", { name: /Regalo/ })).toBeVisible();
	await expect.poll(() => labels(account, "2097-04")).toEqual(["Paga", "Alimentari", "Regalo"]);
});

test("se il server rifiuta il piano torna com'era, e lo si legge", async ({ page, account }) => {
	const seed = await seedBasic(account);
	await seedPlan(account, seed, "2097-03");
	await login(page, account);
	await open(page, MARCH);
	await page.route("**/*", (route) => {
		const request = route.request();
		if (request.method() !== "POST" || !request.headers()["next-action"]) return route.fallback();
		return route.fulfill({ status: 500, contentType: "text/plain", body: "persa" });
	});
	// Dal fondo della pagina: la domanda, più alta della riga, nascerebbe sotto la barra.
	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await ask(page).click();
	await aboveNav(page, confirm(page, "marzo"));
	await confirm(page, "marzo").click();

	const refused = page.getByRole("alert").filter({ hasText: "Non svuotato: il piano è tornato com'era. Riprova." });
	await expect(refused).toBeVisible();
	await aboveNav(page, refused);
	await expect(ask(page)).toBeFocused();
	for (const name of [/Paga/, /Alimentari/, /Regalo/]) await expect(page.getByRole("button", { name })).toBeVisible();
	expect(await labels(account, "2097-03")).toHaveLength(3);

	// Si passa ad altro: la frase parlava di prima.
	await page.getByRole("button", { name: /Regalo/ }).click();
	await expect(page.getByRole("dialog")).toBeVisible();
	await expect(refused).toHaveCount(0);
});

/** Il server svuota e la risposta si perde; `meanwhile` succede prima che Next ripeta la richiesta. */
async function loseReply(page: Page, meanwhile: () => Promise<unknown>) {
	let sent = 0;
	await page.route("**/*", async (route) => {
		const request = route.request();
		if (request.method() !== "POST" || !request.headers()["next-action"] || sent++ > 0) return route.fallback();
		await route.fetch();
		await meanwhile();
		await route.abort("connectionreset");
	});
	return () => sent;
}

test("la risposta persa, e il piano rifatto altrove a mano prima che Next la ripeta: resta", async ({ page, account }) => {
	const seed = await seedBasic(account);
	await seedPlan(account, seed, "2097-03");
	await login(page, account);
	await open(page, MARCH);
	const sent = await loseReply(page, async () => {
		const [plan] = await account.rest<{ id: string }[]>("POST", "budget_plans", { user_id: account.id, month: "2097-03-01" });
		await addRow(account, plan.id, "voci", "spesa", "Dal computer", 70, null, 0);
	});
	await ask(page).click();
	await confirm(page, "marzo").click();

	await expect(page.getByRole("button", { name: /Dal computer/ })).toBeVisible({ timeout: 30_000 });
	expect(sent(), "Next l'ha mandata due volte").toBe(2);
	expect(await labels(account, "2097-03")).toEqual(["Dal computer"]);
});

test("la risposta persa, e il mese prima copiato di nuovo altrove: la copia resta", async ({ page, account, context }) => {
	const seed = await seedBasic(account);
	await seedPlan(account, seed, "2097-03");
	await login(page, account);
	const copyMarch = async (where: Page) => {
		await open(where, APRIL);
		await where.getByRole("button", { name: /Copia il piano di marzo/ }).click();
		await expect(where.getByRole("button", { name: /Regalo/ })).toBeVisible();
	};
	await copyMarch(page);
	const other = await context.newPage();
	const sent = await loseReply(page, () => copyMarch(other));
	await ask(page).click();
	await confirm(page, "aprile").click();

	await expect(page.getByRole("button", { name: /Regalo/ })).toBeVisible({ timeout: 30_000 });
	expect(sent(), "Next l'ha mandata due volte").toBe(2);
	expect(await labels(account, "2097-04")).toEqual(["Paga", "Alimentari", "Regalo"]);
});

test("@desktop da tastiera: la domanda prende il fuoco, e «Annulla» lo ridà al comando", async ({ page, account }) => {
	const seed = await seedBasic(account);
	await seedPlan(account, seed, "2097-03");
	await login(page, account);
	await open(page, MARCH);
	await ask(page).focus();
	await page.keyboard.press("Enter");
	await expect(question(page, "marzo").getByRole("button", { name: "Annulla" })).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(ask(page)).toBeFocused();
	expect(await labels(account, "2097-03")).toHaveLength(3);

	await page.keyboard.press("Enter");
	await page.keyboard.press("Tab");
	await expect(confirm(page, "marzo")).toBeFocused();
	// Appena comparso il rosso non prende tocchi, nemmeno dalla tastiera.
	await page.waitForTimeout(600);
	await page.keyboard.press("Enter");
	await expect(startButton(page)).toBeFocused();
	await expect.poll(() => labels(account, "2097-03")).toEqual([]);
});

test("@desktop una cella aperta, una riga senza nome e una non salvata: non ne torna nessuna", async ({ page, account }) => {
	const seed = await seedBasic(account);
	await seedPlan(account, seed, "2097-03");
	await login(page, account);
	await open(page, MARCH);
	const nameField = page.getByRole("textbox", { name: "Nome della voce" });
	const addItem = async (option: string) => {
		await page.getByRole("button", { name: "Aggiungi una voce", exact: true }).click();
		await page.getByRole("option", { name: option }).click();
	};

	// Due salvataggi che non riescono: una riga libera, che resta, e una categoria, che sparisce col motivo sotto.
	await page.route("**/*", (route) => {
		const request = route.request();
		if (request.method() !== "POST" || !request.headers()["next-action"]) return route.fallback();
		return route.fulfill({ status: 500, contentType: "text/plain", body: "persa" });
	});
	const failures = page.getByRole("alert").filter({ hasText: "Si è verificato un errore" });
	await addItem("Scrivi un nome");
	await nameField.last().fill("Palestra");
	await nameField.last().press("Enter");
	await expect(failures).toHaveCount(1);
	await addItem("Ristoranti");
	await expect(failures).toHaveCount(2);
	await page.unroute("**/*");

	// Una riga senza nome, lasciata toccando «Svuota»; e un importo scritto e non ancora salvato, fra le
	// entrate: fra le voci toglierebbe da solo l'errore di prima.
	await addItem("Scrivi un nome");
	await expect(nameField.last()).toBeFocused();
	await ask(page).click();
	await question(page, "marzo").getByRole("button", { name: "Annulla" }).click();
	await page.getByRole("textbox", { name: "Paga, importo previsto" }).fill("2100");
	await ask(page).click();
	await confirm(page, "marzo").click();

	await expect(startButton(page)).toBeFocused();
	await expect.poll(() => labels(account, "2097-03")).toEqual([]);
	await expect(page.getByRole("status").filter({ hasText: "Piano svuotato." })).toHaveCount(1);
	await expect(startButton(page)).toBeVisible();

	// E ricominciando non c'è traccia degli errori di prima. Dentro `main`: fuori c'è l'annunciatore di Next.
	await startButton(page).click();
	const sheet = page.getByRole("dialog");
	await sheet.getByRole("button", { name: "Scrivi un nome" }).click();
	await sheet.getByLabel("Nome", { exact: true }).fill("Paga nuova");
	await sheet.getByLabel("Importo previsto").fill("10");
	await sheet.getByRole("button", { name: "Aggiungi al piano" }).click();
	await expect(sheet).toHaveCount(0);
	await expect(page.getByRole("textbox", { name: "Paga nuova, importo previsto" })).toBeVisible();
	await expect(page.locator("main").getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
	expect(await labels(account, "2097-03")).toEqual(["Paga nuova"]);
});
