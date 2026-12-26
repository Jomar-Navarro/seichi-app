import type { Browser, BrowserContext, Page, Route } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { localSql } from "./support/db";
import { expect, login, open, test } from "./support/fixtures";
import { BOOKMARK, stored } from "./support/offline";
import { seedBasic } from "./support/seed";

/**
 * «Esci» dice quando non riesce, e non lo dice a chi è già fuori (#341). Chiude questo
 * dispositivo solo; gli altri li chiude «Esci dagli altri dispositivi» (#292).
 *
 * ⚠️ I difetti che custodisce: «Esci» portava a /welcome anche quando il servizio
 * rifiutava, con la sessione ancora aperta su un computer che chi lo lasciava
 * credeva chiuso. E la prima correzione, che restava una server action, diceva
 * che l'uscita non era riuscita a chi aveva già chiuso la sessione da un'altra
 * scheda, a ogni tocco; senza rete teneva aperta la tendina finché non tornava.
 *
 * Controprove:
 *   c1 · in `useSignOut` togliere il controllo su `res.type`: cadono gli scenari
 *        del 503, che portano a /welcome chi ha ancora la sessione;
 *   c2 · in `ProfileMenu` togliere le guardie su `pending` (tocco fuori, Esc,
 *        `toggle`) e `|| pending` da `shown`: cade «dopo Esc la tendina resta».
 *        `shown = open` da solo non basta: a tenerla aperta sono le guardie;
 *   c3 · in `useSignOut` dare la stessa frase alle due cause: cade quello senza
 *        rete;
 *   c4 · in `app/auth/signout/route.ts` togliere `{ scope: "local" }`: cadono l'altro
 *        dispositivo, che si trova fuori, e il servizio che rifiuta, che lascia dentro;
 *   c5 · in `toggle` (`ProfileMenu`) togliere `dismiss()`: cade lo scenario della
 *        tendina, che riaperta mostra ancora la frase dell'uscita di prima;
 *   c6 · in `useSignOut` togliere `command.focus()`: cadono gli scenari del 503 nei
 *        quattro posti, sul fuoco;
 *   c7 · in `useSignOut` uscire con una server action invece che dalla route:
 *        cadono la sessione già finita e il deploy;
 *   c8 · in `useSignOut` togliere `setOfflineBookmark(null)`: cade il segnalibro;
 *   c9 · in `StartExits`, `ExitGroup` e `ThemeAndSignOut` (`Sidebar`) un `onClick` al posto del
 *        `<form>`: cadono i tre «prima che la pagina sia pronta», che restano dove sono;
 *   c10 · in `signOutOtherDevices()` `scope: "local"`: cadono il suo scenario, con l'altro
 *        dispositivo ancora dentro, e quello non riuscito, che si trova su /sign;
 *   c11 · lì, togliere il controllo su `user`: cade la sessione già chiusa, che direbbe «Fatto»;
 *   c12 · lì, rendere la frase come errore invece di mandare a /sign: cade la stessa, perché la
 *        conferma che la mostra sparisce con la pagina.
 */

const SERVICE_DOWN = "Non è stato possibile uscire: il servizio non risponde.";
const OFFLINE = "Non è stato possibile uscire: serve la connessione.";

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
const home: Place = async (page, account) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
};
const menu: Place = async (page, account) => {
	await home(page, account);
	await profile(page).click();
};
/** Un account senza valuta né conto: il login porta a /start. */
const start: Place = async (page, account) => {
	await login(page, account);
	await expect(page).toHaveURL(/\/start$/);
};

/** Si è fuori davvero: la home rimanda al benvenuto. */
async function signedOut(page: Page) {
	await expect(page).toHaveURL(/\/welcome$/);
	await open(page, "/");
	await expect(page, "la sessione è finita davvero").toHaveURL(/\/welcome$/);
}

/** L'uscita non è riuscita: si resta dentro e dove si era, e il comando torna, col fuoco. */
async function stillIn(page: Page, phrase: string, path: RegExp) {
	await expect(said(page, phrase)).toBeInViewport();
	await expect(page).toHaveURL(path);
	expect(await signedIn(page.context())).toBe(true);
	await expect(exit(page)).toBeEnabled();
	await expect(exit(page)).toBeFocused();
}

