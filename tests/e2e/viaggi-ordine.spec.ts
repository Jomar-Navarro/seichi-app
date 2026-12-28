import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";
import { day, seedFlight, seedStop, seedStopsTrip } from "./support/stops";

/**
 * Le tappe, le cose da ricordare e i regali si mettono in ordine trascinandoli (#345, scheda
 * `viaggi.md`): spostando una tappa le notti restano e si muovono i giorni.
 *
 * I viaggi chiusi e gli altri utenti li provano anche le funzioni del database
 * (`supabase/tests/ordine.test.sql`).
 *
 * Controprove:
 *   o1 · `orderStops()` che non sposta le gite con la loro città: cade «le notti restano»;
 *   o2 · `onPointerCancel` che lascia la riga dov'è arrivata: cade lo stesso, sul gesto interrotto;
 *   o3 · `position` tolto dall'ordine di `trips-data.ts`: cade «restano dove si mettono»;
 *   o4 · `handleSave` che chiude anche con un errore: cade «un salvataggio che fallisce»;
 *   o5 · `SR409` senza rivalidare la pagina: cade lo stesso, sull'altro dispositivo;
 *   o6 · `announce()` tolto da «Riordina»: cade «con le frecce»;
 *   o7 · le maniglie anche a viaggio chiuso: cade «chiuso»;
 *   o8 · `touch-none` tolto da `SortGrip`: cade «col dito», sulla pagina che scorre;
 *   o9 · `settle()` senza lo scivolo del foglio: cade «dove la si lascia»;
 *   o10 · `scrollOn()` che si ferma all'ultimo posto: cade «col dito», sulla barra.
 */
test.use({ timezoneId: "UTC" });

const order = (page: Page) => page.getByRole("dialog", { name: "Riordina le tappe" });
const grip = (scope: Page | Locator, name: string) => scope.getByRole("button", { name: `Sposta ${name}`, exact: true }).filter({ visible: true });
/** Ciò che lo screen reader ha sentito per ultimo. */
const said = (page: Page) => page.locator(".sr-only[data-dialog-keep-alive]");

/** Prende una riga dalla maniglia e la porta su quella di `target`, senza lasciarla. */
async function carry(page: Page, from: Locator, target: Locator) {
	const a = (await from.boundingBox())!;
	const b = (await target.boundingBox())!;
	const x = a.x + a.width / 2;
	const y = a.y + a.height / 2;
	await page.mouse.move(x, y);
	await page.mouse.down();
	await page.mouse.move(x, b.y + b.height / 2, { steps: 8 });
}

/** I nomi delle maniglie, dalla prima riga all'ultima. */
const names = (scope: Page | Locator) =>
	scope
		.getByRole("button", { name: /^Sposta / })
		.filter({ visible: true })
		.evaluateAll((els) => els.map((el) => el.getAttribute("aria-label")!.replace("Sposta ", "")));
const expectOrder = (scope: Page | Locator, wanted: string[], why?: string) => expect.poll(() => names(scope), why).toEqual(wanted);

/** Tokyo 5 notti, Kyoto 5 con una gita a Nara, due giorni liberi, Osaka 3 (e un volo): tutto nel futuro. */
async function japan(account: TestAccount) {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, -10, -25);
	await seedStop(account, id, "Tokyo", -10, -15);
	await seedStop(account, id, "Kyoto", -15, -20, { arrival_mode: "treno" });
	await seedStop(account, id, "Nara", -17, -17);
	await seedStop(account, id, "Osaka", -22, -25, { lodging: "Hotel a Namba" });
	return id;
}

/** Le tappe nel database, contate in giorni dal primo del viaggio: «Tokyo 0-5». */
async function stops(account: TestAccount) {
	const rows = await account.rest<{ place: string; start_date: string; end_date: string }[]>("GET", "trip_stops?select=place,start_date,end_date&order=start_date,end_date");
	const days = (iso: string) => Math.round((Date.parse(iso) - Date.parse(rows[0].start_date)) / 86_400_000);
	return rows.map((r) => `${r.place} ${days(r.start_date)}-${days(r.end_date)}`);
}

