import type { Page } from "@playwright/test";
import { choose, homeFlow, newMovement } from "./support/app";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, todayNoon } from "./support/seed";
import { seedStop, seedStopsTrip } from "./support/stops";

/**
 * Indietro chiude il pannello in cima, e solo lui (#214).
 *
 * ⚠️ Il difetto che custodisce: col visore di una ricevuta aperto dentro il
 * wizard del movimento, il tasto o il gesto Indietro chiudeva l'INTERO
 * wizard, form compreso. Il visore non aveva una voce sua nella cronologia, e
 * `useCloseOnBack` non ne spingeva una seconda: i due pannelli condividevano
 * una voce, e il `popstate` arrivava a entrambi. Con una conferma aperta (che
 * una voce non l'aveva affatto) Indietro lasciava la pagina.
 *
 * Ora ogni pannello che passa da `useDialog` ha la sua voce, con la sua
 * profondità, e un solo ascoltatore chiude dall'alto.
 *
 * Controprova: con `useCloseOnBack`, `useDialog`, `BottomSheetShell` e
 * `TransactionModal` di prima, il primo test cade su «il wizard resta, con i
 * campi scritti» e il secondo su «la conferma si chiude e si resta sulla
 * pagina».
 */

const PNG_1X1 = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
	"base64",
);

/** Indietro, dal pulsante del browser: la stessa strada del gesto di iOS. */
async function back(page: Page) {
	await page.evaluate(() => window.history.back());
}

/**
 * Il posto della voce corrente nella cronologia: la pagina ha il suo, un pannello aperto quello
 * dopo. Lo stato della voce non basta: Next può averne tolto il segno (#328).
 */
const place = (page: Page) =>
	page.evaluate(() => (window as Window & { navigation?: { currentEntry: { index: number } } }).navigation!.currentEntry.index);

/**
 * Chiude dalla X il pannello in cima e, col passo indietro ancora in volo, tocca i bottoni di
 * `names` uno dopo l'altro; poi aspetta che il passo sia arrivato (#316).
 *
 * Tutto dentro la pagina e senza mai cederle il turno: il `popstate` è un evento e non può
 * arrivare in mezzo. A mano la finestra dura pochi millisecondi, col telefono occupato di più.
 */
async function tapWhileClosing(page: Page, names: string[]) {
	await page.evaluate(async (names) => {
		const tap = (name: string) => {
			const button = [...document.querySelectorAll<HTMLElement>("button")]
				.filter((b) => b.checkVisibility() && !b.closest("[data-sheet-exits]"))
				.filter((b) => (b.getAttribute("aria-label") ?? b.textContent ?? "").trim() === name)
				// L'ultimo: con due pannelli aperti, la X di quello in cima.
				.at(-1);
			if (!button) throw new Error(`manca il bottone «${name}»`);
			button.click();
		};
		const dialogs = () => document.querySelectorAll('[role="dialog"]').length;
		const asked = new Promise<void>((resolve) => {
			window.history.go = (delta) => {
				delete (window.history as Partial<History>).go;
				window.history.go(delta);
				resolve();
			};
		});
		let landed = false;
		const landing = new Promise<void>((resolve) => {
			// Non col `popstate`: quello dei nostri pannelli si ferma prima (#389).
			const { navigation } = window as unknown as { navigation: EventTarget };
			navigation.addEventListener("currententrychange", () => { landed = true; setTimeout(resolve); }, { once: true });
		});

		tap("Chiudi");
		await asked;
		for (const name of names) {
			const before = dialogs();
			tap(name);
			for (let i = 0; dialogs() === before; i++) {
				if (i > 10_000) throw new Error(`«${name}» non ha aperto né chiuso niente`);
				await null;
			}
		}
		if (landed) throw new Error("il passo è arrivato prima dei tocchi");
		await landing;
		// Ciò che il passo provoca è a schermo due fotogrammi dopo.
		await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
	}, names);
}

test("col visore aperto, Indietro chiude il visore; poi il wizard; poi lascia la pagina", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni");
	await open(page, "/?conto=");

	await newMovement(page, "Spesa", "12");
	const wizard = page.getByRole("dialog", { name: "Nuovo movimento" });
	await choose(page, "Categoria", "Ristoranti");
	const description = wizard.getByPlaceholder("Es. Trenord, Esselunga…");
	await description.fill("Pizza al taglio");

	await wizard.locator('input[type="file"]').setInputFiles({ name: "scontrino.png", mimeType: "image/png", buffer: PNG_1X1 });
	await wizard.getByRole("button", { name: "Apri a schermo intero" }).click();
	const viewer = page.getByRole("dialog", { name: "Ricevuta" });
	await expect(viewer).toBeVisible();

	// Primo Indietro: solo il visore.
	await back(page);
	await expect(viewer).toHaveCount(0);
	await expect(wizard, "il wizard resta, con i campi scritti").toBeVisible();
	await expect(description).toHaveValue("Pizza al taglio");
	await expect(page).toHaveURL(/\/\?conto=$/);

	// Secondo: il wizard, e si resta sulla pagina.
	await back(page);
	await expect(wizard).toHaveCount(0);
	await expect(page).toHaveURL(/\/\?conto=$/);
	await expect.poll(() => page.evaluate(() => Boolean(window.history.state?.seichiModal))).toBe(false);

	// Terzo: la pagina di prima. Nessuna voce sintetica è rimasta appesa a
	// consumare un Indietro a vuoto.
	await back(page);
	await expect(page).toHaveURL(/\/impostazioni$/);
});