for (const [dove, place, path] of [
	["da Impostazioni", settings, /\/impostazioni$/],
	["dal menu del profilo in home", menu, /\/\?conto=$/],
	// Sul computer «Esci» è a vista nella barra laterale, senza menu da aprire (#295).
	["dalla barra laterale @desktop", home, /\/\?conto=$/],
	["da /start", start, /\/start$/],
] as const) {
	test(`«Esci» ${dove}, la route risponde 503: lo dice, e la sessione resta`, async ({ page, account }) => {
		await place(page, account);
		await page.waitForLoadState("networkidle");
		await page.route("**/auth/signout", (route) => route.fulfill({ status: 503 }));
		await exit(page).click();
		await stillIn(page, SERVICE_DOWN, path);

		await page.unroute("**/auth/signout");
		await exit(page).click();
		await signedOut(page);
	});
}

test("la tendina resta finché l'uscita è in corso, e due tocchi fanno una richiesta", async ({ page, account }) => {
	await menu(page, account);
	await page.waitForLoadState("networkidle");
	const held: Route[] = [];
	await page.route("**/auth/signout", (route) => void held.push(route));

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

	await held[0].fulfill({ status: 503 });
	await expect(said(page, SERVICE_DOWN)).toBeInViewport();
	expect(held, "nessuna seconda richiesta in coda").toHaveLength(1);
	// Il fuoco era passato al comando del profilo, e lì resta.
	await expect(profile(page)).toBeFocused();
	// A uscita non riuscita la tendina si chiude come sempre.
	await page.keyboard.press("Escape");
	await expect(exit(page)).toHaveCount(0);
	await expect(profile(page)).toBeFocused();
	// Riaperta, la frase dell'uscita di prima non c'è più.
	await profile(page).click();
	await expect(exit(page)).toBeEnabled();
	await expect(said(page, SERVICE_DOWN)).toHaveCount(0);
});

test("«Esci» senza rete: dice che serve la connessione, e la tendina si chiude", async ({ page, account, context }) => {
	await menu(page, account);
	await page.waitForLoadState("networkidle");
	await context.setOffline(true);
	await exit(page).click();
	await stillIn(page, OFFLINE, /\/\?conto=$/);
	await page.keyboard.press("Escape");
	await expect(exit(page)).toHaveCount(0);

	await context.setOffline(false);
	await profile(page).click();
	await exit(page).click();
	await signedOut(page);
});

/**
 * Il servizio di accesso che rifiuta davvero, dal server in giù. L'uscita
 * cancella le righe di `auth.sessions`: un trigger che solleva un errore, solo per
 * l'utente di questo test, lo fa rispondere 500 senza toccare il codice dell'app e
 * senza disturbare gli scenari accanto. Nomi con l'id dell'utente, e via in
 * `finally`.
 */
async function whileRefusing(account: TestAccount, steps: () => Promise<void>) {
	const name = `e2e_blocca_uscita_${account.id.replaceAll("-", "")}`;
	try {
		localSql(`
			create function public.${name}() returns trigger language plpgsql as
				$$ begin raise exception 'uscita bloccata dal test #341'; end $$;
			create trigger ${name} before delete on auth.sessions for each row
				when (old.user_id = '${account.id}'::uuid) execute function public.${name}();
		`);
		await steps();
	} finally {
		localSql(`drop trigger if exists ${name} on auth.sessions; drop function if exists public.${name}();`);
	}
}

// Fino alla #292 lo si diceva, e si restava: l'uscita era di tutti i dispositivi. Ora da questo
// si esce comunque, e il server che non revoca è un fatto da log.
test("«Esci», il servizio di accesso rifiuta: da questo dispositivo si esce lo stesso", async ({ page, account }) => {
	await settings(page, account);
	await whileRefusing(account, async () => {
		await exit(page).click();
		await signedOut(page);
	});
});

/** La sessione di questo dispositivo, dal suo cookie. */
async function sessionCookie(context: BrowserContext) {
	const parts = (await context.cookies())
		.filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name))
		.sort((a, b) => a.name.localeCompare(b.name));
	const raw = parts.map((c) => c.value).join("");
	return { parts, raw, session: JSON.parse(Buffer.from(raw.replace(/^base64-/, ""), "base64url").toString()) };
}

/**
 * Il token d'accesso di questo dispositivo già scaduto: la prossima pagina deve rinnovarlo, ed è
 * il rinnovo a dire se la sessione c'è ancora. La scadenza sta nel cookie, e si riscrive lì.
 */
