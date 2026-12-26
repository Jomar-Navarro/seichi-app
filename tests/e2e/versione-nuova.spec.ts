import type { Page, Route } from "@playwright/test";
import { choose, newMovement } from "./support/app";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * Dopo un deploy, chi ha l'app aperta viene invitato a ricaricare (#301).
 *
 * ⚠️ Il difetto che custodisce: la scheda ha il codice vecchio, la server action
 * che chiama non esiste più sul server nuovo, e l'app diceva «riprova» — ma
 * riprovare non serve finché la pagina non si ricarica. E il difetto che la
 * correzione poteva introdurre: un avviso muto o intoccabile sotto un pannello,
 * o una pagina ricaricata con ciò che si stava scrivendo.
 *
 * Il rifiuto è quello vero: si cambia l'intestazione `next-action` con un id ben
 * formato e sconosciuto, e risponde il server.
 *
 * Controprova:
 *   c1 · in `noteUnrecognizedAction()` (`lib/new-version.ts`) rispondere subito
 *        `false`: i primi due scenari cadono sull'avviso che non c'è, il terzo
 *        resta verde;
 *   c2 · in `logClientError()` chiamarla senza `return`: i primi due cadono su
 *        «niente a Sentry»;
 *   c3 · in `useSignOut` togliere il `try`/`catch` attorno a `signOut()`: lo
 *        scenario della barra laterale cade sull'avviso, con la pagina d'errore
 *        di Next;
 *   c4 · togliere `onKeyDown` da `NewVersionNotice`: lo scenario del
 *        salvataggio cade dopo Esc.
 */

const NOTICE = "È disponibile una nuova versione di Seichi";
const NOTA = "Pane del forno 301";

/** L'avviso di versione nuova, non la regione degli annunci né la riga di `PwaStatus`. */
const notice = (page: Page) => page.locator("[data-dialog-keep-alive]").filter({ hasText: NOTICE });

/** La richiesta parte davvero, ma per un'action che il server non ha mai avuto. */
const unknownAction = (route: Route) =>
	route.continue({ headers: { ...route.request().headers(), "next-action": "0".repeat(42) } });

/** I rapporti che il browser manda verso Sentry (`/api/errori`). */
function reports(page: Page) {
	const sent: string[] = [];
	page.on("request", (r) => {
		if (r.url().endsWith("/api/errori")) sent.push(r.postData() ?? "");
	});
	return sent;
}

/** Il movimento scritto fino al bottone «Salva movimento», che non si tocca. */
async function writeMovement(page: Page) {
	await newMovement(page, "Spesa", "37,45");
	const wizard = page.getByRole("dialog", { name: "Nuovo movimento" });
	await choose(page, "Categoria", "Alimentari");
	await wizard.getByPlaceholder("Es. Trenord, Esselunga…").fill(NOTA);
	return wizard;
}

test("una lettura che il server non riconosce porta l'avviso, e «Ricarica» rimette in piedi la pagina", async ({ page, account }) => {
	await seedBasic(account);
	await account.rest("POST", "budgets", { user_id: account.id, category_id: null, period: "mensile", amount: 800, valid_from: "2026-01-01" });
	await login(page, account);

	// Solo la lettura dei budget, come nell'evento di Sentry: il suo corpo è il
	// solo orologio del client.
	let refused = 0;
	await page.route("**/transazioni*", async (route) => {
		if (!/^\[\{"today":"[\d-]+","tzOffsetMinutes":-?\d+\}\]$/.test(route.request().postData() ?? "")) return route.continue();
		refused++;
		return unknownAction(route);
	});
	const sent = reports(page);
	await open(page, "/transazioni");

	await expect(notice(page).getByText(NOTICE)).toBeInViewport();
	expect(refused).toBeGreaterThan(0);
	expect(sent, "niente a Sentry").toEqual([]);
	const budget = page.getByRole("region", { name: /^Budget/ });
	await expect(budget).toHaveCount(0);

	await page.unroute("**/transazioni*");
	await notice(page).getByRole("button", { name: "Ricarica" }).click();
	await expect(budget).toBeVisible();
	await expect(notice(page)).toHaveCount(0);
});

