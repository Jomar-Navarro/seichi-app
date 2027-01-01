import type { TestAccount } from "./support/accounts";
import { field } from "./support/app";
import { expect, login, money, open, test } from "./support/fixtures";
import { insertMovements, seedBasic, todayNoon, type Seeded } from "./support/seed";

/**
 * Investimenti sul modello approvato (30i, scheda `investimenti.md`): il
 * capitale versato, come è diviso e gli ultimi acquisti e vendite.
 *
 * Controprove:
 *   c1 · in `riepilogoInvestimenti()` dividere per il capitale e non per la somma
 *        dei positivi: il primo test cade su «la posizione negativa non entra
 *        nel denominatore»;
 *   c2 · far contare a `acquistiMese` anche le vendite: il secondo cade su «gli
 *        acquisti di questo mese sono quelli della home»;
 *   c3 · togliere `soloOrigine` dalla lettura della pagina: il terzo cade su
 *        «l'acquisto arrivato da un altro conto»; togliere il filtro sul conto da
 *        `getInvestments()`: cade su «il capitale di questo conto»;
 *   c4 · togliere `oneAccount` da `InvestmentsEmpty`: il quarto cade su «Nessun
 *        investimento su questo conto»;
 *   c5 · in `partiDi()` dare una parte anche a chi è solo: il quinto cade su «una
 *        posizione sola non ha una percentuale»;
 *   c6 · togliere `xl:flex` dal corpo della pagina: il sesto cade su «due colonne».
 */

async function positions(account: TestAccount, names: string[]) {
	const rows = await account.rest<{ id: string; name: string }[]>(
		"POST",
		"categories",
		names.map((name) => ({ user_id: account.id, name, icon: "TrendingUp", color: "ao", type: "investimento" })),
	);
	return (name: string) => rows.find((r) => r.name === name)!.id;
}

/** Le quattro posizioni della scheda, più «Azioni» venduta per più del versato. */
async function seedFive(account: TestAccount, s: Seeded) {
	const cat = await positions(account, ["BTP Italia", "ETF emergenti", "Bitcoin", "Azioni"]);
	const from = { account_id: s.accounts.principale, date: todayNoon(200) };
	await insertMovements(account, [
		{ ...from, type: "investimento", amount: 1800, category_id: s.cat("ETF"), investment_type: "etf" },
		{ ...from, type: "investimento", amount: 900, category_id: cat("BTP Italia"), investment_type: "obbligazioni" },
		// Registrata a mano e dall'import: la tipologia nota è una sola.
		{ ...from, type: "investimento", amount: 400, category_id: cat("ETF emergenti"), investment_type: "etf" },
		{ ...from, type: "investimento", amount: 200, category_id: cat("ETF emergenti") },
		{ ...from, type: "investimento", amount: 300, category_id: cat("Bitcoin"), investment_type: "crypto" },
		{ ...from, type: "investimento", amount: 480, category_id: cat("Azioni"), investment_type: "azioni" },
		{ ...from, type: "disinvestimento", amount: 600, category_id: cat("Azioni"), investment_type: "azioni", date: todayNoon(100) },
	]);
}

