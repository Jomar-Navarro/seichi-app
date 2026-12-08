import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic } from "./support/seed";

/**
 * `/impostazioni` sul modello della 30f (#246): la pagina come indice, e i due
 * comportamenti che la scheda ha cambiato.
 *
 * Custodisce:
 *   · i titoli dei gruppi sono titoli di sezione, e «Supporto» e «Zona pericolo»
 *     non ci sono più: l'unico rosso è «Elimina il tuo account», «Esci» ha
 *     l'inchiostro principale;
 *   · «Blocco con PIN» dice «Spento» (un valore assente non si distingue da un
 *     valore non letto);
 *   · le due righe del budget che spiegano hanno la frase dietro un tocco, e a
 *     riposo non si vede (D5);
 *   · il suggerimento «Usa il disponibile come limite» scrive la cifra che dice,
 *     anche con un limite già impostato, e sparisce quando coincidono;
 *   · il tema è una scelta a chip: «Scuro» mette `.dark`.
 *
 * Controprove:
 *   c1 · in `GlobalBudgetSection` rimettere la condizione `current === null`
 *        al suggerimento: il secondo test cade sul suggerimento che non c'è con
 *        un limite impostato;
 *   c2 · in `GlobalBudgetSection` far scrivere `Math.floor(proposta)` invece di
 *        `proposta`: cade «scrive la cifra che dice» (il centesimo manca);
 *   c3 · in `page.tsx` rimettere `tone="danger"` anche su «Esci» (o togliere il
 *        `trailing`): il primo test cade sul colore uguale delle due righe.
 */

test("la pagina è un indice: titoli di sezione, PIN spento, un solo rosso", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni");

	for (const title of ["Account", "Preferenze", "Budget", "Dati", "Sicurezza"]) {
		await expect(page.getByRole("heading", { level: 2, name: title, exact: true })).toBeVisible();
	}
	// I due gruppi che escono.
	await expect(page.getByRole("heading", { name: /Supporto|Zona pericolo|Aspetto/ })).toHaveCount(0);

	// Le parole di v2 §10.
	await expect(page.getByRole("link", { name: "Importa movimenti" })).toBeVisible();
	await expect(page.getByRole("link", { name: "Movimenti ricorrenti" })).toBeVisible();
	await expect(page.getByRole("link", { name: /^Blocco con PIN/ })).toContainText("Spento");
	await expect(page.getByText(/^Seichi · versione \d/)).toBeVisible();

	// «Esci» è un comando e non spaventa; il rosso è solo sull'eliminazione.
	// Lo `span` SENZA figli: senza sottotitolo il contenitore ha lo stesso testo
	// dell'etichetta, viene prima nel documento e non porta il colore (era il KO
	// della prima CI della #258).
	const exit = await page.getByRole("button", { name: "Esci" }).filter({ visible: true }).first().evaluate((el) => {
		const title = [...el.querySelectorAll("span")].find((s) => s.children.length === 0 && s.textContent === "Esci");
		return getComputedStyle(title ?? el).color;
	});
	const del = await page.getByRole("link", { name: "Elimina il tuo account" }).evaluate((el) => {
		const title = [...el.querySelectorAll("span")].find((s) => s.children.length === 0 && s.textContent === "Elimina il tuo account");
		return getComputedStyle(title ?? el).color;
	});
	expect(exit, "«Esci» e l'eliminazione non hanno lo stesso colore").not.toBe(del);
});

test("budget: le spiegazioni dietro un tocco, e il suggerimento scrive la cifra che dice", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "entrata", amount: 2150.5, account_id: s.accounts.principale, category_id: s.cat("Stipendio") },
	]);
	await login(page, account);
	await open(page, "/impostazioni");

	// D5: a riposo la frase non si vede; il nome la apre e la richiude.
	const fixedNote = page.getByText("Gli abbonamenti di questo mese, già registrati e ancora da generare.");
	await expect(fixedNote).toHaveCount(0);
	await page.getByRole("button", { name: "Uscite fisse", exact: true }).click();
	await expect(fixedNote).toBeVisible();
	await page.getByRole("button", { name: "Uscite fisse", exact: true }).click();
	await expect(fixedNote).toHaveCount(0);
	await page.getByRole("button", { name: "Disponibile", exact: true }).click();
	await expect(page.getByText("Le entrate del mese meno le uscite fisse.")).toBeVisible();

	// Un limite c'è già: il suggerimento compare lo stesso, perché il disponibile è diverso.
	const field = page.getByLabel("Limite al mese delle spese variabili");
	await expect(field).toBeEnabled();
	await field.fill("1000");
	await field.blur();
	await expect
		.poll(async () => (await account.rest<{ amount: number | null }[]>("GET", `budgets?user_id=eq.${account.id}&category_id=is.null&select=amount`))[0]?.amount)
		.toBe(1000);

	const suggestion = page.getByRole("button", { name: /^Usa il disponibile come limite/ });
	await expect(suggestion).toBeVisible();
	// Il centesimo c'è: il comando dice «2150,50» e scrive 2150,50.
	await expect(suggestion).toContainText("2150,50");
	await suggestion.click();
	await expect(field).toHaveValue("2150,50");
	await expect
		.poll(async () => Number((await account.rest<{ amount: string | number }[]>("GET", `budgets?user_id=eq.${account.id}&category_id=is.null&select=amount`))[0]?.amount))
		.toBe(2150.5);
	// Limite e disponibile coincidono: niente da suggerire.
	await expect(suggestion).toHaveCount(0);
});

test("il tema è una scelta a chip", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni");

	const dark = page.getByRole("radio", { name: "Scuro" });
	await dark.click();
	await expect(dark).toHaveAttribute("aria-checked", "true");
	await expect(page.locator("html")).toHaveClass(/dark/);
	await page.getByRole("radio", { name: "Chiaro" }).click();
	await expect(page.locator("html")).not.toHaveClass(/dark/);
});
