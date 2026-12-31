import { describe, expect, it } from "vitest";
import { alertClock, alertMoment, alertsFor, keepAlert, openDay, placeAt, readyDays } from "./trip-alerts";
import { placeZone, isTimeZone } from "./place-zone";
import type { FlightEnd, TripFlight } from "./trip-flights";
import type { TripStop } from "./trip-stops";

/* Gli stessi casi di `supabase/tests/promemoria-avvisi.test.sql`, «Dove si è» (#394). */
const stop = (place: string, start_date: string, end_date: string, time_zone: string | null): TripStop => ({
	id: place, place, start_date, end_date, lodging: null, arrival_mode: null, arrival: null, notes: null, latitude: null, longitude: null, country: null, time_zone,
});
const end = (place: string, time_zone: string | null): FlightEnd => ({ place, latitude: null, longitude: null, country: null, time_zone });
const flight = (from: FlightEnd, to: FlightEnd, departs_at: string, arrives_at: string): TripFlight => ({
	id: departs_at, from, to, departs_at, arrives_at, flight_number: null, notes: null,
});
const stops = [
	stop("Tokyo", "2090-01-11", "2090-01-18", "Asia/Tokyo"),
	stop("Pechino in giornata", "2090-01-15", "2090-01-15", "Asia/Shanghai"),
	stop("Sydney", "2090-01-18", "2090-01-26", "Australia/Sydney"),
	stop("Da qualche parte", "2090-01-28", "2090-01-29", null),
	stop("Suva in giornata", "2090-02-01", "2090-02-01", "Pacific/Fiji"),
	stop("Auckland", "2090-02-01", "2090-02-05", "Pacific/Auckland"),
];
const flights = [
	flight(end("Roma", "Europe/Rome"), end("Tokyo", "Asia/Tokyo"), "2090-01-11T14:00", "2090-01-12T10:00"),
	flight(end("Sydney", "Australia/Sydney"), end("Roma", "Europe/Rome"), "2090-01-26T10:00", "2090-01-26T18:00"),
];
const trip = { start_date: "2090-01-11", end_date: "2090-01-26", stops, flights };

describe("placeAt", () => {
	it.each([
		["prima del viaggio non si sa", "2090-01-08T09:00", null],
		["il giorno della partenza si è ancora a casa", "2090-01-11T09:00", "Europe/Rome"],
		["partiti, vale la tappa", "2090-01-11T20:00", "Asia/Tokyo"],
		["una gita in giornata vince", "2090-01-15T12:00", "Asia/Shanghai"],
		["anche il giorno in cui si arriva in città", "2090-02-01T12:00", "Pacific/Fiji"],
		["il giorno in cui si cambia vale quella d'arrivo", "2090-01-18T09:00", "Australia/Sydney"],
		["prima del ritorno si è ancora là", "2090-01-26T09:00", "Australia/Sydney"],
		["atterrati, si è a casa", "2090-01-26T20:00", "Europe/Rome"],
		["una tappa senza un punto non dice niente", "2090-01-28T09:00", null],
	])("%s", (_, at, zone) => {
		expect(placeAt(trip, at)?.zone ?? null).toBe(zone);
	});
});

describe("alertClock", () => {
	const due = { due_date: "2027-03-01", due_time: "00:10" };
	it("i minuti vanno indietro sull'orologio, anche oltre la mezzanotte", () => {
		expect(alertClock(due, "0m")).toBe("2027-03-01T00:10");
		expect(alertClock(due, "30m")).toBe("2027-02-28T23:40");
		expect(alertClock(due, "2h")).toBe("2027-02-28T22:10");
	});
	it("i giorni si tolgono dal calendario, e senza un'ora è la mattina", () => {
		expect(alertClock(due, "1d")).toBe("2027-02-28T00:10");
		expect(alertClock({ ...due, due_time: null }, "7d")).toBe("2027-02-22T09:00");
		// A Roma quella notte l'ora cambia: le 09:00 restano le 09:00.
		expect(alertClock({ due_date: "2027-03-28", due_time: null }, "1d")).toBe("2027-03-27T09:00");
	});
	it("senza un'ora restano solo i giorni", () => {
		expect(alertsFor(null)).not.toContain("30m");
		expect(keepAlert("30m", null)).toBe("0m");
		expect(keepAlert("1d", null)).toBe("1d");
		expect(keepAlert(null, null)).toBeNull();
		expect(keepAlert("30m", "18:30")).toBe("30m");
	});
});

