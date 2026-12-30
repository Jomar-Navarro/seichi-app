import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";
import { day, seedRoundTrip, seedSight, seedStop, seedStopsTrip, stopId } from "./support/stops";

/**
 * I posti da vedere dentro una tappa, giorno per giorno (#378, scheda `viaggi.md`).
 *
 * Chi vede e scrive che cosa, e i posti che seguono i giorni della loro tappa, li prova il database
 * (`supabase/tests/posti.test.sql`); i calcoli `lib/trip-sights.test.ts`.
 *
 * Controprove:
 *   p1 · `preventDefault()` tolto dai chip: cade «si scrivono», su Invio dopo il tocco;
 *   p2 · `sendSight()` che mette in cima: cade «si scrivono», sull'ordine del giorno;
 *   p3 · `visit_time` tolto da `saveTripSight()`: cade «dal suo pannello»;
 *   p4 · `focusAfter()` tolto da «Rimetti»: cade «dal suo pannello», sul fuoco;
 *   p5 · `first` a zero in `TripSightsOrder`: cade «si trascinano», su «lascialo qui» sopra il primo titolo;
 *   p6 · `canTick()` sempre vero: cadono «in viaggio» e «chiuso»;
 *   p7 · il pannello di un posto dentro la sezione di oggi: cade «in viaggio», che lo perde;
 *   p8 · `lost` tolto da `useSightActions()`: cade «rifiutato»;
 *   p9 · `SR414` senza rivalidare la pagina: cade «rifiutato», sui giorni di prima;
 *   p10 · `ignoreDuplicates` tolto da `addTripSight()`: cade «rifiutato», che lo riscrive com'era;
 *   p11 · `deleteHintSights` mai mostrato: cade «una tappa eliminata»;
 *   p12 · i comandi anche a viaggio chiuso: cade «chiuso»;
 *   p13 · `TaskProblems` di `TripToday` solo dentro una sezione: cade «l'ultimo di oggi»;
 *   p14 · `useFocusBack()` tolto: cadono «dal suo pannello» e «l'ultimo di oggi», sul fuoco;
 *   p15 · `setTripPreview()` tolto da `NextStop`: cade «si scrivono», sullo scheletro di Kyoto;
 *   p16 · `sightError()` che rivalida solo per `SR414`: cade «tolto da un altro dispositivo»;
 *   p17 · la spunta senza `until`: cade lo stesso, su quello mandato a domani;
 *   p18 · `actions.report()` tolto da `SightForm`: cade lo stesso, sul modulo che si chiude;
 *   p19 · `TripToday` sotto le tappe nei giorni di volo: cade «nei giorni di volo».
 */
test.use({ timezoneId: "UTC" });

const sheet = (page: Page, name: string | RegExp) => page.getByRole("dialog", { name });
const said = (page: Page) => page.locator(".sr-only[data-dialog-keep-alive]");
const add = (page: Page) => page.getByRole("textbox", { name: "Un posto da vedere" });
const undecided = (page: Page) => page.getByRole("region", { name: "Da decidere" });
/** Un giorno nella pagina di una città: il suo comando, e i posti che ha sotto. */
const dayRow = (page: Page, n: number) => page.getByRole("button", { name: new RegExp(`^Giorno ${n},`) });
const inDay = (page: Page, n: number) => page.locator("ol > li").filter({ has: dayRow(page, n) }).locator("ul > li");
const grip = (page: Page, name: string) => page.getByRole("button", { name: `Sposta ${name}`, exact: true });

type Row = { name: string; day: string | null; visit_time: string | null; notes: string | null; seen: boolean };
const saved = (a: TestAccount) => a.rest<Row[]>("GET", "trip_sights?select=name,day,visit_time,notes,seen&order=position.asc.nullslast,created_at,id");
/** «Shibuya 0», «Ginza ?»: ogni posto col suo giorno contato da `from`. */
const expectSaved = (a: TestAccount, from: number, wanted: string[], why?: string) =>
	expect
		.poll(async () => (await saved(a)).map((r) => `${r.name} ${r.day === null ? "?" : (Date.parse(r.day) - Date.parse(day(from))) / 86_400_000}`), why)
		.toEqual(wanted);

