import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic, todayNoon } from "./support/seed";

/**
 * Obiettivi sul modello approvato (30h, scheda `obiettivi.md`): toccare un
 * obiettivo apre la sua pagina con i versamenti (D24), non più la modifica.
 *
 * Controprove:
 *   c1 · togliere `categoria` da `useTransactionPages` in `GoalDetailClient`: il
 *        primo test cade su «solo i versamenti di questo obiettivo»;
 *   c2 · togliere `Math.min` da `progressoTraguardi()`: il secondo cade su «un
 *        obiettivo superato non copre quello a zero»;
 *   c3 · `router.push` al posto di `router.replace` in `handleDelete` di
 *        `GoalSheet`: il terzo cade su «indietro non torna all'obiettivo
 *        eliminato»;
 *   c4 · togliere `clearLabel` da `GoalSheet`: il quarto si ferma su «Togli la
 *        scadenza»;
 *   c5 · togliere `currentId` da `GoalsRail`: il quinto cade su «la riga
 *        dell'obiettivo aperto».
 */

async function secondGoal(account: { id: string; rest: <T>(m: string, p: string, b?: unknown) => Promise<T> }) {
	const [goal] = await account.rest<{ id: string }[]>("POST", "categories", {
		user_id: account.id,
		name: "Auto nuova",
		icon: "car",
		color: "kin",
		type: "risparmio",
		target_amount: 1000,
	});
	return goal.id;
}

test("il tocco su un obiettivo apre la sua pagina, con i soli suoi versamenti", async ({ page, account }) => {
	const s = await seedBasic(account);
	const auto = await secondGoal(account);
	await insertMovements(account, [
		{ type: "risparmio", amount: 150, account_id: s.accounts.principale, to_account_id: s.accounts.revolut, category_id: s.cat("Vacanza") },
		{ type: "risparmio", amount: 250, account_id: s.accounts.principale, category_id: s.cat("Vacanza"), notes: "Tredicesima", date: todayNoon(40) },
		{ type: "risparmio", amount: 99, account_id: s.accounts.principale, category_id: auto },
		{ type: "spesa", amount: 12, account_id: s.accounts.principale, category_id: s.cat("Alimentari") },
	]);
	await login(page, account);
	await open(page, "/risparmi");

	const row = page.getByRole("link", { name: /Vacanza/ });
	await expect(row).toContainText("40% di");
	await row.click();
	await page.waitForURL(`**/risparmi/${s.cat("Vacanza")}`);
	await expect(page.getByRole("heading", { level: 1, name: "Vacanza" })).toBeVisible();

	const glass = page.getByRole("region", { name: "Risparmiato" });
	await expect(glass).toContainText("40% di");
	await expect(glass).toContainText("mancano € 600");

	const deposits = page.getByRole("region", { name: "Versamenti" });
	const rows = deposits.getByRole("button");
	await expect(rows, "solo i versamenti di questo obiettivo").toHaveCount(2);
	// Il più recente in cima, con la strada del denaro; l'altro con la sua nota.
	await expect(rows.nth(0)).toContainText("Conto principale → Revolut");
	await expect(rows.nth(0)).toContainText("150,00");
	await expect(rows.nth(1)).toContainText("Tredicesima");
	await expect(rows.nth(1)).toContainText("250,00");

	// Il tocco apre il movimento; eliminandolo cambiano insieme la lista, che il
	// client ricarica da sé, e il vetro, che arriva dal server.
	await rows.nth(0).click();
	const dialog = page.getByRole("dialog", { name: "Modifica movimento" });
	await expect(dialog).toBeVisible();
	await dialog.getByRole("button", { name: /^Elimina/ }).click();
	await expect(dialog).toHaveCount(0);
	await page.getByRole("group", { name: "Movimento eliminato" }).getByRole("button", { name: "Chiudi" }).click();
	await expect(rows, "la lista dei versamenti si aggiorna").toHaveCount(1);
	await expect(glass, "e il vetro con lei").toContainText("25% di");
	await expect(glass).toContainText("mancano € 750");
});

test("home e Obiettivi dicono la stessa parte dei traguardi, anche con un obiettivo superato", async ({ page, account }) => {
	const s = await seedBasic(account);
	await secondGoal(account);
	// Vacanza è al doppio del suo traguardo, l'auto a zero: la metà dei traguardi
	// è raggiunta. Sommando tutto e basta sarebbe il 100%.
	await insertMovements(account, [
		{ type: "risparmio", amount: 2000, account_id: s.accounts.principale, category_id: s.cat("Vacanza") },
	]);
	await login(page, account);
	await open(page, "/?conto=");
	await expect(page.getByText("50% dei traguardi"), "un obiettivo superato non copre quello a zero").toBeVisible();
	await open(page, "/risparmi");
	await expect(page.getByText("50% dei traguardi")).toBeVisible();
	await expect(page.getByRole("region", { name: "Raggiunti" }).getByRole("link", { name: /Vacanza/ })).toBeVisible();
});

