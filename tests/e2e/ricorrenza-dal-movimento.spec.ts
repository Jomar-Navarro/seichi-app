import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, todayNoon } from "./support/seed";

/**
 * Da un movimento generato si arriva alla SUA regola (#222).
 *
 * ⚠️ Il difetto che custodisce: il pannello «Modifica movimento» di un
 * movimento generato da una ricorrenza non portava da nessuna parte. Per
 * cambiare importo o frequenza della regola bisognava sapere che esiste
 * Impostazioni › Ricorrenti, e ritrovarla lì.
 *
 * E i difetti che la strada scelta poteva introdurre:
 *   - il parametro `?regola=` è un'istruzione dall'URL: un id falso o non
 *     dell'utente non apre niente e non rompe la pagina;
 *   - eseguita l'istruzione, il parametro si toglie: ricaricando, la regola già
 *     chiusa non si riapre;
 *   - dopo il salvataggio la lista mostra l'importo NUOVO (la pulizia dell'URL
 *     non deve scavalcare il refresh del pannello);
 *   - la regola cambia, il movimento già generato no.
 *
 * Controprove (dichiarate prima di eseguirle):
 *   c1 · in `RecurringManager` inizializzare `editing` a `null` (ignorare il
 *        parametro): il primo test cade su «il pannello della regola è aperto»;
 *   c2 · in `closeEditing()` non togliere il parametro (togliere le righe dopo
 *        `setEditing(null)`): il primo test cade su «l'URL non porta più
 *        ?regola»;
 *   c3 · in `TransactionForm` mostrare la riga anche senza regola
 *        (`transaction?.id` al posto di `transaction?.recurring_rule_id`): il
 *        secondo test cade su «un movimento senza regola non la offre».
 *
 * La regola e il movimento generato si scrivono via REST col token
 * dell'utente: il movimento porta `recurring_rule_id`, come quelli del job.
 */

test("dal movimento generato si apre la sua regola, la si modifica, e il movimento resta com'è", async ({ page, account }) => {
	const s = await seedBasic(account);
	const [rule] = await account.rest<{ id: string }[]>("POST", "recurring_rules", {
		user_id: account.id,
		account_id: s.accounts.principale,
		category_id: s.cat("Spotify"),
		type: "abbonamento",
		amount: 11.99,
		frequency: "mensile",
		start_date: todayNoon(30).slice(0, 10),
		next_run: todayNoon(-1).slice(0, 10),
	});
	const [tx] = await account.rest<{ id: string }[]>("POST", "transactions", {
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
	await expect(movement).toBeVisible();
	// In modifica il pannello si apre sui dettagli (30d), dove sta il collegamento.
	const hint = "Le modifiche alla ricorrenza valgono per i prossimi movimenti: questo resta com'è.";
	await expect(movement.getByText(hint)).toBeVisible();
	const link = movement.getByRole("button", { name: "Modifica la ricorrenza" });
	// Lo screen reader la legge col bottone, non come un testo staccato.
	await expect(link).toHaveAccessibleDescription(hint);
	await link.click();

	// Il pannello del movimento è chiuso, e quello della regola è aperto.
	await expect(movement).toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`/impostazioni/ricorrenti\\?regola=${rule.id}$`));
	const sheet = page.getByRole("dialog", { name: "Modifica ricorrenza" });
	await expect(sheet, "il pannello della regola è aperto").toBeVisible();
	const amount = sheet.locator("input[inputmode=decimal]");
	await expect(amount).toHaveValue("11,99");

	await amount.fill("13,49");
	await sheet.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(sheet).toHaveCount(0);

	// Eseguita l'istruzione, il parametro se ne va.
	await expect(page, "l'URL non porta più ?regola").toHaveURL(/\/impostazioni\/ricorrenti$/);
	// La lista ha l'importo nuovo: la pulizia dell'URL non ha scavalcato il refresh.
	await expect(page.getByText("€ 13,49")).toBeVisible();

	const [saved] = await account.rest<{ amount: number }[]>("GET", `recurring_rules?select=amount&id=eq.${rule.id}`);
	expect(Number(saved.amount)).toBe(13.49);
	const [generated] = await account.rest<{ amount: number }[]>("GET", `transactions?select=amount&id=eq.${tx.id}`);
	expect(Number(generated.amount), "il movimento già generato resta com'è").toBe(11.99);

	// Ricaricando, la regola già chiusa non si riapre.
	await page.reload();
	await expect(page.getByText("€ 13,49")).toBeVisible();
	await expect(page.getByRole("dialog", { name: "Modifica ricorrenza" })).toHaveCount(0);
});

/**
 * La lista delle ricorrenti dice «Oggi» e «Ieri» secondo il giorno del BROWSER.
 *
 * ⚠️ Il difetto che custodisce: li calcolava con `new Date()` anche nel render
 * del server, che è in UTC. A Roma dopo mezzanotte i due testi non coincidevano
 * e React buttava via la pagina resa dal server (errore #418): i due scenari di
 * questo file che aprono la lista cadevano in CI solo a quell'ora.
 *
 * Per non dipendere dall'ora in cui gira, il browser sta in un fuso dove adesso
 * è un altro giorno rispetto a UTC: quattordici ore avanti dalle 10 UTC, dodici
 * indietro prima.
 *
 * Controprova: in `RecurringManager` dare a `formatDate` il giorno di chi rende
 * (`todayLocalISO()`) invece di `useClientToday()`: cade su «eccezioni non
 * gestite nella pagina», con l'errore #418.
 */
