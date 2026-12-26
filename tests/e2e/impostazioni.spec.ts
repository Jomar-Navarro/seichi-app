import type { Page, Route } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { localSql } from "./support/db";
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

/**
 * I moduli dell'account quando l'action non risponde (#341).
 *
 * ⚠️ Il difetto che custodisce: senza `catch` l'eccezione arrivava a
 * `error.tsx`, che portava via il modulo con ciò che si era scritto.
 *
 * Controprova: togliere `try`/`catch` da `PasswordChangeForm`, `EmailChangeForm`
 * (tutti e due i passi) e `DeleteAccountFlow`: cadono i tre scenari, sulla frase
 * che non c'è e sulla pagina d'errore al posto dei campi.
 */
test.describe("quando l'action non risponde", () => {
	/** Un 500 a ogni server action (test.md 7): con `abort()` Next la ripeterebbe. */
	const down = (route: Route) =>
		route.request().headers()["next-action"] ? route.fulfill({ status: 500, body: "" }) : route.fallback();

	const said = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });

	/**
	 * La rete cade con la prima action, non prima: se fallisse un'altra richiesta, il modulo la
	 * troverebbe già giù e non la manderebbe. Restituisce come farla tornare.
	 */
	async function dropsWithAction(page: Page) {
		let down: boolean | null = null;
		await page.route("**/*", (route) => {
			down ??= route.request().headers()["next-action"] ? true : null;
			return down ? route.abort("connectionreset") : route.fallback();
		});
		return () => void (down = false);
	}

	async function at(page: Page, account: TestAccount, path: string) {
		await seedBasic(account);
		await login(page, account);
		await open(page, path);
		await page.waitForLoadState("networkidle");
	}

	async function fillPasswords(page: Page, account: TestAccount, next: string) {
		await page.locator('input[name="current-password"]').fill(account.password);
		await page.locator('input[name="new-password"]').fill(next);
		await page.locator('input[name="confirm-password"]').fill(next);
	}

	test("password: la frase accanto al bottone, e i campi restano", async ({ page, account }) => {
		await at(page, account, "/impostazioni/password");
		const next = `${account.password}-Nuova9`;
		await fillPasswords(page, account, next);
		await page.route("**/*", down);
		await page.getByRole("button", { name: "Aggiorna password" }).click();

		await expect(said(page, "non sappiamo se la password è cambiata")).toBeInViewport();
		await expect(page.locator('input[name="current-password"]')).toHaveValue(account.password);
		await expect(page.locator('input[name="new-password"]')).toHaveValue(next);
		await expect(page.locator('input[name="confirm-password"]')).toHaveValue(next);
		await expect(page.getByRole("button", { name: "Aggiorna password" })).toBeEnabled();
	});

	test("email, i due passi: la frase, i campi restano, e al nuovo invio la frase se ne va", async ({ page, account }) => {
		await at(page, account, "/impostazioni/email");
		const password = page.locator('input[name="current-password"]');
		await password.fill(account.password);
		await page.route("**/*", down);
		await page.getByRole("button", { name: "Continua" }).click();
		await expect(said(page, "Il servizio non ha risposto.")).toBeInViewport();
		await expect(password).toHaveValue(account.password);

		await page.unroute("**/*");
		await page.getByRole("button", { name: "Continua" }).click();
		const address = page.locator('input[type="email"]');
		const next = `nuova-${account.email}`;
		await address.fill(next);
		await page.route("**/*", down);
		await page.getByRole("button", { name: "Invia richiesta" }).click();
		await expect(said(page, "non sappiamo se la richiesta è partita")).toBeInViewport();
		await expect(address).toHaveValue(next);

		// Il secondo invio si trattiene: la frase di prima è già tolta.
		await page.unroute("**/*");
		const held: Route[] = [];
		await page.route("**/*", (route) => (route.request().headers()["next-action"] ? void held.push(route) : route.fallback()));
		await page.getByRole("button", { name: "Invia richiesta" }).click();
		await expect.poll(() => held.length).toBe(1);
		await expect(page.getByRole("alert").filter({ hasText: "Il servizio" })).toHaveCount(0);
		await held[0].continue();
		await expect(page.getByText("Controlla la tua email")).toBeVisible();
	});

	test("eliminazione: la frase, i campi restano, e l'account c'è ancora", async ({ page, account }) => {
		await at(page, account, "/impostazioni/elimina");
		await page.getByRole("button", { name: "Continua" }).click();
		const email = page.getByPlaceholder("il tuo indirizzo email");
		await email.fill(account.email);
		await page.locator('input[name="current-password"]').fill(account.password);
		await page.route("**/*", down);
		await page.getByRole("button", { name: "Elimina definitivamente" }).click();

		await expect(said(page, "non sappiamo se l'account è stato eliminato")).toBeInViewport();
		await expect(email).toHaveValue(account.email);
		await expect(page.locator('input[name="current-password"]')).toHaveValue(account.password);
		await expect(page.getByRole("button", { name: "Elimina definitivamente" })).toBeEnabled();
		await page.unroute("**/*");
		await open(page, "/");
		await expect(page, "la sessione e l'account ci sono ancora").toHaveURL(/\/$/);
	});

	/**
	 * L'account è eliminato, e la risposta si perde. Ripetere l'eliminazione, da sé o perché la
	 * ripete Next, deve portare dove avrebbe portato la prima. Il browser non ha visto i cookie
	 * che quella risposta toglieva, ma `route.fetch()` li applica: si rimettono.
	 *
	 * Controprova: `deleteAccount()` senza il ramo `gone`: cadono tutti e due, su «Non autenticato».
	 */
	for (const { how, lose, tapAgain } of [
		{ how: "il servizio risponde male e si riprova", lose: (route: Route) => route.fulfill({ status: 500, body: "" }), tapAgain: true },
		{ how: "la rete cade e la ripete Next", lose: (route: Route) => route.abort("connectionreset"), tapAgain: false },
	]) {
		test(`eliminazione riuscita con la risposta persa, ${how}: si arriva al benvenuto`, async ({ page, account, context }) => {
			await at(page, account, "/impostazioni/elimina");
			await page.getByRole("button", { name: "Continua" }).click();
			await page.getByPlaceholder("il tuo indirizzo email").fill(account.email);
			await page.locator('input[name="current-password"]').fill(account.password);

			const cookies = await context.cookies();
			const lost: (string | undefined)[] = [];
			await page.route("**/*", async (route) => {
				if (!route.request().headers()["next-action"] || lost.length > 0) return route.fallback();
				const reply = await route.fetch({ maxRedirects: 0 });
				lost.push(reply.headers()["x-action-redirect"]);
				await context.addCookies(cookies);
				await lose(route);
			});
			const remove = page.getByRole("button", { name: "Elimina definitivamente" });
			await remove.click();
			if (tapAgain) {
				await expect(said(page, "non sappiamo se l'account è stato eliminato")).toBeInViewport();
				await remove.click();
			}

			await expect(page).toHaveURL(/\/welcome/);
			expect(lost, "la prima l'aveva eliminato, e nessuno l'ha saputo").toEqual([expect.stringContaining("/welcome")]);
		});
	}

	/**
	 * Senza rete un'action non fallisce: Next la tiene in sospeso, e la manda da sé al ritorno,
	 * anche ore dopo. Una password o un'eliminazione no:
	 * - se la rete manca già, il modulo lo dice sul posto, e parte solo ciò che si tocca di nuovo;
	 * - se cade a richiesta partita la ripete Next, e accanto al bottone si legge perché aspetta.
	 *
	 * Controprova: togliere `if (isOffline)` dai tre moduli fa cadere i quattro «senza rete» e il campo;
	 * mostrare `error` al posto di `message`, i quattro «la rete cade a richiesta partita».
	 */
	const passwordField = (page: Page) => page.locator('input[name="current-password"]');
	const values = (page: Page) =>
		page.locator("input:visible").evaluateAll((all) => all.map((el) => (el as HTMLInputElement).value));
	for (const { what, path, fill, send, done } of [
		{
			what: "password",
			path: "/impostazioni/password",
			fill: (page: Page, account: TestAccount) => fillPasswords(page, account, `${account.password}-Nuova9`),
			send: "Aggiorna password",
			done: (page: Page) => expect(page.getByText("Password aggiornata")).toBeVisible(),
		},
		{
			what: "email, la verifica",
			path: "/impostazioni/email",
			fill: (page: Page, account: TestAccount) => passwordField(page).fill(account.password),
			send: "Continua",
			done: (page: Page) => expect(page.locator('input[type="email"]')).toBeVisible(),
		},
		{
			what: "email, la richiesta",
			path: "/impostazioni/email",
			fill: async (page: Page, account: TestAccount) => {
				await passwordField(page).fill(account.password);
				await page.getByRole("button", { name: "Continua" }).click();
				await page.locator('input[type="email"]').fill(`nuova-${account.email}`);
			},
			send: "Invia richiesta",
			done: (page: Page) => expect(page.getByText("Controlla la tua email")).toBeVisible(),
		},
		{
			what: "eliminazione",
			path: "/impostazioni/elimina",
			fill: async (page: Page, account: TestAccount) => {
				await page.getByRole("button", { name: "Continua" }).click();
				await page.getByPlaceholder("il tuo indirizzo email").fill(account.email);
				await passwordField(page).fill(account.password);
			},
			send: "Elimina definitivamente",
			done: (page: Page) => expect(page).toHaveURL(/\/welcome/),
		},
	]) {
		test(`${what}, senza rete: lo dice accanto al bottone, i campi restano e niente parte da sé`, async ({ page, account, context }) => {
			await at(page, account, path);
			await fill(page, account);
			const written = await values(page);
			expect(written.filter(Boolean).length, "c'è qualcosa di scritto").toBeGreaterThan(0);
			let sent = 0;
			page.on("request", (request) => void (sent += request.headers()["next-action"] ? 1 : 0));

			await context.setOffline(true);
			const button = page.getByRole("button", { name: send });
			await button.click();
			await expect(said(page, "Qui serve la connessione.")).toBeInViewport();
			await expect(button).toBeEnabled();
			expect(await values(page)).toEqual(written);

			await context.setOffline(false);
			await expect(page.getByText("Sei offline", { exact: true })).toHaveCount(0);
			await button.click();
			await done(page);
			expect(sent, "l'ha mandata solo il secondo tocco").toBe(1);
		});

		test(`${what}, la rete cade a richiesta partita: lo dice accanto al bottone, i campi restano e al ritorno si completa`, async ({ page, account }) => {
			await at(page, account, path);
			await fill(page, account);
			const written = await values(page);
			const comesBack = await dropsWithAction(page);
			await page.getByRole("button", { name: send }).click();
			await expect(said(page, "La connessione è caduta.")).toBeInViewport();
			expect(await values(page)).toEqual(written);

			comesBack();
			await done(page);
		});
	}

	/**
	 * Un campo rosso manda a controllare ciò che c'è scritto.
	 *
	 * Controprova: `invalid={Boolean(error)}` in `EmailChangeForm`: cade sulla rete che manca.
	 */
	test("email: il campo della password si colora se è sbagliata, non se manca la rete", async ({ page, account, context }) => {
		await at(page, account, "/impostazioni/email");
		const ring = () => passwordField(page).evaluate((el) => getComputedStyle(el.parentElement!).boxShadow);
		const go = page.getByRole("button", { name: "Continua" });
		await passwordField(page).fill("non-questa-9");
		const plain = await ring();

		await context.setOffline(true);
		await go.click();
		await expect(said(page, "Qui serve la connessione.")).toBeVisible();
		expect(await ring()).toBe(plain);

		await context.setOffline(false);
		await expect(page.getByText("Sei offline", { exact: true })).toHaveCount(0);
		await go.click();
		await expect(said(page, "Password non corretta")).toBeVisible();
		expect(await ring()).not.toBe(plain);
	});

	/**
	 * I cambi di password li conta un trigger su `auth.users`, solo per l'utente di questo test.
	 */
	test("password, la rete cade a richiesta partita: il bottone aspetta, e al ritorno cambia una volta sola", async ({ page, account }) => {
		await at(page, account, "/impostazioni/password");
		const name = `e2e_conta_password_${account.id.replaceAll("-", "")}`;
		const changes = (n: number) =>
			localSql(`do $$ declare n int; begin select count(*) into n from public.${name};
				if n <> ${n} then raise exception 'cambi della password: % invece di ${n}', n; end if; end $$;`);
		try {
			localSql(`
				create table public.${name} (at timestamptz default now());
				create function public.${name}() returns trigger language plpgsql security definer set search_path = '' as
					$$ begin insert into public.${name} default values; return new; end $$;
				create trigger ${name} after update on auth.users for each row
					when (old.id = '${account.id}'::uuid and old.encrypted_password is distinct from new.encrypted_password)
					execute function public.${name}();
			`);
			const next = `${account.password}-Nuova9`;
			await fillPasswords(page, account, next);
			const comesBack = await dropsWithAction(page);
			await page.getByRole("button", { name: "Aggiorna password" }).click();

			await expect(page.getByRole("button", { name: "Aggiornamento…" })).toBeDisabled();
			await expect(page.getByText("Sei offline", { exact: true })).toBeInViewport();
			await expect(page.getByRole("alert").filter({ hasText: "Il servizio" })).toHaveCount(0);
			changes(0);

			comesBack();
			await expect(page.getByText("Password aggiornata")).toBeVisible();
			changes(1);
		} finally {
			localSql(`drop trigger if exists ${name} on auth.users; drop function if exists public.${name}(); drop table if exists public.${name};`);
		}
	});
});
