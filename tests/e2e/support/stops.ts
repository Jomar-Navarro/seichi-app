import { randomUUID } from "node:crypto";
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
	tokyo: { latitude: 35.6895, longitude: 139.69171, country: "JP" },
	kyoto: { latitude: 35.02107, longitude: 135.75385, country: "JP" },
	osaka: { latitude: 34.69379, longitude: 135.50107, country: "JP" },
};

/** Una tappa scritta dal database. */
export const seedStop = (a: TestAccount, tripId: string, place: string, from: number, to: number, rest: Record<string, string | number> = {}) =>
	a.rest("POST", "trip_stops", { user_id: a.id, trip_id: tripId, place, start_date: day(from), end_date: day(to), ...rest });