const AHEAD = new Date().getUTCHours() >= 10;

test.describe("con il browser in un altro giorno rispetto al server", () => {
	test.use({ timezoneId: AHEAD ? "Pacific/Kiritimati" : "Etc/GMT+12" });

	test("la prossima data di una ricorrenza segue il giorno del browser", async ({ page, account }) => {
		const s = await seedBasic(account);
		// Il giorno del server: per il browser è già ieri, oppure è domani.
		const serverToday = new Date().toISOString().slice(0, 10);
		// E quello del browser, che è l'unico «Oggi» da leggere.
		const browserToday = new Date(Date.now() + (AHEAD ? 14 : -12) * 3_600_000).toISOString().slice(0, 10);
		expect(browserToday, "i due giorni sono davvero diversi").not.toBe(serverToday);
		const rule = (category: "Spotify" | "Alimentari", type: string, next_run: string) => ({
			user_id: account.id,
			account_id: s.accounts.principale,
			category_id: s.cat(category),
			type,
			amount: 11.99,
			frequency: "mensile",
			start_date: next_run,
			next_run,
		});
		await account.rest("POST", "recurring_rules", [
			rule("Spotify", "abbonamento", serverToday),
			rule("Alimentari", "spesa", browserToday),
		]);

		await login(page, account);
		await open(page, "/impostazioni/ricorrenti");
		const card = (name: string) => page.locator(".card-shadow-ring").filter({ hasText: name });
		await expect(card("Alimentari")).toContainText("Oggi");
		await expect(card("Spotify")).toBeVisible();
		await expect(card("Spotify")).not.toContainText("Oggi");
		if (AHEAD) await expect(card("Spotify")).toContainText("Ieri");
	});
});

// I gemelli: un movimento senza regola non offre il collegamento, e un
// parametro che non indica una regola dell'utente non apre niente.
test("un movimento senza regola non la offre, e un ?regola= sbagliato non apre niente", async ({ page, account }) => {
	const s = await seedBasic(account);
	await account.rest("POST", "transactions", {
		user_id: account.id,
		account_id: s.accounts.principale,
		category_id: s.cat("Ristoranti"),
		type: "spesa",
		amount: 23,
		date: todayNoon(),
	});
	await account.rest("POST", "recurring_rules", {
		user_id: account.id,
		account_id: s.accounts.principale,
		category_id: s.cat("Spotify"),
		type: "abbonamento",
		amount: 11.99,
		frequency: "mensile",
		start_date: todayNoon(-1).slice(0, 10),
		next_run: todayNoon(-1).slice(0, 10),
	});

	await login(page, account);
	await open(page, "/?conto=");
	await page.getByRole("button", { name: /Ristoranti/ }).first().click();
	const movement = page.getByRole("dialog", { name: "Modifica movimento" });
	await expect(movement).toBeVisible();
	// Il form c'è davvero: senza, l'assenza qui sotto sarebbe vera anche sul
	// passo dell'importo, e il gemello non proverebbe niente.
	await expect(movement.getByText("Descrizione")).toBeVisible();
	await expect(
		movement.getByRole("button", { name: "Modifica la ricorrenza" }),
		"un movimento senza regola non la offre",
	).toHaveCount(0);

	for (const bad of ["00000000-0000-4000-d000-000000000999", "affitto"]) {
		await open(page, `/impostazioni/ricorrenti?regola=${bad}`);
		// La lista c'è (la regola dell'utente), e nessun pannello si apre.
		await expect(page.getByText("Spotify").first()).toBeVisible();
		await expect(page.getByRole("dialog", { name: "Modifica ricorrenza" })).toHaveCount(0);
	}
});

/*
 * Ricaricando con `?regola=` il pannello nasceva durante l'idratazione e restava `inert`:
 * si vedeva, e non si poteva né usare né chiudere (trovato con la #305). Controprova: togliere
 * `hydrated` da `RecurringManager`, e la X non si lascia toccare.
 */
test("ricaricando la pagina il pannello della regola si usa", async ({ page, account }) => {
	const s = await seedBasic(account);
	const [rule] = await account.rest<{ id: string }[]>("POST", "recurring_rules", {
		user_id: account.id,
		account_id: s.accounts.principale,
		category_id: s.cat("Spotify"),
		type: "abbonamento",
		amount: 11.99,
		frequency: "mensile",
		start_date: todayNoon(-1).slice(0, 10),
		next_run: todayNoon(-1).slice(0, 10),
	});
	await login(page, account);
	await open(page, `/impostazioni/ricorrenti?regola=${rule.id}`);
	const sheet = page.getByRole("dialog", { name: "Modifica ricorrenza" });
	await sheet.getByRole("button", { name: "Chiudi" }).click({ timeout: 10_000 });
	await expect(sheet).toHaveCount(0);
});
