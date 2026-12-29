import type { Page } from "@playwright/test";
import { createTestAccount, deleteUser, passwordToken, type TestAccount } from "./support/accounts";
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
 *   c1 · `check` che torna subito: cadono i primi quattro, e nel primo il movimento è sull'account che
 *        non era a schermo;
 *   c2 · senza `channel.postMessage`: cadono la finestra affiancata e l'onboarding;
 *   c3 · senza l'ascolto di `visibilitychange`: cade la scheda nascosta;
 *   c4 · senza l'ascolto di `focus`: cade il suo;
 *   c5 · senza `document.body.inert = true`: cade la scheda nascosta, dove il + risponde ancora;
 *   c6 · senza il controllo su `document.visibilityState`: cade la scheda nascosta, che perde ciò che vi
 *        era scritto;
 *   c7 · senza `if (owner !== userId)`: cade l'eliminazione.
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

/** Un segno nella memoria della pagina: se ne va solo con una pagina intera nuova. */
const mark = (page: Page) => page.evaluate(() => void Object.assign(window, { segno: true }));
const marked = (page: Page) => page.evaluate(() => "segno" in window);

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

		await switchIn(await page.context().newPage(), sara);
		await expect(page).toHaveURL(/\/analisi/);
		await page.evaluate(() => window.dispatchEvent(new Event("focus")));
		await expect(page).toHaveURL(`${BASE_URL}/`);
		await shows(page, "Sara");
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
		expect(await marked(page), "ciò che era in memoria era dell'account eliminato").toBe(false);
		await leave(page);
	});
});