test("le notti restano e i giorni si spostano, con la gita nella sua città e i giorni liberi al loro posto", async ({ page, account }) => {
	const id = await japan(account);
	await seedFlight(account, id, "Roma", "Tokyo", `${day(-9)}T10:35`, `${day(-10)}T09:00`, "XX1");
	expect(await stops(account)).toEqual(["Tokyo 0-5", "Kyoto 5-10", "Nara 7-7", "Osaka 12-15"]);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await page.getByRole("button", { name: "Riordina", exact: true }).click();
	const sheet = order(page);
	// La gita va con Kyoto: non ha una maniglia sua.
	await expectOrder(sheet, ["Tokyo", "Kyoto", "Osaka"]);
	const save = sheet.getByRole("button", { name: "Salva l'ordine" });
	await expect(save).toBeDisabled();

	// Un gesto interrotto dal sistema non è un rilascio: la riga torna dov'era.
	await carry(page, grip(sheet, "Osaka"), grip(sheet, "Tokyo"));
	await expect(sheet.getByText(/^era /)).toHaveCount(4);
	await grip(sheet, "Osaka").evaluate((el) => el.dispatchEvent(new PointerEvent("pointercancel", { bubbles: true, pointerId: 1 })));
	await page.mouse.up();
	await expect(sheet.getByText(/^era /)).toHaveCount(0);
	expect(await names(sheet)).toEqual(["Tokyo", "Kyoto", "Osaka"]);
	await expect(save).toBeDisabled();

	await carry(page, grip(sheet, "Osaka"), grip(sheet, "Tokyo"));
	await page.mouse.up();
	await expectOrder(sheet, ["Osaka", "Tokyo", "Kyoto"]);
	await expect(sheet.getByText("Per Osaka e Kyoto controlla l'alloggio e come ci arrivi. I voli non si spostano.")).toBeVisible();
	await save.click();
	await expect(sheet).toHaveCount(0);
	// I due giorni liberi erano fra la seconda e la terza, e ci restano.
	expect(await stops(account)).toEqual(["Osaka 0-3", "Tokyo 3-8", "Kyoto 10-15", "Nara 12-12"]);
	await expect(page.locator("ol [data-row-name]").filter({ visible: true })).toHaveText([/Roma/, "Osaka", "Tokyo", "Kyoto", "Nara"]);
});

test("un salvataggio che fallisce lascia le tappe com'erano, anche se intanto sono cambiate altrove", async ({ page, account }) => {
	const id = await japan(account);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await page.getByRole("button", { name: "Riordina", exact: true }).click();
	const sheet = order(page);
	await carry(page, grip(sheet, "Osaka"), grip(sheet, "Kyoto"));
	await page.mouse.up();
	const save = sheet.getByRole("button", { name: "Salva l'ordine" });

	await page.route(`**/viaggi/${id}/tappe*`, async (route) => {
		if (route.request().method() === "POST") await route.fulfill({ status: 500, body: "guasto" });
		else await route.continue();
	});
	await save.click();
	await expect(sheet.getByRole("alert")).toBeVisible();
	await expectOrder(sheet, ["Tokyo", "Osaka", "Kyoto"], "l'ordine scelto non si perde");
	expect(await stops(account)).toEqual(["Tokyo 0-5", "Kyoto 5-10", "Nara 7-7", "Osaka 12-15"]);
	await page.unroute(`**/viaggi/${id}/tappe*`);

	// Da un altro dispositivo si aggiunge una gita da Osaka: qui non si vede, e resterebbe nei giorni di prima.
	await seedStop(account, id, "Kobe", -23, -23);
	await save.click();
	await expect(sheet.getByRole("alert")).toHaveText("Nel frattempo le tappe sono cambiate. Chiudi e riapri «Riordina» per vederle.");
	expect(await stops(account)).toEqual(["Tokyo 0-5", "Kyoto 5-10", "Nara 7-7", "Osaka 12-15", "Kobe 13-13"]);
	await sheet.getByRole("button", { name: "Chiudi" }).click();
	await expect(sheet).toHaveCount(0);
	await page.getByRole("button", { name: "Riordina", exact: true }).click();
	await expect(sheet.getByText("Kobe", { exact: true })).toBeVisible();
	await carry(page, grip(sheet, "Osaka"), grip(sheet, "Kyoto"));
	await page.mouse.up();
	await sheet.getByRole("button", { name: "Salva l'ordine" }).click();
	await expect(sheet).toHaveCount(0);
	expect(await stops(account)).toEqual(["Tokyo 0-5", "Osaka 5-8", "Kobe 6-6", "Kyoto 10-15", "Nara 12-12"]);
});

