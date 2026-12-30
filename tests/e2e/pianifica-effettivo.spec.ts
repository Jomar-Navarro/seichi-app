import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic, seedTrip, type SeedCategory, type Seeded } from "./support/seed";

/**
 * `/pianifica` (#146), l'effettivo accanto al previsto. I mesi si contano da oggi.
 *
 * Controprove (che cosa togliere per vederli rossi):
 *   e1 · come Analisi: in `loadMonthPlan` spostare di un'ora il confine del mese, filtrare un conto,
 *        o in `planActuals` sommare i disinvestimenti invece di toglierli;
 *   e2 · fuori dal piano: in `sideActual` sommare solo le righe del piano: il totale è più basso;
 *   e3 · il viaggio: in `planActuals` ignorare `trip_expense_id`;
 *   e4 · mese finito: in `usePlanTime` rendere sempre `now`: «restano» e niente «Ti sono rimasti»;
 *   e5 · mese futuro: in `usePlanTime` rendere `now` per un mese futuro: la colonna compare;
 *   e7 · il tipo di oggi: in `loadMonthPlan` usare solo `line.type`: «Ristoranti» fa zero;
 *   e6 · il giorno del browser: in `usePlanTime` usare solo `serverMonth`.
 */

// Come il server: a Roma, l'ultima notte del mese, il browser sarebbe già in quello dopo.
test.use({ timezoneId: "UTC" });

const pad = (n: number) => String(n).padStart(2, "0");

