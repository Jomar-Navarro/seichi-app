import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { choose, doubleTap } from "./support/app";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, todayNoon } from "./support/seed";

/**
 * Le tappe di un viaggio (#319): dove si è oggi, le date proposte, ciò che esce dal viaggio,
 * la spesa dell'alloggio, il viaggio chiuso.
 *
 * Controprove:
 *   t1 · `proposeStop()` che parte sempre dall'inizio del viaggio: cade il primo test;
 *   t2 · `loadTrip` senza l'ordine per data: cade «cambiando le date»;
 *   t3 · `openAt`, o `min`, ignorato dal calendario: cade «un viaggio già coperto»;
 *   t4 · `newUuid()` dentro `save`: cade «un salvataggio fallito»;
 *   t5 · `draft` ignorato da `TripExpenseSheet`: cade «la spesa dell'alloggio»;
 *   t6 · `!trip.closed` tolto dal pannello: cade «a viaggio chiuso»;
 *   t7 · `focusOnMount` ignorato: cade «cambiando le date», sul fuoco;
 *   t8 · `useArmed()` sempre vera: cade «la spesa dell'alloggio», sul doppio tocco;
 *   t9 · `stopTap()` che non ferma niente (`useCloseOnBack.ts`): cade «la spesa dell'alloggio»,
 *        con due pannelli aperti;
 *   t10 · `arrival_mode` tolto da `saveTripStop`: cade «il mezzo si sceglie».
 */
// Il browser in UTC, come il server e il database: con quello a Roma, fra le 23 e mezzanotte
// «notte 3 di 5» sarebbe già la quarta (`test.md`).
test.use({ timezoneId: "UTC" });

const sheet = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const day = (daysAgo: number) => todayNoon(daysAgo).slice(0, 10);
const rows = (page: Page) => page.locator("ol > li > button");
const brief = (page: Page) => page.getByRole("region", { name: "Tappe" });

async function trip(a: TestAccount, pay: string, from: number, to: number) {
	const id = randomUUID();
	await a.rest("POST", "rpc/save_trip", {
		p_trip_id: id,
		p_name: "Giappone",
		p_start_date: day(from),
		p_end_date: day(to),
		p_currency: "JPY",
		p_people: [{ id: randomUUID(), name: "Anna" }],
		p_pay_account_id: pay,
	});
	return id;
}

/** Una tappa scritta dal database: `from` e `to` sono giorni fa, quindi negativi nel futuro. */
const stop = (a: TestAccount, tripId: string, place: string, from: number, to: number, rest: Record<string, string> = {}) =>
	a.rest("POST", "trip_stops", { user_id: a.id, trip_id: tripId, place, start_date: day(from), end_date: day(to), ...rest });

/** Il giorno, dal calendario del campo: si va avanti fino al suo mese. */
async function pickDay(scope: Locator, label: string, iso: string) {
	await scope.getByText(label, { exact: true }).locator("..").getByRole("button").first().click();
	const date = new Date(`${iso}T12:00:00Z`);
	const month = scope.getByText(date.toLocaleDateString("it-IT", { month: "long", year: "numeric" }), { exact: true });
	for (let i = 0; i < 3 && !(await month.isVisible()); i++) await scope.getByRole("button", { name: "Mese successivo" }).click();
	await expect(month).toBeVisible();
	await scope.getByRole("button", { name: String(date.getUTCDate()), exact: true }).click();
	// La copia che si chiude ha ancora il suo mese, e `getByText` la troverebbe.
	await expect(month).toHaveCount(0);
}

