import type { Page } from "@playwright/test";
import { createTestAccount, deleteUser, passwordToken, recoveryToken, testPassword, type TestAccount } from "./support/accounts";
import { choose, newMovement } from "./support/app";
import { BASE_URL, expect, leave, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * La scheda rimasta indietro (#292): la sessione è una per tutto il browser, e cambiato account in una
 * scheda le altre mostrano ancora quello di prima.
 *
 * ⚠️ Il difetto che custodisce: un movimento salvato lì finiva sull'account nuovo, mentre a schermo c'era
 * il nome dell'altro.
 *
 * Per Playwright ogni pagina di un contesto è a vista e col fuoco: una scheda nascosta si finge
 * (`hide()`), e due schede così come sono valgono due finestre affiancate.
 *
 * Controprove, tutte in `StaleTabGuard`:
 *   c1 · `check` che torna subito: cadono tutti tranne l'eliminazione e il recupero, e nel primo il
 *        movimento è sull'account che non era a schermo;
 *   c2 · senza `channel.postMessage`: cadono la finestra affiancata, l'onboarding e le due che aspettano
 *        l'avviso (la scheda nascosta e la navigazione persa);
 *   c3 · senza l'ascolto di `visibilitychange`: cadono la scheda nascosta e la navigazione persa;
 *   c4 · senza l'ascolto di `focus`: cade il suo;
 *   c5 · senza `document.body.inert = true`: cadono la scheda nascosta, dove il + risponde ancora, e
 *        quella del fuoco;
 *   c6 · senza il controllo su `document.visibilityState`: cadono la scheda nascosta, che perde ciò che
 *        vi era scritto, e la navigazione persa, che non aspetta di essere guardata;
 *   c7 · senza `if (owner !== userId)`: cade l'eliminazione;
 *   c8 · senza `check()` appena montata: cade l'account cambiato mentre la pagina arriva;
 *   c9 · senza `active &&`: cade quella del fuoco, dove uscire altrove manda via anche questa scheda, e
 *        quella dell'account cambiato mentre la pagina arriva, che esce togliendo i cookie;
 *   c10 · senza il `setTimeout` di `leave()`: cade la navigazione persa.
 * E in `lib/recovery.ts`:
 *   c11 · un segno che vale per chiunque: cade il recupero, e la password cambiata è quella di Sara.
 */

const profile = (page: Page) => page.locator('button[aria-haspopup="menu"]').filter({ hasText: "Collaudo", visible: true });
const shows = (page: Page, name: string) => expect(profile(page)).toContainText(name);

/** Un secondo account, coi suoi dati, eliminato alla fine. */
async function withSara(run: (sara: TestAccount) => Promise<void>) {
	const sara = await createTestAccount("Sara Collaudo");
	try {
		await run(sara);
	} finally {
		await deleteUser(sara.id);
	}
}

/** In un'altra scheda: si esce, e si entra con `account`. */
async function switchIn(other: Page, account: TestAccount) {
	await other.request.post("/auth/signout", { maxRedirects: 0 });
	await login(other, account);
	await expect(profile(other)).toBeVisible();
}

/** La scheda va dietro, o torna davanti. */
const hide = (page: Page, hidden: boolean) =>
	page.evaluate((state) => {
		Object.defineProperty(document, "visibilityState", { value: state, configurable: true });
		document.dispatchEvent(new Event("visibilitychange"));
	}, hidden ? "hidden" : "visible");

/** Un segno nella memoria della pagina: se ne va solo con una pagina intera nuova. E ciò che le altre schede le dicono. */
const mark = (page: Page) =>
	page.evaluate(() => {
		Object.assign(window, { segno: true });
		new BroadcastChannel("seichi-account").onmessage = ({ data }) => Object.assign(window, { sentito: data });
	});
const marked = (page: Page) => page.evaluate(() => "segno" in window);
const heard = (page: Page) => page.evaluate(() => (window as unknown as { sentito?: string }).sentito);
/** La finestra riprende il fuoco. Torna se da quell'istante la pagina ha smesso di rispondere. */
const focus = (page: Page) => page.evaluate(() => (window.dispatchEvent(new Event("focus")), document.body.inert));

const NEW_PASSWORD = testPassword();
const movements = (account: TestAccount) => account.rest<{ amount: number }[]>("GET", "transactions?select=amount");

test("due finestre affiancate: un movimento va sull'account che è a schermo", async ({ page, account }) => {
	await withSara(async (sara) => {
		await seedBasic(account);
		await seedBasic(sara);
		await login(page, account);
		await open(page, "/?conto=");
		await shows(page, "Prova");

		const other = await page.context().newPage();
		await switchIn(other, sara);
		// Senza la guardia il nome non cambia mai: si va avanti lo stesso, perché a cadere sia il movimento.
		await shows(page, "Sara").catch(() => {});

		const onScreen = (await profile(page).textContent())?.includes("Sara") ? sara : account;
		await newMovement(page, "Spesa", "12,34");
		await choose(page.getByRole("dialog"), "Categoria", "Alimentari");
		await page.getByRole("button", { name: "Salva movimento" }).click();
		await expect(page.getByRole("dialog")).toHaveCount(0);

		await expect.poll(async () => (await movements(sara)).length + (await movements(account)).length).toBe(1);
		expect(await movements(onScreen), "il movimento è dell'account a schermo").toEqual([{ amount: 12.34 }]);
		expect(onScreen).toBe(sara);
		await leave(page);
	});
});

test("una scheda nascosta aspetta: tornando all'account di prima non perde niente, se no va in home", async ({ page, account }) => {
	await withSara(async (sara) => {
		await seedBasic(account);
		await seedBasic(sara);
		await login(page, account);
		await open(page, "/analisi?conto=");
		await page.locator("[data-fab]").first().click();
		await expect(page.getByRole("dialog")).toBeVisible();
		await mark(page);
		await hide(page, true);

		const other = await page.context().newPage();
		await switchIn(other, sara);
		await switchIn(other, account);
		await hide(page, false);
		await expect(page.getByRole("dialog"), "ciò che si stava scrivendo").toBeVisible();
		await page.keyboard.press("Escape");
		await expect(page.getByRole("dialog")).toHaveCount(0);

		await hide(page, true);
		await switchIn(other, sara);
		await expect.poll(() => heard(page), "l'altra scheda gliel'ha detto").toBe(sara.id);
		expect(await marked(page), "nascosta, non si è mossa").toBe(true);

		// Finché la pagina nuova non arriva, e con una rete lenta sono secondi, questa non risponde più. Si
		// guarda nello stesso istante, cosa c'è sotto il dito sul +.
		const under = await page.evaluate(() => {
			const fab = document.querySelector("[data-fab]")!.getBoundingClientRect();
			const touched = () => !!document.elementFromPoint(fab.x + fab.width / 2, fab.y + fab.height / 2)?.closest("[data-fab]");
			const before = touched();
			Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
			document.dispatchEvent(new Event("visibilitychange"));
			return { before, after: touched() };
		});
		expect(under, "il + non risponde più").toEqual({ before: true, after: false });
		await expect(page).toHaveURL(`${BASE_URL}/`);
		await shows(page, "Sara");
		await leave(page);
	});
});

test("la finestra che riprende il fuoco se ne accorge anche senza l'avviso", async ({ page, account }) => {
	await withSara(async (sara) => {
		await seedBasic(account);
		await seedBasic(sara);
		await login(page, account);
		await page.addInitScript(() => {
			window.BroadcastChannel = class {
				postMessage() {}
				close() {}
			} as unknown as typeof BroadcastChannel;
		});
		await open(page, "/analisi?conto=");

		const other = await page.context().newPage();
		await other.request.post("/auth/signout", { maxRedirects: 0 });
		expect(await focus(page), "uscire e basta non la riguarda").toBe(false);

		await login(other, sara);
		await expect(profile(other)).toBeVisible();
		await expect(page).toHaveURL(/\/analisi/);
		expect(await focus(page)).toBe(true);
		await expect(page).toHaveURL(`${BASE_URL}/`);
		await shows(page, "Sara");
		await leave(page);
	});
});

test("l'account cambiato mentre la pagina arriva, quando nessuno ascoltava ancora", async ({ page, account }) => {
	await withSara(async (sara) => {
		await seedBasic(account);
		await seedBasic(sara);
		await login(page, sara);
		const session = (await page.context().cookies()).filter((c) => c.name.startsWith("sb-"));
		expect(session.length).toBeGreaterThan(0);
		await page.context().clearCookies();
		await login(page, account);

		// Il server risponde ancora all'account di prima; quando la pagina arriva, i cookie sono già di Sara.
		await page.addInitScript((cookies) => {
			if (location.protocol === "about:") return;
			for (const { name, value } of cookies) document.cookie = `${name}=${value}; path=/`;
		}, session);
		await page.goto("/analisi?conto=", { waitUntil: "commit" });
		await expect(page).toHaveURL(`${BASE_URL}/`);
		await shows(page, "Sara");
		await leave(page);
	});
});

test("se la navigazione si perde, la pagina ci riprova da sé", async ({ page, account }) => {
	await withSara(async (sara) => {
		await seedBasic(account);
		await seedBasic(sara);
		await login(page, account);
		await open(page, "/analisi?conto=");
		await mark(page);
		await hide(page, true);
		await switchIn(await page.context().newPage(), sara);
		await expect.poll(() => heard(page)).toBe(sara.id);

		// Come Esc, che ferma il caricamento.
		await page.evaluate(() => {
			Object.defineProperty(document, "visibilityState", { value: "visible", configurable: true });
			document.dispatchEvent(new Event("visibilitychange"));
			window.stop();
		});
		await page.waitForTimeout(3000);
		expect(await marked(page), "la navigazione si è persa davvero").toBe(true);
		await expect(page).toHaveURL(`${BASE_URL}/`, { timeout: 15_000 });
		await shows(page, "Sara");
		await leave(page);
	});
});

test("il modulo del recupero rimasto aperto non cambia la password di chi è entrato dopo", async ({ page, account }) => {
	await withSara(async (sara) => {
		const reset = async () => {
			await open(page, `/auth/confirm?token_hash=${await recoveryToken(account.email)}&type=recovery&next=/reimposta-password`);
			await page.locator('input[name="new-password"]').fill(NEW_PASSWORD);
			await page.locator('input[name="confirm-password"]').fill(NEW_PASSWORD);
		};
		const save = page.getByRole("button", { name: "Salva la password" });

		await reset();
		const other = await page.context().newPage();
		await login(other, sara);
		await save.click();
		await expect(page.getByText("Il link è scaduto o non è valido.")).toBeVisible();
		await passwordToken(sara.email, sara.password);

		// Senza nessuno di mezzo, lo stesso modulo cambia la password di chi ha chiesto il link.
		await reset();
		await save.click();
		await expect(page.getByText("Password aggiornata.")).toBeVisible();
		await passwordToken(account.email, NEW_PASSWORD);
		await leave(page);
	});
});

test("anche l'onboarding di un account lasciato a metà", async ({ page, account }) => {
	await withSara(async (sara) => {
		await seedBasic(sara);
		await login(page, account);
		await expect(page).toHaveURL(/\/start$/);
		await open(page, "/preference");

		await switchIn(await page.context().newPage(), sara);
		await expect(page).toHaveURL(`${BASE_URL}/`);
		await shows(page, "Sara");
		await leave(page);
	});
});

test("eliminato un account si passa al prossimo con una pagina intera", async ({ page, account }) => {
	await withSara(async (sara) => {
		await seedBasic(account);
		await seedBasic(sara);
		await login(page, account);
		const { refresh_token } = (await passwordToken(sara.email, sara.password)) as unknown as { refresh_token: string };
		const keys = [{ userId: sara.id, email: sara.email, refreshToken: refresh_token }];
		await page.context().addCookies([{ name: "seichi-portachiavi", value: encodeURIComponent(JSON.stringify(keys)), url: BASE_URL }]);

		await open(page, "/impostazioni/elimina");
		await page.getByRole("button", { name: "Continua" }).click();
		await page.getByPlaceholder("il tuo indirizzo email").fill(account.email);
		await page.locator('input[name="current-password"]').fill(account.password);
		await mark(page);
		await page.getByRole("button", { name: "Elimina definitivamente" }).click();

		await expect(page).toHaveURL(`${BASE_URL}/`);
		await shows(page, "Sara");
		await expect.poll(() => marked(page), "ciò che era in memoria era dell'account eliminato").toBe(false);
		await leave(page);
	});
});
