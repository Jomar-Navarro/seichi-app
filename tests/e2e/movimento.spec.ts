import { randomUUID } from "node:crypto";
import { choose, field, newMovement } from "./support/app";
import { expect, leave, login, open, test } from "./support/fixtures";
import { openHeld } from "./support/hold";
import { insertMovements, seedBasic } from "./support/seed";

/**
 * Il nuovo movimento propone il conto che la pagina sta guardando (#112).
 *
 * ⚠️ Il difetto che custodisce: con Revolut scelto in home, «Nuovo movimento»
 * proponeva il primo conto attivo, e dimenticarsi di cambiarlo scriveva il
 * movimento sul conto sbagliato. Il modale sta nel layout e non sa quale
 * pagina c'è sotto: glielo dice `viewedAccountId`.
 *
 * Controprova: nel form ignorare `viewedAccountId` e proporre il primo attivo.
 */
test("il nuovo movimento propone il conto guardato", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);

	await open(page, `/?conto=${s.accounts.revolut}`);
	await newMovement(page, "Spesa", "12");
	await expect(field(page, "Conto")).toHaveText("Revolut");

	// Movimenti filtrata su Revolut dichiara anche lei il proprio conto.
	await open(page, `/transazioni?conto=${s.accounts.revolut}`);
	await newMovement(page, "Spesa", "12");
	await expect(field(page, "Conto")).toHaveText("Revolut");

	// «Tutti i conti»: nessun conto guardato, si propone il primo attivo.
	await open(page, "/?conto=");
	await newMovement(page, "Spesa", "12");
	await expect(field(page, "Conto")).toHaveText("Conto principale");
});

/**
 * Il + toccato mentre si vede lo scheletro propone il conto guardato (#217).
 *
 * ⚠️ Il difetto che custodisce: la home dichiarava il conto in fondo al suo
 * contenuto, dentro il Suspense. Per tutto lo scheletro il + apriva un form
 * che non trovava la dichiarazione e proponeva il primo attivo, e quella
 * arrivata dopo non lo correggeva. Lo scenario qui sopra lo prendeva solo col
 * server carico (#165); qui lo scheletro lo tiene fermo `openHeld`, apposta.
 *
 * `/investimenti` ha il suo scheletro dalla 30i, con la dichiarazione fuori dal
 * Suspense come la home. `/analisi` oggi arriva intera: nessun Suspense né
 * `loading.tsx` sopra la dichiarazione, che sta nell'involucro (il proxy al
 * più trattiene il piede della sidebar, vedi `hold.ts`). Il controllo
 * custodisce il giorno in cui ne comparisse uno.
 *
 * Un id nell'URL che non è dell'utente: la home lo dichiara prima di
 * scartarlo, e il form non deve proporlo mai.
 *
 * Controprove: (1) rimettere `<ViewedAccount>` in fondo a `DashboardContent`
 * → la home propone «Conto principale», e lo stesso in `InvestimentiContent`; (2) un `loading.tsx` in `/analisi`
 * → lo stesso su `/analisi`; (3) nel form proporre `viewedAccountId` senza
 * cercarlo fra i conti letti → l'id inventato lascia il campo senza un conto.
 */
test("il + durante lo scheletro propone il conto guardato", async ({ page, account }) => {
	const s = await seedBasic(account);
	// Senza, «Posizioni» non ci sarebbe nemmeno a pagina arrivata, e non
	// trovarla durante lo scheletro non direbbe niente.
	await insertMovements(account, [
		{ type: "investimento", amount: 70, account_id: s.accounts.revolut, category_id: s.cat("ETF") },
	]);
	await login(page, account);

	const cases = [
		{ path: `/?conto=${s.accounts.revolut}`, skeleton: "home", heading: "Movimenti recenti", expected: "Revolut" },
		{ path: `/?conto=${randomUUID()}`, skeleton: "home", heading: "Movimenti recenti", expected: "Conto principale" },
		{ path: `/analisi?conto=${s.accounts.revolut}`, skeleton: null, expected: "Revolut" },
		{ path: `/investimenti?conto=${s.accounts.revolut}`, skeleton: "investimenti", heading: "Posizioni", expected: "Revolut" },
	];
	for (const c of cases) {
		const held = await openHeld(page, c.path);
		try {
			if (c.skeleton) {
				await held.holding;
				// Lo scheletro della pagina, e niente ancora del contenuto vero.
				await expect(page.locator(`[data-skeleton="${c.skeleton}"]`)).toBeVisible();
				// Per ruolo, non per testo: il contenuto può essere già arrivato
				// nel `<div hidden>` dello stream, in attesa dello scambio che il
				// proxy trattiene. Lì è HTML fermo, né visibile né idratato.
				await expect(page.getByRole("heading", { name: c.heading })).toHaveCount(0);
			}
			await newMovement(page, "Spesa", "12");
			// `soft`: un giro dice quali pagine sbagliano, non solo la prima.
			await expect.soft(field(page, "Conto"), c.path).toHaveText(c.expected);
		} finally {
			await leave(page);
			await held.close();
		}
	}
});

