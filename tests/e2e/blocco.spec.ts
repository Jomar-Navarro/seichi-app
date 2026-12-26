import type { Page, Route } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/*
 * Il PIN si offre solo con uno schermo touch (#125): sul computer il blocco
 * vero è quello del sistema. E il tastierino si preme con `tap()`, non
 * `click()`: deduplica pointerdown e click (il click fantasma della 26a), e i
 * click sintetici di Playwright ci finiscono dentro.
 */
test.use({ hasTouch: true });

async function typePin(page: Page, pin: string) {
	for (const d of pin) await page.getByRole("button", { name: d, exact: true }).filter({ visible: true }).last().tap();
}

const veil = (page: Page) => page.getByText("Inserisci il PIN per aprire Seichi.");

/**
 * Il blocco con PIN scatta anche quando il cookie sparisce e il PIN resta.
 *
 * ⚠️ Il difetto che custodisce (#125): il PIN sta in `localStorage`, il flag
 * «c'è un PIN» in un cookie, e il client decideva dal solo cookie. Safari
 * (ITP) tronca a 7 giorni i cookie scritti da `document.cookie`: sparito il
 * cookie, l'app si apriva senza velo mentre le impostazioni dicevano «Attivo».
 * Il blocco era fail-closed sulla finestra di grazia e fail-OPEN sulla propria
 * esistenza. Ora decide l'unione delle due fonti, e il cookie lo riscrive il
 * server.
 *
 * Controprova: in `isPinEnabledOnClient()` guardare solo il cookie.
 */
test("il velo torna anche se il cookie del PIN è sparito", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/blocco");

	await page.getByRole("button", { name: "Imposta PIN" }).tap();
	await typePin(page, "123456");
	await expect(page.getByText("Conferma il PIN")).toBeVisible();
	await typePin(page, "123456");
	await expect(page.getByText("PIN impostato")).toBeVisible();
	await page.getByRole("button", { name: "Torna alle impostazioni" }).tap();
	await expect(page.getByText("attivo · 6 cifre")).toBeVisible();

	const cookie = async (name: string) => (await page.context().cookies()).find((c) => c.name === name);
	await expect.poll(async () => (await cookie("seichi-lock-enabled"))?.value).toBe("1");

	// Fuori dall'app oltre la finestra di grazia, e il cookie del flag tolto
	// come lo toglierebbe ITP. ⚠️ Prima `about:blank`: lasciare la pagina fa
	// scattare `visibilitychange`, che riscrive la finestra di grazia — i
	// cookie si toccano DOPO, come quando scadono ad app chiusa.
	await page.goto("about:blank");
	await page.context().clearCookies({ name: "seichi-lock-enabled" });
	await page.context().clearCookies({ name: "seichi-lock-active-until" });

	await open(page, "/?conto=");
	await expect(veil(page)).toBeVisible();

	// Cifre tutte diverse: il tastierino scarta la STESSA cifra ripetuta entro
	// 80ms (il duplicato del tocco), e Playwright tocca più in fretta di un dito.
	await typePin(page, "987650");
	await expect(page.getByText("PIN non corretto")).toBeVisible();
	await expect(veil(page)).toBeVisible();
	// L'errore resta a schermo ~900ms e intanto il tastierino non accetta cifre.
	await expect(page.getByText("PIN non corretto")).toHaveCount(0);

	await typePin(page, "123456");
	await expect(veil(page)).toHaveCount(0);
	// E il server ha riscritto il flag: al prossimo caricamento il primo byte è giusto.
	await expect.poll(async () => (await cookie("seichi-lock-enabled"))?.value).toBe("1");
});

const pinStored = (page: Page) => page.evaluate(() => localStorage.getItem("seichi-app-pin"));

/** Un PIN impostato, poi l'app riaperta oltre la finestra di grazia: il velo è su. */
async function lockedApp(page: Page, account: TestAccount) {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/blocco");
	await page.getByRole("button", { name: "Imposta PIN" }).tap();
	await typePin(page, "123456");
	await expect(page.getByText("Conferma il PIN")).toBeVisible();
	await typePin(page, "123456");
	await expect(page.getByText("PIN impostato")).toBeVisible();
	await expect.poll(async () => (await page.context().cookies()).some((c) => c.name === "seichi-lock-enabled")).toBe(true);
	await page.goto("about:blank");
	await page.context().clearCookies({ name: "seichi-lock-active-until" });
	await open(page, "/?conto=");
	await expect(veil(page)).toBeVisible();
}

async function forgetPin(page: Page) {
	await page.getByRole("button", { name: "Hai dimenticato il PIN?" }).tap();
	await page.getByRole("button", { name: "Esci e accedi di nuovo" }).tap();
}

/**
 * «Hai dimenticato il PIN?» non toglie il blocco a una sessione che resta (#301).
 *
 * ⚠️ Il difetto che custodisce: `clearPin()` girava PRIMA di `signOut()`. Con
 * l'uscita che non riusciva (offline, o dopo un deploy, che la rifiuta sempre)
 * il PIN spariva e la sessione no: chi aveva il telefono in mano entrava.
 *
 * Controprova: in `forgotPin()` (`AppLockScreen`) chiamare `clearPin()` prima di
 * `signOut()`: cadono i due scenari dell'uscita non riuscita, col velo che dice
 * «il PIN non c'è più». E in `useSignOut` togliere il controllo su `res.type`: cade
 * quello col 503.
 */
test("«Hai dimenticato il PIN?» esce anche se ogni server action è rifiutata", async ({ page, account }) => {
	await lockedApp(page, account);
	// Ciò che succede dopo un deploy: nessuna action di questa scheda esiste più.
	await page.route("**/*", (route) => {
		const headers = route.request().headers();
		if (!headers["next-action"]) return route.fallback();
		return route.continue({ headers: { ...headers, "next-action": "0".repeat(42) } });
	});

	await forgetPin(page);
	await page.waitForURL((u) => u.pathname === "/welcome");
	expect(await pinStored(page)).toBeNull();
	await page.goto("/");
	await page.waitForURL((u) => u.pathname === "/welcome");
});

// Le due strade del fallimento: la rete che non c'è (`fetch` rigetta) e la
// route che risponde di no, che è la difesa per il servizio giù. Due cause, due
// frasi (#341). Controprova: in `useSignOut` dare a entrambe la stessa frase.
for (const [caso, guasto, frase] of [
	["la rete non c'è", (route: Route) => route.abort(), "Non è stato possibile uscire: serve la connessione."],
	["la route risponde 503", (route: Route) => route.fulfill({ status: 503 }), "Non è stato possibile uscire: il servizio non risponde."],
] as const) {
	test(`se l'uscita non riesce (${caso}) il PIN resta, e lo si dice`, async ({ page, account }) => {
		await lockedApp(page, account);
		await page.route("**/auth/signout", guasto);

		await forgetPin(page);
		await expect(page.getByRole("alert").filter({ hasText: frase })).toBeInViewport();
		await expect(page.getByRole("button", { name: "Esci e accedi di nuovo" })).toBeFocused();
		await expect(veil(page)).toBeVisible();
		expect(await pinStored(page)).toBe("123456");

		await open(page, "/?conto=");
		await expect(veil(page)).toBeVisible();
		expect(await pinStored(page)).toBe("123456");
	});
}
