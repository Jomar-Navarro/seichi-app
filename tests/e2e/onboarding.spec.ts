import type { Page } from "@playwright/test";
import { deleteUser, passwordToken, restAs, testEmail, testPassword, userIdOf, type TestAccount } from "./support/accounts";
import { newMovement } from "./support/app";
import { localSql } from "./support/db";
import { expect, leave, login, open, test } from "./support/fixtures";
import { insertMovements } from "./support/seed";

/**
 * Registrazione dal form vero e onboarding, con l'abbandono a metà.
 *
 * ⚠️ Il difetto che custodisce (review della 20a): il primo conto nasceva a
 * `/category`, un passo DOPO `/preference`, che scrive `profiles.currency` —
 * il cancello dell'onboarding. Chi abbandonava in mezzo entrava nell'app senza
 * conti, e con `account_id` NOT NULL il form del movimento diceva «Serve un
 * conto» per sempre. L'invariante va stabilita dove il cancello scatta.
 *
 * Controprova: togliere `ensureFirstAccount()` da `savePreferences()`.
 *
 * Il dispositivo ha già il cookie della valuta di qualcun altro, la cui sessione
 * è scaduta senza «Esci»: col cookie il proxy non legge il profilo, e chi si
 * registra lì non tornerebbe mai a /start (#294).
 * Controprova (c7): togliere `clearCurrencyCookie()` da `signup()`: cade su «la
 * valuta di un altro non fa saltare l'onboarding».
 */
test("registrazione, abbandono dopo le preferenze, poi fine dell'onboarding", async ({ page }) => {
	const email = testEmail();
	const password = testPassword();
	try {
		await open(page, "/sign?tab=signup");
		await page.context().addCookies([{ name: "seichi-currency", value: "USD", url: page.url() }]);
		await page.fill('input[name="name"]', "Prova");
		await page.fill('input[name="surname"]', "Onboarding");
		await page.fill('input[name="email"]', email);
		await page.fill('input[name="password"]', password);
		await page.fill('input[name="confirm-password"]', password);
		await page.check("#privacy");
		await page.locator("form").getByRole("button", { name: "Crea account" }).click();
		await page.waitForURL(/\/start$/);
		await open(page, "/");
		await expect(page, "la valuta di un altro non fa saltare l'onboarding").toHaveURL(/\/start$/);

		await page.getByRole("link", { name: "Inizia" }).filter({ visible: true }).first().click();
		await page.waitForURL(/\/preference$/);
		await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();
		await page.waitForURL(/\/category$/);

		// A zero scelte il bottone è spento e lo dice (30g): la stessa regola che il
		// server ripete in `saveCategories()`.
		await expect(page.getByRole("button", { name: "Scegli almeno una categoria" }).filter({ visible: true }).first()).toBeDisabled();

		// L'abbandono: niente categorie, si va in home dall'indirizzo.
		await open(page, "/");
		await expect(page).toHaveURL(/\/$/);
		await page.locator("[data-fab]").first().click();
		await page.getByRole("button", { name: /^Spesa/ }).first().click();
		await page.getByRole("button", { name: "1", exact: true }).filter({ visible: true }).last().click();
		await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();
		await expect(page.getByText("Conto principale").filter({ visible: true }).first()).toBeVisible();
		await expect(page.getByText(/Serve un conto per registrare un movimento/)).toHaveCount(0);

		// Chi torna a finire: l'invito del form chiude il pannello e porta a
		// `/category`, senza digitare un indirizzo (#294).
		await page.getByRole("dialog", { name: "Nuovo movimento" }).getByRole("button", { name: "Scegli le categorie" }).click();
		await page.waitForURL(/\/category$/);
		await page.getByText("Alimentari", { exact: true }).filter({ visible: true }).first().click();
		await page.getByRole("button", { name: /^Entra in Seichi/ }).filter({ visible: true }).first().click();
		await page.waitForURL((u) => u.pathname === "/");

		const { access_token, user } = await passwordToken(email, password);
		const rest = restAs(access_token);
		const [profile] = await rest<{ currency: string; language: string; full_name: string }[]>(
			"GET",
			`profiles?id=eq.${user.id}&select=currency,language,full_name`,
		);
		expect(profile).toEqual({ currency: "EUR", language: "it", full_name: "Prova Onboarding" });
		const accounts = await rest<{ name: string }[]>("GET", "accounts?select=name");
		expect(accounts).toEqual([{ name: "Conto principale" }]);
		const cats = await rest<{ name: string; type: string }[]>("GET", "categories?select=name,type");
		expect(cats).toEqual([{ name: "Alimentari", type: "spesa" }]);
	} finally {
		// Nato dal form, non dalla fixture: lo si elimina qui. Se la registrazione
		// non è arrivata in fondo, l'account non c'è e il login lo dice.
		await leave(page);
		const id = await userIdOf(email, password);
		if (id) await deleteUser(id);
	}
});