test("con una conferma aperta, Indietro la chiude e si resta sulla pagina", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni");
	await open(page, "/impostazioni/categorie");

	const row = page.getByText("Ristoranti", { exact: true }).filter({ visible: true }).first().locator("..");
	await row.getByRole("button", { name: "Elimina" }).click();
	const confirm = page.getByRole("dialog", { name: "Elimina categoria" });
	await expect(confirm).toBeVisible();

	await back(page);
	await expect(confirm).toHaveCount(0);
	// La conferma sparirebbe anche lasciando la pagina: conta l'URL.
	await expect(page, "la conferma si chiude e si resta sulla pagina").toHaveURL(/\/impostazioni\/categorie$/);
	// Chiudere non è eliminare.
	const left = await account.rest<{ id: string }[]>("GET", `categories?id=eq.${s.cat("Ristoranti")}&select=id`);
	expect(left).toHaveLength(1);

	// Il gemello: chiusa la conferma dal suo bottone, Indietro lascia la pagina
	// al primo colpo — la voce della conferma non è rimasta appesa.
	await row.getByRole("button", { name: "Elimina" }).click();
	await expect(confirm).toBeVisible();
	await confirm.getByRole("button", { name: "Annulla" }).click();
	await expect(confirm).toHaveCount(0);
	await expect.poll(() => page.evaluate(() => Boolean(window.history.state?.seichiModal))).toBe(false);
	await back(page);
	await expect(page).toHaveURL(/\/impostazioni$/);
});

/*
 * Il rischio che la #214 poteva introdurre: ora anche la conferma ha una voce
 * nella cronologia. Dopo un'eliminazione la lista chiede `router.refresh()` e
 * chiude la conferma; la chiusura toglie la voce con `history.go()`, e il
 * ritorno ripristina l'albero della pagina salvato in quella voce. Se vincesse
 * sul refresh, la riga eliminata ricomparirebbe a schermo.
 */
test("eliminare dalla conferma toglie la riga, e non torna", async ({ page, account }) => {
	const s = await seedBasic(account);
	await account.rest("POST", "recurring_rules", {
		user_id: account.id,
		account_id: s.accounts.principale,
		category_id: s.cat("Spotify"),
		type: "abbonamento",
		amount: 11.99,
		frequency: "mensile",
		start_date: "2099-01-01",
		next_run: "2099-01-01",
	});
	await login(page, account);

	await open(page, "/impostazioni/categorie");
	const row = page.getByText("Ristoranti", { exact: true }).filter({ visible: true });
	await row.first().locator("..").getByRole("button", { name: "Elimina" }).click();
	const confirmCat = page.getByRole("dialog", { name: "Elimina categoria" });
	await confirmCat.getByRole("button", { name: "Elimina" }).click();
	await expect(confirmCat).toHaveCount(0);
	await expect(row).toHaveCount(0);
	await expect.poll(() => page.evaluate(() => Boolean(window.history.state?.seichiModal))).toBe(false);
	await page.waitForTimeout(800);
	await expect(row, "la categoria eliminata non ricompare").toHaveCount(0);

	await open(page, "/impostazioni/ricorrenti");
	const rule = page.getByText("Spotify", { exact: true }).filter({ visible: true });
	await expect(rule.first()).toBeVisible();
	// Nella lista delle ricorrenti il comando è «elimina», in minuscolo.
	await page.getByRole("button", { name: "elimina", exact: true }).filter({ visible: true }).first().click();
	const confirmRule = page.getByRole("dialog", { name: "Elimina ricorrenza" });
	await confirmRule.getByRole("button", { name: "Elimina", exact: true }).click();
	await expect(confirmRule).toHaveCount(0);
	await expect(rule).toHaveCount(0);
	await page.waitForTimeout(800);
	await expect(rule, "la ricorrenza eliminata non ricompare").toHaveCount(0);
	expect(await account.rest<unknown[]>("GET", "recurring_rules?select=id")).toHaveLength(0);
});