/** Tokyo 5 notti, Kyoto 3 con Nara in giornata, dal giorno `from`. */
async function japan(account: TestAccount, from: number) {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, from, from - 8);
	await seedStop(account, id, "Tokyo", from, from - 5, { lodging: "Hotel Asakusa" });
	await seedStop(account, id, "Kyoto", from - 5, from - 8, { arrival_mode: "treno" });
	await seedStop(account, id, "Nara", from - 6, from - 6);
	const [tokyo, kyoto, nara] = await Promise.all(["Tokyo", "Kyoto", "Nara"].map((place) => stopId(account, place)));
	return { id, tokyo, kyoto, nara };
}

/** `path` è la pagina da cui si salva: le sue action rispondono con un guasto, finché non si toglie. */
async function refuse(page: Page, path: string) {
	await page.route(`**${path}`, async (route) => {
		if (route.request().method() === "POST") await route.fulfill({ status: 500, body: "guasto" });
		else await route.continue();
	});
	return () => page.unroute(`**${path}`);
}

test("si scrivono prima, e il giorno si sceglie dopo: dalla tappa ai suoi giorni", async ({ page, account }) => {
	const { id, kyoto } = await japan(account, -10);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await page.getByRole("button", { name: /Tokyo/ }).click();
	await sheet(page, "Tokyo").getByRole("button", { name: /Da vedere/ }).click();
	await expect(page.getByRole("heading", { name: "Tokyo", level: 1 })).toBeVisible();
	await expect(page.getByText("Scrivi i posti adesso, il giorno lo scegli quando vuoi.")).toBeVisible();
	await expect(page.getByRole("button", { name: "Riordina" })).toHaveCount(0);
	await expect(dayRow(page, 1)).toHaveAccessibleName(/si arriva$/);
	await expect(dayRow(page, 6)).toHaveAccessibleName(/si parte$/);

	// Uno dopo l'altro, senza lasciare il campo.
	await add(page).click();
	for (const name of ["Shibuya", "Ginza", "Museo Ghibli"]) {
		await page.keyboard.type(name);
		await page.keyboard.press("Enter");
	}
	await expect(add(page)).toBeFocused();
	await expect(add(page)).toHaveValue("");
	await expect(undecided(page).getByRole("button")).toHaveText(["Shibuya", "Ginza", "Museo Ghibli"]);
	await expect(page.getByText("Tocca un giorno per metterci un posto.")).toBeVisible();
	await expect(page.getByText(/3 posti$/)).toBeVisible();

	await dayRow(page, 2).click();
	const second = sheet(page, /^\S+ \d+ \S+$/);
	await expect(second.getByText("Giorno 2 a Tokyo")).toBeVisible();
	await second.getByRole("button", { name: "Ginza" }).click();
	await second.getByRole("textbox", { name: "Un posto da vedere" }).click();
	// Il tocco su un nome non toglie il fuoco dal campo: sul telefono la tastiera resta su.
	await second.getByRole("button", { name: "Museo Ghibli" }).click();
	await page.keyboard.type("Parco di Ueno");
	await page.keyboard.press("Enter");
	await expect(second.getByRole("group").getByText("Parco di Ueno")).toBeVisible();
	await expectSaved(account, -10, ["Shibuya ?", "Ginza 1", "Museo Ghibli 1", "Parco di Ueno 1"]);
	await second.getByRole("button", { name: "Chiudi" }).click();
	await expect(inDay(page, 2)).toHaveText(["Ginza", "Museo Ghibli", "Parco di Ueno"]);
	await expect(undecided(page).getByRole("button")).toHaveText(["Shibuya"]);
	await expect(page.getByText("Tocca un giorno per metterci un posto.")).toHaveCount(0);

	// La strada porta alla città dopo, e indietro alle tappe, che dicono quanti sono.
	// Dopo un salvataggio Next richiede da capo le pagine pronte: toccata in quel momento, Kyoto non ha ancora uno scheletro.
	await page.reload();
	await page.waitForLoadState("networkidle");
	let arrive = () => {};
	const held = new Promise<void>((resolve) => (arrive = resolve));
	await page.route(`**/tappe/${kyoto}?_rsc=*`, async (route) => {
		if (route.request().headers()["next-router-prefetch"] === undefined) await held;
		await route.continue();
	});
	await page.getByRole("link", { name: /Kyoto/ }).click();
	await expect(page.getByRole("heading", { name: "Kyoto", level: 1 }), "lo scheletro sa già dove si va").toBeVisible();
	await expect(dayRow(page, 1)).toHaveCount(0);
	arrive();
	await expect(dayRow(page, 2)).toHaveAccessibleName(/Nara in giornata$/);
	await expect(dayRow(page, 4)).toHaveAccessibleName(/si torna a casa$/);
	await page.getByRole("link", { name: "Indietro" }).click();
	await expect(page.getByRole("button", { name: /Tokyo/ })).toContainText("4 posti da vedere");
});