test("il capitale, le parti di ogni posizione e la stessa somma per tipologia", async ({ page, account }) => {
	const s = await seedBasic(account);
	await seedFive(account, s);
	await login(page, account);
	await open(page, "/investimenti?conto=");

	const glass = page.getByRole("region", { name: "Capitale versato" });
	await expect(glass).toContainText(/€.3480,00/);
	await expect(page.getByRole("link", { name: "Indietro" }), "dal telefono ci si arriva dalla home").toBeVisible();
	await expect(glass.getByText(/Acquisti di questo mese/), "nessun acquisto nel mese, nessuna riga").toHaveCount(0);

	// ⚠️ 1800 su 3600, i soli positivi: sul capitale (3480) sarebbe il 52%.
	const list = page.getByRole("region", { name: "Posizioni" });
	await expect(list, "la posizione negativa non entra nel denominatore").toContainText(
		/ETF€.1800,00.*50%ETF.*BTP Italia€.900,00.*25%Obbligazioni.*ETF emergenti€.600,00.*17%ETF.*Bitcoin€.300,00.*8%Crypto/,
	);
	// In fondo, con la sua frase e senza percentuale.
	await expect(list).toContainText(/Azioni.*120,00Hai venduto per più di quanto hai versato: la differenza è guadagno\.$/);

	// Il secondo acquisto di «ETF emergenti» è senza tipologia: sta in «Altro».
	const types = page.getByRole("region", { name: "Per tipologia" });
	await expect(types).toContainText(
		/ETF€.2200,00.*61%.*Obbligazioni€.900,00.*25%.*Crypto€.300,00.*8%.*Altro€.200,00.*6%.*Azioni.*120,00$/,
	);

	// D5: la spiegazione dice che non è un valore di mercato.
	await expect(page.getByText(/non il valore di mercato/)).toHaveCount(0);
	await glass.getByRole("button", { name: /Capitale versato/ }).click();
	await expect(page.getByText(/non il valore di mercato/)).toBeVisible();
});

test("gli acquisti di questo mese sono quelli della home, anche con una vendita", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "investimento", amount: 300, account_id: s.accounts.principale, category_id: s.cat("ETF") },
		{ type: "disinvestimento", amount: 120, account_id: s.accounts.principale, category_id: s.cat("ETF") },
	]);
	await login(page, account);

	await open(page, "/?conto=");
	const home = page.getByRole("link", { name: /Investimenti/ }).filter({ visible: true }).filter({ hasText: "€" });
	const atHome = money(await home.innerText());
	expect(atHome, "la home dice i soli acquisti").toBe(300);

	await home.click();
	await page.waitForURL("**/investimenti**");
	const glass = page.getByRole("region", { name: "Capitale versato" });
	const line = glass.getByText(/Acquisti di questo mese/);
	await expect(line).toBeVisible();
	expect(money(await line.innerText()), "gli acquisti di questo mese sono quelli della home").toBe(atHome);
	// Il capitale invece toglie la vendita: due numeri, due parole.
	await expect(glass).toContainText(/€.180,00/);
});

test("con un conto scelto, capitale ed elenco guardano le stesse righe", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		// Parte dal conto principale e arriva su Revolut: per Revolut non è un acquisto.
		{ type: "investimento", amount: 500, account_id: s.accounts.principale, to_account_id: s.accounts.revolut, category_id: s.cat("ETF"), notes: "Arrivato" },
		{ type: "investimento", amount: 70, account_id: s.accounts.revolut, category_id: s.cat("ETF"), notes: "Partito" },
	]);
	await login(page, account);
	await open(page, `/investimenti?conto=${s.accounts.revolut}`);

	// ⚠️ Col simbolo davanti: «70» da solo si trova anche in «570», il numero sbagliato.
	const glass = page.getByRole("region", { name: "Capitale versato" });
	await expect(glass, "il capitale di questo conto").toContainText(/€.70,00/);
	const recent = page.getByRole("region", { name: "Acquisti e vendite" });
	await expect(recent.getByText(/Partito/)).toBeVisible();
	await expect(recent.getByText(/Arrivato/), "l'acquisto arrivato da un altro conto").toHaveCount(0);

	// Dal chip a tutti i conti: le righe diventano due, e la somma con loro.
	await page.getByRole("button", { name: "Revolut" }).filter({ visible: true }).click();
	await page.getByRole("button", { name: /^Tutti i conti/ }).filter({ visible: true }).last().click();
	await expect(glass).toContainText(/€.570,00/);
	await expect(recent.getByRole("button")).toHaveCount(2);
});