test("dal viaggio alle tappe: le date sono già proposte, e si vede dove si è e dove si va dopo", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await trip(account, s.accounts.principale, 2, -11);
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	await page.getByRole("link", { name: /^Aggiungi le tappe/ }).click();
	await expect(page.getByRole("heading", { name: "Dove si va?" })).toBeVisible();

	await page.getByRole("button", { name: "Aggiungi la prima tappa" }).click();
	const fresh = sheet(page, "Nuova tappa");
	await expect(fresh.getByText("Proposte: le date del viaggio.")).toBeVisible();
	await expect(fresh.getByRole("button", { name: "Salva tappa" })).toBeDisabled();
	await page.keyboard.press("Escape");
	await expect(fresh).toHaveCount(0);

	await stop(account, id, "Tokyo", 2, -3, { lodging: "Appartamento a Ueno" });
	await page.reload();
	await expect(rows(page)).toHaveText([/^1Tokyo.*Appartamento a Ueno\s*notte 3 di 5$/]);

	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	await expect(fresh.getByText("Proposte: dalla fine di Tokyo alla fine del viaggio.")).toBeVisible();
	await fresh.getByLabel("Dove", { exact: true }).fill("Kyoto");
	await fresh.getByLabel("Come ci arrivi").fill("In treno, la mattina");
	await fresh.getByLabel("Note").fill("Le chiavi dopo le 15\nIl portone è verde");
	await fresh.getByRole("button", { name: "Salva tappa" }).click();
	await expect(fresh).toHaveCount(0);
	await expect(rows(page)).toHaveText([/^1Tokyo/, /^2Kyoto.*Alloggio da decidere\s*8 notti$/]);
	await expect(page.getByRole("listitem").nth(1)).toContainText("In treno, la mattina");
	expect(await account.rest("GET", "trip_stops?place=eq.Kyoto&select=start_date,end_date,lodging,arrival,notes")).toEqual([
		{ start_date: day(-3), end_date: day(-11), lodging: null, arrival: "In treno, la mattina", notes: "Le chiavi dopo le 15\nIl portone è verde" },
	]);

	await page.getByRole("link", { name: "Indietro" }).click();
	await expect(brief(page).getByRole("link", { name: /Tokyo/ })).toContainText("Oggi · Appartamento a Ueno");
	await expect(brief(page).getByRole("link", { name: /Kyoto/ })).toContainText("Poi · Alloggio da decidere");
	await expect(brief(page).getByRole("link", { name: "Vedi le tappe" })).toBeVisible();
});

test("cambiando le date una tappa cambia posto e numero, e una fuori dal viaggio si segnala", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await trip(account, s.accounts.principale, 2, -11);
	// Scritte in disordine: l'ordine è quello delle date.
	await stop(account, id, "Osaka", -7, -11);
	await stop(account, id, "Kyoto", -3, -7);
	await stop(account, id, "Tokyo", 2, -3);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await expect(rows(page)).toHaveText([/^1Tokyo/, /^2Kyoto/, /^3Osaka/]);

	await rows(page).nth(1).click();
	await sheet(page, "Kyoto").getByRole("button", { name: "Modifica" }).click();
	const edit = sheet(page, "Modifica tappa");
	// «Modifica» sparisce: il fuoco passa ai campi, non alla pagina sotto.
	await expect(edit.getByRole("group", { name: "Modifica tappa" })).toBeFocused();
	await pickDay(edit, "Dal", day(-9));
	await expect(edit.getByRole("alert")).toHaveText("La fine viene prima dell'inizio");
	await expect(edit.getByRole("button", { name: "Salva tappa" })).toBeDisabled();
	await pickDay(edit, "Al", day(-13));
	await expect(edit.getByRole("alert")).toHaveCount(0);
	await edit.getByRole("button", { name: "Salva tappa" }).click();
	await expect(edit).toHaveCount(0);
	await expect(rows(page)).toHaveText([/^1Tokyo/, /^2Osaka/, /^3Kyoto.*Finisce 2 giorni dopo il viaggio$/]);

	await page.getByRole("link", { name: "Indietro" }).click();
	await expect(brief(page).getByRole("link", { name: "Vedi tutte e 3" })).toBeVisible();
	await expect(brief(page).getByRole("link", { name: /Osaka/ })).toContainText("Poi · Alloggio da decidere");
});

test("un viaggio già coperto non propone date a caso, e il calendario si apre sul viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	// Fra più di due mesi: il mese di oggi non è mai quello del viaggio.
	const id = await trip(account, s.accounts.principale, -70, -80);
	await stop(account, id, "Tokyo", -70, -80);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	const fresh = sheet(page, "Nuova tappa");
	await expect(fresh.getByText("Ogni giorno del viaggio ha già una tappa: scegli tu le date.")).toBeVisible();
	await fresh.getByLabel("Dove", { exact: true }).fill("Nikko");
	await expect(fresh.getByRole("button", { name: "Salva tappa" })).toBeDisabled();
	const calendar = (label: string) => fresh.getByText(label, { exact: true }).locator("..").getByRole("button").first().click();
	const month = (iso: string) => fresh.getByText(new Date(`${iso}T12:00:00Z`).toLocaleDateString("it-IT", { month: "long", year: "numeric" }), { exact: true });
	await calendar("Dal");
	await expect(month(day(-70))).toBeVisible();
	await calendar("Dal");
	// Con la fine prima dell'inizio, «Al» si apre dove c'è un giorno da scegliere.
	await pickDay(fresh, "Dal", day(-70));
	await pickDay(fresh, "Dal", day(-105));
	await calendar("Al");
	await expect(month(day(-105))).toBeVisible();
	await calendar("Al");
	await page.keyboard.press("Escape");
	await expect(fresh).toHaveCount(0);

	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	await fresh.getByLabel("Dove", { exact: true }).fill("Nikko");
	await pickDay(fresh, "Dal", day(-70));
	// Senza una fine è una gita in giornata, e non chiede dove si dorme.
	await fresh.getByRole("button", { name: "Salva tappa" }).click();
	await expect(fresh).toHaveCount(0);
	await expect(rows(page).filter({ hasText: "Nikko" })).toContainText("in giornata");
	await expect(rows(page).filter({ hasText: "Nikko" })).not.toContainText("Alloggio");
});

