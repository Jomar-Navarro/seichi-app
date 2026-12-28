import { describe, expect, it } from "vitest";

import type { FlightEnd, TripFlight } from "./trip-flights";
import { currencyHere, lastRate, perDayHere } from "./trip-here";
import type { TripStop } from "./trip-stops";
import type { TripExpense } from "./trips";

/* Quanto al giorno nella valuta del posto (#374), col viaggio della scheda: Giappone, 3–16 novembre, da Roma. */
const day = (d: string) => `2026-11-${d}`;
const at = (d: string, time = "12:00") => `${day(d)}T${time}`;

const PLACES = {
	roma: { latitude: 41.89, longitude: 12.51, country: "IT" },
	helsinki: { latitude: 60.17, longitude: 24.94, country: "FI" },
	pechino: { latitude: 39.9, longitude: 116.4, country: "CN" },
	tokyo: { latitude: 35.69, longitude: 139.69, country: "JP" },
	honolulu: { latitude: 21.31, longitude: -157.86, country: "US" },
	seul: { latitude: 37.57, longitude: 126.98, country: "KR" },
	panama: { latitude: 8.98, longitude: -79.52, country: "PA" },
	amman: { latitude: 31.95, longitude: 35.93, country: "JO" },
} as const;
type Name = keyof typeof PLACES;

const stop = (place: Name | "da un'amica", start: string, end: string): TripStop => ({
	id: `${place}-${start}`,
	place,
	start_date: day(start),
	end_date: day(end),
	lodging: null,
	arrival_mode: null,
	arrival: null,
	notes: null,
	...(place === "da un'amica" ? { latitude: null, longitude: null, country: null } : PLACES[place]),
});
const end = (place: Name): FlightEnd => ({ place, ...PLACES[place] });
const flight = (from: Name, to: Name, departs_at: string, arrives_at: string): TripFlight => ({
	id: `${from}-${to}`,
	from: end(from),
	to: end(to),
	departs_at,
	arrives_at,
	flight_number: null,
	notes: null,
});
const entry = (kind: TripExpense["kind"], currency: string, original_amount: number, amount: number, on = "05") => ({
	kind,
	currency,
	original_amount,
	amount,
	date: `${day(on)}T12:00:00+00:00`,
});

const trip = (over: Partial<Parameters<typeof currencyHere>[0]> = {}) => ({ currency: "JPY", stops: [], flights: [], expenses: [], ...over });

