import type { BrowserContext, Page, Route } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { localSql } from "./support/db";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * «Esci» dice quando non riesce (#341).
 *
 * ⚠️ Il difetto che custodisce: «Esci» era un `<form action>` e, se l'action non
 * rispondeva o il servizio rifiutava, non succedeva niente (o si prendeva la
 * pagina d'errore), con la sessione ancora aperta su un telefono che chi lo usa
 * credeva chiuso.
 *
 * Controprove:
 *   c1 · in `ProfileMenu` e in `ExitGroup` (`SettingsIndex`) rimettere un
 *        `<form action>` che chiama `signOut()` e ne ignora l'esito, com'era:
 *        cadono gli scenari del menu e di Impostazioni sulla frase che non c'è;
 *   c2 · in `ProfileMenu` togliere le guardie su `pending` (tocco fuori, Esc,
 *        `toggle`) e `|| pending` da `shown`: cade «dopo Esc la tendina resta».
 *        `shown = open` da solo non basta: a tenerla aperta sono le guardie;
 *   c3 · in `useSignOut` togliere il `catch`: cadono gli scenari del 500,
 *        /start compreso; e `message = error`, senza l'attesa della rete: cade
 *        quello senza rete;
 *   c4 · in `signOut()` (`impostazioni/actions.ts`) togliere `if (error)`: cade
 *        lo scenario del servizio che rifiuta, perché manda a /welcome chi ha
 *        ancora la sessione;
 *   c5 · in `toggle` (`ProfileMenu`) togliere `dismiss()`: cade lo scenario della
 *        tendina, che riaperta mostra ancora la frase dell'uscita di prima.
 */

const SERVICE_DOWN = "Non sei uscito: il servizio non risponde.";
const WAITING = "Non sei ancora uscito: l'uscita aspetta la rete";

const said = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
const exit = (page: Page) => page.getByRole("button", { name: "Esci", exact: true }).filter({ visible: true });
const profile = (page: Page) => page.locator('button[aria-haspopup="menu"]').filter({ hasText: "Prova", visible: true });
const signedIn = async (context: BrowserContext) => (await context.cookies()).some((c) => c.name.startsWith("sb-"));

/** Da dove si esce. Ognuno porta al comando «Esci», non lo preme. */
type Place = (page: Page, account: TestAccount) => Promise<void>;

const settings: Place = async (page, account) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni");
};
const menu: Place = async (page, account) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	await profile(page).click();
};
/** Un account senza valuta né conto: il login porta a /start. */
const start: Place = async (page, account) => {
	await login(page, account);
	await expect(page).toHaveURL(/\/start$/);
};

/** Risponde 500 a ogni server action: il servizio che non c'è (test.md 7). */
const down = (route: Route) =>
	route.request().headers()["next-action"] ? route.fulfill({ status: 500, body: "" }) : route.fallback();

/** Il resto del giro: rifiutato si resta dentro, e il comando torna a funzionare. */
async function refusedThenOut(page: Page, path: RegExp) {
	await expect(said(page, SERVICE_DOWN)).toBeInViewport();
	await expect(page).toHaveURL(path);
	expect(await signedIn(page.context())).toBe(true);
	await expect(exit(page)).toBeEnabled();
}

for (const [dove, place, path] of [
	["da Impostazioni", settings, /\/impostazioni$/],
	["dal menu del profilo in home", menu, /\/\?conto=$/],
	["dalla barra laterale @desktop", menu, /\/\?conto=$/],
	["da /start", start, /\/start$/],
] as const) {
	test(`«Esci» ${dove}, l'action risponde 500: lo dice, e la sessione resta`, async ({ page, account }) => {
		await place(page, account);
		await page.waitForLoadState("networkidle");
		await page.route("**/*", down);
		await exit(page).click();
		await refusedThenOut(page, path);

		await page.unroute("**/*");
		await exit(page).click();
		await page.waitForURL((u) => u.pathname === "/welcome");
		await open(page, "/");
		await expect(page, "la sessione è finita davvero").toHaveURL(/\/welcome$/);
	});
}