/**
 * Completare l'onboarding una seconda volta AGGIUNGE le categorie che mancano
 * e non ne cancella nessuna (#116).
 *
 * ⚠️ Il difetto che custodisce: `saveCategories()` cancellava tutte le
 * categorie dell'utente e reinseriva le scelte. Con la FK dei movimenti in
 * cascata, toccare «Completa» su una `/category` rimasta aperta cancellava
 * ogni movimento — budget, obiettivi e ricevute con loro — senza conferma.
 * La pagina si prepara aperta PRIMA che esistano categorie (il layout rimanda
 * in home chi ha finito), e i dati nascono intanto: è il caso della scheda
 * dimenticata aperta.
 *
 * Controprova: in `saveCategories()` cancellare le categorie dell'utente
 * prima di inserire le scelte.
 */
test("completare di nuovo l'onboarding non cancella i movimenti", async ({ page, account }) => {
	await account.rest("PATCH", `profiles?id=eq.${account.id}`, { currency: "EUR", language: "it" });
	const [conto] = await account.rest<{ id: string }[]>("POST", "accounts", { user_id: account.id, name: "Conto principale", type: "corrente", initial_balance: 0 });
	await login(page, account);
	await open(page, "/category");

	// Mentre la pagina resta aperta, l'app viene usata.
	const cats = await account.rest<{ id: string; name: string }[]>("POST", "categories", [
		{ user_id: account.id, name: "Alimentari", icon: "ShoppingCart", color: "aka", type: "spesa" },
		{ user_id: account.id, name: "Stipendio", icon: "Banknote", color: "midori", type: "entrata" },
	]);
	const cat = (n: string) => cats.find((c) => c.name === n)!.id;
	await insertMovements(account, [
		{ type: "spesa", amount: 40, account_id: conto.id, category_id: cat("Alimentari") },
		{ type: "entrata", amount: 1000, account_id: conto.id, category_id: cat("Stipendio") },
	]);

	await page.getByText("Alimentari", { exact: true }).filter({ visible: true }).first().click();
	await page.getByText("Ristoranti", { exact: true }).filter({ visible: true }).first().click();
	await page.getByRole("button", { name: /^Entra in Seichi/ }).filter({ visible: true }).first().click();
	await page.waitForURL((u) => u.pathname === "/");

	const movements = await account.rest<unknown[]>("GET", "transactions?select=id");
	expect(movements).toHaveLength(2);
	const names = (await account.rest<{ name: string }[]>("GET", "categories?select=name&order=name")).map((c) => c.name);
	// «Alimentari» c'era già: non si duplica. «Ristoranti» mancava: si aggiunge.
	expect(names).toEqual(["Alimentari", "Ristoranti", "Stipendio"]);
});

/** La card dei primi passi in home, e il pannello del movimento: i due posti dell'invito. */
const firstSteps = (page: Page) => page.getByRole("region", { name: "Primi passi" });
const wizard = (page: Page) => page.getByRole("dialog", { name: "Nuovo movimento" });

/**
 * Chi non ha mai cominciato l'onboarding ci torna da ogni pagina dell'app (#294).
 *
 * ⚠️ Il difetto che custodisce: a `/start` ci mandava solo il login. Chi ne
 * usciva dall'indirizzo, o riaprendo la PWA, restava nell'app senza valuta e
 * senza conto, e nessuno gli indicava la porta.
 *
 * Controprova (c1): togliere il rimando da `updateSession()`: cade su «dalla home
 * si torna a /start».
 * Controprova (c2): togliere il controllo del metodo da `gateAppliesTo()`: cade
 * su «una server action non si rimanda».
 */