test("con le frecce si fa lo stesso, e si sente dove è finita", async ({ page, account }) => {
	const id = await japan(account);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await page.getByRole("button", { name: "Riordina", exact: true }).click();
	const sheet = order(page);
	const osaka = grip(sheet, "Osaka");
	await osaka.focus();
	await page.keyboard.press("ArrowUp");
	await expect(said(page)).toHaveText("Osaka: 2 di 3.");
	await expect(osaka, "la maniglia tiene il fuoco").toBeFocused();
	await page.keyboard.press("ArrowUp");
	await expect(said(page)).toHaveText("Osaka: 1 di 3.");
	// In cima non c'è altro posto.
	await page.keyboard.press("ArrowUp");
	await expectOrder(sheet, ["Osaka", "Tokyo", "Kyoto"]);
	await page.keyboard.press("ArrowDown");
	await expect(said(page)).toHaveText("Osaka: 2 di 3.");
	await expect(osaka).toBeFocused();
	await sheet.getByRole("button", { name: "Salva l'ordine" }).click();
	await expect(said(page)).toHaveText("Ordine delle tappe salvato.");
	await expect(sheet).toHaveCount(0);
	expect(await stops(account)).toEqual(["Tokyo 0-5", "Osaka 5-8", "Kyoto 10-15", "Nara 12-12"]);
});

test("le cose da ricordare e i regali restano dove si mettono, col mouse e con le frecce", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -10);
	for (const [kind, title] of [["ricordare", "Passaporto"], ["ricordare", "Medicine"], ["ricordare", "Adattatore"], ["regalo", "Tè verde"], ["regalo", "Bacchette"]])
		await account.rest("POST", "trip_tasks", { user_id: account.id, trip_id: id, kind, title, leg: kind === "regalo" ? "ritorno" : null });
	await login(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await expectOrder(page, ["Passaporto", "Medicine", "Adattatore", "Tè verde", "Bacchette"]);

	await carry(page, grip(page, "Adattatore"), grip(page, "Passaporto"));
	await page.mouse.up();
	await expectOrder(page, ["Adattatore", "Passaporto", "Medicine", "Tè verde", "Bacchette"]);
	await grip(page, "Tè verde").focus();
	await page.keyboard.press("ArrowDown");
	await expect(said(page)).toHaveText("Tè verde: 2 di 2.");
	await expectOrder(page, ["Adattatore", "Passaporto", "Medicine", "Bacchette", "Tè verde"]);
	const saved = () => account.rest<{ title: string }[]>("GET", "trip_tasks?select=title&position=not.is.null&order=kind.desc,position");
	await expect.poll(async () => (await saved()).map((task) => task.title)).toEqual(["Adattatore", "Passaporto", "Medicine", "Bacchette", "Tè verde"]);

	await page.reload();
	await expectOrder(page, ["Adattatore", "Passaporto", "Medicine", "Bacchette", "Tè verde"]);
	// Una cosa nuova va in fondo al suo elenco.
	await page.getByRole("textbox", { name: "Aggiungi una cosa" }).fill("Caricatore");
	await page.keyboard.press("Enter");
	await expect(page.getByRole("checkbox", { name: "Caricatore" })).toBeVisible();
	await expectOrder(page, ["Adattatore", "Passaporto", "Medicine", "Caricatore", "Bacchette", "Tè verde"]);

	// Un ordine che non si salva torna quello di prima, e si dice.
	await page.route(`**/viaggi/${id}/promemoria*`, async (route) => {
		if (route.request().method() === "POST") await route.fulfill({ status: 500, body: "guasto" });
		else await route.continue();
	});
	await grip(page, "Caricatore").focus();
	await page.keyboard.press("ArrowUp");
	await expect(page.getByRole("alert").filter({ hasText: "Non è stato possibile salvare" })).toBeVisible();
	await expectOrder(page, ["Adattatore", "Passaporto", "Medicine", "Caricatore", "Bacchette", "Tè verde"]);
});

test("a viaggio chiuso non si riordina, e con una riga sola non c'è niente da scambiare", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 12, 2);
	await seedStop(account, id, "Kyoto", 12, 5);
	await seedStop(account, id, "Nara", 9, 9);
	const task = (title: string) => account.rest("POST", "trip_tasks", { user_id: account.id, trip_id: id, kind: "ricordare", title });
	await task("Rail Pass");
	await login(page, account);
	const reorder = page.getByRole("button", { name: "Riordina", exact: true });
	await open(page, `/viaggi/${id}/tappe`);
	await expect(page.getByRole("button", { name: "Aggiungi una tappa" })).toBeVisible();
	await expect(reorder, "Nara è una gita da Kyoto").toHaveCount(0);
	await open(page, `/viaggi/${id}/promemoria`);
	await expect(page.getByRole("checkbox", { name: "Rail Pass" })).toBeVisible();
	expect(await names(page)).toEqual([]);

	await seedStop(account, id, "Osaka", 5, 2);
	await task("Medicine");
	await open(page, `/viaggi/${id}/tappe`);
	await expect(reorder).toBeVisible();
	await open(page, `/viaggi/${id}/promemoria`);
	await expectOrder(page, ["Rail Pass", "Medicine"]);

	await account.rest("POST", "rpc/close_trip", { p_trip_id: id, p_closed: true });
	await open(page, `/viaggi/${id}/tappe`);
	await expect(page.getByText("Osaka").filter({ visible: true }).first()).toBeVisible();
	await expect(reorder).toHaveCount(0);
	await open(page, `/viaggi/${id}/promemoria`);
	await expect(page.getByText("Rail Pass")).toBeVisible();
	expect(await names(page)).toEqual([]);
});

