import type { Page } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * Le scorciatoie del computer (#172): `N` apre un movimento nuovo, `/` porta alla ricerca di
 * Movimenti. Solo dove c'è la barra laterale, che ne mostra i tasti.
 *
 * Controprove, sulle difese di `useShortcuts()` e, le ultime due, della barra laterale:
 *   c1 · senza il controllo sui campi: cade «nel campo una lettera è testo»;
 *   c2 · senza `hasOpenLayer()`: cade «con una tendina aperta il tasto non è un comando», e il
 *        primo scenario, dove «/» premuto nel pannello porta via;
 *   c3 · senza il controllo su `inert`: cade «sotto il velo del PIN non si apre niente»;
 *   c4 · senza guardare la larghezza: cade «sul telefono non ce ne sono»;
 *   c5 · senza `consumeSearch()` cambiando pagina: cade «chi va altrove non la vuole più»;
 *   c6 · senza `consumeSearch()` al clic su un'altra voce: cade «chi resta dov'è».
 */
const wizard = (page: Page) => page.getByRole("dialog", { name: "Nuovo movimento" });
const search = (page: Page) => page.getByRole("searchbox", { name: "Cerca movimenti" });
/** «Non si è aperto niente», guardato nell'istante del tasto, è verde anche se si sta aprendo. */
const settle = (page: Page) => page.waitForTimeout(500);

test("@desktop N apre un movimento nuovo, e / porta alla ricerca", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");

	// I tasti si leggono sulla voce, col puntatore sopra: «N» prende il posto del «+».
	// La home vuota ha altri due bottoni con questo nome: quello della barra è l'unico col tasto.
	const add = page.locator("button[aria-keyshortcuts=N]");
	await expect(add).toHaveAccessibleName("Nuovo movimento");
	const hint = add.getByText("N", { exact: true });
	await expect(hint).toHaveCSS("opacity", "0");
	await add.hover();
	await expect(hint).toHaveCSS("opacity", "1");
	await expect(add.locator("svg")).toHaveCSS("opacity", "0");
	const link = page.getByRole("link", { name: "Movimenti", exact: true });
	await expect(link).toHaveAttribute("aria-keyshortcuts", "/");

	await page.keyboard.press("n");
	await expect(wizard(page)).toBeVisible();
	// Dentro il pannello i tasti sono suoi: «/» non porta via ciò che si scrive.
	await wizard(page).getByRole("button", { name: /^Spesa/ }).click();
	await expect(wizard(page).locator('[data-amount="typed"]')).toBeVisible();
	await page.keyboard.type("12/n");
	await expect(wizard(page).locator('[data-amount="typed"]')).toHaveText(/12$/);
	await expect(page.getByRole("dialog")).toHaveCount(1);
	await page.keyboard.press("Escape");
	await expect(wizard(page)).toHaveCount(0);
	await expect(page).toHaveURL(/\/\?conto=$/);

	await page.keyboard.press("/");
	await expect(page).toHaveURL(/\/transazioni$/);
	await expect(search(page), "la ricerca ha il fuoco").toBeFocused();
	await page.keyboard.type("n/");
	await expect(search(page), "nel campo una lettera è testo").toHaveValue("n/");
	await expect(wizard(page)).toHaveCount(0);

	// Dalla pagina stessa: torna nel campo, e ciò che si scrive sostituisce.
	await page.getByRole("heading", { name: "Movimenti" }).click();
	await expect(search(page)).not.toBeFocused();
	await page.keyboard.press("/");
	await expect(search(page)).toBeFocused();
	await page.keyboard.type("pizza");
	await expect(search(page)).toHaveValue("pizza");
});

test("@desktop chi chiede la ricerca e va altrove non la vuole più", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	// Movimenti non risponde finché si resta sulla home: è lì che si cambia idea.
	let arrive = () => {};
	const late = new Promise<void>((resolve) => (arrive = resolve));
	await page.route(/\/transazioni\?/, async (route) => {
		await late;
		await route.continue().catch(() => {});
	});
	await page.keyboard.press("/");
	const side = (name: string) => page.getByRole("link", { name, exact: true }).filter({ visible: true }).first();
	await side("Conti").click();
	await expect(page).toHaveURL(/\/conti$/);
	arrive();
	await side("Movimenti").click();
	await expect(search(page)).toBeVisible();
	await settle(page);
	await expect(search(page)).not.toBeFocused();
});

test("@desktop chi chiede la ricerca e resta dov'è non la vuole più", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/conti");
	// Movimenti non risponde: il clic su «Conti» annulla la corsa, e la pagina non cambia mai.
	let arrive = () => {};
	const late = new Promise<void>((resolve) => (arrive = resolve));
	await page.route(/\/transazioni\?/, async (route) => {
		await late;
		await route.continue().catch(() => {});
	});
	const side = (name: string) => page.getByRole("link", { name, exact: true }).filter({ visible: true }).first();
	await page.keyboard.press("/");
	await side("Conti").click();
	await settle(page);
	await expect(page).toHaveURL(/\/conti$/);
	arrive();
	await side("Movimenti").click();
	await expect(search(page)).toBeVisible();
	await settle(page);
	await expect(search(page)).not.toBeFocused();
});

test("@desktop con una tendina aperta il tasto non è un comando", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await page.getByRole("button", { name: /^Periodo/ }).filter({ visible: true }).click();
	const menu = page.getByRole("listbox", { name: "Periodo" });
	await expect(menu).toBeVisible();
	await page.keyboard.press("n");
	await page.keyboard.press("/");
	await settle(page);
	await expect(menu).toBeVisible();
	await expect(wizard(page)).toHaveCount(0);
	await page.keyboard.press("Escape");
	await expect(menu).toHaveCount(0);
	await page.keyboard.press("n");
	await expect(wizard(page)).toBeVisible();
});

/** Il PIN si imposta solo da uno schermo touch, ma un iPad ha la barra laterale e può avere una tastiera. */
test("@desktop sotto il velo del PIN non si apre niente", async ({ page, account, baseURL }) => {
	await seedBasic(account);
	await login(page, account);
	await page.context().addCookies([{ name: "seichi-lock-enabled", value: "1", url: baseURL! }]);
	await page.goto("/");
	// Questo titolo c'è solo dopo l'idratazione: prima, i tasti non li ascolterebbe nessuno.
	await expect(page.getByText("Il PIN non c'è più")).toBeVisible();
	await page.keyboard.press("n");
	await page.keyboard.press("/");
	await settle(page);
	await expect(page.locator("[role=dialog]", { hasText: "Nuovo movimento" })).toHaveCount(0);
	await expect(page).toHaveURL(/\/$/);
});

test("sul telefono non ce ne sono", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	await page.keyboard.press("n");
	await page.keyboard.press("/");
	await settle(page);
	await expect(wizard(page)).toHaveCount(0);
	await expect(page).toHaveURL(/\/\?conto=$/);
});
