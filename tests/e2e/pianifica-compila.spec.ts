import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, type Seeded } from "./support/seed";

/**
 * `/pianifica` (#146): «Compila da ricorrenti e budget», «Limite attuale», «Usa come budget».
 * I mesi si contano da oggi: che cosa si può fare dipende dal mese corrente.
 *
 * Controprove (che cosa togliere per vederli rossi):
 *   f1 · le occorrenze: in `fillPlan` usare `amount` senza `occurrencesInMonth`: la riga
 *        settimanale vale 20;
 *   f2 · non raddoppia: in `fillPlan` passare a `planFromSources` un `present` vuoto E mettere id
 *        casuali al posto di `copyId`;
 *   f3 · non tocca: in `planFromSources` ignorare `present`, togliere `ignoreDuplicates` e il filtro
 *        sugli id: la riga a mano cambia o si affianca a un'altra;
 *   f4 · copiato: in `fillPlan` passare un `presentFree` vuoto: «Palestra» c'è due volte;
 *   l1 · limite: in `otherLimit` rendere sempre `null`; per la sparizione, non confrontare l'importo;
 *   u1 · mese in corso: in `applyPlanBudgets` non chiamare `set_budget`;
 *   u2 · mese futuro: passare `clock.today` come `p_today` anche per un mese futuro;
 *   u3 · mese passato: in `PlanPageClient` non confrontare il mese con quello di oggi.
 */

test.use({ hasTouch: true });

const pad = (n: number) => String(n).padStart(2, "0");

/** Il mese a `delta` mesi da oggi, `YYYY-MM`. */
function monthFromNow(delta: number) {
	const now = new Date();
	const d = new Date(now.getFullYear(), now.getMonth() + delta, 1);
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function daysOf(month: string) {
	const [year, m] = month.split("-").map(Number);
	return new Date(year, m, 0).getDate();
}

function today() {
	return `${monthFromNow(0)}-${pad(new Date().getDate())}`;
}

const planOf = (month: string) => `/pianifica?mese=${month}`;

async function setBudget(account: TestAccount, categoryId: string, amount: number) {
	await account.rest("POST", "rpc/set_budget", {
		p_category_id: categoryId,
		p_period: "mensile",
		p_amount: amount,
		p_today: today(),
	});
}

/** Il limite in vigore per la categoria alla data detta. */
async function budgetAt(account: TestAccount, categoryId: string, date: string) {
	const rows = await account.rest<{ category_id: string | null; amount: number | null }[]>("POST", "rpc/budgets_at", { ref_date: date });
	const row = rows.find((r) => r.category_id === categoryId);
	return row?.amount == null ? null : Number(row.amount);
}

async function addRule(account: TestAccount, seed: Seeded, month: string, category: "Spotify" | "Alimentari", amount: number) {
	const weekly = category === "Alimentari";
	await account.rest("POST", "recurring_rules", {
		user_id: account.id,
		account_id: seed.accounts.principale,
		category_id: seed.cat(category),
		type: weekly ? "spesa" : "abbonamento",
		amount,
		frequency: weekly ? "settimanale" : "mensile",
		start_date: `${month}-01`,
		next_run: `${month}-01`,
		active: true,
	});
}

async function planRows(account: TestAccount, seed: Seeded) {
	const rows = await account.rest<{ category_id: string | null; amount: number }[]>(
		"GET",
		"budget_plan_rows?select=category_id,amount",
	);
	const names = ["Alimentari", "Ristoranti", "Spotify"] as const;
	return rows
		.map((r) => `${names.find((n) => seed.cat(n) === r.category_id) ?? "altro"} ${Number(r.amount).toFixed(2)}`)
		.sort();
}

/** Un mese vuoto, un'entrata «Paga», poi la voce «Alimentari» con l'importo detto. */
async function buildPlan(page: Page, amount: string) {
	await page.getByRole("button", { name: "Inizia da zero" }).click();
	const sheet = page.getByRole("dialog");
	await sheet.getByRole("button", { name: "Scrivi un nome" }).click();
	await sheet.getByLabel("Nome", { exact: true }).fill("Paga");
	await sheet.getByLabel("Importo previsto").fill("2000");
	await sheet.getByRole("button", { name: "Aggiungi al piano" }).click();
	await expect(sheet).toHaveCount(0);

	await page.getByRole("button", { name: "Aggiungi una voce", exact: true }).click();
	await sheet.getByRole("button", { name: "Alimentari" }).click();
	await sheet.getByLabel("Importo previsto").fill(amount);
	await sheet.getByRole("button", { name: "Aggiungi al piano" }).click();
	await expect(sheet).toHaveCount(0);
}

const fillButton = (page: Page) => page.getByRole("button", { name: /Compila da ricorrenti e budget/ });
const budgetButton = (page: Page) => page.getByRole("button", { name: "Usa come budget", exact: true });

test("compilare un mese vuoto, poi di nuovo: non raddoppia", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const month = monthFromNow(1);
	await addRule(account, seed, month, "Spotify", 9.99);
	await addRule(account, seed, month, "Alimentari", 20);
	await setBudget(account, seed.cat("Ristoranti"), 150);
	await login(page, account);
	await open(page, planOf(month));

	// Le settimane che cominciano nel mese, dal primo.
	const weeks = Math.floor((daysOf(month) - 1) / 7) + 1;
	const expected = [`Alimentari ${(20 * weeks).toFixed(2)}`, "Ristoranti 150.00", "Spotify 9.99"];

	await fillButton(page).click();
	await expect(page.getByRole("button", { name: /Ristoranti/ })).toBeVisible();
	expect(await planRows(account, seed)).toEqual(expected);

	await fillButton(page).click();
	await expect(page.getByRole("paragraph").filter({ hasText: "Non manca niente" })).toBeVisible();
	expect(await planRows(account, seed)).toEqual(expected);
});