describe("currencyHere — la valuta del posto dove si è", () => {
	it("è quella della tappa di oggi, e passando in un altro paese cambia da sola", () => {
		const t = trip({ stops: [stop("tokyo", "03", "10"), stop("seul", "10", "16")] });
		expect(currencyHere(t, "EUR", at("05"))).toBe("JPY");
		expect(currencyHere(t, "EUR", at("10")), "il giorno in cui si parte vale già l'arrivo").toBe("KRW");
	});

	it("finché non si sa dove si è vale quella del viaggio", () => {
		const t = trip({ stops: [stop("seul", "03", "10")] });
		expect(currencyHere(t, "EUR", "2026-10-20T12:00"), "prima di partire").toBe("JPY");
		expect(currencyHere(t, "EUR", at("12")), "in un giorno senza tappa").toBe("JPY");
		expect(currencyHere(trip(), "EUR", at("05")), "senza tappe").toBe("JPY");
		expect(currencyHere(trip({ stops: [stop("da un'amica", "03", "10")] }), "EUR", at("05")), "senza un punto sulla mappa").toBe("JPY");
	});

	it("dove si spende la mia non c'è niente da tradurre", () => {
		expect(currencyHere(trip({ stops: [stop("helsinki", "03", "10")] }), "EUR", at("05"))).toBeNull();
		expect(currencyHere(trip({ currency: "EUR" }), "EUR", at("05"))).toBeNull();
		expect(currencyHere(trip({ stops: [stop("tokyo", "03", "10")] }), "JPY", at("05"))).toBeNull();
	});

	it("dove la valuta ha tre decimali Seichi non la scrive", () => {
		expect(currencyHere(trip({ stops: [stop("amman", "03", "10")] }), "EUR", at("05"))).toBeNull();
	});

	it("in volo è dove si atterra, a uno scalo dove si aspetta", () => {
		const t = trip({
			stops: [stop("tokyo", "04", "10")],
			flights: [flight("roma", "pechino", at("03", "10:00"), at("04", "04:00")), flight("pechino", "tokyo", at("04", "08:00"), at("04", "13:00"))],
		});
		expect(currencyHere(t, "EUR", at("03", "08:00")), "partendo da casa la mia non serve: si guarda dove si va").toBe("CNY");
		expect(currencyHere(t, "EUR", at("03", "18:00")), "in volo verso lo scalo").toBe("CNY");
		expect(currencyHere(t, "EUR", at("04", "06:00")), "allo scalo").toBe("CNY");
		expect(currencyHere(t, "EUR", at("04", "09:00")), "in volo verso Tokyo").toBe("JPY");
		expect(currencyHere(t, "EUR", at("04", "20:00")), "atterrati").toBe("JPY");
	});

	it("tornando a casa, in volo non c'è più niente da tradurre", () => {
		const t = trip({ stops: [stop("tokyo", "04", "10")], flights: [flight("tokyo", "roma", at("10", "10:00"), at("10", "18:00"))] });
		expect(currencyHere(t, "EUR", at("10", "09:00"))).toBe("JPY");
		expect(currencyHere(t, "EUR", at("10", "12:00"))).toBeNull();
		expect(currencyHere(t, "EUR", at("10", "20:00")), "la sera, a casa").toBeNull();
		expect(currencyHere(t, "EUR", at("12")), "e i giorni dopo").toBeNull();
	});

	it("atterrati senza una tappa si è ancora lì, finché non ne comincia una", () => {
		const flights = [flight("roma", "seul", at("03", "10:00"), at("04", "06:00"))];
		expect(currencyHere(trip({ flights }), "EUR", at("06"))).toBe("KRW");
		const stops = [stop("seul", "04", "06"), stop("tokyo", "06", "08")];
		expect(currencyHere(trip({ flights, stops, currency: "CNY" }), "EUR", at("09")), "a Tokyo non si è arrivati in volo: non si sa").toBe("CNY");
	});

	it("passando il cambio di data il volo è in corso per tutto il tempo in cui non si sa", () => {
		const t = trip({ stops: [stop("tokyo", "04", "10")], flights: [flight("tokyo", "honolulu", at("10", "17:00"), at("10", "05:00"))] });
		expect(currencyHere(t, "EUR", at("10", "04:00"))).toBe("JPY");
		expect(currencyHere(t, "EUR", at("10", "08:00"))).toBe("USD");
		expect(currencyHere(t, "EUR", at("10", "20:00"))).toBe("USD");
	});

	it("in un paese con più valute vince quella già spesa, poi quella del viaggio, poi la mia, poi la sua", () => {
		const stops = [stop("panama", "03", "10")];
		expect(currencyHere(trip({ stops, expenses: [entry("spesa", "USD", 10, 9.2), entry("spesa", "PAB", 10, 9.2, "04")] }), "EUR", at("06"))).toBe("USD");
		expect(currencyHere(trip({ stops, currency: "USD" }), "EUR", at("06"))).toBe("USD");
		expect(currencyHere(trip({ stops }), "USD", at("06"))).toBeNull();
		expect(currencyHere(trip({ stops }), "EUR", at("06"))).toBe("PAB");
	});

	it("un rimborso non dice dove si spende", () => {
		const t = trip({ currency: "PAB", stops: [stop("panama", "03", "10")], expenses: [entry("rimborso", "USD", 20, 20)] });
		expect(currencyHere(t, "USD", at("06"))).toBe("PAB");
	});
});