test("senza valuta ogni pagina riporta a /start, finché l'onboarding non è fatto", async ({ page, account }) => {
	await login(page, account);
	await expect(page).toHaveURL(/\/start$/);

	await open(page, "/?conto=");
	await expect(page, "dalla home si torna a /start, e l'indirizzo è pulito").toHaveURL(/\/start$/);
	await open(page, "/impostazioni/categorie");
	await expect(page, "e da una sottopagina").toHaveURL(/\/start$/);

	// Chi si è registrato per sbaglio se ne va senza configurare niente.
	await open(page, "/impostazioni/elimina");
	await expect(page, "l'eliminazione resta raggiungibile").toHaveURL(/\/impostazioni\/elimina$/);
	await expect(page.getByRole("heading", { name: "Elimina il tuo account" })).toBeVisible();

	// Una server action è una POST all'indirizzo della pagina. L'id è inventato:
	// il server risponde che non la conosce, ed è LUI a rispondere, non il proxy.
	const get = await page.request.get("/", { maxRedirects: 0 });
	expect(get.status(), "il gemello: la stessa pagina, letta, si rimanda").toBe(307);
	const post = await page.request.post("/", { maxRedirects: 0, headers: { "next-action": "0".repeat(42) }, data: "[]" });
	expect(post.headers().location, "una server action non si rimanda").toBeUndefined();

	await open(page, "/");
	await page.getByRole("link", { name: "Inizia" }).filter({ visible: true }).first().click();
	await page.waitForURL(/\/preference$/);
	await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();
	await page.waitForURL(/\/category$/);
	await page.getByText("Alimentari", { exact: true }).filter({ visible: true }).first().click();
	await page.getByRole("button", { name: /^Entra in Seichi/ }).filter({ visible: true }).first().click();
	await page.waitForURL((u) => u.pathname === "/");
	await open(page, "/impostazioni/categorie");
	await expect(page, "finito l'onboarding non si torna più indietro").toHaveURL(/\/impostazioni\/categorie$/);
});

/**
 * Da /start si esce (#294). Il rimando toglie il menu del profilo a chi non ha
 * finito: senza un'uscita lì, chi è entrato con l'account sbagliato dovrebbe
 * configurarlo per poterlo lasciare.
 *
 * Controprova (c8): togliere il modulo da `/start`.
 */
test("da /start si può uscire", async ({ page, account }) => {
	await login(page, account);
	await expect(page).toHaveURL(/\/start$/);
	await page.getByRole("button", { name: "Esci", exact: true }).click();
	await page.waitForURL(/\/welcome$/);
	await open(page, "/");
	await expect(page, "la sessione è finita davvero").toHaveURL(/\/welcome$/);
});

/**
 * Da /start si elimina l'account, senza configurarlo e senza digitare un
 * indirizzo (#313). L'account non ha né valuta né conto: è lo stato in cui
 * l'eliminazione non aveva uno scenario.
 *
 * Controprova: togliere il link da `/start`.
 */
test("da /start si può eliminare l'account", async ({ page, account }) => {
	await login(page, account);
	await expect(page).toHaveURL(/\/start$/);
	const link = page.getByRole("link", { name: "Elimina il tuo account" });
	await link.click();
	await page.waitForURL(/\/impostazioni\/elimina$/);

	// Chi ci ripensa torna dov'era, non in un'app che non può usare.
	await page.getByRole("button", { name: "Annulla" }).click();
	await expect(page, "Annulla riporta a /start").toHaveURL(/\/start$/);

	await link.click();
	await page.waitForURL(/\/impostazioni\/elimina$/);
	await page.getByRole("button", { name: "Continua", exact: true }).click();
	await page.getByPlaceholder("il tuo indirizzo email").fill(account.email);
	await page.locator('input[name="current-password"]').fill(account.password);
	await page.getByRole("button", { name: "Elimina definitivamente" }).click();
	await page.waitForURL(/\/welcome/);
	expect(await userIdOf(account.email, account.password), "l'account non esiste più").toBeNull();
});

/** La lettura del profilo di questo account fallisce, e solo la sua. */
function breakProfile(account: TestAccount) {
	const name = `e2e_profilo_${account.id.replace(/-/g, "_")}`;
	localSql(`
		create function public.${name}(uid uuid) returns boolean language plpgsql as $$
		begin
			if uid = '${account.id}' then raise exception 'e2e: profilo illeggibile'; end if;
			return true;
		end $$;
		grant execute on function public.${name}(uuid) to authenticated;
		create policy ${name} on public.profiles as restrictive for select to authenticated
			using (public.${name}(id));
	`);
	return () => localSql(`drop policy if exists ${name} on public.profiles; drop function if exists public.${name}(uuid);`);
}

/**
 * Un profilo che non si legge non è un onboarding da fare (#116, #294).
 *
 * ⚠️ Il difetto che custodisce: un rimando su un guasto manderebbe a rifare
 * l'onboarding chi l'ha finito, e una volta quella strada cancellava i dati.
 *
 * Controprova (c3): in `updateSession()` guardare `needsOnboarding(profile)` senza
 * `else`: cade su «una lettura fallita lascia passare».
 */