test("dal suo pannello un posto cambia giorno, ora e nota, torna da decidere e si elimina", async ({ page, account }) => {
	const { id, tokyo } = await japan(account, -10);
	await seedSight(account, id, tokyo, "Museo Ghibli", -10);
	await seedSight(account, id, tokyo, "Akihabara", -12);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await page.getByRole("button", { name: "Museo Ghibli" }).click();
	const place = sheet(page, "Museo Ghibli");
	await expect(place.getByRole("link", { name: "Apri in Google Maps" })).toHaveAttribute("href", /query=Museo\+Ghibli%2C\+Tokyo/);
	const days = place.getByRole("group", { name: "Che giorno" }).getByRole("button");
	await expect(days, "solo i giorni in cui si è lì").toHaveCount(6);
	await days.nth(2).click();
	await expect(place.getByText(/^Giorno 3 · /)).toBeVisible();
	await expectSaved(account, -10, ["Akihabara 2", "Museo Ghibli 2"]);

	await place.getByRole("button", { name: "Rimetti fra quelli da decidere" }).click();
	await expect(place.getByText("Giorno da decidere")).toBeVisible();
	await expect(days.first()).toBeFocused();
	await expect(said(page)).toHaveText("Museo Ghibli: Da decidere.");
	await days.nth(1).click();
	await expectSaved(account, -10, ["Akihabara 2", "Museo Ghibli 1"]);
	// La riga da cui si è aperto era in un altro giorno: il fuoco va a quella di adesso.
	await page.keyboard.press("Escape");
	await expect(place).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Museo Ghibli" })).toBeFocused();
	await page.keyboard.press("Enter");

	await place.getByRole("button", { name: "Modifica" }).click();
	const form = sheet(page, "Modifica posto");
	await form.getByLabel("A che ora").fill("10:7");
	await form.getByLabel("Nota").fill("I biglietti si prendono prima");
	await expect(form.getByRole("alert")).toHaveText("Scrivi l'ora così: 10:50");
	await expect(form.getByRole("button", { name: "Salva posto" })).toBeDisabled();
	await form.getByLabel("A che ora").fill("930");
	await form.getByRole("button", { name: "Salva posto" }).click();
	await expect(form).toHaveCount(0);
	await expect(inDay(page, 2)).toContainText(["Museo GhibliI biglietti si prendono prima9:30"]);
	expect((await saved(account)).find((r) => r.name === "Museo Ghibli")).toMatchObject({ visit_time: "09:30:00", notes: "I biglietti si prendono prima" });

	await page.getByRole("button", { name: /Museo Ghibli/ }).click();
	await place.getByRole("button", { name: "Modifica" }).click();
	await form.getByRole("button", { name: "Elimina" }).click();
	await form.getByRole("button", { name: "Elimina posto" }).click();
	await expect(form).toHaveCount(0);
	await expect(page.getByRole("button", { name: /Museo Ghibli/ })).toHaveCount(0);
	await expectSaved(account, -10, ["Akihabara 2"]);
});

/**
 * Difetto custodito (#389): tolta la voce del pannello, Next credeva a un ritorno vero, scartava la risposta
 * appena arrivata e rimetteva i dati di prima. La riga tornava un istante nel giorno vecchio, e il fuoco cadeva.
 *
 * Il processore è rallentato, o fra la risposta e la pagina nuova non c'è il tempo di chiudere. Controprove: in
 * `lib/own-steps.ts` togliere `stopImmediatePropagation()` (tutti e due); in `takeStep()` restituire falso se
 * `stepping` è nullo (solo Indietro).
 */