/* Il processo dei test è a Roma. */
describe("alertMoment", () => {
	it("nomina il posto solo se là l'orologio è un altro", () => {
		const there = { due_date: "2090-01-14", due_time: "18:30" };
		expect(alertMoment(trip, there, "1h", "2090-01-01T12:00")).toEqual({ at: "2090-01-14T17:30", place: "Tokyo", past: false });
		expect(alertMoment(trip, { due_date: "2090-01-11", due_time: "09:00" }, "0m", "2090-01-01T12:00").place).toBeNull();
	});
	it("è passato quando là è passato, non qui", () => {
		const there = { due_date: "2090-01-14", due_time: "18:30" };
		// A Tokyo sono otto ore avanti: alle 10:29 di Roma mancano ancora un minuto.
		expect(alertMoment(trip, there, "0m", "2090-01-14T10:29").past).toBe(false);
		expect(alertMoment(trip, there, "0m", "2090-01-14T10:30").past).toBe(true);
	});
	it("senza un posto vale l'orologio di chi guarda", () => {
		const home = { due_date: "2090-01-08", due_time: null };
		expect(alertMoment(trip, home, "0m", "2090-01-08T08:59")).toEqual({ at: "2090-01-08T09:00", place: null, past: false });
		expect(alertMoment(trip, home, "0m", "2090-01-08T09:00").past).toBe(true);
	});
});

describe("i giorni pronti", () => {
	const names = (list: "ricordare" | "smistare" | "andata" | "ritorno", today = "2090-01-01") => readyDays(trip, list, today).map(({ day, date }) => `${day} ${date}`);
	it("dipendono dall'elenco", () => {
		expect(names("andata")).toEqual(["beforeLeaving 2090-01-10"]);
		expect(names("ritorno")).toEqual(["beforeReturning 2090-01-25", "lastDay 2090-01-26"]);
		expect(names("ricordare")).toEqual(["beforeLeaving 2090-01-10", "lastDay 2090-01-26"]);
		expect(names("smistare")).toEqual(names("ricordare"));
	});
	it("mai uno passato, e il volo della vigilia sposta la partenza", () => {
		expect(names("ricordare", "2090-01-12")).toEqual(["lastDay 2090-01-26"]);
		const early = { ...trip, end_date: null, flights: [flight(end("Roma", null), end("Tokyo", null), "2090-01-10T22:00", "2090-01-11T18:00")] };
		expect(readyDays(early, "ricordare", "2090-01-01")).toEqual([{ day: "beforeLeaving", date: "2090-01-09" }]);
		expect(readyDays(early, "ritorno", "2090-01-01")).toEqual([]);
	});
	it("il calendario si apre dove si cercherà", () => {
		expect(openDay(trip, "ricordare", "2090-01-01")).toBe("2090-01-10");
		expect(openDay(trip, "ritorno", "2090-01-01")).toBe("2090-01-26");
		expect(openDay(trip, "andata", "2090-01-20")).toBe("2090-01-20");
	});
});

describe("il fuso di un punto", () => {
	it("è quello del posto, e senza un punto non c'è", () => {
		expect(placeZone({ latitude: 35.68, longitude: 139.69 })).toBe("Asia/Tokyo");
		expect(placeZone({ latitude: 41.9, longitude: 12.5 })).toBe("Europe/Rome");
		expect(placeZone({ latitude: null, longitude: null })).toBeNull();
	});
	it("uno che non esiste si rifiuta", () => {
		expect(isTimeZone("Asia/Tokyo")).toBe(true);
		expect(isTimeZone("Asia/Atlantide")).toBe(false);
		expect(isTimeZone(null)).toBe(false);
	});
});