async function expireToken(context: BrowserContext) {
	const { parts, raw, session } = await sessionCookie(context);
	session.expires_at = Math.floor(Date.now() / 1000) - 60;
	let value = `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`;
	expect(value, "stessa lunghezza, stessi pezzi").toHaveLength(raw.length);
	await context.addCookies(
		parts.map((c) => {
			const part = { ...c, value: value.slice(0, c.value.length) };
			value = value.slice(c.value.length);
			return part;
		}),
	);
}

/** Ciò che trova, un'ora dopo, chi è stato fatto uscire da un altro dispositivo. */
async function revokedElsewhere(context: BrowserContext, account: TestAccount) {
	await expireToken(context);
	localSql(`delete from auth.sessions where user_id = '${account.id}'::uuid;`);
}

/** Lo stesso account, dentro anche su un altro dispositivo. */
async function otherDevice(browser: Browser, account: TestAccount) {
	const context = await browser.newContext();
	const page = await context.newPage();
	await login(page, account);
	await expect(page).toHaveURL(/\/$/);
	return { context, page };
}

/** Un'ora dopo: la sessione si rinnova, o si torna al benvenuto. */
async function anHourLater({ context, page }: { context: BrowserContext; page: Page }, stays: boolean) {
	await expireToken(context);
	await open(page, "/impostazioni");
	await expect(page).toHaveURL(stays ? /\/impostazioni$/ : /\/welcome$/);
}

for (const [come, finish] of [
	["da un'altra scheda", (context: BrowserContext) => context.clearCookies({ name: /^sb-/ })],
	["da un altro dispositivo, un'ora fa", revokedElsewhere],
] as const) {
	test(`«Esci» a sessione già finita ${come}: porta al benvenuto`, async ({ page, account, context }) => {
		await settings(page, account);
		await page.waitForLoadState("networkidle");
		await finish(context, account);
		await exit(page).click();
		await signedOut(page);
	});
}

test("«Esci» chiude solo questo dispositivo: sull'altro si resta dentro", async ({ page, account, browser }) => {
	await settings(page, account);
	const other = await otherDevice(browser, account);
	try {
		await exit(page).click();
		await signedOut(page);
		await anHourLater(other, true);
	} finally {
		await other.context.close();
	}
});

const OTHERS = "Esci dagli altri dispositivi";
const dialog = (page: Page) => page.getByRole("dialog", { name: OTHERS });
const confirm = (page: Page) => dialog(page).getByRole("button", { name: "Esci dagli altri", exact: true });
const othersRow = (page: Page) => page.getByRole("button", { name: new RegExp(`^${OTHERS}`) }).filter({ visible: true });
/** L'esito, nella riga: sotto il gruppo cadrebbe accanto a «Elimina il tuo account». */
const done = (page: Page) => othersRow(page).filter({ hasText: "Fatto: gli altri escono entro un'ora." });

test("«Esci dagli altri dispositivi» chiude gli altri e non questo, e dice fra quanto", async ({ page, account, context, browser }) => {
	await settings(page, account);
	const other = await otherDevice(browser, account);
	try {
		await othersRow(page).click();
		await expect(dialog(page)).toContainText("entro un'ora, non subito");
		// «Annulla» non fa niente: di là si resta dentro.
		await dialog(page).getByRole("button", { name: "Annulla" }).click();
		await expect(dialog(page)).toHaveCount(0);
		await anHourLater(other, true);

		await othersRow(page).click();
		await confirm(page).click();
		await expect(done(page)).toBeInViewport();
		await expect(dialog(page)).toHaveCount(0);
		await anHourLater(other, false);
		await anHourLater({ context, page }, true);
	} finally {
		await other.context.close();
	}
});

test("«Esci dagli altri dispositivi» da una sessione già chiusa altrove: non dice «Fatto»", async ({ page, account, context, browser }) => {
	await settings(page, account);
	const other = await otherDevice(browser, account);
	try {
		const { session } = await sessionCookie(context);
		const claims = JSON.parse(Buffer.from(session.access_token.split(".")[1], "base64url").toString());
		localSql(`delete from auth.sessions where id = '${claims.session_id}'::uuid;`);

		await othersRow(page).click();
		await confirm(page).click();
		// La pagina se ne va con la sessione: la frase sta dove si arriva, e ci resta.
		await expect(page).toHaveURL(/\/sign$/);
		await expect(page.getByRole("status").filter({ hasText: "era già chiusa, e gli altri non sono usciti. Accedi di nuovo" })).toBeInViewport();
		await expect(done(page)).toHaveCount(0);
		await anHourLater(other, true);
	} finally {
		await other.context.close();
	}
});