for (const dove of ["in home", "nella barra laterale @desktop"]) {
	test(`la tendina ${dove} resta finché l'uscita è in corso, e due tocchi fanno una richiesta`, async ({ page, account }) => {
		await menu(page, account);
		await page.waitForLoadState("networkidle");
		const held: Route[] = [];
		await page.route("**/*", (route) => (route.request().headers()["next-action"] ? void held.push(route) : route.fallback()));

		await exit(page).dblclick();
		await expect(exit(page)).toBeDisabled();
		await exit(page).click({ force: true });
		// Esc, un tocco fuori e il comando che l'ha aperta: nessuno la chiude. Si
		// guarda dopo ogni gesto, o il terzo riaprirebbe ciò che il primo ha chiuso.
		for (const [gesto, fai] of [
			["Esc", () => page.keyboard.press("Escape")],
			["tocco fuori", () => page.locator("body").dispatchEvent("mousedown")],
			["comando del profilo", () => profile(page).click()],
		] as const) {
			await fai();
			await expect(profile(page), `dopo ${gesto} la tendina resta`).toHaveAttribute("aria-expanded", "true");
			await expect(exit(page), `dopo ${gesto} la tendina resta`).toBeVisible();
		}
		expect(held).toHaveLength(1);

		await held[0].fulfill({ status: 500, body: "" });
		await expect(said(page, SERVICE_DOWN)).toBeInViewport();
		expect(held, "nessuna seconda richiesta in coda").toHaveLength(1);
		// A uscita non riuscita la tendina si chiude come sempre.
		await page.keyboard.press("Escape");
		await expect(exit(page)).toHaveCount(0);
		await expect(profile(page)).toBeFocused();
		// Riaperta, la frase dell'uscita di prima non c'è più.
		await profile(page).click();
		await expect(exit(page)).toBeEnabled();
		await expect(said(page, SERVICE_DOWN)).toHaveCount(0);
	});
}

for (const [dove, place] of [
	["da Impostazioni", settings],
	["dalla barra laterale @desktop", menu],
] as const) {
	test(`«Esci» ${dove} senza rete: dice che aspetta, e al ritorno esce da sé`, async ({ page, account, context }) => {
		await place(page, account);
		await page.waitForLoadState("networkidle");
		await context.setOffline(true);
		await exit(page).click();

		await expect(said(page, WAITING)).toBeInViewport();
		await expect(exit(page)).toBeDisabled();
		expect(await signedIn(context)).toBe(true);
		await expect(page).not.toHaveURL(/\/welcome/);

		await context.setOffline(false);
		await page.waitForURL((u) => u.pathname === "/welcome");
		await open(page, "/");
		await expect(page).toHaveURL(/\/welcome$/);
	});
}

/**
 * Il ramo di `signOut()` in cui è GoTrue a rifiutare. L'uscita cancella le righe
 * di `auth.sessions`: un trigger che solleva un errore, solo per l'utente di
 * questo test, lo fa rispondere 500 senza toccare il codice dell'app e senza
 * disturbare gli scenari accanto. Nomi con l'id dell'utente, e via in `finally`.
 */
test("«Esci», il servizio di accesso rifiuta: lo dice, e la sessione resta", async ({ page, account, context }) => {
	await settings(page, account);
	const name = `e2e_blocca_uscita_${account.id.replaceAll("-", "")}`;
	try {
		localSql(`
			create function public.${name}() returns trigger language plpgsql as
				$$ begin raise exception 'uscita bloccata dal test #341'; end $$;
			create trigger ${name} before delete on auth.sessions for each row
				when (old.user_id = '${account.id}'::uuid) execute function public.${name}();
		`);
		await exit(page).click();
		await refusedThenOut(page, /\/impostazioni$/);
	} finally {
		localSql(`drop trigger if exists ${name} on auth.sessions; drop function if exists public.${name}();`);
	}
	expect(await signedIn(context)).toBe(true);

	// L'altro verso: senza il trigger lo stesso account esce.
	await exit(page).click();
	await page.waitForURL((u) => u.pathname === "/welcome");
	await open(page, "/");
	await expect(page).toHaveURL(/\/welcome$/);
});