/**
 * ⚠️ Il difetto che custodisce (#147): Next riscrive la voce di cronologia
 * corrente a ogni transizione del router, e il segno del pannello spariva.
 * Aprendone uno sopra e chiudendolo, si chiudeva anche quello sotto. Succedeva
 * da solo, aprendo il pannello appena caricata la pagina (3 giri su 12); qui la
 * riscrittura la fa lo scenario, nello stesso modo.
 *
 * Controprova: togliere `remarkBelow()` da `useCloseOnBack`.
 */
test("chiudere il pannello sopra lascia quello sotto, anche se Next ha riscritto la sua voce", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	await page.getByRole("button", { name: "Nuova spesa" }).click();
	const sheet = page.getByRole("dialog", { name: "Nuova categoria" });
	await sheet.getByLabel("Nome").fill("Libri");
	await page.evaluate(() => {
		const next = { ...window.history.state };
		delete next.seichiModal;
		delete next.seichiDepth;
		window.history.replaceState(next, "");
	});

	await sheet.getByRole("button", { name: "Tutte le icone" }).click();
	const library = page.getByRole("dialog", { name: "Scegli un'icona" });
	await library.getByRole("button", { name: "Chiudi" }).click();
	await expect(library).toHaveCount(0);
	// Il `popstate` arriva dopo: si aspetta che la voce della libreria sia tolta.
	await expect.poll(() => page.evaluate(() => window.history.state?.seichiDepth ?? 0)).not.toBe(2);
	await expect(sheet.getByLabel("Nome"), "ciò che era scritto resta").toHaveValue("Libri");

	await back(page);
	await expect(sheet).toHaveCount(0);
	await expect(page).toHaveURL(/\/impostazioni\/categorie$/);
});

/**
 * ⚠️ Il difetto che custodisce (#328): la risposta di una server action fa riscrivere a Next la
 * voce corrente mentre il pannello è ancora aperto, e il segno spariva. Alla chiusura la voce
 * sembrava non nostra e restava appesa: dopo ogni salvataggio il primo Indietro non faceva niente.
 *
 * Controprova: `historyDepth()` di `useCloseOnBack` che guarda solo il segno (`return mark()`).
 */