test("un salvataggio fallito tiene ciò che si è scritto, e riprovare non fa una seconda tappa", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await trip(account, s.accounts.principale, 2, -11);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await page.getByRole("button", { name: "Aggiungi la prima tappa" }).click();
	const fresh = sheet(page, "Nuova tappa");
	await fresh.getByLabel("Dove", { exact: true }).fill("Tokyo");
	await fresh.getByLabel("Dove dormi").fill("Appartamento a Ueno");

	// La richiesta arriva e si salva, la risposta no: è il caso che ne scriverebbe due.
	await page.route(`**/viaggi/${id}/tappe*`, async (route) => {
		if (route.request().method() !== "POST") return route.continue();
		await route.fetch();
		await route.fulfill({ status: 500, body: "guasto" });
	});
	await fresh.getByRole("button", { name: "Salva tappa" }).click();
	await expect(fresh.getByRole("alert")).toHaveText(/Non è stato possibile salvare/);
	await expect(fresh.getByLabel("Dove dormi")).toHaveValue("Appartamento a Ueno");
	await expect.poll(async () => (await account.rest<unknown[]>("GET", "trip_stops?select=id")).length).toBe(1);

	await page.unroute(`**/viaggi/${id}/tappe*`);
	await fresh.getByRole("button", { name: "Salva tappa" }).click();
	await expect(fresh).toHaveCount(0);
	await expect(rows(page)).toHaveText([/^1Tokyo/]);
	expect(await account.rest<unknown[]>("GET", "trip_stops?select=id")).toHaveLength(1);
});