/** Il mese a `delta` mesi da oggi, `YYYY-MM`. In UTC, come il server. */
function monthFromNow(delta: number) {
	const now = new Date();
	const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + delta, 1));
	return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}`;
}

function lastDay(month: string) {
	const [year, m] = month.split("-").map(Number);
	return new Date(Date.UTC(year, m, 0)).getUTCDate();
}

const planOf = (month: string) => `/pianifica?mese=${month}`;

const SIDE: Partial<Record<SeedCategory, "entrata" | "abbonamento" | "risparmio" | "investimento">> = {
	Stipendio: "entrata",
	Spotify: "abbonamento",
	Vacanza: "risparmio",
	ETF: "investimento",
};

async function seedPlan(account: TestAccount, seed: Seeded, month: string, rows: [SeedCategory | null, number][]) {
	const [plan] = await account.rest<{ id: string }[]>("POST", "budget_plans", { user_id: account.id, month: `${month}-01` });
	await account.rest(
		"POST",
		"budget_plan_rows",
		rows.map(([name, amount], position) => ({
			user_id: account.id,
			plan_id: plan.id,
			side: name === "Stipendio" ? "soldi" : "voci",
			type: (name && SIDE[name]) ?? "spesa",
			category_id: name && seed.cat(name),
			label: name ?? "Regalo",
			amount,
			per_day: false,
			position,
		})),
	);
}

/** Gli spazi che non si spezzano e i punti delle migliaia non cambiano la cifra. */
const plain = (text: string) => text.replace(/\s+/g, " ").replace(/(\d)\.(\d{3})/g, "$1$2").trim();

const group = (page: Page, name: "Entrate" | "Come le dividi") => page.getByRole("table", { name });
const cells = async (page: Page, table: "Entrate" | "Come le dividi", row: string) =>
	plain(await group(page, table).getByRole("row").filter({ has: page.getByRole("rowheader", { name: row }) }).locator("td").nth(1).innerText());

test("@desktop il mese in corso: le stesse cifre di Analisi, su tutti i conti", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const month = monthFromNow(0);
	const { principale, revolut } = seed.accounts;
	const first = `${month}-01T00:00:00`;
	const before = `${monthFromNow(-1)}-${pad(lastDay(monthFromNow(-1)))}T23:59:59`;
	await insertMovements(account, [
		{ type: "entrata", amount: 1850, account_id: principale, category_id: seed.cat("Stipendio") },
		{ type: "spesa", amount: 100.1, account_id: principale, category_id: seed.cat("Alimentari") },
		{ type: "spesa", amount: 20.2, account_id: revolut, category_id: seed.cat("Alimentari") },
		// Al primo istante del mese c'è, un secondo prima no.
		{ type: "spesa", amount: 7, account_id: principale, category_id: seed.cat("Ristoranti"), date: first },
		{ type: "spesa", amount: 1000, account_id: principale, category_id: seed.cat("Ristoranti"), date: before },
		{ type: "investimento", amount: 200, account_id: principale, category_id: seed.cat("ETF") },
		{ type: "disinvestimento", amount: 50, account_id: principale, category_id: seed.cat("ETF") },
		{ type: "risparmio", amount: 80, account_id: principale, category_id: seed.cat("Vacanza") },
		{ type: "spesa", amount: 3, account_id: principale },
		{ type: "trasferimento", amount: 500, account_id: principale, to_account_id: revolut },
	]);
	// Una cena in viaggio: la mia parte, € 20,00, è una spesa come le altre.
	await seedTrip(account, principale, seed.cat("Alimentari"));
	await seedPlan(account, seed, month, [["Stipendio", 2000], ["Alimentari", 280], ["Spotify", 12], ["ETF", 150], ["Vacanza", 60], [null, 40]]);
	await login(page, account);
	await open(page, planOf(month));

	await expect(page.getByRole("columnheader", { name: "Effettivo finora" })).toHaveCount(2);
	await expect(page.getByText("Con il previsto vedi ciò che hai registrato finora, su tutti i conti.")).toBeVisible();
	expect(await cells(page, "Entrate", "Stipendio")).toBe("€ 1850,00 mancano € 150,00");
	expect(await cells(page, "Come le dividi", "Alimentari")).toBe("€ 140,30 restano € 139,70 di cui viaggio € 20,00");
	expect(await cells(page, "Come le dividi", "Spotify")).toBe("€ 0,00");
	expect(await cells(page, "Come le dividi", "ETF")).toBe("€ 150,00");
	expect(await cells(page, "Come le dividi", "Vacanza")).toBe("€ 80,00 € 20,00 in più");
	const free = group(page, "Come le dividi").getByRole("row").filter({ has: page.getByRole("textbox", { name: "Nome della voce" }) });
	expect(plain(await free.locator("td").nth(1).innerText())).toBe("— senza categoria");
	const outside = group(page, "Come le dividi").getByRole("row", { name: /Fuori dal piano/ });
	expect(plain(await outside.innerText())).toContain("Ristoranti e Senza categoria € 10,00");
	// 140,30 + 150 + 80 + 10: il trasferimento non c'è.
	expect(await cells(page, "Come le dividi", "In tutto")).toBe("€ 380,30");
	await expect(page.getByText(/Ti sono rimasti/)).toHaveCount(0);

	await open(page, "/analisi?periodo=mese&conto=");
	const spending = page.getByRole("region", { name: "Spese per categoria" });
	await expect(spending).toBeVisible();
	const text = plain(await spending.innerText());
	expect(text).toContain("Alimentari € 140,30");
	expect(text).toContain("Ristoranti € 7,00");
	expect(text).toContain("Senza categoria € 3,00");
});

test("un mese finito dice com'è andata; uno futuro ha solo il previsto", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const past = monthFromNow(-1);
	const next = monthFromNow(1);
	const date = `${past}-10T12:00:00`;
	const { principale } = seed.accounts;
	await insertMovements(account, [
		{ type: "entrata", amount: 1900, account_id: principale, category_id: seed.cat("Stipendio"), date },
		{ type: "spesa", amount: 312.75, account_id: principale, category_id: seed.cat("Alimentari"), date },
		{ type: "spesa", amount: 41.2, account_id: principale, category_id: seed.cat("Ristoranti"), date },
		{ type: "spesa", amount: 99, account_id: principale, category_id: seed.cat("Alimentari"), date: `${next}-10T12:00:00` },
	]);
	await seedPlan(account, seed, past, [["Stipendio", 2000], ["Alimentari", 280], ["Ristoranti", 60]]);
	// «Ristoranti» era un abbonamento quando è entrata nel piano, e ora è una spesa.
	await account.rest("PATCH", "budget_plan_rows?label=eq.Ristoranti", { type: "abbonamento" });
	await seedPlan(account, seed, next, [["Stipendio", 2000], ["Alimentari", 280]]);
	await login(page, account);
	await open(page, planOf(past));

	const row = async (name: RegExp) => plain(await page.getByRole("button", { name }).innerText());
	await expect(page.getByRole("button", { name: /^Alimentari/ })).toBeVisible();
	expect(await row(/^Stipendio/)).toBe("Stipendio € 1900,00 Previsto € 2000,00 € 100,00 in meno");
	expect(await row(/^Alimentari/)).toBe("Alimentari € 312,75 Previsto € 280,00 € 32,75 in più");
	expect(await row(/^Ristoranti/)).toBe("Ristoranti € 41,20 Previsto € 60,00 € 18,80 in meno");
	// In colore solo ciò che è andato peggio del previsto.
	await expect(page.getByRole("button", { name: /^Alimentari/ }).locator(".text-aka-ink")).toHaveText(/in più/);
	await expect(page.getByRole("button", { name: /^Ristoranti/ }).locator(".text-aka-ink")).toHaveCount(0);
	// 1900 − 312,75 − 41,20.
	await expect(page.getByText(/Ti sono rimasti €\s1\.?546,05\./)).toBeVisible();

	await page.getByRole("button", { name: /^Alimentari/ }).click();
	await expect(page.getByRole("dialog").getByText(/^Effettivo €\s312,75$/)).toBeVisible();
	await page.keyboard.press("Escape");

	await open(page, planOf(next));
	await expect(page.getByRole("button", { name: /^Alimentari/ })).toBeVisible();
	expect(await row(/^Alimentari/)).toBe("Alimentari € 280,00 Spesa 14%");
	await expect(page.getByText(/ciò che hai registrato/)).toHaveCount(0);
});

test("@desktop se il mese è finito lo dice il giorno del browser", async ({ page, account }) => {
	const seed = await seedBasic(account);
	const month = monthFromNow(0);
	await seedPlan(account, seed, month, [["Stipendio", 2000], ["Alimentari", 280]]);
	await login(page, account);
	await page.clock.setFixedTime(new Date(`${monthFromNow(1)}-02T12:00:00Z`));
	await open(page, planOf(month));

	await expect(page.getByRole("columnheader", { name: "Effettivo", exact: true })).toHaveCount(2);
	expect(await cells(page, "Come le dividi", "Alimentari")).toBe("€ 0,00 € 280,00 in meno");
});