for (const how of ["Esc", "Indietro"]) {
	test(`chiuso con ${how} appena arriva la risposta, il posto resta nel giorno nuovo e il fuoco sulla sua riga`, async ({ page, account }) => {
		const { id, tokyo } = await japan(account, -10);
		await seedSight(account, id, tokyo, "Museo Ghibli", -10);
		await login(page, account);
		await open(page, `/viaggi/${id}/tappe/${tokyo}`);
		const row = page.getByRole("button", { name: "Museo Ghibli" });
		await row.click();
		const place = sheet(page, "Museo Ghibli");
		await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 8 });
		const answered = page.waitForResponse((r) => r.request().headers()["next-action"] !== undefined).then((r) => r.finished());
		await place.getByRole("group", { name: "Che giorno" }).getByRole("button").nth(2).click();
		await answered;
		await page.evaluate(() => {
			const w = window as unknown as { rows: Set<Element> };
			w.rows = new Set();
			const look = () => document.querySelectorAll("[data-sight]").forEach((el) => w.rows.add(el));
			look();
			new MutationObserver(look).observe(document.body, { subtree: true, childList: true });
		});
		if (how === "Esc") await page.keyboard.press("Escape");
		else await page.evaluate(() => window.history.back());
		await expect(place).toHaveCount(0);
		await page.waitForLoadState("networkidle");

		await expect(row).toBeFocused();
		await expect(inDay(page, 3)).toHaveText(["Museo Ghibli"]);
		expect(await page.evaluate(() => (window as unknown as { rows: Set<Element> }).rows.size), "la riga non è mai rinata").toBe(1);
	});
}

test("si trascinano da un giorno all'altro, e con le frecce si sente dove finiscono", async ({ page, account }) => {
	const { id, tokyo } = await japan(account, -10);
	await seedSight(account, id, tokyo, "Ginza", null);
	await seedSight(account, id, tokyo, "Shibuya", -10);
	await seedSight(account, id, tokyo, "Ueno", -11);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await page.getByRole("button", { name: "Riordina" }).click();
	const order = sheet(page, "Riordina i posti");

	const from = (await grip(page, "Ginza").boundingBox())!;
	const to = (await grip(page, "Ueno").boundingBox())!;
	const x = from.x + from.width / 2;
	await page.mouse.move(x, from.y + from.height / 2);
	await page.mouse.down();
	await page.mouse.move(x, to.y + to.height / 2 + 4, { steps: 8 });
	await expect(order.getByText("lascialo qui").filter({ visible: true })).toHaveCount(1);
	await page.mouse.up();
	await expect(order.getByText("lascialo qui").filter({ visible: true })).toHaveCount(0);
	await expectSaved(account, -10, ["Shibuya 0", "Ueno 1", "Ginza 1"]);

	// Sopra «Da decidere» non si va: né col dito, né con le frecce.
	await grip(page, "Shibuya").press("ArrowUp");
	await expect(said(page)).toHaveText("Shibuya: Da decidere.");
	await expectSaved(account, -10, ["Shibuya ?", "Ueno 1", "Ginza 1"]);
	await grip(page, "Shibuya").press("ArrowUp");
	const first = (await grip(page, "Shibuya").boundingBox())!;
	await page.mouse.move(x, first.y + first.height / 2);
	await page.mouse.down();
	await page.mouse.move(x, first.y - 120, { steps: 6 });
	await expect(order.getByText("lascialo qui").filter({ visible: true }), "tenuto lassù, resta sotto il primo titolo").toHaveCount(1);
	await page.mouse.up();
	await expect(order.locator("[data-sort-row]").first()).toContainText("Da decidere");
	await grip(page, "Ginza").press("ArrowUp");
	await expect(said(page)).toHaveText("Ginza: 1 di 2.");
	await expectSaved(account, -10, ["Shibuya ?", "Ginza 1", "Ueno 1"]);
	await order.getByRole("button", { name: "Chiudi" }).click();
	await expect(inDay(page, 2)).toHaveText(["Ginza", "Ueno"]);
});

