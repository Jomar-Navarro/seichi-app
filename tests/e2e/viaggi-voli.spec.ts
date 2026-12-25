import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";
import { day, pickDay, POINT, seedFlight as flight, seedStop as stop, seedStopsTrip as trip } from "./support/stops";

/**
 * I voli di un viaggio e gli scali (#340): si scrivono uno dopo l'altro, nei giorni di volo
 * salgono in cima alla pagina, e dal pannello di uno si passa all'altro.
 *
 * Controprove:
 *   v1 · `TripFlightForm` senza i voli appena scritti (`written`): cade «andata con uno scalo»,
 *        sulla durata dello scalo;
 *   v2 · `flying` sempre falso in `TripDetailClient`: cade «il giorno della partenza», su «Si parte oggi»;
 *   v3 · `useClientClock()` che dice solo il giorno: cade «il giorno della partenza», dopo l'atterraggio;
 *   v4 · il giorno di arrivo scelto a mano che non segue la partenza: cade «spostando la partenza»;
 *   v5 · il fuoco che non passa al volo nuovo in `FlightReading`: cade «dallo scalo»;
 *   v6 · in `TripFlightForm` il giorno di arrivo salvato che vale come scelto a mano: cade
 *        «spostando la partenza», sul volo che passa la mezzanotte;
 *   v7 · la coincidenza persa cercata fra i soli voli mostrati, in `TripStopsSection`: cade
 *        «spostando la partenza», atterrato il primo.
 */
test.use({ timezoneId: "UTC" });

const sheet = (page: Page, name: string) => page.getByRole("dialog", { name, exact: true });
const rows = (page: Page) => page.locator("ol > li > button");
const brief = (page: Page) => page.getByRole("region", { name: "Tappe" });
const found = (name: string, { latitude, longitude, country }: (typeof POINT)[keyof typeof POINT]) => [
	{ name, latitude, longitude, country_code: country, feature_code: "PPLC", admin1: name },
];
/** L'orologio del telefono; quello del server resta il suo. */
const clock = (page: Page, at: string) => page.clock.setFixedTime(new Date(`${at}Z`));

/** Si parte oggi con uno scalo, si dorme a Tokyo da domani, e si torna da Osaka. */
async function booked(account: TestAccount) {
	const s = await seedBasic(account);
	const id = await trip(account, s.accounts.principale, -1, -9);
	await stop(account, id, "Tokyo", -1, -5, POINT.tokyo);
	await stop(account, id, "Osaka", -5, -9, POINT.osaka);
	await flight(account, id, "Roma", "Helsinki", `${day(0)}T10:35`, `${day(0)}T14:55`, "AY1762");
	await flight(account, id, "Helsinki", "Tokyo", `${day(0)}T17:30`, `${day(-1)}T13:40`, "AY73");
	await flight(account, id, "Osaka", "Roma", `${day(-9)}T10:50`, `${day(-9)}T21:40`, "AY68");
	return id;
}

