import { describe, expect, it } from "vitest";
import { countLabel, durationLabel, flightTimes, flightTitle, flightWhen, layoverNote } from "./flight-words";
import { en } from "./i18n/dictionaries/en";
import { it as itDict } from "./i18n/dictionaries/it";
import type { TripFlight } from "./trip-flights";

const times = (departs_at: string, arrives_at: string, locale: "it" | "en" = "it") =>
	flightTimes({ departs_at, arrives_at }, locale === "it" ? itDict : en, locale);

describe("le parole di un volo (#340)", () => {
	it("il titolo dice da dove a dove", () => {
		const end = { latitude: null, longitude: null, country: null };
		expect(flightTitle({ from: { place: "Roma", ...end }, to: { place: "Helsinki", ...end } })).toBe("Roma → Helsinki");
	});

	it("le ore, e il giorno di arrivo solo se è un altro", () => {
		expect(times("2026-11-02T10:35", "2026-11-02T14:55")).toBe("10:35–14:55");
		expect(times("2026-11-02T17:30", "2026-11-03T13:40")).toBe("17:30–13:40 del 3 nov");
		expect(times("2026-11-02T17:30", "2026-11-03T13:40", "en")).toBe("17:30–13:40 on 3 Nov");
	});

	it("l'articolo si accorda col giorno: «dell'8», «dell'11», ma «del 18»", () => {
		expect(times("2026-11-07T17:30", "2026-11-08T13:40")).toBe("17:30–13:40 dell'8 nov");
		expect(times("2026-11-10T17:30", "2026-11-11T13:40")).toBe("17:30–13:40 dell'11 nov");
		expect(times("2026-11-17T17:30", "2026-11-18T13:40")).toBe("17:30–13:40 del 18 nov");
	});

	it("sulla mappa, il giorno e le ore in una riga", () => {
		const night = { departs_at: "2026-11-02T17:30", arrives_at: "2026-11-03T13:40" };
		expect(flightWhen(night, itDict, "it")).toBe("2 novembre, 17:30–13:40 del 3 nov");
		expect(flightWhen(night, en, "en")).toBe("2 November, 17:30–13:40 on 3 Nov");
	});

	it("sulla mappa, lo scalo di un volo: quello dopo, se no quello prima", () => {
		const end = (place: string) => ({ place, latitude: null, longitude: null, country: null });
		const flight = (id: string, from: string, to: string, departs_at: string, arrives_at: string): TripFlight => ({ id, from: end(from), to: end(to), departs_at, arrives_at, flight_number: id, notes: null });
		const first = flight("AY1762", "Roma", "Helsinki", "2026-11-02T10:35", "2026-11-02T14:55");
		const second = flight("AY73", "Helsinki", "Tokyo", "2026-11-02T17:30", "2026-11-03T13:40");
		const third = flight("NH51", "Tokyo", "Sapporo", "2026-11-03T15:00", "2026-11-03T16:35");
		const note = (of: TripFlight, before: TripFlight | null, after: TripFlight | null, t = itDict) => layoverNote(of, { before, after }, t);
		expect(note(first, null, second)).toBe("Scalo di 2 h 35 min, poi AY73 per Tokyo.");
		expect(note(first, null, { ...second, flight_number: null })).toBe("Scalo di 2 h 35 min, poi si parte per Tokyo.");
		// In mezzo a due scali si dice dove si va, non da dove si viene.
		expect(note(second, first, third)).toBe("Scalo di 1 h 20 min, poi NH51 per Sapporo.");
		expect(note(second, first, null)).toBe("Prima, scalo di 2 h 35 min.");
		// Una coincidenza persa non è uno scalo, e un volo da solo non ne ha.
		expect(note(first, null, { ...second, departs_at: "2026-11-02T14:00" })).toBeNull();
		expect(note(first, null, null)).toBeNull();
		expect(note(first, null, second, en)).toBe("2 h 35 min layover, then AY73 to Tokyo.");
	});

	it("una durata senza la parte che è zero", () => {
		expect([155, 180, 45, 0].map((minutes) => durationLabel(minutes, itDict))).toEqual(["2 h 35 min", "3 h", "45 min", "0 min"]);
	});

	it("il conto salta ciò che non c'è", () => {
		expect(countLabel({ stops: 3, flights: 4, layovers: 2 }, itDict, "it")).toBe("3 tappe · 4 voli · 2 scali");
		expect(countLabel({ stops: 1, flights: 1, layovers: 1 }, itDict, "it")).toBe("1 tappa · 1 volo · 1 scalo");
		expect(countLabel({ stops: 0, flights: 1, layovers: 0 }, itDict, "it")).toBe("1 volo");
	});
});
