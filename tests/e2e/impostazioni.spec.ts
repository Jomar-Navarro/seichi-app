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
 *
 * Dalla #261 custodisce anche il computer:
 *   · senza input touch la riga del PIN non apre una pagina vuota: è spenta,
 *     dice «Su telefono e tablet», e il nome si tocca per il perché;
 *   · da 1280 una sottopagina sta accanto all'elenco, con la sua riga attiva,
 *     e l'indice no (scelta di Jomar: l'indice pieno, poi affiancato).
 *   c4 · in `SettingsIndex` togliere `onComputer &&` dalla condizione della
 *        riga spenta: cade il PIN senza touch su un telefono che dice
 *        «Su telefono e tablet»; oppure toglierla del tutto: cade il test del
 *        computer sul link che non deve esserci;
 *   c5 · in `SettingsRail` togliere `pathname === "/impostazioni"`: cade
 *        «l'indice non ha l'elenco accanto».
 */

/*
 * Il telefono e il tablet hanno il touch: senza, Chrome desktop a 414 è un
 * computer per `isComputer()` (#125), e la riga del PIN dice giustamente
 * «Su telefono e tablet». Era il rosso della prima CI della #266.
 */
test.use({ hasTouch: true });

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

test.describe("sul computer", () => {
	// Nessun input touch: `isComputer()`.
	test.use({ hasTouch: false });

	test("il PIN non si offre: la riga è spenta e dice il perché", async ({ page, account }) => {
		await seedBasic(account);
		await login(page, account);
		await open(page, "/impostazioni");

		await expect(page.getByRole("link", { name: /^Blocco con PIN/ })).toHaveCount(0);
		await expect(page.getByText("Su telefono e tablet")).toBeVisible();
		const term = page.getByRole("button", { name: "Blocco con PIN" });
		await expect(page.getByRole("note")).toHaveCount(0);
		await term.click();
		await expect(term).toHaveAttribute("aria-expanded", "true");
		await expect(page.getByRole("note")).toContainText("Sul computer il PIN non c'è");
	});

	test("@desktop da 1280 la sottopagina sta accanto all'elenco, l'indice no", async ({ page, account }) => {
		await seedBasic(account);
		await login(page, account);
		const rail = page.getByRole("navigation", { name: "Impostazioni" });

		await open(page, "/impostazioni");
		await expect(page.getByRole("heading", { level: 1, name: "Impostazioni" })).toBeVisible();
		// Aspettato l'indice: un'assenza è vera anche un istante prima.
		await expect(page.getByRole("link", { name: "Importa movimenti" })).toBeVisible();
		await expect(rail, "l'indice non ha l'elenco accanto").toHaveCount(0);

		await page.getByRole("link", { name: "Movimenti ricorrenti" }).click();
		await page.waitForURL("**/impostazioni/ricorrenti");
		await expect(page.getByRole("heading", { level: 1, name: "Ricorrenti" })).toBeVisible();
		await expect(rail).toBeVisible();
		await expect(rail.locator('[aria-current="page"]')).toHaveText(/Movimenti ricorrenti/);
		// Accanto all'elenco la freccia indietro non c'è: indietro non c'è niente.
		await expect(page.getByRole("link", { name: "Indietro" }).filter({ visible: true })).toHaveCount(0);

		await rail.getByRole("link", { name: "Importa movimenti" }).click();
		await page.waitForURL("**/impostazioni/importa");
		await expect(rail.locator('[aria-current="page"]')).toHaveText(/Importa movimenti/);

		// Il titolo dell'elenco riporta all'indice.
		await rail.getByRole("link", { name: "Impostazioni" }).click();
		await page.waitForURL((u) => u.pathname === "/impostazioni");
		await expect(page.getByRole("link", { name: "Importa movimenti" })).toBeVisible();
		await expect(rail).toHaveCount(0);
	});
});
