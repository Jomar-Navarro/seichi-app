import { describe, expect, it } from "vitest";

import { currentStop, directionsFrom, directionsHref, isStorablePoint, lodgingDate, lodgingMissing, mapsHref, nightNumber, nightsOf, outsideTrip, proposeStop, stopsInBrief, travelBy } from "./trip-stops";

/* Le tappe di un viaggio (#319), con quello della scheda: 3–16 novembre. */
const stop = (start: string, end: string) => ({ start_date: `2026-11-${start}`, end_date: `2026-11-${end}` });
const day = (d: string) => `2026-11-${d}`;
const TOKYO = stop("03", "08");
const KYOTO = stop("08", "13");
const OSAKA = stop("13", "16");
const TRIP = { start_date: day("03"), end_date: day("16") };

describe("dove si è oggi", () => {
	const stops = [TOKYO, KYOTO, OSAKA];
	it.each([
		["prima di partire", "02", -1],
		["il giorno dell'arrivo", "03", 0],
		["in mezzo", "05", 0],
		["il giorno in cui si parte vale già la tappa d'arrivo", "08", 1],
		["l'ultimo giorno si è ancora nell'ultima", "16", 2],
		["tornati", "17", -1],
	])("%s", (_, d, expected) => {
		expect(currentStop(stops, day(d))).toBe(expected);
	});

	it("finché il browser non dice il suo giorno, da nessuna parte", () => {
		expect(currentStop(stops, null)).toBe(-1);
	});

	it("durante una gita in giornata vale la gita, e il giorno dopo di nuovo la città", () => {
		const nara = stop("10", "10");
		expect(currentStop([TOKYO, KYOTO, nara, OSAKA], day("10"))).toBe(2);
		expect(currentStop([TOKYO, KYOTO, nara, OSAKA], day("11"))).toBe(1);
	});

	it("anche il giorno in cui si arriva in città", () => {
		// La gita viene prima, perché finisce prima: l'ultima cominciata sarebbe Kyoto.
		expect(currentStop([TOKYO, stop("08", "08"), KYOTO, OSAKA], day("08"))).toBe(1);
	});
});

describe("le notti", () => {
	it("si contano fra l'arrivo e la partenza", () => {
		expect(nightsOf(TOKYO)).toBe(5);
		expect(nightsOf(stop("10", "10"))).toBe(0);
		// Il cambio dell'ora non ne toglie una: in Italia è il 25 ottobre 2026.
		expect(nightsOf({ start_date: "2026-10-24", end_date: "2026-10-26" })).toBe(2);
	});

	it.each([
		["la prima", "03", 1],
		["la terza", "05", 3],
		["l'ultima", "07", 5],
		["il giorno in cui si parte non se ne dorme un'altra", "08", null],
		["prima di arrivare", "02", null],
	])("%s", (_, d, expected) => {
		expect(nightNumber(TOKYO, day(d))).toBe(expected);
	});
});

describe("l'alloggio", () => {
	it.each([
		["una notte ancora da dormire", { ...TOKYO, lodging: null }, "07", true],
		["l'ultimo giorno non serve più", { ...TOKYO, lodging: null }, "08", false],
		["una gita in giornata", { ...stop("10", "10"), lodging: null }, "05", false],
		["già scritto", { ...TOKYO, lodging: "Appartamento a Ueno" }, "04", false],
	])("%s", (_, s, d, expected) => {
		expect(lodgingMissing(s, day(d))).toBe(expected);
	});

	it("la spesa ha il giorno dell'arrivo, o oggi se la tappa deve cominciare", () => {
		expect(lodgingDate(TOKYO, day("06"))).toBe(day("03"));
		expect(lodgingDate(KYOTO, day("06"))).toBe(day("06"));
	});
});