test("un'andata con uno scalo si scrive di fila, e del volo alla ricerca dei posti va solo il nome", async ({ page, account, maps }) => {
	const s = await seedBasic(account);
	const id = await trip(account, s.accounts.principale, -1, -9);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await page.getByRole("button", { name: "Aggiungi un volo" }).click();

	const fresh = sheet(page, "Nuovo volo");
	const from = fresh.getByRole("combobox", { name: "Da", exact: true });
	const to = fresh.getByRole("combobox", { name: "A", exact: true });
	const save = fresh.getByRole("button", { name: "Salva volo" });
	maps.places = found("Roma", POINT.roma);
	await from.fill("Roma");
	await fresh.getByRole("option", { name: /Italia/ }).click();
	await pickDay(fresh, "Parte il", day(0));
	await fresh.getByLabel("Parte alle").fill("1035");
	await expect(fresh.getByLabel("Parte alle")).toHaveValue("10:35");
	maps.places = found("Helsinki", POINT.helsinki);
	await to.fill("Helsinki");
	await fresh.getByRole("option", { name: /Finlandia/ }).click();
	await expect(save).toBeDisabled();
	await fresh.getByLabel("Arriva alle").fill("1455");
	await fresh.getByLabel("Numero del volo").fill("ay 1762");
	await fresh.getByRole("button", { name: "Salva e aggiungi il volo dopo" }).click();

	// Il pannello è lo stesso: si riparte da dove si è atterrati, e il fuoco è in cima ai campi.
	await expect(from).toHaveValue("Helsinki");
	await expect(fresh.getByRole("group", { name: "Nuovo volo" })).toBeFocused();
	await expect(fresh.getByText("Proposti: Helsinki e il giorno in cui ci arrivi.")).toBeVisible();
	await fresh.getByLabel("Parte alle").fill("1730");
	await expect(fresh.getByText("Scalo di 2 h 35 min.")).toBeVisible();
	maps.places = found("Tokyo", POINT.tokyo);
	await to.click();
	await expect(fresh.getByRole("listbox", { name: "I posti di questo viaggio" }).getByRole("option")).toHaveText([/^Roma/]);
	await to.fill("Tokyo");
	await fresh.getByRole("option", { name: /Giappone/ }).click();
	await fresh.getByLabel("Arriva alle").fill("1340");
	await save.click();
	await expect(fresh).toHaveCount(0);

	await expect(rows(page)).toHaveText([/^Roma → Helsinki.*10:35–14:55\s*AY1762$/, /^Helsinki → Tokyo.*17:30–13:40 del.*$/]);
	await expect(page.getByRole("listitem").nth(1)).toContainText("Scalo di 2 h 35 min");
	await expect(page.getByText("2 voli · 1 scalo")).toBeVisible();
	expect(await account.rest("GET", "trip_flights?select=from_place,to_place,to_country,departs_at,arrives_at,flight_number&order=departs_at")).toEqual([
		{ from_place: "Roma", to_place: "Helsinki", to_country: "FI", departs_at: `${day(0)}T10:35:00`, arrives_at: `${day(0)}T14:55:00`, flight_number: "AY1762" },
		// L'arrivo è del giorno dopo, e nessuno l'ha scritto: lo propone la distanza fra i due posti.
		{ from_place: "Helsinki", to_place: "Tokyo", to_country: "JP", departs_at: `${day(0)}T17:30:00`, arrives_at: `${day(-1)}T13:40:00`, flight_number: null },
	]);
	const searched = maps.asked.filter((request) => request.service === "search").map(({ url }) => new URL(url).searchParams.get("name"));
	expect(new Set(searched)).toEqual(new Set(["Roma", "Helsinki", "Tokyo"]));
});

test("il giorno della partenza le tappe salgono sotto il budget, e seguono l'ora del telefono", async ({ page, account }) => {
	const id = await booked(account);
	await clock(page, `${day(0)}T08:00`);
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	await expect(page.getByText("Si parte oggi")).toBeVisible();
	await expect(brief(page)).toHaveCount(1);
	const above = async (name: string) => (await page.getByRole("heading", { name }).filter({ visible: true }).boundingBox())!.y;
	expect(await above("Tappe")).toBeLessThan(await above("Da ricordare"));
	const taken = brief(page).getByRole("listitem").or(brief(page).getByRole("link", { name: /→|Tokyo/ }));
	await expect(taken).toHaveText([/^Roma → Helsinki\s*Oggi · AY1762\s*10:35$/, /^Helsinki → Tokyo\s*Scalo di 2 h 35 min · AY73\s*17:30$/, /^1Tokyo/]);

	await clock(page, `${day(0)}T11:00`);
	await page.reload();
	await expect(taken.first()).toHaveText(/^Roma → Helsinki\s*In volo · AY1762\s*arriva 14:55$/);
	// Atterrati a Helsinki il primo volo non serve più.
	await clock(page, `${day(0)}T15:30`);
	await page.reload();
	await expect(taken).toHaveText([/^Helsinki → Tokyo\s*Oggi · AY73\s*17:30$/, /^1Tokyo\s*Poi/]);

	// Un giorno senza voli la pagina è quella di sempre.
	await clock(page, `${day(-3)}T09:00`);
	await page.reload();
	await expect(taken.first()).toHaveText(/^1Tokyo\s*Oggi/);
	expect(await above("Tappe")).toBeGreaterThan((await page.getByRole("button", { name: "Aggiungi spesa" }).filter({ visible: true }).boundingBox())!.y);
});