test("copiato il piano di prima, una ricorrente senza categoria non raddoppia", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const [month, after] = [monthFromNow(1), monthFromNow(2)];
	await account.rest("POST", "recurring_rules", {
		user_id: account.id,
		account_id: seed.accounts.principale,
		category_id: null,
		type: "abbonamento",
		amount: 35,
		notes: "Palestra",
		frequency: "mensile",
		start_date: `${month}-01`,
		next_run: `${month}-01`,
		active: true,
	});
	await login(page, account);
	await open(page, planOf(month));
	await fillButton(page).click();
	await expect(page.getByRole("button", { name: /Palestra/ })).toBeVisible();

	await open(page, planOf(after));
	await page.getByRole("button", { name: /Copia il piano di/ }).click();
	await expect(page.getByRole("button", { name: /Palestra/ })).toBeVisible();
	await fillButton(page).click();
	await expect(page.getByRole("paragraph").filter({ hasText: "Non manca niente" })).toBeVisible();
	expect(await planRows(account, seed)).toEqual(["altro 35.00", "altro 35.00"]);
});

test("una riga scritta a mano non si tocca", async ({ page, account }) => {
	const seed = await seedBasic(account);
	await setBudget(account, seed.cat("Alimentari"), 300);
	await setBudget(account, seed.cat("Ristoranti"), 150);
	await login(page, account);
	await open(page, planOf(monthFromNow(1)));
	await buildPlan(page, "500");

	await fillButton(page).click();
	await expect(page.getByRole("button", { name: /Ristoranti/ })).toBeVisible();
	expect(await planRows(account, seed)).toEqual(["Alimentari 500.00", "Ristoranti 150.00", "altro 2000.00"]);
});

test("«Limite attuale» compare e sparisce", async ({ page, account }) => {
	const seed = await seedBasic(account);
	await setBudget(account, seed.cat("Alimentari"), 300);
	await login(page, account);
	await open(page, planOf(monthFromNow(1)));
	await buildPlan(page, "500");

	const row = page.getByRole("button", { name: /Alimentari/ });
	const sheet = page.getByRole("dialog");
	await row.click();
	await expect(sheet.getByText(/Limite attuale/)).toContainText("300,00");
	await sheet.getByLabel("Importo previsto").fill("300");
	await sheet.getByRole("button", { name: "Salva nel piano" }).click();
	await expect(sheet).toHaveCount(0);

	// Il pannello mostra la riga che si tocca: prima l'elenco dev'essere quello nuovo.
	await expect(row).toContainText("300,00");
	await row.click();
	await expect(sheet.getByLabel("Importo previsto")).toBeVisible();
	await expect(sheet.getByText(/Limite attuale/)).toHaveCount(0);
});

test("«Usa come budget» sul mese in corso cambia il budget", async ({ page, account }) => {
	const seed = await seedBasic(account);
	await setBudget(account, seed.cat("Alimentari"), 300);
	await login(page, account);
	await open(page, planOf(monthFromNow(0)));
	await buildPlan(page, "500");

	await budgetButton(page).click();
	const sheet = page.getByRole("dialog");
	await expect(sheet.getByText("Vale da subito.")).toBeVisible();
	await sheet.getByRole("button", { name: "Usa come budget", exact: true }).click();
	await expect(sheet).toHaveCount(0);
	expect(await budgetAt(account, seed.cat("Alimentari"), today())).toBe(500);
});

test("«Usa come budget» su un mese futuro lascia il mese in corso", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const month = monthFromNow(1);
	await setBudget(account, seed.cat("Alimentari"), 300);
	await login(page, account);
	await open(page, planOf(month));
	await buildPlan(page, "500");

	await budgetButton(page).click();
	const sheet = page.getByRole("dialog");
	await expect(sheet.getByText(/Vale dal 1°/)).toBeVisible();
	await sheet.getByRole("button", { name: "Usa come budget", exact: true }).click();
	await expect(sheet).toHaveCount(0);
	expect(await budgetAt(account, seed.cat("Alimentari"), today())).toBe(300);
	expect(await budgetAt(account, seed.cat("Alimentari"), `${month}-${pad(daysOf(month))}`)).toBe(500);
});

test("un mese passato non offre «Usa come budget»", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, planOf(monthFromNow(-1)));
	await buildPlan(page, "500");

	await expect(page.getByText("Ti resterebbero", { exact: true })).toBeVisible();
	await expect(budgetButton(page)).toHaveCount(0);
});
