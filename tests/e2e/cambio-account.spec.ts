import type { Page } from "@playwright/test";
import { createTestAccount, deleteUser, passwordToken, type TestAccount } from "./support/accounts";
import { localSupabase } from "./support/env";
import { BASE_URL, expect, leave, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * Passare da un account all'altro senza uscire (#292): dal menu del nome, dalla barra laterale e da
 * Impostazioni. Ciò che succede ai token lo provano `lib/cambio-account.test.ts` e
 * `lib/signout-route.test.ts`, qui si guarda ciò che vede chi tocca.
 *
 * Controprove, ognuna provata sul codice guastato:
 *   c1 · in `activate()` senza `delete(ACCOUNT_COOKIE)`: cade l'andata e ritorno;
 *   c2 · in `failure()` senza `expired`: cade la sessione scaduta, il foglio non si apre;
 *   c3 · in `requestSwitch()` una frase sola per le due cause: cade il passaggio non riuscito;
 *   c4 · in `DeviceAccountRow` `disabled` anche sulla riga toccata: cade lo stesso, sul fuoco;
 *   c5 · in `useExit` uscire senza chiedere: cadono le tre di «Esci» con più account;
 *   c6 · in `SettingsAccounts` senza `useFocusAfterRemoval()`: cadono la × e la sessione scaduta, sul fuoco;
 *   c7 · in `readDeviceAccounts()` `full` sempre falso: cadono i cinque account;
 *   c8 · in `SignInSheet` `onClose` che chiude sempre: cade l'andata e ritorno;
 *   c9 · in `useExit` `disabled` senza `switching`: cade la barra;
 *   c10 · in `closeSheet()` senza `router.refresh()`: cade la sessione scaduta, con Sara in elenco;
 *   c11 · nel layout di `(onboarding)` senza `DeviceAccountsProvider`: cade l'account lasciato a metà;
 *   c12 · in `useCloseOnBack` senza ridare la voce a chi resta: cade l'andata e ritorno, al secondo Indietro;
 *   c13 · in `ProfileMenu` «Esci» spento solo dal suo cambio: cade il passaggio non riuscito;
 *   c14 · in `Sidebar` senza `useFocusAfterRemoval()`: cade la sessione scaduta sul computer, dalla barra;
 *   c15 · in `useFocusAfterRemoval()` senza `queueMicrotask`: cade la stessa, da Impostazioni.
 */

const SERVICE_DOWN = "Non riesco a contattare il servizio di autenticazione.";
const OFFLINE = "Per cambiare account serve la connessione.";

const profile = (page: Page) => page.locator('button[aria-haspopup="menu"]').filter({ hasText: "Collaudo", visible: true });
const dialog = (page: Page, name: string) => page.getByRole("dialog", { name });
const said = (page: Page, text: string) => page.getByRole("alert").filter({ hasText: text });
const goTo = (page: Page, name: string) => page.getByRole("button", { name: `Passa a ${name} Collaudo` }).filter({ visible: true });
const add = (page: Page) => page.getByRole("button", { name: "Aggiungi un account" }).filter({ visible: true });
const exit = (page: Page) => page.getByRole("button", { name: "Esci", exact: true }).filter({ visible: true });
const isOn = async (page: Page, name: string) => {
	await expect(page).toHaveURL(`${BASE_URL}/`);
	await expect(profile(page)).toContainText(`${name} Collaudo`);
};

/** Altri account, eliminati alla fine. `account` della fixture si chiama Prova. */
async function withOthers(names: string[], run: (others: TestAccount[]) => Promise<void>) {
	const others: TestAccount[] = [];
	try {
		for (const name of names) others.push(await createTestAccount(`${name} Collaudo`));
		await run(others);
	} finally {
		for (const other of others) await deleteUser(other.id);
	}
}

/** Entra con ognuno, l'ultimo resta in uso: gli altri li mette da parte l'app, come dal suo foglio. */
async function keepAll(page: Page, accounts: TestAccount[]) {
	await login(page, accounts[0]);
	// Una pagina aperta si accorgerebbe del cambio e andrebbe in home da sé.
	await leave(page);
	for (const { email, password } of accounts.slice(1)) {
		const res = await page.request.post("/auth/cambio", { data: { email, password } });
		expect(await res.json()).toMatchObject({ success: true });
	}
}

/** «Esci dagli altri dispositivi», da un altro dispositivo. */
async function revoke(account: TestAccount) {
	const { access_token } = await passwordToken(account.email, account.password);
	const { url, publishableKey } = localSupabase();
	const res = await fetch(`${url}/auth/v1/logout?scope=others`, {
		method: "POST",
		headers: { apikey: publishableKey, Authorization: `Bearer ${access_token}` },
	});
	expect(res.ok).toBe(true);
}

/** Tiene in volo il cambio; ciò che torna lo lascia andare. */
async function holdSwitch(page: Page) {
	let go = () => {};
	const gate = new Promise<void>((resolve) => (go = resolve));
	await page.route("**/auth/cambio", async (route) => {
		await gate;
		await route.continue();
	});
	return async () => go();
}

test("si aggiunge un account e si va e viene senza password, ognuno coi suoi numeri", async ({ page, account }) => {
	await withOthers(["Sara"], async ([sara]) => {
		const mine = await seedBasic(account);
		await seedBasic(sara);
		await sara.rest("PATCH", `profiles?id=eq.${sara.id}`, { currency: "JPY" });
		await sara.rest("PATCH", `accounts?name=eq.Revolut`, { initial_balance: 5000 });
		await login(page, account);
		// Il conto guardato è di Prova: con Sara non deve restare niente.
		await page.context().addCookies([{ name: "seichi-account", value: mine.accounts.revolut, url: BASE_URL }]);
		await open(page, "/");
		await expect(page.locator("body")).toContainText(/€\s?300/);

		await open(page, "/impostazioni");
		await expect(page.getByRole("heading", { name: "Altri account" })).toHaveCount(0);
		await add(page).click();
		const sheet = dialog(page, "Aggiungi un account");
		await sheet.getByLabel("Email").fill(sara.email);
		await sheet.getByLabel("Password", { exact: true }).fill("sbagliata");
		await sheet.getByRole("button", { name: "Accedi" }).click();
		await expect(sheet.getByRole("alert")).toBeVisible();
		await sheet.getByLabel("Password", { exact: true }).fill(sara.password);
		const release = await holdSwitch(page);
		await sheet.getByRole("button", { name: "Accedi" }).click();
		await expect(sheet.getByRole("button", { name: "Un momento…" })).toBeVisible();
		await page.keyboard.press("Escape");
		await sheet.getByRole("button", { name: "Chiudi" }).click();
		await expect(sheet, "chiuso, la pagina cambierebbe da sola").toBeVisible();
		for (const time of ["primo", "secondo"]) {
			await page.evaluate(() => history.back());
			// Il passo indietro è asincrono: un'assenza è vera anche un istante prima.
			await page.waitForTimeout(400);
			await expect(sheet, `${time} Indietro`).toBeVisible();
			await expect(page).toHaveURL(/\/impostazioni$/);
		}
		await release();

		await isOn(page, "Sara");
		await expect(page.locator("body")).toContainText(/¥\s?6500/);
		expect((await page.context().cookies()).map((c) => c.name)).not.toContain("seichi-account");

		await profile(page).click();
		await goTo(page, "Prova").click();
		await isOn(page, "Prova");
		await expect(page.locator("body")).toContainText(/€\s?1800/);
		await leave(page);
	});
});

test("la sessione messa da parte è scaduta: si rientra dal foglio, e intanto si resta dove si era", async ({ page, account }) => {
	await withOthers(["Sara", "Bruno"], async ([sara, bruno]) => {
		for (const a of [account, sara, bruno]) await seedBasic(a);
		await keepAll(page, [sara, account]);
		await revoke(sara);

		await open(page, "/");
		await profile(page).click();
		await goTo(page, "Sara").click();
		const sheet = dialog(page, "Accedi di nuovo");
		await expect(sheet).toContainText("La sessione di Sara Collaudo è scaduta.");
		await expect(sheet.getByLabel("Email")).toHaveValue(sara.email);
		await expect(sheet.getByRole("link"), "«Password dimenticata?» qui farebbe danni").toHaveCount(0);

		// Chi lascia perdere resta nel suo account, col fuoco sul suo nome. Sara non è più nel portachiavi:
		// né l'elenco né «Esci» la promettono.
		await page.keyboard.press("Escape");
		await expect(sheet).toHaveCount(0);
		await expect(profile(page)).toBeFocused();
		await isOn(page, "Prova");
		await profile(page).click();
		await expect(exit(page)).toBeVisible();
		await expect(goTo(page, "Sara")).toHaveCount(0);
		await page.keyboard.press("Escape");

		await page.context().clearCookies();
		await keepAll(page, [sara, bruno, account]);
		await revoke(sara);
		await revoke(bruno);

		// In Impostazioni la riga toccata se ne va, e il fuoco non si perde con lei.
		await open(page, "/impostazioni");
		await goTo(page, "Bruno").click();
		await expect(sheet).toBeVisible();
		await page.keyboard.press("Escape");
		await expect(goTo(page, "Bruno")).toHaveCount(0);
		await expect(add(page)).toBeFocused();

		await open(page, "/");
		await profile(page).click();
		await goTo(page, "Sara").click();
		await sheet.getByLabel("Password", { exact: true }).fill(sara.password);
		await sheet.getByRole("button", { name: "Accedi" }).click();
		await isOn(page, "Sara");
		await leave(page);
	});
});

test("non si riesce a passare: la frase dice quale delle due cause, e si può ritentare", async ({ page, account }) => {
	await withOthers(["Sara"], async ([sara]) => {
		await seedBasic(account);
		await seedBasic(sara);
		await keepAll(page, [sara, account]);
		await open(page, "/");
		await profile(page).click();

		let answer = () => {};
		const asked = new Promise<void>((resolve) => (answer = resolve));
		await page.route("**/auth/cambio", async (route) => {
			await asked;
			await route.fulfill({ status: 503 });
		});
		await goTo(page, "Sara").focus();
		await page.keyboard.press("Enter");
		await expect(goTo(page, "Sara")).toContainText("Un momento…");
		await expect(goTo(page, "Sara"), "la riga toccata tiene il fuoco").toBeFocused();
		// Finché è in corso niente chiude la tendina.
		await page.keyboard.press("Escape");
		await expect(goTo(page, "Sara")).toBeVisible();
		answer();
		await expect(said(page, SERVICE_DOWN)).toBeVisible();

		await page.unroute("**/auth/cambio");
		await page.route("**/auth/cambio", (route) => route.abort());
		await goTo(page, "Sara").click();
		await expect(said(page, OFFLINE)).toBeVisible();
		await expect(said(page, SERVICE_DOWN)).toHaveCount(0);

		// Partito da Impostazioni, il passaggio spegne «Esci» anche nel menu della home.
		await page.unroute("**/auth/cambio");
		const release = await holdSwitch(page);
		await open(page, "/impostazioni");
		await goTo(page, "Sara").click();
		await page.getByRole("link", { name: "Home" }).filter({ visible: true }).click();
		await isOn(page, "Prova");
		await profile(page).click();
		await expect(exit(page), "finché si passa a un altro non si esce").toBeDisabled();
		await release();
		await isOn(page, "Sara");
		await leave(page);
	});
});

test("«Esci», «Solo da questo»: si passa al prossimo, e gli altri restano", async ({ page, account }) => {
	await withOthers(["Sara", "Bruno"], async ([sara, bruno]) => {
		for (const a of [account, sara, bruno]) await seedBasic(a);
		await keepAll(page, [bruno, sara, account]);
		await open(page, "/");
		await profile(page).click();
		await exit(page).click();

		const question = dialog(page, "Da quale account esci?");
		await expect(question).toContainText("Stai usando Prova Collaudo. Se esci solo da questo, passi a Sara Collaudo.");
		await expect(question.getByRole("button", { name: "Da tutti e tre" })).toBeVisible();
		await question.getByRole("button", { name: "Annulla" }).click();
		await expect(question).toHaveCount(0);
		await isOn(page, "Prova");

		await profile(page).click();
		await exit(page).click();
		await question.getByRole("button", { name: "Solo da questo" }).click();
		await isOn(page, "Sara");
		await profile(page).click();
		await expect(goTo(page, "Bruno")).toBeVisible();
		await expect(goTo(page, "Prova")).toHaveCount(0);
		await leave(page);
	});
});

test("@desktop dalla barra: il nome apre gli altri account, ed «Esci» da tutti non ne lascia", async ({ page, account }) => {
	await withOthers(["Sara"], async ([sara]) => {
		await seedBasic(account);
		await seedBasic(sara);
		await keepAll(page, [sara, account]);
		await open(page, "/conti");
		await profile(page).click();
		await expect(goTo(page, "Sara")).toBeInViewport({ ratio: 1 });
		await page.keyboard.press("Escape");
		await expect(goTo(page, "Sara")).toHaveCount(0);
		await expect(profile(page)).toBeFocused();
		await page.keyboard.press("Enter");
		const leaving = page.locator("[data-sidebar]").getByRole("button", { name: "Esci" });
		const release = await holdSwitch(page);
		await goTo(page, "Sara").click();
		await expect(leaving, "finché si passa a un altro non si esce").toBeDisabled();
		await release();
		await isOn(page, "Sara");

		await leaving.click();
		const question = dialog(page, "Da quale account esci?");
		await expect(question).toContainText("Stai usando Sara Collaudo.");
		await question.getByRole("button", { name: "Da tutti e due" }).click();
		await page.waitForURL(/\/welcome$/);
		const left = (await page.context().cookies()).map((c) => c.name);
		expect(left.filter((name) => name.startsWith("sb-") || name === "seichi-portachiavi")).toEqual([]);
		await leave(page);
	});
});

test("@desktop scaduto l'unico altro account, il fuoco resta nella barra se si era lì, o in Impostazioni", async ({ page, account }) => {
	await withOthers(["Sara"], async ([sara]) => {
		await seedBasic(account);
		for (const from of ["/conti", "/impostazioni"]) {
			await page.context().clearCookies();
			await keepAll(page, [sara, account]);
			await revoke(sara);
			await open(page, from);
			if (from === "/conti") await profile(page).click();
			await goTo(page, "Sara").click();
			await expect(dialog(page, "Accedi di nuovo")).toBeVisible();
			await page.keyboard.press("Escape");
			await expect(profile(page), "il nome nella barra non è più un comando").toHaveCount(0);
			await expect(from === "/conti" ? page.locator("[data-identity]") : add(page)).toBeFocused();
			await leave(page);
		}
	});
});

test("da Impostazioni si toglie un account, e tolto l'ultimo si torna a uno solo", async ({ page, account }) => {
	await withOthers(["Sara", "Bruno"], async ([sara, bruno]) => {
		for (const a of [account, sara, bruno]) await seedBasic(a);
		await keepAll(page, [bruno, sara, account]);
		await open(page, "/impostazioni");

		for (const name of ["Sara", "Bruno"]) {
			await page.getByRole("button", { name: `Togli ${name} Collaudo` }).click();
			const question = dialog(page, `Togliere ${name} Collaudo da questo dispositivo?`);
			await question.getByRole("button", { name: "Togli", exact: true }).click();
			await expect(question).toHaveCount(0);
			await expect(goTo(page, name)).toHaveCount(0);
			await expect(page.getByRole("status").filter({ hasText: `${name} Collaudo non è più su questo dispositivo.` })).toHaveCount(1);
			await expect(add(page)).toBeFocused();
		}
		await expect(page.getByRole("heading", { name: "Altri account" })).toHaveCount(0);

		// Con uno solo «Esci» non chiede niente.
		await exit(page).click();
		await page.waitForURL(/\/welcome$/);
		await leave(page);
	});
});

test("cinque account sono il massimo, e su uno schermo basso i comandi restano a vista", async ({ page, account }) => {
	await withOthers(["Sara", "Bruno", "Carla", "Dario"], async (others) => {
		for (const a of [account, ...others]) await seedBasic(a);
		await keepAll(page, [...others, account]);
		await open(page, "/impostazioni");
		await expect(page.getByRole("button", { name: /^Passa a / })).toHaveCount(4);
		await expect(add(page)).toHaveCount(0);
		await expect(page.getByText("Cinque account sono il massimo su un dispositivo")).toBeVisible();

		await page.setViewportSize({ width: 375, height: 560 });
		await open(page, "/");
		await profile(page).click();
		await expect(exit(page)).toBeInViewport({ ratio: 1 });
		await expect(add(page)).toHaveCount(0);
		// La prima messa da parte è l'ultima dell'elenco: resta a metà, e ci si arriva scorrendo.
		await expect(goTo(page, "Sara")).not.toBeInViewport({ ratio: 1 });
		await goTo(page, "Sara").click();
		await isOn(page, "Sara");
		await leave(page);
	});
});

test("aggiunto un account mai configurato, da /start si torna a quello di prima", async ({ page, account }) => {
	await withOthers(["Sara"], async ([sara]) => {
		await seedBasic(account);
		await login(page, account);
		await open(page, "/impostazioni");
		await add(page).click();
		const sheet = dialog(page, "Aggiungi un account");
		await sheet.getByLabel("Email").fill(sara.email);
		await sheet.getByLabel("Password", { exact: true }).fill(sara.password);
		await sheet.getByRole("button", { name: "Accedi" }).click();
		await expect(page).toHaveURL(/\/start$/);

		await exit(page).click();
		const question = dialog(page, "Da quale account esci?");
		await expect(question).toContainText(`Stai usando ${sara.email}. Se esci solo da questo, passi a Prova Collaudo.`);
		await question.getByRole("button", { name: "Solo da questo" }).click();
		await isOn(page, "Prova");
		await leave(page);
	});
});