/**
 * Tornare indietro nel wizard non perde ciò che si è scritto, e un salvataggio
 * scrive UNA riga (#122).
 *
 * ⚠️ Il difetto che custodisce: il tasto «indietro» smontava il form.
 * Categoria, descrizione, conto e foto in coda sparivano senza avviso.
 *
 * Controprova: montare il form solo quando il passo è «form».
 */
test("indietro nel wizard non perde i campi", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");

	await newMovement(page, "Spesa", "25");
	await choose(page, "Categoria", "Ristoranti");
	await page.getByPlaceholder(/^Es. Trenord/).fill("pranzo di lavoro");

	// Indietro all'importo, poi alla griglia dei tipi, e di nuovo avanti.
	const back = page.locator("button:has(svg.lucide-chevron-left)").filter({ visible: true }).first();
	await back.click();
	await back.click();
	await page.getByRole("button", { name: /^Spesa/ }).first().click();
	await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();

	await expect(field(page, "Categoria")).toHaveText("Ristoranti");
	await expect(page.getByPlaceholder(/^Es. Trenord/)).toHaveValue("pranzo di lavoro");
	await page.getByRole("button", { name: "Salva movimento" }).click();
	// Il pannello chiuso, non il nome del bottone: durante il salvataggio dice
	// «Salvataggio…», e il nome sparirebbe prima che la riga esista.
	await expect(page.getByRole("dialog")).toHaveCount(0);

	const rows = await account.rest<{ amount: number; category_id: string; notes: string; type: string }[]>(
		"GET",
		"transactions?select=amount,category_id,notes,type",
	);
	expect(rows).toEqual([{ amount: 25, category_id: s.cat("Ristoranti"), notes: "pranzo di lavoro", type: "spesa" }]);
});

/**
 * La ricerca trova anche col testo che il telefono lascia in coda (#122).
 *
 * ⚠️ Il difetto che custodisce: «Revolut » — con lo spazio che il suggerimento
 * della tastiera di iOS aggiunge — non trovava niente, perché l'ago non veniva
 * ripulito. La ricerca guarda anche il nome del conto, che sta su un'altra
 * tabella: è proprio il caso in cui si cerca per conto.
 *
 * Controprova: cercare senza togliere gli spazi dall'ago.
 */
test("la ricerca ignora gli spazi in coda", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "spesa", amount: 4.5, account_id: s.accounts.revolut, category_id: s.cat("Ristoranti"), notes: "caffè al banco" },
		{ type: "spesa", amount: 3, account_id: s.accounts.principale, category_id: s.cat("Alimentari"), notes: "pane" },
	]);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await expect(page.getByText("pane").filter({ visible: true })).toBeVisible();

	await page.getByPlaceholder("Cerca movimenti").fill("Revolut ");
	await expect(page.getByText("caffè al banco").filter({ visible: true })).toBeVisible();
	await expect(page.getByText("pane", { exact: true })).toHaveCount(0);
});

/**
 * Eliminare un movimento si fa dal fondo del pannello, accanto a «Salva
 * modifiche» (#224, chiesto da Jomar; nella forma della 30d).
 *
 * ⚠️ Il difetto che custodisce: «Elimina movimento» stava in fondo al
 * contenuto che scorre, staccato dal gesto con cui si chiude il pannello, e
 * su un movimento con le ricevute andava cercato sotto la piega. Ora «Elimina»
 * è un'azione di testo nella riga del fondo, sempre sullo schermo; il primo
 * tocco chiede conferma nella stessa riga («Elimina movimento», pieno aka), e
 * «Annulla» la ritira senza toccare niente.
 *
 * Nessun altro scenario elimina un movimento: questo è anche il collaudo del
 * gesto in sé.
 *
 * Controprova: rimettere «Elimina» in fondo al contenuto che scorre (fuori
 * dal fondo): cade «sta nella riga del fondo, accanto al salvataggio».
 */
