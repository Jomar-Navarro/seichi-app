import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip, type Seeded } from "./support/seed";

/**
 * `/pianifica` (#373): «Svuota il piano». Ciò che resta si legge dal database, non dallo schermo.
 *
 * Controprove (che cosa togliere per vederli rossi):
 *   v1 · solo questo mese: in `clearPlan` togliere il filtro su `plan_id` NON basta, gli id sono di
 *        qui: togliere anche `.in()`, e se ne vanno marzo e il budget del viaggio;
 *   v2 · «Non manca niente»: in `clear()` non chiamare `filling.forget()`;
 *   v3 · rifiutato: in `clear()` non chiamare `failed()` nel `catch`: nessuna frase, e il fuoco si perde;
 *   v4 · ciò che non è salvato: in `clear()` non toccare le righe libere (`hideDrafts`, `setDrafts`): la
 *        tabella non si svuota; senza `setAddErrors({})` l'errore di prima ricompare;
 *        E in `PlanClear` togliere `scrollIntoView`: i bottoni stanno sotto la barra (il primo scenario);
 *   v5 · rifatto altrove: in `clearPlan` togliere `.in()`: la ripetizione di Next porta via la riga nuova.
 */

test.use({ hasTouch: true });

const MARCH = "/pianifica?mese=2027-03";
const APRIL = "/pianifica?mese=2027-04";

/** Il piano di un mese, scritto sotto RLS: «Paga» di 2000, «Alimentari» di 500, «Regalo» libera di 40. */
async function seedPlan(a: TestAccount, seed: Seeded, month: string) {
	const [plan] = await a.rest<{ id: string }[]>("POST", "budget_plans", { user_id: a.id, month: `${month}-01` });
	await addRow(a, plan.id, "soldi", "entrata", "Paga", 2000, null, 0);
	await addRow(a, plan.id, "voci", "spesa", "Alimentari", 500, seed.cat("Alimentari"), 1);
	await addRow(a, plan.id, "voci", "spesa", "Regalo", 40, null, 2);
	return plan.id;
}

const addRow = (a: TestAccount, plan: string, side: string, type: string, label: string, amount: number, category: string | null, position: number) =>
	a.rest("POST", "budget_plan_rows", { user_id: a.id, plan_id: plan, side, type, label, amount, category_id: category, per_day: false, position });

const labels = async (a: TestAccount, plan: string) =>
	(await a.rest<{ label: string }[]>("GET", `budget_plan_rows?plan_id=eq.${plan}&select=label&order=position`)).map((r) => r.label);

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
	const march = await seedPlan(account, seed, "2027-03");
	const april = await seedPlan(account, seed, "2027-04");
	const { trip } = await seedTrip(account, seed.accounts.principale, seed.cat("Ristoranti"));
	await account.rest("POST", "rpc/save_trip_plan_row", { p_trip_id: trip, p_id: randomUUID(), p_side: "soldi", p_amount: 900, p_per_day: false, p_category_id: null, p_label: "Budget" });
	await account.rest("POST", "rpc/set_budget", { p_category_id: seed.cat("Alimentari"), p_period: "mensile", p_amount: 300, p_today: "2026-01-10" });
	const others = () =>
		Promise.all([
			labels(account, march),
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

	await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
	await ask(page).click();
	await aboveNav(page, confirm(page, "aprile"));
	await question(page, "aprile").getByRole("button", { name: "Annulla" }).click();
	await expect(question(page, "aprile")).toHaveCount(0);
	expect(await labels(account, april)).toEqual(["Paga", "Alimentari", "Regalo"]);

	await ask(page).click();
	await confirm(page, "aprile").click();
	await expect(page.getByRole("heading", { name: "Aprile non ha ancora un piano" })).toBeVisible();
	await expect(startButton(page)).toBeFocused();
	await expect(page.getByRole("status").filter({ hasText: "Piano svuotato." })).toHaveCount(1);
	await expect(nothing, "in un mese vuoto sarebbe falso").toHaveCount(0);
	expect(await labels(account, april)).toEqual([]);
	expect(await others()).toEqual(before);

	await open(page, APRIL);
	await expect(startButton(page)).toBeVisible();
	await page.getByRole("button", { name: /Compila da ricorrenti e budget/ }).click();
	await expect(page.getByRole("button", { name: /Alimentari/ })).toBeVisible();
	await expect.poll(() => labels(account, april)).toEqual(["Alimentari"]);

	await ask(page).click();
	await confirm(page, "aprile").click();
	await page.getByRole("button", { name: /Copia il piano di marzo/ }).click();
	await expect(page.getByRole("button", { name: /Regalo/ })).toBeVisible();
	await expect.poll(() => labels(account, april)).toEqual(["Paga", "Alimentari", "Regalo"]);
});