test("un conto senza investimenti lo dice, e non dice «ancora»", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "investimento", amount: 70, account_id: s.accounts.principale, category_id: s.cat("ETF") },
	]);
	await login(page, account);
	await open(page, `/investimenti?conto=${s.accounts.revolut}`);
	await expect(page.getByText("Nessun investimento su questo conto")).toBeVisible();
	await expect(page.getByRole("region", { name: "Capitale versato" }), "niente vetro con € 0,00").toHaveCount(0);

	// Il comando è quello della pagina: apre il movimento, con il conto guardato.
	// Per testo: il + ha lo stesso nome, ma non lo scrive.
	await page.getByText("Nuovo movimento", { exact: true }).filter({ visible: true }).click();
	await page.getByRole("button", { name: /^Investimento/ }).first().click();
	await page.keyboard.type("25");
	await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();
	await expect(field(page, "Conto"), "il conto guardato, proposto").toHaveText("Revolut");
});

test("una posizione sola, e il tocco su un acquisto apre il movimento", async ({ page, account }) => {
	const s = await seedBasic(account);
	const row = { type: "investimento", amount: 300, account_id: s.accounts.principale, category_id: s.cat("ETF"), investment_type: "etf" };
	await insertMovements(account, [
		{ ...row, notes: "PAC mensile" },
		{ ...row, amount: 200, date: todayNoon(40) },
	]);
	await login(page, account);
	await open(page, "/investimenti?conto=");

	const list = page.getByRole("region", { name: "Posizioni" });
	await expect(list).toContainText("500,00");
	await expect(list, "una posizione sola non ha una percentuale").not.toContainText("%");
	await expect(page.getByRole("region", { name: "Per tipologia" })).toHaveCount(0);

	const recent = page.getByRole("region", { name: "Acquisti e vendite" });
	const rows = recent.getByRole("button");
	await expect(rows).toHaveCount(2);
	await expect(rows.nth(0)).toContainText("PAC mensile");
	await expect(rows.nth(1), "senza nota dice il conto").toContainText("Conto principale");

	await rows.nth(0).click();
	const dialog = page.getByRole("dialog", { name: "Modifica movimento" });
	await expect(dialog).toBeVisible();
	await dialog.getByRole("button", { name: /^Elimina/ }).click();
	await expect(dialog).toHaveCount(0);
	await page.getByRole("group", { name: "Movimento eliminato" }).getByRole("button", { name: "Chiudi" }).click();
	await expect(rows, "l'elenco si aggiorna").toHaveCount(1);
	await expect(page.getByRole("region", { name: "Capitale versato" }), "e il capitale con lui").toContainText(/€.200,00/);
});

test("sul computer due colonne, il chip accanto al titolo e nessuna freccia @desktop", async ({ page, account }) => {
	const s = await seedBasic(account);
	await seedFive(account, s);
	await login(page, account);
	await open(page, "/investimenti?conto=");

	const box = async (name: string) => (await page.getByRole("region", { name }).boundingBox())!;
	const glass = await box("Capitale versato");
	const recent = await box("Acquisti e vendite");
	expect(recent.x, "due colonne").toBeGreaterThan(glass.x + glass.width);
	expect(Math.round(recent.width)).toBe(400);
	expect(Math.abs(recent.y - glass.y), "in cima tutte e due").toBeLessThan(2);

	const title = (await page.getByRole("heading", { level: 1, name: "Investimenti" }).boundingBox())!;
	const chip = (await page.getByRole("button", { name: "Tutti i conti" }).filter({ visible: true }).boundingBox())!;
	expect(chip.y + chip.height / 2, "il chip è sulla riga del titolo").toBeGreaterThan(title.y);
	expect(chip.y + chip.height / 2).toBeLessThan(title.y + title.height);
	await expect(page.getByRole("link", { name: "Indietro" }).filter({ visible: true })).toHaveCount(0);

	// A 1200 una colonna sola, nell'ordine del telefono.
	await page.setViewportSize({ width: 1200, height: 900 });
	const below = await box("Acquisti e vendite");
	expect(below.y).toBeGreaterThan((await box("Per tipologia")).y);
});