describe("le due tappe nella pagina del viaggio", () => {
	const stops = [TOKYO, KYOTO, OSAKA];
	it.each([
		["in viaggio, oggi e la prossima", "05", [0, 1]],
		["nell'ultima, solo quella", "15", [2]],
		["prima di partire, le prime due", "01", [0, 1]],
		["tornati, le ultime due", "20", [1, 2]],
	])("%s", (_, d, expected) => {
		expect(stopsInBrief(stops, day(d))).toEqual(expected);
	});

	it("in gita, la seconda è la città in cui si dorme stasera", () => {
		expect(stopsInBrief([TOKYO, KYOTO, stop("10", "10"), OSAKA], day("10"))).toEqual([2, 1]);
		expect(stopsInBrief([TOKYO, stop("08", "08"), KYOTO, OSAKA], day("08"))).toEqual([1, 2]);
		// Tornati a dormire a casa, non ce n'è una.
		expect(stopsInBrief([TOKYO, stop("10", "10"), OSAKA], day("10"))).toEqual([1, 2]);
	});

	it("fra una tappa e l'altra, le prossime", () => {
		expect(stopsInBrief([TOKYO, stop("10", "13"), OSAKA], day("09"))).toEqual([1, 2]);
	});

	it("senza tappe e senza un giorno non inventa niente", () => {
		expect(stopsInBrief([], day("05"))).toEqual([]);
		expect(stopsInBrief(stops, null)).toEqual([0, 1]);
	});
});

describe("fuori dalle date del viaggio", () => {
	it.each([
		["dentro", TOKYO, { before: 0, after: 0 }],
		["parte il giorno prima", stop("02", "03"), { before: 1, after: 0 }],
		["finisce due giorni dopo", stop("13", "18"), { before: 0, after: 2 }],
		["più lunga del viaggio", stop("01", "17"), { before: 2, after: 1 }],
	])("%s", (_, s, expected) => {
		expect(outsideTrip(s, TRIP)).toEqual(expected);
	});

	it("senza una data di ritorno non c'è un dopo", () => {
		expect(outsideTrip(stop("13", "28"), { ...TRIP, end_date: null })).toEqual({ before: 0, after: 0 });
	});
});

describe("le date da proporre", () => {
	it("la prima tappa prende il viaggio intero", () => {
		expect(proposeStop([], TRIP)).toEqual({ from: day("03"), to: day("16"), after: null, toEnd: true });
	});

	it("la successiva comincia dove finisce l'ultima, e arriva alla fine", () => {
		expect(proposeStop([TOKYO, KYOTO], TRIP)).toEqual({ from: day("13"), to: day("16"), after: 1, toEnd: true });
	});

	it("un buco in mezzo viene prima della coda", () => {
		expect(proposeStop([TOKYO, stop("10", "12")], TRIP)).toEqual({ from: day("08"), to: day("10"), after: 0, toEnd: false });
		expect(proposeStop([stop("05", "16")], TRIP)).toEqual({ from: day("03"), to: day("05"), after: null, toEnd: false });
	});

	it("una gita dentro un'altra tappa non riporta indietro il conto", () => {
		expect(proposeStop([TOKYO, KYOTO, stop("10", "10")], TRIP)).toEqual({ from: day("13"), to: day("16"), after: 1, toEnd: true });
	});

	it("con il viaggio coperto non propone niente", () => {
		expect(proposeStop([TOKYO, KYOTO, OSAKA], TRIP)).toBeNull();
		expect(proposeStop([stop("01", "18")], TRIP)).toBeNull();
	});

	it("una tappa dopo il ritorno non fa un buco: il viaggio finisce prima", () => {
		const after = stop("18", "19");
		expect(proposeStop([stop("03", "16"), after], TRIP)).toBeNull();
		expect(proposeStop([TOKYO, after], TRIP)).toEqual({ from: day("08"), to: day("16"), after: 0, toEnd: true });
		expect(proposeStop([after], TRIP)).toEqual({ from: day("03"), to: day("16"), after: null, toEnd: true });
	});

	it("una tappa finita prima del viaggio non sposta la partenza", () => {
		expect(proposeStop([stop("01", "02")], TRIP)).toEqual({ from: day("03"), to: day("16"), after: null, toEnd: true });
	});

	it("senza una data di ritorno propone una notte", () => {
		expect(proposeStop([TOKYO], { ...TRIP, end_date: null })).toEqual({ from: day("08"), to: day("09"), after: 0, toEnd: false });
	});

	it("un viaggio di un giorno solo", () => {
		expect(proposeStop([], { start_date: day("03"), end_date: day("03") })).toEqual({ from: day("03"), to: day("03"), after: null, toEnd: true });
	});
});