test("un salvataggio rifiutato: l'avviso si usa col pannello aperto, ciò che è scritto resta, e niente si duplica", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	await page.route("**/*", (route) => (route.request().postData()?.includes(NOTA) ? unknownAction(route) : route.fallback()));
	const sent = reports(page);
	const movements = () => account.rest<unknown[]>("GET", "transactions?select=id");

	const wizard = await writeMovement(page);
	const save = wizard.getByRole("button", { name: "Salva movimento" });
	await save.click();

	await expect(notice(page).getByText(NOTICE)).toBeInViewport();
	await expect(notice(page).getByRole("button", { name: "Ricarica" })).toBeInViewport();
	expect(await notice(page).evaluate((el) => Boolean(el.closest("[inert]")))).toBe(false);
	// Il messaggio del pannello resta il suo, e con lui ciò che si era scritto.
	await expect(wizard.getByRole("alert")).toBeVisible();
	await expect(wizard.getByPlaceholder("Es. Trenord, Esselunga…")).toHaveValue(NOTA);
	expect(await movements()).toHaveLength(0);
	expect(sent, "niente a Sentry").toEqual([]);

	// Chiuso, il pannello resta; al rifiuto dopo l'avviso torna.
	await notice(page).getByRole("button", { name: "Chiudi" }).click();
	await expect(notice(page)).toHaveCount(0);
	await expect(wizard.getByPlaceholder("Es. Trenord, Esselunga…")).toHaveValue(NOTA);
	await save.click();
	await expect(notice(page).getByText(NOTICE)).toBeInViewport();
	// Esc dall'avviso chiude l'avviso, non il pannello sotto.
	await notice(page).getByRole("button", { name: "Ricarica" }).focus();
	await page.keyboard.press("Escape");
	await expect(notice(page)).toHaveCount(0);
	await expect(wizard.getByPlaceholder("Es. Trenord, Esselunga…")).toHaveValue(NOTA);
	await save.click();
	await expect(notice(page).getByText(NOTICE)).toBeInViewport();

	await page.unroute("**/*");
	await notice(page).getByRole("button", { name: "Ricarica" }).click();
	await expect(wizard).toHaveCount(0);
	await expect(notice(page)).toHaveCount(0);
	await open(page, "/?conto=");
	await (await writeMovement(page)).getByRole("button", { name: "Salva movimento" }).click();
	await expect(page.getByRole("dialog", { name: "Nuovo movimento" })).toHaveCount(0);
	expect(await movements()).toHaveLength(1);
});

test("un guasto del server è un guasto: l'errore del pannello, e nessun avviso di versione", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	// Un 500 e non una rete che cade: quella Next la riprova da sé.
	await page.route("**/*", (route) =>
		route.request().postData()?.includes(NOTA) ? route.fulfill({ status: 500, body: "" }) : route.fallback(),
	);

	const wizard = await writeMovement(page);
	await wizard.getByRole("button", { name: "Salva movimento" }).click();

	// Prima l'errore, o l'assenza dell'avviso non proverebbe niente.
	await expect(wizard.getByRole("alert")).toBeVisible();
	await expect(notice(page)).toHaveCount(0);
});

test("«Esci» dalla barra laterale, rifiutato: l'avviso, e l'app resta lì @desktop", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	await page.route("**/*", (route) => (route.request().headers()["next-action"] ? unknownAction(route) : route.fallback()));
	const signOut = async () => {
		await page.getByRole("button", { name: /Prova Collaudo.*conti attivi/ }).click();
		await page.getByRole("button", { name: "Esci" }).click();
	};

	await signOut();
	await expect(notice(page).getByText(NOTICE)).toBeInViewport();
	await expect(page.getByRole("button", { name: "Nuovo movimento" }).filter({ visible: true }).first()).toBeVisible();

	await page.unroute("**/*");
	await notice(page).getByRole("button", { name: "Ricarica" }).click();
	await expect(notice(page)).toHaveCount(0);
	await signOut();
	await page.waitForURL((u) => u.pathname === "/welcome");
});