test("in viaggio si spunta ciò che si è visto, anche dalla pagina del viaggio", async ({ page, account }) => {
	const { id, tokyo, kyoto } = await japan(account, 5);
	await seedSight(account, id, tokyo, "Akihabara", 1);
	await seedSight(account, id, tokyo, "Shibuya", 0);
	await seedSight(account, id, kyoto, "Fushimi Inari", 0);
	await seedSight(account, id, kyoto, "Kiyomizu-dera", -1);
	await seedSight(account, id, kyoto, "Nishiki", null);
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	// Oggi si cambia città: ci sono i posti di tutte e due.
	const today = page.getByRole("region", { name: "Oggi a Kyoto" });
	await expect(page.getByRole("region", { name: "Oggi a Tokyo" }).getByRole("checkbox")).toHaveCount(1);
	const box = today.getByRole("checkbox", { name: "Visto: Fushimi Inari" });
	await box.click();
	await expect(box).toBeChecked();
	await expect.poll(async () => (await saved(account)).filter((r) => r.seen).map((r) => r.name)).toEqual(["Fushimi Inari"]);

	// Spostato a domani la sezione se ne va, e il suo pannello resta.
	await today.getByRole("button", { name: "Fushimi Inari" }).click();
	const place = sheet(page, "Fushimi Inari");
	await place.getByRole("group", { name: "Che giorno" }).getByRole("button").nth(1).click();
	await expect(place.getByText(/^Giorno 2 · /)).toBeVisible();
	await expect.poll(async () => (await saved(account)).find((r) => r.name === "Fushimi Inari")).toMatchObject({ day: day(-1), seen: false });
	await place.getByRole("button", { name: "Chiudi" }).click();
	await expect(place).toHaveCount(0);
	await expect(today).toHaveCount(0);

	await page.getByRole("link", { name: "Vedi tutto" }).click();
	await expect(page.getByRole("heading", { name: "Tokyo", level: 1 })).toBeVisible();
	await expect(page.getByRole("checkbox"), "quelli di ieri e di oggi").toHaveCount(2);
	await open(page, `/viaggi/${id}/tappe/${kyoto}`);
	await expect(page.getByRole("checkbox"), "domani e da decidere non si spuntano").toHaveCount(0);
	await expect(page.getByRole("heading", { level: 2 }), "in viaggio prima la giornata").toHaveText(["Giorno per giorno", "Da decidere"]);
	await expect(page.getByText(/3 posti$/), "mandato a domani non è più visto").toBeVisible();
});

test("mandato a domani l'ultimo di oggi, ciò che poi non si salva lo dice la pagina", async ({ page, account }) => {
	const { id, tokyo } = await japan(account, 2);
	await seedSight(account, id, tokyo, "Ginza", 0);
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	const today = page.getByRole("region", { name: "Oggi a Tokyo" });
	await today.getByRole("button", { name: "Ginza" }).click();
	const place = sheet(page, "Ginza");
	const days = place.getByRole("group", { name: "Che giorno" }).getByRole("button");
	await days.nth(3).click();
	await expect(today).toHaveCount(0);
	await expectSaved(account, 2, ["Ginza 3"]);
	await refuse(page, `/viaggi/${id}`);
	await days.nth(4).click();
	const refused = "Non è stato possibile salvare. Riprova.";
	await expect(place.getByRole("alert")).toHaveText(refused);
	await expect(place.getByText(/^Giorno 4 · /), "torna dov'era").toBeVisible();
	await page.keyboard.press("Escape");
	await expect(place).toHaveCount(0);
	await expect(page.getByRole("link", { name: "Vedi tutte e 3" }), "la sezione non c'è più: il fuoco va a ciò che segue").toBeFocused();
	// Per ruolo: la copia del pannello che esce ha lo stesso testo, ma è muta.
	await expect(page.getByRole("alert").filter({ hasText: refused })).toBeVisible();
});