describe("lastRate — il cambio vero dell'ultima voce", () => {
	it("la più recente in quella valuta, soldi cambiati o spesa, e dice quale", () => {
		const entries = [entry("spesa", "CNY", 78, 10, "06"), entry("cambio", "JPY", 32000, 200, "05"), entry("spesa", "JPY", 1000, 6.5, "04")];
		expect(lastRate(entries, "JPY", "EUR", day("06"))).toEqual({ original: 32000, amount: 200, kind: "cambio" });
		expect(lastRate(entries.slice(2), "JPY", "EUR", day("06"))).toEqual({ original: 1000, amount: 6.5, kind: "spesa" });
	});

	it("una segnata per dopo non è l'ultima, un rimborso non ha un cambio, e senza voci non c'è", () => {
		const entries = [entry("spesa", "JPY", 9000, 50, "12"), entry("spesa", "JPY", 1000, 6.5, "04")];
		expect(lastRate(entries, "JPY", "EUR", day("06"))?.original).toBe(1000);
		expect(lastRate([entry("rimborso", "JPY", 100, 100)], "JPY", "EUR", day("06"))).toBeNull();
		expect(lastRate(entries, "KRW", "EUR", day("06"))).toBeNull();
	});
});

describe("lastRate — le voci da pochi centesimi", () => {
	const water = entry("spesa", "IDR", 1000, 0.06, "06");
	const dinner = entry("spesa", "IDR", 350_000, 20, "05");
	it("non dicono il cambio: vale la voce prima, o quello di oggi", () => {
		expect(lastRate([water, dinner], "IDR", "EUR", day("06"))?.original).toBe(350_000);
		expect(lastRate([water], "IDR", "EUR", day("06"))).toBeNull();
		expect(lastRate([entry("spesa", "IDR", 8750, 0.5)], "IDR", "EUR", day("06"))?.original).toBe(8750);
	});

	it("il minimo è della mia valuta: in yen sono 50 yen, non mezzo", () => {
		expect(lastRate([entry("spesa", "KRW", 100, 11)], "KRW", "JPY", day("06"))).toBeNull();
		expect(lastRate([entry("spesa", "KRW", 1000, 108)], "KRW", "JPY", day("06"))?.original).toBe(1000);
	});
});

describe("perDayHere — quanto al giorno, nella valuta del posto", () => {
	it("il caso della scheda: 640,00 per 12 giorni a 160 yen l'euro, senza decimali e per difetto", () => {
		expect(perDayHere(640, 12, { original: 32000, amount: 200 }, "JPY")).toBe(8533);
	});

	it("coi decimali della valuta", () => {
		expect(perDayHere(100, 3, { original: 78, amount: 10 }, "CNY")).toBe(260);
		expect(perDayHere(100, 7, { original: 78, amount: 10 }, "CNY")).toBe(111.42);
	});

	it("dal cambio di oggi, che è di un'unità", () => {
		expect(perDayHere(640, 12, { original: 1, amount: 0.00625 }, "JPY")).toBe(8533);
	});

	it.each([
		[50, 1, 0.00625, 8000],
		[70, 1, 0.07, 1000],
		[33, 3, 0.011, 1000],
	])("un numero tondo resta tondo: %s in %s giorni a %s", (left, days, amount, wanted) => {
		expect(perDayHere(left, days, { original: 1, amount }, "JPY")).toBe(wanted);
	});

	it("i giorni sommati non superano mai ciò che resta", () => {
		for (const left of [10, 99.99, 640, 1234.56]) {
			for (const days of [1, 3, 7, 13]) expect((perDayHere(left, days, { original: 32000, amount: 200 }, "JPY") * days * 200) / 32000).toBeLessThanOrEqual(left + 1e-9);
		}
	});
});