test("dopo un salvataggio basta un Indietro", async ({ page, account }) => {
	const s = await seedBasic(account);
	const trip = await seedStopsTrip(account, s.accounts.principale, 2, -9);
	await seedStop(account, trip, "Tokyo", 2, -3);
	await login(page, account);

	await open(page, "/conti");
	await page.getByRole("link", { name: "Home" }).filter({ visible: true }).first().click();
	await expect(page.getByRole("region", { name: "Saldo e flusso" })).toBeVisible();
	const home = await place(page);
	const flow = await homeFlow(page);
	await newMovement(page, "Spesa", "12");
	await choose(page, "Categoria", "Ristoranti");
	const wizard = page.getByRole("dialog", { name: "Nuovo movimento" });
	await wizard.getByRole("button", { name: "Salva movimento" }).click();
	await expect(wizard).toHaveCount(0);
	await expect.poll(() => place(page), "la voce del pannello se n'è andata").toBe(home);
	// Il ritorno alla voce della pagina non riporta anche i suoi numeri di prima.
	await expect.poll(() => homeFlow(page)).toBeCloseTo(flow - 12, 2);
	await page.waitForTimeout(800);
	expect(await homeFlow(page), "e resta aggiornata").toBeCloseTo(flow - 12, 2);
	await back(page);
	await expect(page).toHaveURL(/\/conti$/);

	await open(page, `/viaggi/${trip}`);
	await open(page, `/viaggi/${trip}/tappe`);
	const stops = await place(page);
	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	const stop = page.getByRole("dialog", { name: "Nuova tappa" });
	await stop.getByLabel("Dove", { exact: true }).fill("Kyoto");
	await stop.getByRole("button", { name: "Salva tappa" }).click();
	await expect(stop).toHaveCount(0);
	await expect(page.getByRole("button", { name: /Kyoto/ })).toBeVisible();
	await expect.poll(() => place(page)).toBe(stops);
	await back(page);
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}$`));
});

/**
 * L'altra faccia della #328: la voce corrente si toglie solo se è quella del pannello.
 *
 * Controprova: `historyDepth()` che non guarda l'indirizzo (`mark() || (here?.depth ?? 0)`): dalla
 * pagina nuova si torna da soli a quella di prima.
 */
test("una navigazione partita col pannello aperto non viene annullata", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	await page.getByRole("button", { name: "Nuova spesa" }).click();
	const sheet = page.getByRole("dialog", { name: "Nuova categoria" });
	await expect(sheet).toBeVisible();
	// Dallo script: sotto un pannello la barra è inerte, e un dito non ci arriva.
	await page.evaluate(() => document.querySelector<HTMLElement>('a[href="/conti"]')!.click());
	await expect(sheet).toHaveCount(0);
	await expect(page).toHaveURL(/\/conti$/);
	await page.waitForTimeout(500);
	await expect(page, "si resta dove si è andati").toHaveURL(/\/conti$/);
});

/**
 * ⚠️ Il difetto che custodisce (#316): la voce di un pannello chiuso si toglie con `history.go()`,
 * che è asincrono. Un pannello aperto prima che arrivasse credeva sua quella voce, e all'arrivo si
 * chiudeva da solo; aperto e richiuso, i passi indietro erano due, e si lasciava la pagina.
 *
 * Controprova: `sync()` senza `if (stepping !== null) return`.
 */
test("un pannello aperto mentre l'altro si chiude resta, e Indietro chiude solo lui", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni");
	await open(page, "/?conto=");
	const home = await place(page);
	const wizard = page.getByRole("dialog", { name: "Nuovo movimento" });

	await page.locator("[data-fab]").first().click();
	await expect(wizard).toBeVisible();
	await tapWhileClosing(page, ["Nuovo movimento"]);
	await expect(wizard, "il pannello nuovo resta").toBeVisible();
	expect(await place(page), "con una voce sola").toBe(home + 1);

	// Riaperto e richiuso mentre il passo è in volo: ne serve uno solo.
	await tapWhileClosing(page, ["Nuovo movimento", "Chiudi"]);
	await expect(wizard).toHaveCount(0);
	await expect(page).toHaveURL(/\/\?conto=$/);
	expect(await place(page)).toBe(home);

	await page.locator("[data-fab]").first().click();
	await tapWhileClosing(page, ["Nuovo movimento"]);
	await back(page);
	await expect(wizard).toHaveCount(0);
	await expect(page, "si chiude lui, e si resta sulla pagina").toHaveURL(/\/\?conto=$/);
	await back(page);
	await expect(page).toHaveURL(/\/impostazioni$/);

	// Uno sopra l'altro: quello sotto non se ne accorge.
	await open(page, "/impostazioni/categorie");
	await page.getByRole("button", { name: "Nuova spesa" }).click();
	const sheet = page.getByRole("dialog", { name: "Nuova categoria" });
	await sheet.getByLabel("Nome").fill("Libri");
	await sheet.getByRole("button", { name: "Tutte le icone" }).click();
	const library = page.getByRole("dialog", { name: "Scegli un'icona" });
	await expect(library).toBeVisible();
	await tapWhileClosing(page, ["Tutte le icone"]);
	await expect(library).toBeVisible();
	await back(page);
	await expect(library).toHaveCount(0);
	await expect(sheet.getByLabel("Nome")).toHaveValue("Libri");
	await back(page);
	await expect(sheet).toHaveCount(0);
	await expect(page).toHaveURL(/\/impostazioni\/categorie$/);
});

/**
 * ⚠️ Due pannelli chiusi in due momenti sono due passi indietro, e il secondo parte quando arriva
 * il primo: una navigazione chiesta lì veniva scartata, e si restava dov'eravamo (#328).
 *
 * Controprova: `whenModalEntryGone()` che si risolve al primo `popstate`.
 */
test("chiusi in due momenti il visore e il pannello sotto, la pagina chiesta si apre", async ({ page, account }) => {
	const s = await seedBasic(account);
	const [rule] = await account.rest<{ id: string }[]>("POST", "recurring_rules", {
		user_id: account.id,
		account_id: s.accounts.principale,
		category_id: s.cat("Spotify"),
		type: "abbonamento",
		amount: 11.99,
		frequency: "mensile",
		start_date: "2099-01-01",
		next_run: "2099-01-01",
	});
	await account.rest("POST", "transactions", {
		user_id: account.id,
		account_id: s.accounts.principale,
		category_id: s.cat("Spotify"),
		type: "abbonamento",
		amount: 11.99,
		date: todayNoon(),
		recurring_rule_id: rule.id,
	});
	await login(page, account);
	await open(page, "/?conto=");

	await page.getByRole("button", { name: /Spotify/ }).first().click();
	const movement = page.getByRole("dialog", { name: "Modifica movimento" });
	await movement.locator('input[type="file"]').setInputFiles({ name: "scontrino.png", mimeType: "image/png", buffer: PNG_1X1 });
	await movement.getByRole("button", { name: "Apri a schermo intero" }).click();
	await expect(page.getByRole("dialog", { name: "Ricevuta" })).toBeVisible();

	await tapWhileClosing(page, ["Modifica la ricorrenza"]);
	const sheet = page.getByRole("dialog", { name: "Modifica ricorrenza" });
	await expect(sheet, "la regola si apre").toBeVisible();
	await page.waitForTimeout(500);
	await expect(page).toHaveURL(new RegExp(`/impostazioni/ricorrenti\\?regola=${rule.id}$`));
});