test("rifiutato, un posto non si perde: si riprova, e i giorni sono quelli di adesso", async ({ page, account }) => {
	const { id, tokyo } = await japan(account, -10);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	const path = `/viaggi/${id}/tappe/${tokyo}`;
	const restore = await refuse(page, path);
	await add(page).fill("Ginza");
	await add(page).press("Enter");
	await expect(page.getByText("Non salvati: Ginza")).toBeVisible();
	await expect(undecided(page).getByRole("button", { name: "Ginza" })).toHaveCount(0);
	await restore();
	await page.getByRole("button", { name: "Riprova" }).click();
	await expect(undecided(page).getByRole("button", { name: "Ginza" })).toBeVisible();
	await expect(page.getByText("Non salvati: Ginza")).toHaveCount(0);
	await expectSaved(account, -10, ["Ginza ?"]);

	// Salvato davvero, ma la risposta si perde; intanto un altro dispositivo gli dà un giorno, che resta suo.
	await page.route(`**${path}`, async (route) => {
		if (route.request().method() !== "POST") return route.continue();
		await route.fetch();
		await route.fulfill({ status: 500, body: "guasto" });
	});
	await add(page).fill("Ueno");
	await add(page).press("Enter");
	await expect(page.getByText("Non salvati: Ueno")).toBeVisible();
	await restore();
	await account.rest("PATCH", "trip_sights?name=eq.Ueno", { day: day(-11) });
	await page.getByRole("button", { name: "Riprova" }).click();
	await expect(inDay(page, 2)).toHaveText(["Ueno"]);
	await expectSaved(account, -10, ["Ginza ?", "Ueno 1"]);

	// Da un altro dispositivo la tappa si accorcia: il giorno scelto qui non c'è più.
	await account.rest("PATCH", `trip_stops?id=eq.${tokyo}`, { end_date: day(-12) });
	await page.getByRole("button", { name: "Ginza" }).click();
	const place = sheet(page, "Ginza");
	const days = place.getByRole("group", { name: "Che giorno" }).getByRole("button");
	await days.nth(4).click();
	await expect(place.getByRole("alert")).toHaveText("Nel frattempo i giorni di questa tappa sono cambiati. Scegli fra quelli di adesso.");
	await expect(days).toHaveCount(3);
	await expect(place.getByText("Giorno da decidere")).toBeVisible();
	await days.nth(2).click();
	await expect(place.getByRole("alert")).toHaveCount(0);
	await expectSaved(account, -10, ["Ueno 1", "Ginza 2"]);
});

test("tolto da un altro dispositivo, o mandato a domani, lo si dice e la pagina torna com'è", async ({ page, account }) => {
	const { id, tokyo } = await japan(account, 2);
	for (const name of ["Shibuya", "Ginza", "Ueno", "Akihabara"]) await seedSight(account, id, tokyo, name, 0);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	const other = (name: string) => `trip_sights?name=eq.${name}`;
	const problem = (text: string) => page.getByRole("alert").filter({ hasText: text });
	const box = (name: string) => page.getByRole("checkbox", { name: `Visto: ${name}` });

	await account.rest("PATCH", other("Shibuya"), { day: day(-1) });
	await box("Shibuya").click();
	await expect(problem("Nel frattempo questo posto è stato spostato o tolto.")).toBeVisible();
	await expect(inDay(page, 4)).toHaveText(["Shibuya"]);
	expect((await saved(account)).filter((r) => r.seen)).toEqual([]);

	await page.getByRole("button", { name: "Ginza" }).click();
	await account.rest("DELETE", other("Ginza"));
	await sheet(page, "Ginza").getByRole("group", { name: "Che giorno" }).getByRole("button").nth(4).click();
	await expect(sheet(page, "Ginza")).toHaveCount(0);
	await expect(problem("Questo posto non c'è più.")).toBeVisible();
	await expect(page.getByRole("button", { name: "Ginza" })).toHaveCount(0);
	// Una modifica riuscita toglie l'avviso di prima.
	await box("Akihabara").click();
	await expect(problem("Questo posto non c'è più.")).toHaveCount(0);

	await page.getByRole("button", { name: "Ueno" }).click();
	await sheet(page, "Ueno").getByRole("button", { name: "Modifica" }).click();
	const form = sheet(page, "Modifica posto");
	await form.getByLabel("Nota").fill("Il parco");
	await account.rest("DELETE", other("Ueno"));
	await form.getByRole("button", { name: "Salva posto" }).click();
	await expect(form).toHaveCount(0);
	await expect(problem("Questo posto non c'è più.")).toBeVisible();

	await account.rest("DELETE", `trip_stops?id=eq.${tokyo}`);
	await add(page).fill("Asakusa");
	await add(page).press("Enter");
	await expect(page.getByText("Questa tappa non c'è più.")).toBeVisible();
	await expect(add(page)).toHaveCount(0);
});