test("col dito la pagina non scorre, e vicino al bordo scorre da sola", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -10);
	const titles = Array.from({ length: 24 }, (_, i) => `Cosa ${String(i + 1).padStart(2, "0")}`);
	await account.rest("POST", "trip_tasks", titles.map((title, i) => ({ id: randomUUID(), user_id: account.id, trip_id: id, kind: "ricordare", title, created_at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString() })));
	await login(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await expectOrder(page, titles);

	const cdp = await page.context().newCDPSession(page);
	const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number, y?: number) =>
		cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined || y === undefined ? [] : [{ x, y }] });
	const box = (await grip(page, "Cosa 10").boundingBox())!;
	const x = box.x + box.width / 2;
	const y = box.y + box.height / 2;
	const scrolled = () => page.evaluate(() => window.scrollY);
	await touch("touchStart", x, y);
	// Verso l'alto: col dito che scende la pagina, che è già in cima, starebbe ferma comunque.
	for (let i = 1; i <= 6; i++) await touch("touchMove", x, y - i * 40);
	expect(await scrolled(), "trascinare non è scorrere").toBe(0);
	// Fermo vicino al fondo, l'elenco va avanti finché la sua fine non è sopra la barra.
	await touch("touchMove", x, 860);
	const bar = (await page.getByRole("navigation").filter({ visible: true }).boundingBox())!;
	await expect
		.poll(async () => {
			const last = (await page.getByRole("textbox", { name: "Aggiungi una cosa" }).boundingBox())!;
			return last.y + last.height;
		})
		.toBeLessThan(bar.y);
	await touch("touchEnd");
	await expectOrder(page, [...titles.filter((title) => title !== "Cosa 10"), "Cosa 10"]);
	const moved = (await grip(page, "Cosa 10").boundingBox())!;
	expect(moved.y + moved.height, "e la riga si vede").toBeLessThan(bar.y);
});

test.describe("col movimento", () => {
	test.use({ reducedMotion: "no-preference" });

	test("una riga scivola al suo posto da dove la si lascia, anche se il foglio cresce", async ({ page, account }) => {
		const id = await japan(account);
		await login(page, account);
		await open(page, `/viaggi/${id}/tappe`);
		await page.getByRole("button", { name: "Riordina", exact: true }).click();
		const sheet = order(page);
		const still = () => page.evaluate(() => document.getAnimations().filter((a) => a.playState === "running" && !(a instanceof CSSAnimation)).length);
		await expect(sheet).toBeVisible();
		await expect.poll(still).toBe(0);
		await carry(page, grip(sheet, "Osaka"), grip(sheet, "Kyoto"));
		await expect.poll(still).toBe(0);
		// Prima e dopo, nello stesso compito: sotto l'elenco compare la nota, e il foglio si allunga.
		const seen = await grip(sheet, "Osaka").evaluate((el) => {
			const row = el.closest("[data-sort-row]")!;
			const panel = el.closest("[role=dialog]")!;
			const at = () => row.getBoundingClientRect().top;
			const [before, height] = [at(), panel.clientHeight];
			el.dispatchEvent(new PointerEvent("pointerup", { bubbles: true, pointerId: 1 }));
			return { before, after: at(), grown: panel.clientHeight - height };
		});
		await page.mouse.up();
		expect(seen.grown).toBeGreaterThan(20);
		expect(Math.abs(seen.after - seen.before)).toBeLessThan(1);
		await expect.poll(still).toBe(0);
		await expectOrder(sheet, ["Tokyo", "Osaka", "Kyoto"]);
		// Finito, non resta niente di scritto sulle righe, e il gruppo ritaglia di nuovo.
		await expect(page.locator("[data-sorting], [data-lifted], [data-crossed]")).toHaveCount(0);
		expect(await sheet.locator("[data-sort-row]").evaluateAll((els) => els.map((el) => (el as HTMLElement).style.cssText))).toEqual(["", "", ""]);
	});
});