test("«Esci dagli altri dispositivi» non riuscito: lo dice nella conferma, che resta aperta", async ({ page, account, context }) => {
	await settings(page, account);
	await page.waitForLoadState("networkidle");
	await othersRow(page).click();
	await context.setOffline(true);
	await confirm(page).click();
	await expect(said(page, "Qui serve la connessione.")).toBeInViewport();
	await context.setOffline(false);

	await whileRefusing(account, async () => {
		// Un'altra sessione da chiudere: senza, il servizio non avrebbe niente da rifiutare.
		localSql(`insert into auth.sessions (id, user_id, created_at, updated_at) values (gen_random_uuid(), '${account.id}'::uuid, now(), now());`);
		await confirm(page).click();
		await expect(said(page, "Non riesco a contattare il servizio di autenticazione.")).toBeInViewport();
		await expect(dialog(page)).toBeVisible();
		await expect(done(page)).toHaveCount(0);
	});
});

// Era uno scenario di `versione-nuova.spec.ts` (#301): «Esci» era un'action, e
// dopo un deploy poteva solo invitare a ricaricare.
test("«Esci» dalla barra laterale riesce anche se ogni server action è rifiutata @desktop", async ({ page, account }) => {
	await home(page, account);
	await page.route("**/*", (route) => {
		const headers = route.request().headers();
		if (!headers["next-action"]) return route.fallback();
		return route.continue({ headers: { ...headers, "next-action": "0".repeat(42) } });
	});
	await exit(page).click();
	await signedOut(page);
});

/**
 * Un tocco mentre la pagina si carica ancora: «Esci» si vede, ma nessuno script l'ha preso
 * in carico. È un modulo vero, ed esce il browser da sé, dove lo manda la route.
 *
 * Un contesto a parte, senza service worker: gli script li darebbe lui, dalla sua cache, e
 * `route()` non li fermerebbe. L'app qui non parte, quindi non si accorge che manca.
 */
for (const [dove, place, path] of [
	["da /start", start, "/start"],
	["da Impostazioni", settings, "/impostazioni"],
	["dalla barra laterale @desktop", home, "/?conto="],
] as const) {
	test(`«Esci» ${dove} esce anche prima che la pagina sia pronta`, async ({ page, account, browser }) => {
		await place(page, account);
		const context = await browser.newContext({ storageState: await page.context().storageState(), serviceWorkers: "block" });
		try {
			const early = await context.newPage();
			let held = 0;
			await early.route("**/_next/static/**/*.js*", () => void held++);
			await early.goto(path, { waitUntil: "commit" });
			// Senza il foglio di stile si vede anche la barra laterale, che sul telefono non c'è.
			await early.waitForFunction(() => document.styleSheets.length > 0);
			await exit(early).click();
			await expect(early).toHaveURL(/\/sign$/);
			expect(await signedIn(context)).toBe(false);
			expect(held, "gli script non sono mai arrivati").toBeGreaterThan(0);
		} finally {
			await context.close();
		}
	});
}

/**
 * Chi esce e chiude subito l'app non lascia alla pagina senza rete il proprio
 * account (#309). Il segnalibro lo toglie anche `/welcome`, ma solo da idratata:
 * qui si guarda com'era al primo istante di quella pagina.
 */
test("«Esci» toglie da sé il segnalibro di chi può annotare senza rete", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	// Lo scrive la home: chi va altrove prima che sia pronta non ce l'ha.
	await expect.poll(() => stored(page, BOOKMARK)).toContain(account.id);
	await open(page, "/impostazioni");
	await page.addInitScript((key) => {
		if (location.pathname === "/welcome") Object.assign(window, { atStart: String(localStorage.getItem(key)) });
	}, BOOKMARK);
	await exit(page).click();
	await expect(page).toHaveURL(/\/welcome$/);
	expect(await page.evaluate(() => (window as unknown as { atStart?: string }).atStart)).toBe("null");
});