test("nei giorni di volo i posti di oggi salgono con le tappe, sopra di loro", async ({ page, account }) => {
	const { id, tokyo } = await japan(account, 0);
	await seedRoundTrip(account, id, 0, -8);
	await seedSight(account, id, tokyo, "Shibuya", 0);
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	const top = async (name: string) => (await page.getByRole("heading", { name, exact: true }).boundingBox())!.y;
	await expect(page.getByRole("region", { name: "Oggi a Tokyo" })).toHaveCount(1);
	expect(await top("Oggi a Tokyo")).toBeLessThan(await top("Tappe"));
	expect(await top("Tappe")).toBeLessThan((await page.getByRole("button", { name: "Aggiungi spesa" }).filter({ visible: true }).first().boundingBox())!.y);
});

test("una gita ha un giorno solo, e niente da decidere", async ({ page, account }) => {
	const { id, nara } = await japan(account, -10);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${nara}`);
	await expect(page.getByRole("heading", { level: 2 })).toHaveCount(0);
	await add(page).fill("Il parco dei cervi");
	await add(page).press("Enter");
	await expectSaved(account, -10, ["Il parco dei cervi 6"]);
	await page.getByRole("button", { name: "Il parco dei cervi" }).click();
	const place = sheet(page, "Il parco dei cervi");
	await expect(place.getByRole("link", { name: "Apri in Google Maps" })).toBeVisible();
	await expect(place.getByRole("group", { name: "Che giorno" })).toHaveCount(0);
});

test("una tappa eliminata porta via i suoi posti, e lo dice prima", async ({ page, account }) => {
	const { id, tokyo } = await japan(account, -10);
	await seedSight(account, id, tokyo, "Ginza", null);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	const remove = async (place: string) => {
		await page.getByRole("button", { name: new RegExp(place) }).click();
		await sheet(page, place).getByRole("button", { name: "Modifica" }).click();
		return sheet(page, "Modifica tappa").getByRole("button", { name: /Elimina tappa/ });
	};
	await expect(await remove("Nara")).toContainText("Le spese del viaggio restano");
	await sheet(page, "Modifica tappa").getByRole("button", { name: "Chiudi" }).click();
	const tokyoRow = await remove("Tokyo");
	await expect(tokyoRow).toContainText("Anche i suoi posti da vedere. Le spese restano");
	await tokyoRow.click();
	await sheet(page, "Modifica tappa").getByRole("button", { name: "Elimina tappa" }).click();
	await expect(sheet(page, "Modifica tappa")).toHaveCount(0);
	await expectSaved(account, -10, []);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await expect(page.getByText("Questa tappa non c'è più.")).toBeVisible();
});

test("a viaggio chiuso i posti si leggono soltanto, e i giorni vuoti non ci sono", async ({ page, account }) => {
	const { id, tokyo, kyoto } = await japan(account, 20);
	await seedSight(account, id, tokyo, "Shibuya", 18, { seen: true });
	await seedSight(account, id, tokyo, "Ginza", null);
	await account.rest("POST", "rpc/close_trip", { p_trip_id: id, p_closed: true });
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await expect(page.getByRole("heading", { level: 3 })).toHaveText([/^Giorno 3, /]);
	await expect(page.getByRole("heading", { level: 2 })).toHaveText(["Giorno per giorno", "Senza un giorno"]);
	await expect(page.getByRole("checkbox")).toHaveCount(0);
	await expect(add(page)).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Riordina" })).toHaveCount(0);
	await page.getByRole("button", { name: /Shibuya/ }).click();
	const place = sheet(page, "Shibuya");
	await expect(place.getByRole("link", { name: "Apri in Google Maps" })).toBeVisible();
	await expect(place.getByRole("button")).toHaveCount(1);
	await open(page, `/viaggi/${id}/tappe/${kyoto}`);
	await expect(page.getByText("Nessun posto segnato.")).toBeVisible();
	await open(page, `/viaggi/${id}`);
	await expect(page.getByRole("region", { name: /^Oggi a/ })).toHaveCount(0);
});