test("la spesa dell'alloggio si apre già compilata, e resta quando la tappa se ne va", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await trip(account, s.accounts.principale, 2, -11);
	await stop(account, id, "Tokyo", 2, -3, { lodging: "Appartamento a Ueno", notes: "Terzo piano" });
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await rows(page).first().click();
	const read = sheet(page, "Tokyo");
	await expect(read.getByText("Terzo piano")).toBeVisible();
	const maps = read.getByRole("link", { name: /Apri in Google Maps/ });
	await expect(maps).toHaveAttribute("href", "https://www.google.com/maps/search/?api=1&query=Tokyo");
	await expect(maps).toHaveAttribute("rel", "noopener noreferrer");

	// Toccato due volte apre un pannello solo: il secondo tocco cade sul «+» della barra, lì sotto.
	const record = read.getByRole("button", { name: /^Registra la spesa dell'alloggio/ });
	const plus = page.locator("nav button[aria-label='Nuovo movimento']").filter({ visible: true });
	await expect(record).toBeInViewport({ ratio: 1 });
	await page.waitForTimeout(600); // il foglio è fermo
	const from = (await record.boundingBox())!;
	const under = (await plus.boundingBox())!;
	const at = { x: under.x + under.width / 2, y: under.y + under.height / 2 };
	expect(at.y > from.y && at.y < from.y + from.height, "il «+» sta sotto il bottone").toBe(true);
	await page.mouse.dblclick(at.x, at.y);
	const expense = sheet(page, "Nuova spesa");
	await expect(expense).toBeVisible();
	// Non `getByRole`: un pannello rimasto sotto è inerte, e non lo conterebbe.
	await expect(page.locator("[role=dialog]"), "un pannello solo").toHaveCount(1);
	await page.keyboard.type("34000");
	await expense.getByRole("button", { name: "Continua" }).click();
	await expect(expense.getByLabel("Nota", { exact: true })).toHaveValue("Appartamento a Ueno");
	expect(await account.rest("GET", "trip_expenses?select=id"), "aprire non salva").toEqual([]);
	await expense.getByLabel("Importo in euro").fill("200");
	await choose(expense, "Categoria", "Ristoranti");
	await expense.getByRole("button", { name: "Salva spesa" }).dblclick();
	await expect(expense).toHaveCount(0);
	type Saved = { notes: string; date: string; original_amount: number };
	const saved = await account.rest<Saved[]>("GET", "trip_expenses?select=notes,date,original_amount");
	expect(saved.map((e) => [e.notes, e.date.slice(0, 10), Number(e.original_amount)])).toEqual([["Appartamento a Ueno", day(2), 34000]]);

	await rows(page).first().click();
	await read.getByRole("button", { name: "Modifica" }).click();
	const edit = sheet(page, "Modifica tappa");
	// Due tocchi nello stesso punto: il secondo cade sul bottone rosso, che non lo prende.
	const red = edit.getByRole("button", { name: "Elimina tappa", exact: true });
	await doubleTap(page, edit.getByRole("button", { name: /^Elimina tappa/ }), 0.7, red);
	await expect(edit.getByRole("button", { name: "Annulla" })).toBeEnabled();
	expect(await account.rest("GET", "trip_stops?select=id"), "nessuno ha ancora confermato").toHaveLength(1);
	await red.click();
	await expect(edit).toHaveCount(0);
	await expect(page.getByRole("heading", { name: "Dove si va?" })).toBeVisible();
	expect(await account.rest<unknown[]>("GET", "trip_expenses?select=id")).toHaveLength(1);
});

test("il mezzo si sceglie, si cambia e si toglie", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await trip(account, s.accounts.principale, 2, -11);
	await stop(account, id, "Tokyo", 2, -3);
	await stop(account, id, "Kyoto", -3, -8);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	const road = page.locator("ol > li").nth(1).getByRole("paragraph");
	const saved = async () => (await account.rest<{ arrival_mode: string | null }[]>("GET", "trip_stops?place=eq.Kyoto&select=arrival_mode"))[0].arrival_mode;
	const edit = sheet(page, "Modifica tappa");
	const change = async (mode: string, text?: string) => {
		await rows(page).nth(1).click();
		await sheet(page, "Kyoto").getByRole("button", { name: "Modifica" }).click();
		await edit.getByRole("group", { name: "Mezzo" }).getByRole("button", { name: mode, exact: true }).click();
		if (text !== undefined) await edit.getByLabel("Come ci arrivi").fill(text);
		await edit.getByRole("button", { name: "Salva tappa" }).click();
		await expect(edit).toHaveCount(0);
	};
	await expect(road, "non detto, non si dice").toHaveCount(0);

	await change("Treno");
	await expect(road).toHaveText("In treno");
	await page.reload();
	await expect(road).toHaveText("In treno");
	expect(await saved()).toBe("treno");

	await change("Aereo", "un'ora e mezza");
	await expect(road).toHaveText("In aereo · un'ora e mezza");
	expect(await saved()).toBe("aereo");
	await rows(page).nth(1).click();
	await expect(sheet(page, "Kyoto").getByText("In aereo · un'ora e mezza")).toBeVisible();
	await sheet(page, "Kyoto").getByRole("button", { name: "Modifica" }).click();
	await expect(edit.getByRole("button", { name: "Aereo", exact: true })).toHaveAttribute("aria-pressed", "true");
	await edit.getByRole("button", { name: "Chiudi" }).click();
	await expect(edit).toHaveCount(0);

	// Toccato di nuovo si toglie, e ciò che si era scritto resta.
	await change("Aereo");
	await expect(road).toHaveText("un'ora e mezza");
	expect(await saved()).toBeNull();
});

test("a viaggio chiuso le tappe si leggono soltanto", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await trip(account, s.accounts.principale, 12, 2);
	await stop(account, id, "Tokyo", 12, 7);
	await stop(account, id, "Kyoto", 7, 2, { lodging: "Hotel vicino alla stazione" });
	await account.rest("POST", "rpc/close_trip", { p_trip_id: id, p_closed: true });
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	await brief(page).getByRole("link", { name: "Vedi le tappe" }).click();
	// Un alloggio mai scritto non è più «da decidere».
	await expect(rows(page)).toHaveText([/^1Tokyo.*5 notti$/, /^2Kyoto.*Hotel vicino alla stazione\s*5 notti$/]);
	await expect(page.getByText("Alloggio da decidere")).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Aggiungi una tappa" })).toHaveCount(0);
	await rows(page).nth(1).click();
	const read = sheet(page, "Kyoto");
	await expect(read.getByText("Hotel vicino alla stazione")).toBeVisible();
	await expect(read.getByRole("button", { name: "Modifica" })).toHaveCount(0);
	await expect(read.getByRole("button", { name: /Registra la spesa/ })).toHaveCount(0);
});
