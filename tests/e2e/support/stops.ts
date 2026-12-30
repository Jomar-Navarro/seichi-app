import { randomUUID } from "node:crypto";
import { expect, type Locator } from "@playwright/test";
import type { TestAccount } from "./accounts";
import { todayNoon } from "./seed";

/** Il giorno di `daysAgo` giorni fa: negativo nel futuro. */
export const day = (daysAgo: number) => todayNoon(daysAgo).slice(0, 10);

/** Un viaggio con Anna, in yen, da `from` a `to`. */
export async function seedStopsTrip(a: TestAccount, pay: string, from: number, to: number) {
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

/** Dove stanno sulla mappa: ciò che il campo «Dove» salva insieme al nome. */
export const POINT = {
	roma: { latitude: 41.89193, longitude: 12.51133, country: "IT" },
	helsinki: { latitude: 60.16952, longitude: 24.93545, country: "FI" },
	tokyo: { latitude: 35.6895, longitude: 139.69171, country: "JP" },
	kyoto: { latitude: 35.02107, longitude: 135.75385, country: "JP" },
	osaka: { latitude: 34.69379, longitude: 135.50107, country: "JP" },
};

/** Una tappa scritta dal database. */
export const seedStop = (a: TestAccount, tripId: string, place: string, from: number, to: number, rest: Record<string, string | number> = {}) =>
	a.rest("POST", "trip_stops", { user_id: a.id, trip_id: tripId, place, start_date: day(from), end_date: day(to), ...rest });

/** L'id di una tappa, dal suo nome. */
export const stopId = async (a: TestAccount, place: string) =>
	(await a.rest<{ id: string }[]>("GET", `trip_stops?select=id&place=eq.${encodeURIComponent(place)}`))[0].id;

/** Un posto da vedere scritto dal database (#378); `null` = da decidere. */
export const seedSight = (a: TestAccount, tripId: string, stop: string, name: string, at: number | null, rest: Record<string, string | number | boolean> = {}) =>
	a.rest("POST", "trip_sights", { user_id: a.id, trip_id: tripId, stop_id: stop, name, day: at === null ? null : day(at), ...rest });

/** Un volo scritto dal database: le ore sono quelle del posto, senza fuso. */
export const seedFlight = (a: TestAccount, tripId: string, from: string, to: string, departs_at: string, arrives_at: string, flight_number: string) => {
	const end = (name: "from" | "to", place: string) => {
		const { latitude, longitude, country } = POINT[place.toLowerCase() as keyof typeof POINT];
		return { [`${name}_place`]: place, [`${name}_latitude`]: latitude, [`${name}_longitude`]: longitude, [`${name}_country`]: country };
	};
	return a.rest("POST", "trip_flights", { user_id: a.id, trip_id: tripId, ...end("from", from), ...end("to", to), departs_at, arrives_at, flight_number });
};

/** Andata e ritorno con lo stesso scalo: quattro voli, e due posti che non sono tappe. I giorni sono quelli in cui si parte. */
export async function seedRoundTrip(a: TestAccount, tripId: string, out: number, back: number) {
	await seedFlight(a, tripId, "Roma", "Helsinki", `${day(out)}T10:35`, `${day(out)}T14:55`, "AY1762");
	await seedFlight(a, tripId, "Helsinki", "Tokyo", `${day(out)}T17:30`, `${day(out - 1)}T13:40`, "AY73");
	await seedFlight(a, tripId, "Osaka", "Helsinki", `${day(back)}T10:50`, `${day(back)}T17:20`, "AY68");
	await seedFlight(a, tripId, "Helsinki", "Roma", `${day(back)}T19:10`, `${day(back)}T21:40`, "AY1763");
}

/**
 * Il giorno, dal calendario del campo: si cerca il suo mese avanti, e poi indietro. Perché: «domani»
 * può stare nel mese prima di quello aperto, e a fine mese lo scenario cadeva.
 */
export async function pickDay(scope: Locator, label: string, iso: string) {
	await scope.getByText(label, { exact: true }).locator("..").getByRole("button").first().click();
	const date = new Date(`${iso}T12:00:00Z`);
	const month = scope.getByText(date.toLocaleDateString("it-IT", { month: "long", year: "numeric" }), { exact: true });
	for (const [step, times] of [["Mese successivo", 3], ["Mese precedente", 4]] as const) {
		for (let i = 0; i < times && !(await month.isVisible()); i++) await scope.getByRole("button", { name: step }).click();
	}
	await expect(month).toBeVisible();
	await scope.getByRole("button", { name: String(date.getUTCDate()), exact: true }).click();
	// La copia che si chiude ha ancora il suo mese, e `getByText` la troverebbe.
	await expect(month).toHaveCount(0);
}