describe("il posto in Google Maps", () => {
	it("un nome qualunque resta un valore, mai sintassi", () => {
		const href = mapsHref("Caffè & Té, piazza #3?api=2");
		const url = new URL(href);
		expect(url.origin + url.pathname).toBe("https://www.google.com/maps/search/");
		expect(url.hash).toBe("");
		expect([...url.searchParams]).toEqual([["api", "1"], ["query", "Caffè & Té, piazza #3?api=2"]]);
	});
});

/* Il punto sulla mappa e le indicazioni (#320). */
const at = (place: string, latitude: number | null = null, longitude: number | null = null) => ({ place, latitude, longitude });
const TOKYO_AT = at("Tokyo", 35.6895, 139.69171);
const KYOTO_AT = at("Kyoto", 35.02107, 135.75385);

describe("il punto di una tappa", () => {
	it.each([
		["nessun punto", { latitude: null, longitude: null, country: null }, true],
		["un punto col paese", { latitude: 35.02107, longitude: 135.75385, country: "JP" }, true],
		["un punto senza paese", { latitude: -90, longitude: 180, country: null }, true],
		["mezzo punto", { latitude: 35, longitude: null, country: null }, false],
		["un paese senza punto", { latitude: null, longitude: null, country: "JP" }, false],
		["oltre il polo", { latitude: 90.1, longitude: 0, country: null }, false],
		["oltre il giro del mondo", { latitude: 0, longitude: -181, country: null }, false],
		["un numero che non lo è", { latitude: Number.NaN, longitude: 0, country: null }, false],
		["una sigla scritta male", { latitude: 0, longitude: 0, country: "jp" }, false],
	])("%s", (_, point, expected) => {
		expect(isStorablePoint(point)).toBe(expected);
	});
});

describe("le indicazioni da una tappa all'altra", () => {
	it("si parte dalla tappa prima, e la prima non ne ha", () => {
		expect(directionsFrom([TOKYO_AT, KYOTO_AT], 0)).toBeNull();
		expect(directionsFrom([TOKYO_AT, KYOTO_AT], 1)).toBe(TOKYO_AT);
	});

	it("salta una tappa che non è un posto, se quella d'arrivo lo è", () => {
		expect(directionsFrom([TOKYO_AT, at("In volo"), KYOTO_AT], 2)).toBe(TOKYO_AT);
	});

	it("senza punti restano i nomi", () => {
		const farm = at("Casa di campagna");
		expect(directionsFrom([TOKYO_AT, farm], 1)).toBe(TOKYO_AT);
		expect(directionsFrom([farm, KYOTO_AT], 1)).toBe(farm);
	});

	it("nello stesso posto non c'è strada da fare", () => {
		expect(directionsFrom([KYOTO_AT, { ...KYOTO_AT, place: "Kyoto, la stazione" }], 1)).toBeNull();
		expect(directionsFrom([at("Osaka"), at("Osaka")], 1)).toBeNull();
	});

	it("un indice che non c'è non lancia", () => {
		expect(directionsFrom([], 0)).toBeNull();
		expect(directionsFrom([KYOTO_AT], -1)).toBeNull();
	});

	it("il punto esce in coordinate, il nome così com'è scritto", () => {
		const url = new URL(directionsHref(at("Caffè & Té #3"), KYOTO_AT, "walking"));
		expect(url.origin + url.pathname).toBe("https://www.google.com/maps/dir/");
		expect([...url.searchParams]).toEqual([
			["api", "1"],
			["origin", "Caffè & Té #3"],
			["destination", "35.02107,135.75385"],
			["travelmode", "walking"],
		]);
	});

	it.each([
		["auto", "driving"],
		["piedi", "walking"],
		["treno", "transit"],
		["aereo", "transit"],
		[null, "transit"],
	] as const)("arrivando in %s si parte da %s", (mode, travel) => {
		expect(travelBy(mode)).toBe(travel);
	});
});