test("eliminare un obiettivo dice cosa sparisce, e riporta alla lista", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "risparmio", amount: 150, account_id: s.accounts.principale, category_id: s.cat("Vacanza") },
		{ type: "risparmio", amount: 50, account_id: s.accounts.principale, category_id: s.cat("Vacanza") },
	]);
	await login(page, account);
	await open(page, "/risparmi");
	await page.getByRole("link", { name: /Vacanza/ }).click();
	await page.getByRole("button", { name: "Modifica" }).click();

	const sheet = page.getByRole("dialog", { name: "Modifica obiettivo" });
	await sheet.getByRole("button", { name: /^Elimina obiettivo/ }).click();
	await expect(sheet.getByText("Eliminare «Vacanza»?")).toBeVisible();
	await expect(sheet.getByText(/2 versamenti, per € 200,00/)).toBeVisible();

	// «Annulla» non ha fatto niente.
	await sheet.getByRole("button", { name: "Annulla" }).click();
	await expect(sheet.getByRole("button", { name: "Salva modifiche" })).toBeVisible();

	await sheet.getByRole("button", { name: /^Elimina obiettivo/ }).click();
	await sheet.getByRole("button", { name: "Elimina obiettivo", exact: true }).click();
	await page.waitForURL("**/risparmi");
	await expect(page.getByText("Nessun obiettivo ancora")).toBeVisible();
	await expect(page.locator(".sr-only[data-dialog-keep-alive]")).toHaveText("Obiettivo eliminato.");

	const left = await account.rest<unknown[]>("GET", `transactions?user_id=eq.${account.id}&select=id`);
	expect(left, "i versamenti se ne vanno con l'obiettivo").toHaveLength(0);

	await page.goBack();
	await expect(page.getByText("Obiettivo non trovato."), "indietro non torna all'obiettivo eliminato").toHaveCount(0);
});

test("un obiettivo nuovo, con la scadenza che si toglie dalla casella", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/risparmi");
	await page.getByRole("button", { name: /Nuovo obiettivo/ }).click();

	const sheet = page.getByRole("dialog", { name: "Nuovo obiettivo" });
	await sheet.getByLabel("Nome").fill("Corso di ceramica");
	await sheet.getByLabel("Traguardo (facoltativo)").fill("450,50");
	await sheet.getByRole("button", { name: /Scadenza/ }).click();
	await sheet.getByRole("button", { name: "28", exact: true }).click();
	await sheet.getByRole("button", { name: "Togli la scadenza" }).click();
	await expect(sheet.getByRole("button", { name: /Scadenza/ })).toContainText("Nessuna scadenza");
	await sheet.getByRole("button", { name: "Tocco di laurea" }).click();
	await sheet.getByRole("button", { name: "Crea obiettivo" }).click();

	await expect(sheet).toHaveCount(0);
	await expect(page.getByRole("link", { name: /Corso di ceramica/ })).toContainText("0% di € 450,50");
	const [row] = await account.rest<{ target_amount: number; target_date: string | null; icon: string }[]>(
		"GET",
		`categories?name=eq.${encodeURIComponent("Corso di ceramica")}&select=target_amount,target_date,icon`,
	);
	expect(row).toEqual({ target_amount: 450.5, target_date: null, icon: "GraduationCap" });
});

test("@desktop l'obiettivo aperto sta accanto alla lista, e la sua riga lo dice", async ({ page, account }) => {
	const s = await seedBasic(account);
	await secondGoal(account);
	await login(page, account);
	await open(page, "/risparmi");

	// Una lista sola: quella della pagina c'è solo sotto i 1280.
	const row = page.getByRole("link", { name: /Vacanza/ });
	await expect(row).toHaveCount(1);
	await row.click();
	await page.waitForURL(`**/risparmi/${s.cat("Vacanza")}`);
	await expect(page.getByRole("heading", { level: 1, name: "Vacanza" })).toBeVisible();
	await expect(row, "la riga dell'obiettivo aperto").toHaveAttribute("aria-current", "page");
	await expect(page.getByRole("link", { name: /Auto nuova/ })).not.toHaveAttribute("aria-current", "page");
	await expect(page.getByRole("link", { name: "Indietro" })).toHaveCount(0);
});