test("dallo scalo si passa all'altro volo, e a Google va solo il suo numero", async ({ page, account }) => {
	const id = await booked(account);
	await clock(page, `${day(0)}T15:30`);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await expect(page.getByText("2 tappe · 3 voli · 1 scalo")).toBeVisible();
	await expect(rows(page).and(page.locator('[aria-current="step"]'))).toHaveText(/^Helsinki → Tokyo/);
	await rows(page).nth(0).click();
	await sheet(page, "Roma → Helsinki").getByRole("button", { name: /^Scalo di 2 h 35 min\s*Poi AY73 per Tokyo, alle 17:30/ }).click();
	const next = sheet(page, "Helsinki → Tokyo");
	await expect(next.getByRole("group", { name: "Helsinki → Tokyo" })).toBeFocused();
	await expect(next.getByRole("button", { name: /^Prima, scalo di 2 h 35 min\s*Si arriva da Roma alle 14:55/ })).toBeVisible();
	await expect(next.getByRole("link", { name: /Stato del volo/ })).toHaveAttribute("href", "https://www.google.com/search?q=AY73");
});

test("spostando la partenza l'arrivo la segue, una coincidenza persa si dice, e un volo si elimina", async ({ page, account }) => {
	const id = await booked(account);
	await clock(page, `${day(0)}T08:00`);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	const edit = sheet(page, "Modifica volo");
	// Il primo ritarda, e ora parte dopo quello che lo continua: resta prima di lui.
	await rows(page).nth(0).click();
	await sheet(page, "Roma → Helsinki").getByRole("button", { name: "Modifica" }).click();
	await edit.getByLabel("Parte alle").fill("1800");
	await edit.getByLabel("Arriva alle").fill("2230");
	await expect(edit.getByText("Il volo dopo parte prima che questo arrivi.")).toBeVisible();
	await edit.getByRole("button", { name: "Salva volo" }).click();
	await expect(edit).toHaveCount(0);
	await expect(rows(page).nth(0)).toHaveText(/^Roma → Helsinki.*18:00–22:30/);
	await expect(rows(page).nth(1)).toHaveText(/^Helsinki → Tokyo.*Parte prima che arrivi l'altro volo$/);

	// Atterrati a Helsinki, il secondo è partito da un pezzo: non ci si è sopra.
	await clock(page, `${day(0)}T23:00`);
	await open(page, `/viaggi/${id}`);
	await expect(brief(page).getByRole("link", { name: /^Helsinki → Tokyo/ })).toHaveText(/Coincidenza persa · AY73\s*17:30$/);
	await open(page, `/viaggi/${id}/tappe`);

	await rows(page).nth(1).click();
	await expect(sheet(page, "Helsinki → Tokyo").getByRole("button", { name: /^Parte prima che arrivi l'altro volo\s*Si arriva da Roma alle 22:30/ })).toBeVisible();
	await sheet(page, "Helsinki → Tokyo").getByRole("button", { name: "Modifica" }).click();
	await edit.getByLabel("Parte alle").fill("1400");
	await expect(edit.getByText("Parte prima che arrivi l'altro volo.")).toBeVisible();
	await pickDay(edit, "Parte il", day(-1));
	await expect(edit.getByText("Scalo di 15 h 30 min.")).toBeVisible();
	// Il giorno proposto segue la partenza, e quello scelto a mano anche: il volo dura quanto prima.
	await pickDay(edit, "Arriva il", day(-1));
	await pickDay(edit, "Parte il", day(-2));
	await edit.getByRole("button", { name: "Salva volo" }).click();
	await expect(edit).toHaveCount(0);
	expect(await account.rest("GET", "trip_flights?flight_number=eq.AY73&select=departs_at,arrives_at")).toEqual([
		{ departs_at: `${day(-2)}T14:00:00`, arrives_at: `${day(-2)}T13:40:00` },
	]);

	// Ritarda ancora e atterra dopo la mezzanotte: il giorno di arrivo, mai scelto a mano, cambia da sé.
	await rows(page).nth(0).click();
	await sheet(page, "Roma → Helsinki").getByRole("button", { name: "Modifica" }).click();
	await edit.getByLabel("Parte alle").fill("2200");
	await edit.getByLabel("Arriva alle").fill("0030");
	await edit.getByRole("button", { name: "Salva volo" }).click();
	await expect(edit).toHaveCount(0);
	expect(await account.rest("GET", "trip_flights?flight_number=eq.AY1762&select=arrives_at")).toEqual([{ arrives_at: `${day(-1)}T00:30:00` }]);

	await rows(page).nth(0).click();
	await sheet(page, "Roma → Helsinki").getByRole("button", { name: "Modifica" }).click();
	await edit.getByRole("button", { name: /^Elimina volo\s*Le tappe e le spese restano/ }).click();
	await edit.getByRole("button", { name: "Elimina volo", exact: true }).click({ delay: 50 });
	await expect(edit).toHaveCount(0);
	await expect(page.getByText("2 tappe · 2 voli", { exact: true })).toBeVisible();
});