test("se il profilo non si legge, nessuno viene rimandato all'onboarding", async ({ page, account }) => {
	await login(page, account);
	await expect(page).toHaveURL(/\/start$/);

	const restore = breakProfile(account);
	try {
		const res = await page.request.get("/", { maxRedirects: 0 });
		expect(res.headers().location, "una lettura fallita lascia passare").toBeUndefined();
	} finally {
		restore();
	}
	// Il gemello: tornata la lettura, la stessa richiesta si rimanda.
	const res = await page.request.get("/", { maxRedirects: 0 });
	expect(res.headers().location).toMatch(/\/start$/);
});

/**
 * Chi si è fermato prima delle categorie trova l'invito in tutti e due i posti:
 * la card in home e il form del movimento (#294, deciso con Jomar).
 *
 * ⚠️ «Zero categorie» vuol dire né di spesa né di entrata, non «nessuna del tipo a
 * schermo»: con una sola, `/category` rimanda in home, e l'invito porterebbe in
 * tondo. E un obiettivo, che è una categoria, non conta: è una voce dei primi
 * passi, e crearlo spegneva l'invito a chi non aveva ancora scelto niente.
 *
 * Controprove:
 *   c4 · in `loadFirstSteps()` passare sempre `false`: cade su «l'invito in home»;
 *   c5 · in `TransactionForm` togliere il blocco `noCategories`: cade su «l'invito
 *        nel form»;
 *   c6 · in `useNoCategoriesAtAll()` restituire `ask`, cioè guardare solo il
 *        tipo a schermo: cade su «con una categoria di un altro tipo niente
 *        invito»;
 *   c9 · aggiungere `"risparmio"` a `ONBOARDING_CATEGORY_TYPES`: cade su «un
 *        obiettivo non è una categoria scelta».
 */
test("a zero categorie l'invito è in home e nel form, e sparisce con la prima", async ({ page, account }) => {
	await account.rest("PATCH", `profiles?id=eq.${account.id}`, { currency: "EUR", language: "it" });
	await account.rest("POST", "accounts", { user_id: account.id, name: "Conto principale", type: "corrente", initial_balance: 0 });
	await login(page, account);

	await open(page, "/?conto=");
	const invite = firstSteps(page).getByRole("link", { name: "Scegli le categorie" });
	await expect(invite, "l'invito in home").toBeVisible();
	await expect(firstSteps(page).getByRole("heading", { name: "Completa la configurazione" })).toBeVisible();
	await expect(invite).toHaveAttribute("href", "/category");

	await newMovement(page, "Spesa", "12");
	const formInvite = wizard(page).getByRole("button", { name: "Scegli le categorie" });
	await expect(formInvite, "l'invito nel form").toBeVisible();
	await expect(formInvite).toBeInViewport();
	await expect(formInvite).toHaveAccessibleDescription(/^Mancano le categorie/);

	// Un obiettivo non finisce l'onboarding: gli inviti restano, e la porta è aperta.
	await account.rest("POST", "categories", [
		{ user_id: account.id, name: "Vacanza", icon: "PiggyBank", color: "kin", type: "risparmio", target_amount: 500 },
	]);
	await open(page, "/?conto=");
	await expect(invite, "un obiettivo non è una categoria scelta").toBeVisible();
	await newMovement(page, "Spesa", "12");
	await expect(formInvite, "nemmeno per il form").toBeVisible();
	await formInvite.click();
	await page.waitForURL(/\/category$/);
	await expect(page.getByRole("button", { name: "Scegli almeno una categoria" }).filter({ visible: true }).first()).toBeVisible();

	// Una sola categoria, e di un altro tipo: l'onboarding è finito.
	await account.rest("POST", "categories", [
		{ user_id: account.id, name: "Stipendio", icon: "Banknote", color: "midori", type: "entrata" },
	]);
	await open(page, "/?conto=");
	await expect(firstSteps(page).getByRole("heading", { name: "Imposta il saldo iniziale del conto" })).toBeVisible();
	await expect(invite, "in home l'invito non c'è più").toHaveCount(0);

	// Si aspetta che la lettura del form sia arrivata: un'assenza è vera anche prima.
	const asked = page.waitForResponse((r) => /\/rest\/v1\/categories\?select=id&/.test(r.url()));
	await newMovement(page, "Spesa", "12");
	await asked;
	await expect(wizard(page).getByText("Seleziona categoria")).toBeVisible();
	await expect(formInvite, "con una categoria di un altro tipo niente invito").toHaveCount(0);
});