test("se il server rifiuta il piano torna com'era, e lo si legge", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const march = await seedPlan(account, seed, "2027-03");
	await login(page, account);
	await open(page, MARCH);
	await page.route("**/*", (route) => {
		const request = route.request();
		if (request.method() !== "POST" || !request.headers()["next-action"]) return route.fallback();
		return route.fulfill({ status: 500, contentType: "text/plain", body: "persa" });
	});
	await ask(page).click();
	await confirm(page, "marzo").click();

	const refused = page.getByRole("alert").filter({ hasText: "Non svuotato: il piano è tornato com'era. Riprova." });
	await expect(refused).toBeVisible();
	await aboveNav(page, refused);
	await expect(ask(page)).toBeFocused();
	for (const name of [/Paga/, /Alimentari/, /Regalo/]) await expect(page.getByRole("button", { name })).toBeVisible();
	expect(await labels(account, march)).toHaveLength(3);
});

test("la risposta persa, e il piano rifatto altrove prima che Next la ripeta: le righe nuove restano", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const march = await seedPlan(account, seed, "2027-03");
	await login(page, account);
	await open(page, MARCH);
	let sent = 0;
	await page.route("**/*", async (route) => {
		const request = route.request();
		if (request.method() !== "POST" || !request.headers()["next-action"] || sent++ > 0) return route.fallback();
		await route.fetch();
		await addRow(account, march, "voci", "spesa", "Dal computer", 70, null, 0);
		await route.abort("connectionreset");
	});
	await ask(page).click();
	await confirm(page, "marzo").click();

	await expect(page.getByRole("button", { name: /Dal computer/ })).toBeVisible({ timeout: 30_000 });
	expect(sent, "Next l'ha mandata due volte").toBe(2);
	expect(await labels(account, march)).toEqual(["Dal computer"]);
});

test("@desktop da tastiera: la domanda prende il fuoco, e «Annulla» lo ridà al comando", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const march = await seedPlan(account, seed, "2027-03");
	await login(page, account);
	await open(page, MARCH);
	await ask(page).focus();
	await page.keyboard.press("Enter");
	await expect(question(page, "marzo").getByRole("button", { name: "Annulla" })).toBeFocused();
	await page.keyboard.press("Enter");
	await expect(ask(page)).toBeFocused();
	expect(await labels(account, march)).toHaveLength(3);

	await page.keyboard.press("Enter");
	await page.keyboard.press("Tab");
	await expect(confirm(page, "marzo")).toBeFocused();
	// Appena comparso il rosso non prende tocchi, nemmeno dalla tastiera.
	await page.waitForTimeout(600);
	await page.keyboard.press("Enter");
	await expect(startButton(page)).toBeFocused();
	await expect.poll(() => labels(account, march)).toEqual([]);
});

test("@desktop una cella aperta, una riga senza nome e una non salvata: non ne torna nessuna", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const march = await seedPlan(account, seed, "2027-03");
	await login(page, account);
	await open(page, MARCH);
	const nameField = page.getByRole("textbox", { name: "Nome della voce" });
	const addItem = async (option: string) => {
		await page.getByRole("button", { name: "Aggiungi una voce", exact: true }).click();
		await page.getByRole("option", { name: option }).click();
	};

	// Due salvataggi che non riescono: una categoria, che sparisce col motivo sotto, e una riga libera, che resta.
	await page.route("**/*", (route) => {
		const request = route.request();
		if (request.method() !== "POST" || !request.headers()["next-action"]) return route.fallback();
		return route.fulfill({ status: 500, contentType: "text/plain", body: "persa" });
	});
	await addItem("Ristoranti");
	await expect(page.getByRole("alert").filter({ hasText: "Si è verificato un errore" })).toHaveCount(1);
	await addItem("Scrivi un nome");
	await nameField.last().fill("Palestra");
	await nameField.last().press("Enter");
	await expect(page.getByRole("alert").filter({ hasText: "Si è verificato un errore" })).toHaveCount(1);
	await page.unroute("**/*");

	// Una riga senza nome, lasciata toccando «Svuota»; e un importo scritto e non ancora salvato.
	await addItem("Scrivi un nome");
	await expect(nameField.last()).toBeFocused();
	await ask(page).click();
	await question(page, "marzo").getByRole("button", { name: "Annulla" }).click();
	await page.getByRole("textbox", { name: "Alimentari, importo previsto" }).fill("750");
	await ask(page).click();
	await confirm(page, "marzo").click();

	await expect(startButton(page)).toBeFocused();
	await expect.poll(() => labels(account, march)).toEqual([]);
	await expect(page.getByRole("status").filter({ hasText: "Piano svuotato." })).toHaveCount(1);
	await expect(startButton(page)).toBeVisible();

	// E ricominciando non c'è traccia degli errori di prima.
	await startButton(page).click();
	const sheet = page.getByRole("dialog");
	await sheet.getByRole("button", { name: "Scrivi un nome" }).click();
	await sheet.getByLabel("Nome", { exact: true }).fill("Paga nuova");
	await sheet.getByLabel("Importo previsto").fill("10");
	await sheet.getByRole("button", { name: "Aggiungi al piano" }).click();
	await expect(sheet).toHaveCount(0);
	await expect(page.getByRole("textbox", { name: "Paga nuova, importo previsto" })).toBeVisible();
	await expect(page.getByRole("alert").filter({ hasText: /\S/ })).toHaveCount(0);
	expect(await labels(account, march)).toEqual(["Paga nuova"]);
});
