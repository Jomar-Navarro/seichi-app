import { describe, expect, it } from "vitest";
import { countLabel, durationLabel, flightTimes, flightTitle } from "./flight-words";
import { en } from "./i18n/dictionaries/en";
import { it as itDict } from "./i18n/dictionaries/it";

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

	it("una durata senza la parte che è zero", () => {
		expect([155, 180, 45, 0].map((minutes) => durationLabel(minutes, itDict))).toEqual(["2 h 35 min", "3 h", "45 min", "0 min"]);
	});

	it("il conto salta ciò che non c'è", () => {
		expect(countLabel({ stops: 3, flights: 4, layovers: 2 }, itDict, "it")).toBe("3 tappe · 4 voli · 2 scali");
		expect(countLabel({ stops: 1, flights: 1, layovers: 1 }, itDict, "it")).toBe("1 tappa · 1 volo · 1 scalo");
		expect(countLabel({ stops: 0, flights: 1, layovers: 0 }, itDict, "it")).toBe("1 volo");
	});
});
