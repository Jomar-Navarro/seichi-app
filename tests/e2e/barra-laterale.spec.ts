import type { Page } from "@playwright/test";
import { BASE_URL, expect, leave, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * La barra laterale (#295): il tema ed «Esci» a vista, il ciottolo nei due gruppi e il
 * blocco in fondo che non salta.
 *
 * ⚠️ In Impostazioni i radio del tema ed «Esci» sono due: si cerca sempre dentro la barra o
 * dentro la pagina, mai il primo che capita.
 *
 * Controprove, ognuna rossa sul codice guastato:
 *   c1 · un interruttore (`Switch`) al posto di `ThemePicker`: le tre scelte non ci sono;
 *   c2 · «Esci» fuori dal suo `<form>`: si resta nell'app;
 *   c3 · `slot()` senza il mezzo passo: il ciottolo manca la voce del secondo gruppo;
 *   c4 · `Pebble` con `index ?? 0`: sfumando salta su Home;
 *   c5 · lo scheletro di prima (alto 56): il blocco salta all'arrivo del profilo;
 *   c6 · il tema ed «Esci» dentro `Identity`: con la lettura in corso non ci sono.
 */

const sidebar = (page: Page) => page.locator("[data-sidebar]");
const content = (page: Page) => page.locator('[data-recede="page"]');
const nav = (page: Page, name: string) => sidebar(page).getByRole("link", { name });

async function arrive(page: Page, account: Parameters<typeof seedBasic>[0], path: string) {
	await seedBasic(account);
	await login(page, account);
	await open(page, path);
}

/** Il bordo alto e l'altezza del ciottolo (le pagine o Impostazioni) e della voce. */
async function pebbleAndItem(page: Page, which: "pages" | "settings", item: string) {
	const pebble = sidebar(page).locator("[data-pebble]").nth(which === "pages" ? 0 : 1);
	const piece = (await pebble.locator("> div").first().boundingBox())!;
	const link = (await nav(page, item).boundingBox())!;
	return { pebble: [Math.round(piece.y), Math.round(link.height)], item: [Math.round(link.y), Math.round(link.height)] };
}

test("@desktop il tema scelto nella barra vale in Impostazioni, «Sistema» compreso, e viceversa", async ({ page, account }) => {
	await arrive(page, account, "/impostazioni");
	const inBar = (name: string) => sidebar(page).getByRole("radio", { name });
	const inPage = (name: string) => content(page).getByRole("radio", { name });
	const html = page.locator("html");

	await inBar("Scuro").click();
	await expect(inPage("Scuro")).toBeChecked();
	await expect(html).toHaveClass(/(^| )dark( |$)/);

	await inBar("Sistema").click();
	await expect(inPage("Sistema")).toBeChecked();
	await expect(html).not.toHaveClass(/(^| )dark( |$)/);

	await inPage("Scuro").click();
	await expect(inBar("Scuro")).toBeChecked();

	// Da tastiera: un posto solo nel Tab, e le frecce scelgono.
	await expect(sidebar(page).locator('[role="radio"][tabindex="0"]')).toHaveCount(1);
	await inBar("Scuro").focus();
	await page.keyboard.press("ArrowRight");
	await expect(inBar("Sistema")).toBeChecked();
	await expect(inBar("Sistema")).toBeFocused();
	await expect(inPage("Sistema")).toBeChecked();
	await page.keyboard.press("ArrowRight");
	await expect(inBar("Chiaro")).toBeChecked();
});

test("@desktop «Esci» dalla barra, con un tocco solo, porta a /welcome", async ({ page, account }) => {
	await arrive(page, account, "/?conto=");
	await sidebar(page).getByRole("button", { name: "Esci" }).click();
	await expect(page).toHaveURL(/\/welcome/);
});

test("@desktop il ciottolo combacia con le voci del secondo gruppo, e sfumando resta dov'era", async ({ page, account }) => {
	await arrive(page, account, "/?conto=");

	for (const item of ["Investimenti", "Viaggi"]) {
		await nav(page, item).click();
		await expect(nav(page, item)).toHaveAttribute("aria-current", "page");
		await expect
			.poll(async () => {
				const m = await pebbleAndItem(page, "pages", item);
				return Math.abs(m.pebble[0] - m.item[0]);
			}, { message: `il ciottolo su ${item}` })
			.toBeLessThanOrEqual(1);
	}

	const before = await pebbleAndItem(page, "pages", "Viaggi");
	await nav(page, "Impostazioni").click();
	const pages = sidebar(page).locator("[data-pebble]").first();
	await expect(pages).toHaveClass(/opacity-0/);
	// Durante la dissolvenza è ancora su Viaggi, non su Home.
	const during = await pebbleAndItem(page, "pages", "Viaggi");
	expect(during.pebble[0]).toBe(before.pebble[0]);

	await expect(nav(page, "Impostazioni")).toHaveAttribute("aria-current", "page");
	const settings = await pebbleAndItem(page, "settings", "Impostazioni");
	expect(Math.abs(settings.pebble[0] - settings.item[0])).toBeLessThanOrEqual(1);
});

/*
 * Come si ottiene la barra senza profilo. Non con `openHeld()`: la lettura di `profiles`
 * arriva prima che il server mandi l'involucro, e lo scheletro della riga non compare mai
 * (provato: i due scenari cadevano lì). Si usa la strada vera di un iPad ruotato: col
 * cookie `seichi-sidebar=0` il server non legge il profilo, e il client, che la barra la
 * vede, scrive "1" e chiede un `router.refresh()`.
 */
async function narrowCookie(page: Page) {
	// Prima si lascia l'app: la home del dopo accesso scriverebbe "1" sopra lo "0".
	await leave(page);
	await page.context().addCookies([{ name: "seichi-sidebar", value: "0", url: BASE_URL }]);
}

const skeletonRow = (page: Page) => sidebar(page).locator('[data-identity][aria-hidden="true"]');

test("@desktop il profilo in arrivo non sposta il blocco in fondo", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await narrowCookie(page);
	// Il refresh resta fermo finché lo scheletro non è stato misurato.
	let release!: () => void;
	const gate = new Promise<void>((resolve) => (release = resolve));
	await page.route("**/*", async (route) => {
		const headers = route.request().headers();
		if (headers.rsc === "1" && !headers["next-router-prefetch"]) await gate;
		await route.continue();
	});
	await open(page, "/?conto=");
	// Lo scheletro della riga, e non il nome: altrimenti non si starebbe provando niente.
	await expect(skeletonRow(page)).toBeVisible();
	const top = async () => (await nav(page, "Impostazioni").boundingBox())!.y;
	const row = async () => (await sidebar(page).locator("[data-identity]:visible").boundingBox())!.height;
	const skeleton = { top: await top(), row: await row() };

	release();
	await expect(sidebar(page).getByText(account.email)).toBeVisible();
	await expect(skeletonRow(page)).toHaveCount(0);
	expect({ top: await top(), row: await row() }).toEqual(skeleton);
});

test("@desktop il tema ed «Esci» non dipendono dalla riga del profilo", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await narrowCookie(page);
	// Il cookie resta "0": la riga non arriva mai.
	await page.addInitScript(() => {
		const cookie = Object.getOwnPropertyDescriptor(Document.prototype, "cookie")!;
		Object.defineProperty(document, "cookie", {
			get: () => cookie.get!.call(document),
			set: (value: string) => {
				if (!value.startsWith("seichi-sidebar=")) cookie.set!.call(document, value);
			},
		});
	});
	await open(page, "/?conto=");
	await expect(skeletonRow(page)).toBeVisible();

	await sidebar(page).getByRole("radio", { name: "Scuro" }).click();
	await expect(page.locator("html")).toHaveClass(/(^| )dark( |$)/);
	await expect(sidebar(page).getByRole("radio", { name: "Scuro" })).toBeChecked();
	await expect(skeletonRow(page), "la riga non è mai arrivata").toBeVisible();

	await sidebar(page).getByRole("button", { name: "Esci" }).click();
	await expect(page).toHaveURL(/\/welcome/);
});