test("«Elimina» sta accanto a «Salva modifiche», chiede conferma ed elimina", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "spesa", amount: 23, account_id: s.accounts.principale, category_id: s.cat("Ristoranti") },
		{ type: "spesa", amount: 7, account_id: s.accounts.principale, category_id: s.cat("Alimentari") },
	]);
	await login(page, account);
	await open(page, "/?conto=");

	await page.getByRole("button", { name: /Ristoranti/ }).first().click();
	const movement = page.getByRole("dialog", { name: "Modifica movimento" });

	const remove = movement.getByRole("button", { name: "Elimina", exact: true });
	const save = movement.getByRole("button", { name: "Salva modifiche" });
	await expect(remove).toBeInViewport();
	await expect(save).toBeInViewport();
	// Sta nella riga del fondo, accanto al salvataggio: stessa altezza sullo
	// schermo, a sinistra.
	const [r, v] = [await remove.boundingBox(), await save.boundingBox()];
	expect(r && v && Math.abs(r.y + r.height / 2 - (v.y + v.height / 2)) < 2 && r.x < v.x, "sta nella riga del fondo, accanto al salvataggio").toBe(true);

	// «Annulla» ritira la conferma senza toccare niente.
	await remove.click();
	await movement.getByRole("button", { name: "Annulla" }).click();
	await expect(save).toBeVisible();
	expect(await account.rest<unknown[]>("GET", "transactions?select=id")).toHaveLength(2);

	await remove.click();
	await movement.getByRole("button", { name: "Elimina movimento" }).click();
	await expect(movement).toHaveCount(0);
	const left = await account.rest<{ amount: number }[]>("GET", "transactions?select=amount");
	expect(left.map((r) => Number(r.amount))).toEqual([7]);
});

/**
 * Un movimento esistente si apre sui dettagli, e l'importo è a un tocco
 * (30d, scheda §6: [cambia cosa fa]).
 *
 * ⚠️ Il difetto che custodisce: toccare una riga apriva il pannello sul
 * tastierino, e per correggere la categoria (il caso più frequente) si
 * attraversava l'importo (ricognizione B6). Ora il pannello si apre sul
 * riepilogo e i campi; toccare la cifra riporta al tastierino, e «Continua»
 * torna ai dettagli con l'importo nuovo.
 *
 * Controprova: aprire un movimento esistente sul passo «amount»: cade «si
 * apre sui dettagli».
 */
test("la modifica si apre sui dettagli, e l'importo è a un tocco", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "spesa", amount: 23, account_id: s.accounts.principale, category_id: s.cat("Ristoranti") },
	]);
	await login(page, account);
	await open(page, "/?conto=");

	await page.getByRole("button", { name: /Ristoranti/ }).first().click();
	const movement = page.getByRole("dialog", { name: "Modifica movimento" });
	await expect(field(movement, "Categoria"), "si apre sui dettagli").toHaveText("Ristoranti");
	await expect(movement.getByRole("button", { name: "Continua" })).toHaveCount(0);

	await movement.getByRole("button", { name: /^Cambia l'importo/ }).click();
	// I tasti a schermo e non la tastiera fisica: il loro gesto passa da React,
	// e non dipende da quando l'ascoltatore su `window` si attacca. «23» è
	// intero, quindi il campo parte da «23» (due tasti da cancellare).
	const keypad = (name: string) => movement.getByRole("button", { name, exact: true });
	await keypad("Cancella").click();
	await keypad("Cancella").click();
	await keypad("3").click();
	await keypad("1").click();
	await movement.getByRole("button", { name: "Continua" }).click();
	await choose(movement, "Categoria", "Alimentari");
	await movement.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(movement).toHaveCount(0);

	const rows = await account.rest<{ amount: number; category_id: string }[]>("GET", "transactions?select=amount,category_id");
	expect(rows.map((r) => ({ ...r, amount: Number(r.amount) }))).toEqual([{ amount: 31, category_id: s.cat("Alimentari") }]);
});
