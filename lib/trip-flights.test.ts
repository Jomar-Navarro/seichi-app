import { describe, expect, it } from "vitest";

import {
	arrivalDay,
	cleanFlightNumber,
	dayOf,
	flightFromRow,
	flightOutsideTrip,
	flightPlaces,
	flightsAround,
	hereNow,
	flightsByGap,
	flightTimesError,
	inFlight,
	isFlightDay,
	isStorableFlight,
	landingPlaces,
	layover,
	leavesToday,
	leavingDay,
	minutesBetween,
	missesConnection,
	orderFlights,
	proposeFlight,
	roadOf,
	samePlace,
	timeOf,
	tripBrief,
	tripCount,
	whereNow,
	type FlightEnd,
	type RoadItem,
	type TripFlight,
} from "./trip-flights";
import { stopsInBrief, type TripStop } from "./trip-stops";

/* I voli di un viaggio (#340), con quello della scheda: Giappone, 3–16 novembre. */
const day = (d: string) => `2026-11-${d}`;
const at = (d: string, time: string) => `${day(d)}T${time}`;

const end = (place: string, point: [number, number] | null = null): FlightEnd => ({
	place,
	latitude: point?.[0] ?? null,
	longitude: point?.[1] ?? null,
	country: null,
});
const flight = (id: string, from: string, to: string, departs: string, arrives: string): TripFlight => ({
	id,
	from: end(from),
	to: end(to),
	departs_at: departs,
	arrives_at: arrives,
	flight_number: id,
	notes: null,
});
const stop = (place: string, from: string, to: string): TripStop => ({
	id: place,
	place,
	start_date: day(from),
	end_date: day(to),
	lodging: null,
	arrival_mode: null,
	arrival: null,
	notes: null,
	latitude: null,
	longitude: null,
	country: null,
});

const TRIP = { start_date: day("03"), end_date: day("16") };
const TOKYO = stop("Tokyo", "03", "08");
const KYOTO = stop("Kyoto", "08", "13");
const OSAKA = stop("Osaka", "13", "16");
const STOPS = [TOKYO, KYOTO, OSAKA];

const AY1762 = flight("AY1762", "Roma", "Helsinki", at("02", "10:35"), at("02", "14:55"));
const AY73 = flight("AY73", "Helsinki", "Tokyo", at("02", "17:30"), at("03", "13:40"));
const AY68 = flight("AY68", "Osaka", "Helsinki", at("16", "10:50"), at("16", "17:20"));
const AY1763 = flight("AY1763", "Helsinki", "Roma", at("16", "19:10"), at("16", "21:40"));
const FLIGHTS = [AY1762, AY73, AY68, AY1763];

/* L'esempio del cambio di data: per sola ora di partenza l'ultimo finirebbe primo. */
const NORTH = flight("north", "Sapporo", "Tokyo", at("16", "18:00"), at("16", "19:40"));
const EAST = {
	...flight("east", "Tokyo", "Honolulu", at("16", "22:00"), at("16", "10:00")),
	from: end("Tokyo", [35.55, 139.78]),
	to: end("Honolulu", [21.32, -157.92]),
};
const ON = flight("on", "Honolulu", "Los Angeles", at("16", "13:00"), at("16", "20:00"));

const ids = (flights: readonly TripFlight[]) => flights.map((f) => f.id);

describe("le ore del biglietto", () => {
	it("giorno, ora e minuti di orologio, anche negativi", () => {
		expect(dayOf(AY73.arrives_at)).toBe("2026-11-03");
		expect(timeOf(AY73.arrives_at)).toBe("13:40");
		expect(minutesBetween(AY1762.arrives_at, AY73.departs_at)).toBe(155);
		expect(minutesBetween(AY73.departs_at, AY1762.arrives_at)).toBe(-155);
	});

	it("il cambio dell'ora del telefono non conta: in Italia è il 25 ottobre", () => {
		expect(minutesBetween("2026-10-25T01:00", "2026-10-25T04:00")).toBe(180);
	});
});

describe("lo stesso posto", () => {
	const haneda = end("Haneda", [35.5494, 139.7798]);
	const narita = end("Narita", [35.772, 140.3929]);

	it("coi punti decide la distanza, non il nome", () => {
		expect(samePlace(haneda, narita)).toBe(true);
		expect(samePlace(end("Tokyo", [35.68, 139.69]), end("Osaka", [34.69, 135.5]))).toBe(false);
		// Stesso nome, due paesi.
		expect(samePlace(end("Osaka", [34.69, 135.5]), end("Osaka", [36.94, -82.28]))).toBe(false);
	});

	it("senza un punto vale il nome, senza badare a maiuscole, accenti e spazi", () => {
		expect(samePlace(end("  Kyōto "), end("kyoto", [35.02, 135.75]))).toBe(true);
		expect(samePlace(end("Los  Angeles"), end("los angeles"))).toBe(true);
		expect(samePlace(haneda, end("Narita"))).toBe(false);
		expect(samePlace(end("ガ"), end("カ"))).toBe(false);
	});
});

describe("l'ordine", () => {
	it("per partenza, senza toccare l'elenco ricevuto", () => {
		const given = [AY1763, AY73, AY68, AY1762];
		expect(ids(orderFlights(given))).toEqual(["AY1762", "AY73", "AY68", "AY1763"]);
		expect(ids(given)).toEqual(["AY1763", "AY73", "AY68", "AY1762"]);
	});

	it("a parità di partenza, com'erano", () => {
		const twin = { ...AY1762, id: "twin" };
		expect(ids(orderFlights([twin, AY1762]))).toEqual(["twin", "AY1762"]);
		expect(ids(orderFlights([AY1762, twin]))).toEqual(["AY1762", "twin"]);
	});

	it("passando il cambio di data verso est", () => {
		expect(ids(orderFlights([ON, EAST, NORTH]))).toEqual(["north", "east", "on"]);
	});

	it("e si porta dietro anche chi continua da lì", () => {
		const further = flight("further", "Los Angeles", "San Francisco", at("16", "21:00"), at("16", "22:30"));
		expect(ids(orderFlights([further, ON, EAST, NORTH]))).toEqual(["north", "east", "on", "further"]);
	});

	it("chi parte da lì prima del suo arrivo sta dopo di lui: è una coincidenza persa", () => {
		const early = { ...flight("early", "Honolulu", "Hilo", at("16", "08:00"), at("16", "09:00")), to: end("Hilo", [19.72, -155.05]) };
		expect(ids(orderFlights([EAST, early]))).toEqual(["east", "early"]);
		expect(missesConnection(EAST, early)).toBe(true);
		// Il primo volo ritarda di mezza giornata, e ora parte dopo quello che doveva continuarlo.
		const late = { ...AY1762, departs_at: at("02", "18:00"), arrives_at: at("02", "22:30") };
		expect(ids(orderFlights([AY73, late]))).toEqual(["AY1762", "AY73"]);
		expect(missesConnection(late, AY73)).toBe(true);
		expect(flightsAround(STOPS, [AY73, late], "AY1762").after?.id).toBe("AY73");
	});

	it("un'andata e ritorno in giornata non è una coincidenza persa, né un volo di giorni prima", () => {
		const out = flight("out", "Roma", "Milano", at("05", "10:00"), at("05", "11:00"));
		const back = flight("back", "Milano", "Roma", at("05", "18:00"), at("05", "19:00"));
		expect(ids(orderFlights([back, out]))).toEqual(["out", "back"]);
		const days = flight("days", "Parigi", "Roma", at("09", "10:00"), at("09", "12:00"));
		expect(ids(orderFlights([days, out]))).toEqual(["out", "days"]);
	});

	it("tornare da un'altra città non è una coincidenza persa: quando si riparte si è già atterrati", () => {
		const out = flight("out", "Tokyo", "Sapporo", at("08", "18:00"), at("08", "19:40"));
		const back = flight("back", "Hakodate", "Tokyo", at("09", "10:00"), at("09", "11:30"));
		expect(ids(orderFlights([back, out]))).toEqual(["out", "back"]);
		// Lo stesso in giornata, e con un altro volo quella sera che dal primo non continua.
		const day9 = { ...out, departs_at: at("09", "07:00"), arrives_at: at("09", "08:40") };
		const evening = { ...back, id: "evening", departs_at: at("09", "18:00"), arrives_at: at("09", "19:30") };
		const other = flight("other", "Aomori", "Tokyo", at("09", "18:30"), at("09", "20:00"));
		expect(ids(orderFlights([other, evening, day9]))).toEqual(["out", "evening", "other"]);
	});

	it("un giro che torna da dove era partito resta com'è, anche col volo di mezzo in ritardo", () => {
		const round = [
			flight("one", "Tokyo", "Sapporo", at("08", "07:00"), at("08", "08:30")),
			flight("two", "Sapporo", "Osaka", at("08", "14:45"), at("08", "16:35")),
			flight("three", "Osaka", "Tokyo", at("08", "16:25"), at("08", "17:25")),
		];
		expect(ids(orderFlights(round))).toEqual(["one", "two", "three"]);
		expect(whereNow([], round, at("08", "07:30"))).toEqual({ kind: "flight", flight: round[0] });
	});

	it("il primo di tre ritarda oltre la partenza del terzo: resta il primo", () => {
		const chain = [
			flight("a", "Roma", "Milano", at("02", "14:00"), at("02", "15:10")),
			flight("b", "Milano", "Parigi", at("02", "10:00"), at("02", "11:30")),
			flight("c", "Parigi", "Londra", at("02", "13:00"), at("02", "14:20")),
		];
		expect(ids(orderFlights(chain))).toEqual(["a", "b", "c"]);
		// Alle 13:30 il terzo è in aria e il primo no: si è ancora a casa. Il volo di giorni dopo si prende.
		const home = flight("home", "Londra", "Roma", at("06", "10:00"), at("06", "13:30"));
		const now = (clock: string) => whereNow([], [...chain, home], clock);
		expect(now(at("02", "13:30"))).toEqual({ kind: "flight", flight: chain[0] });
		expect(now(at("06", "11:00"))).toEqual({ kind: "flight", flight: home });
	});

	it("il ritorno in ritardo si confronta col volo di quel giorno, non con quello dell'andata", () => {
		const late = { ...AY68, departs_at: at("16", "20:00"), arrives_at: at("17", "02:30") };
		expect(ids(orderFlights([AY1762, AY73, AY1763, late]))).toEqual(["AY1762", "AY73", "AY68", "AY1763"]);
	});
});

describe("fra quali tappe", () => {
	const gaps = (stops: TripStop[], flights: TripFlight[]) => flightsByGap(stops, flights).map(ids);

	it("l'andata prima di tutte, il ritorno dopo", () => {
		expect(gaps(STOPS, [AY1763, AY68, AY73, AY1762])).toEqual([["AY1762", "AY73"], [], [], ["AY68", "AY1763"]]);
	});

	it("il giorno in cui comincia una tappa: chi parte da lì va dopo, chi ci arriva prima", () => {
		const out = flight("out", "Kyoto", "Sapporo", at("08", "18:00"), at("08", "20:00"));
		const into = flight("into", "Sapporo", "Kyoto", at("08", "07:00"), at("08", "09:00"));
		expect(gaps(STOPS, [out, into])).toEqual([[], ["into"], ["out"], []]);
	});

	it("col cambio di data conta il giorno più piccolo", () => {
		const back = flight("back", "Tokyo", "Honolulu", at("09", "00:30"), at("08", "13:00"));
		expect(gaps(STOPS, [back])).toEqual([[], ["back"], [], []]);
	});

	it("nessun volo finisce prima di quello che lo precede", () => {
		// Si arriva a Osaka la mattina del 16, e il volo delle 19:10 non parte da lì.
		const late = stop("Osaka", "16", "16");
		expect(gaps([late], [AY68, AY1763])).toEqual([[], ["AY68", "AY1763"]]);
		expect(tripCount([late], [AY68, AY1763]).layovers).toBe(1);
	});

	it("la gita di quel giorno viene prima di un volo della sera, e dopo uno della mattina", () => {
		const nara = [...STOPS, stop("Nara", "16", "16")];
		const evening = { ...AY68, departs_at: at("16", "20:00"), arrives_at: at("17", "03:00") };
		expect(flightsByGap(nara, [evening]).map(ids)).toEqual([[], [], [], [], ["AY68"]]);
		expect(flightsByGap(nara, [AY68]).map(ids)).toEqual([[], [], [], ["AY68"], []]);
		// Dove si arriva viene dopo, a qualunque ora.
		expect(flightsByGap([stop("Helsinki", "02", "02"), ...STOPS], [{ ...AY1762, departs_at: at("02", "13:00") }]).map(ids)[0]).toEqual(["AY1762"]);
	});

	it("senza tappe stanno tutti insieme; senza voli restano i posti vuoti", () => {
		expect(gaps([], FLIGHTS)).toEqual([["AY1762", "AY73", "AY68", "AY1763"]]);
		expect(gaps(STOPS, [])).toEqual([[], [], [], []]);
		expect(gaps([], [])).toEqual([[]]);
	});
});

describe("gli scali", () => {
	it("due ore e trentacinque, un'ora e cinquanta", () => {
		expect(layover(AY1762, AY73)).toBe(155);
		expect(layover(AY68, AY1763)).toBe(110);
		expect(layover(AY73, AY68)).toBeNull();
	});

	it("a cavallo della mezzanotte", () => {
		const late = flight("late", "Roma", "Helsinki", at("02", "19:00"), at("02", "23:30"));
		const night = flight("night", "Helsinki", "Tokyo", at("03", "00:45"), at("03", "20:00"));
		expect(layover(late, night)).toBe(75);
		expect(missesConnection(late, night)).toBe(false);
	});

	it("oltre le 24 ore è una sosta", () => {
		const after = (departs: string) => flight("x", "Helsinki", "Tokyo", departs, departs);
		expect(layover(AY1762, after(at("03", "14:54")))).toBe(1439);
		expect(layover(AY1762, after(at("03", "14:55")))).toBeNull();
		expect(layover(AY1762, after(AY1762.arrives_at))).toBe(0);
	});

	it("la coincidenza persa si segnala, e non è uno scalo", () => {
		const gone = flight("gone", "Helsinki", "Tokyo", at("02", "14:00"), at("03", "10:00"));
		expect(missesConnection(AY1762, gone)).toBe(true);
		expect(layover(AY1762, gone)).toBeNull();
		expect(missesConnection(AY1762, AY73)).toBe(false);
		// Da un altro posto non è una coincidenza.
		expect(missesConnection(AY1762, { ...gone, from: end("Oslo") })).toBe(false);
	});

	it("tre tappe, quattro voli, due scali", () => {
		expect(tripCount(STOPS, FLIGHTS)).toEqual({ stops: 3, flights: 4, layovers: 2 });
		expect(tripCount([], [])).toEqual({ stops: 0, flights: 0, layovers: 0 });
	});

	it("una tappa di un giorno in mezzo toglie lo scalo", () => {
		const out = stop("Helsinki", "16", "16");
		expect(tripCount([...STOPS, out], FLIGHTS)).toEqual({ stops: 4, flights: 4, layovers: 1 });
	});
});

/* Un volo fra due tappe, e una gita: ciò che nel viaggio della scheda non c'è. */
const HOP = flight("hop", "Tokyo", "Osaka", at("08", "14:00"), at("08", "15:20"));
const NARA = stop("Nara", "10", "10");
const name = (stops: TripStop[], item: RoadItem | null) => (item === null ? null : item.kind === "stop" ? stops[item.index].place : item.flight.id);

describe("dove si è adesso", () => {
	const now = (stops: TripStop[], flights: TripFlight[], clock: string | null) => name(stops, whereNow(stops, flights, clock));

	it.each<[string, string | null, string]>([
		["2026-10-20T09:00", null, "prima di partire"],
		[at("02", "08:00"), "AY1762", "a casa, il giorno della partenza"],
		[at("02", "10:35"), "AY1762", "in volo"],
		[at("02", "14:55"), "AY73", "durante lo scalo, il volo che riparte"],
		[at("03", "08:00"), "AY73", "in volo di notte, anche se la tappa comincia oggi"],
		[at("03", "13:40"), "Tokyo", "atterrati"],
		[at("08", "00:00"), "Kyoto", "si cambia città senza voli"],
		[at("16", "09:00"), "Osaka", "l'ultima mattina"],
		[at("16", "10:50"), "AY68", "in volo verso casa"],
		[at("16", "18:00"), "AY1763", "lo scalo del ritorno"],
		[at("16", "21:40"), null, "a casa, anche se l'ultima tappa finisce oggi"],
	])("%s → %s: %s", (clock, expected) => {
		expect(now(STOPS, FLIGHTS, clock)).toBe(expected);
	});

	it("per la mappa e l'elenco è l'id della tappa o del volo, e a viaggio chiuso nessuno", () => {
		const trip = { closed: false, stops: STOPS, flights: FLIGHTS };
		expect(["02T12:00", "05T12:00", "20T12:00"].map((clock) => hereNow(trip, day(clock)))).toEqual(["AY1762", "Tokyo", null]);
		expect(hereNow({ ...trip, closed: true }, at("05", "12:00"))).toBeNull();
	});

	it("lo scalo che passa la notte, e quello in cui si esce a vedere la città", () => {
		const night = [AY1762, { ...AY73, departs_at: at("03", "06:00") }];
		expect(now(STOPS, night, at("02", "23:00"))).toBe("AY73");
		expect(now([...STOPS, stop("Helsinki", "16", "16")], FLIGHTS, at("16", "18:00"))).toBe("Helsinki");
	});

	it("con un volo fra due città si resta nella prima finché non parte", () => {
		expect(now(STOPS, [HOP], at("08", "13:59"))).toBe("Tokyo");
		expect(now(STOPS, [HOP], at("08", "14:00"))).toBe("hop");
		expect(now(STOPS, [HOP], at("08", "15:20"))).toBe("Kyoto");
	});

	it("senza voli è la tappa di oggi, gite comprese", () => {
		const stops = [TOKYO, KYOTO, NARA, OSAKA];
		expect(now(stops, [], at("10", "12:00"))).toBe("Nara");
		expect(now(stops, [], at("11", "12:00"))).toBe("Kyoto");
		expect(now(stops, [], at("20", "12:00"))).toBeNull();
		expect(now(stops, [], null)).toBeNull();
	});

	it("andata e ritorno in giornata: lo scalo lungo, e la sera si è di nuovo lì", () => {
		const day5 = [flight("out", "Tokyo", "Sapporo", at("05", "07:00"), at("05", "08:30")), flight("in", "Sapporo", "Tokyo", at("05", "20:00"), at("05", "21:30"))];
		expect(now(STOPS, day5, at("05", "12:00"))).toBe("in");
		expect(now(STOPS, day5, at("05", "22:00"))).toBe("Tokyo");
	});

	it("atterrati la sera prima che cominci la tappa, non si è ancora da nessuna parte", () => {
		const early = [AY1762, { ...AY73, arrives_at: at("02", "23:50") }];
		expect(now(STOPS, early, at("02", "23:55"))).toBeNull();
	});

	it("una sosta lunga più di un giorno non è uno scalo: torna il volo, il giorno in cui parte", () => {
		const slow = [AY1762, { ...AY73, departs_at: at("04", "17:30"), arrives_at: at("05", "13:40") }];
		const stops = [stop("Tokyo", "05", "08")];
		expect(now(stops, slow, at("03", "12:00"))).toBeNull();
		expect(now(stops, slow, at("04", "12:00"))).toBe("AY73");
	});

	it("col cambio di data il volo è in corso dall'arrivo alla partenza, che sull'orologio viene dopo", () => {
		const stops = [stop("Tokyo", "03", "16"), stop("Honolulu", "16", "18")];
		expect(now(stops, [EAST], at("16", "09:00"))).toBe("Tokyo");
		expect(now(stops, [EAST], at("16", "15:00"))).toBe("east");
		expect(now(stops, [EAST], at("16", "22:00"))).toBe("Honolulu");
	});

	it("un volo perso non è mai quello in corso", () => {
		const late = { ...AY1762, departs_at: at("02", "18:00"), arrives_at: at("02", "22:30") };
		const flights = [late, AY73, AY68, AY1763];
		// A casa, in volo sul primo, e a terra: il secondo è partito da un'ora e mezza, senza di noi.
		expect(["12:00", "17:45", "19:00", "22:45"].map((time) => now(STOPS, flights, at("02", time)))).toEqual(["AY1762", "AY1762", "AY1762", null]);
		// Il volo nuovo preso al suo posto sì.
		const instead = { ...AY73, id: "instead", departs_at: at("03", "17:30"), arrives_at: at("04", "13:40") };
		expect(now(STOPS, [...flights, instead], at("03", "08:00"))).toBe("instead");
	});

	it("in volo davvero, non solo oggi", () => {
		expect(inFlight(AY73, at("02", "17:29"))).toBe(false);
		expect(inFlight(AY73, at("02", "17:30"))).toBe(true);
		expect(inFlight(AY73, at("03", "13:40"))).toBe(false);
	});
});

describe("cosa mostrare nella pagina del viaggio", () => {
	const brief = (stops: TripStop[], flights: TripFlight[], clock: string | null) =>
		tripBrief(stops, flights, clock).map((item) => name(stops, item));

	it.each([
		["2026-10-20T09:00", ["AY1762", "AY73", "Tokyo"]],
		[at("02", "08:00"), ["AY1762", "AY73", "Tokyo"]],
		[at("02", "15:00"), ["AY73", "Tokyo"]],
		[at("03", "08:00"), ["AY73", "Tokyo"]],
		[at("03", "14:00"), ["Tokyo", "Kyoto"]],
		[at("05", "12:00"), ["Tokyo", "Kyoto"]],
		[at("14", "12:00"), ["Osaka", "AY68", "AY1763"]],
		[at("16", "09:00"), ["Osaka", "AY68", "AY1763"]],
		[at("16", "18:00"), ["AY1763"]],
		[at("16", "22:00"), ["Kyoto", "Osaka"]],
		[at("20", "12:00"), ["Kyoto", "Osaka"]],
	])("%s", (clock, expected) => {
		expect(brief(STOPS, FLIGHTS, clock)).toEqual(expected);
	});

	it("senza voli è com'era", () => {
		for (const today of ["2026-10-20", day("03"), day("08"), day("10"), day("16"), day("18")]) {
			const stops = [TOKYO, KYOTO, NARA, OSAKA];
			expect(tripBrief(stops, [], `${today}T12:00`), today).toEqual(stopsInBrief(stops, today).map((index) => ({ kind: "stop", index })));
		}
	});

	it("finché il browser non dice la sua ora, solo le tappe", () => {
		expect(brief(STOPS, FLIGHTS, null)).toEqual(["Tokyo", "Kyoto"]);
	});

	it("fra due città c'è il volo che le unisce", () => {
		expect(brief(STOPS, [HOP], "2026-10-20T09:00")).toEqual(["Tokyo", "hop", "Kyoto"]);
		expect(brief(STOPS, [HOP], at("08", "09:00"))).toEqual(["Tokyo", "hop", "Kyoto"]);
		expect(brief(STOPS, [HOP], at("08", "14:30"))).toEqual(["hop", "Kyoto"]);
		expect(brief(STOPS, [HOP], at("08", "16:00"))).toEqual(["Kyoto", "Osaka"]);
	});

	it("il ritorno che atterra il giorno dopo, a viaggio finito", () => {
		const late = flight("late", "Osaka", "Roma", at("16", "22:00"), at("17", "07:00"));
		expect(brief(STOPS, [late], at("17", "02:00"))).toEqual(["late"]);
		expect(brief(STOPS, [late], at("17", "07:00"))).toEqual(["Kyoto", "Osaka"]);
	});

	it("in gita la città dove si dorme viene dopo, coi soli voli di oggi in mezzo", () => {
		const stops = [TOKYO, KYOTO, NARA, OSAKA];
		const tonight = flight("tonight", "Osaka", "Sapporo", at("10", "20:00"), at("10", "22:00"));
		const later = flight("later", "Sapporo", "Osaka", at("11", "08:00"), at("11", "10:00"));
		expect(brief(stops, [later], at("10", "12:00"))).toEqual(["Nara", "Kyoto"]);
		expect(brief(stops, [tonight, later], at("10", "12:00"))).toEqual(["Nara", "tonight", "Kyoto"]);
		// Il giorno dopo la gita è passata, e non torna.
		expect(brief(stops, FLIGHTS, at("11", "12:00"))).toEqual(["Kyoto", "Osaka"]);
	});

	it("un volo perso resta in vista finché non sarebbe arrivato", () => {
		const late = { ...AY1762, departs_at: at("02", "18:00"), arrives_at: at("02", "22:30") };
		expect(brief(STOPS, [late, AY73], at("02", "19:00"))).toEqual(["AY1762", "AY73", "Tokyo"]);
		expect(brief(STOPS, [late, AY73], at("02", "22:45"))).toEqual(["AY73", "Tokyo"]);
	});

	it("nessuna tappa: i voli che restano", () => {
		expect(brief([], FLIGHTS, "2026-10-20T09:00")).toEqual(["AY1762", "AY73", "AY68", "AY1763"]);
		expect(brief([], FLIGHTS, at("16", "09:00"))).toEqual(["AY68", "AY1763"]);
		// Atterrati tutti, gli ultimi due: una sezione con un titolo e niente sotto sembrerebbe rotta.
		expect(brief([], FLIGHTS, at("18", "09:00"))).toEqual(["AY68", "AY1763"]);
		expect(brief([], [], at("05", "09:00"))).toEqual([]);
	});
});

describe("il giorno del volo", () => {
	it("è ogni giorno in cui si è in viaggio, anche quello in cui si atterra", () => {
		expect(["01", "02", "03", "04", "15", "16", "17"].filter((d) => isFlightDay(FLIGHTS, day(d)))).toEqual(["02", "03", "16"]);
		expect(isFlightDay([AY73], day("02"))).toBe(true);
		expect(isFlightDay([], day("02"))).toBe(false);
	});

	it("si parte il giorno del primo volo, se viene prima del viaggio", () => {
		expect(leavingDay(TRIP.start_date, FLIGHTS)).toBe(day("02"));
		expect(leavingDay(TRIP.start_date, [])).toBe(day("03"));
		expect(leavingDay(TRIP.start_date, [AY68])).toBe(day("03"));
	});

	it("si parte oggi finché c'è un volo di oggi da prendere o da finire", () => {
		const leaves = (clock: string, flights = [AY1762]) => leavesToday(TRIP.start_date, flights, clock);
		expect([at("01", "09:00"), at("02", "00:00"), at("02", "14:54"), at("02", "14:55"), at("03", "09:00")].map((clock) => leaves(clock))).toEqual([false, true, true, false, false]);
		// Nello scalo si sta ancora partendo; e il giorno d'inizio, senza un volo, non è una partenza.
		expect(leaves(at("02", "15:30"), FLIGHTS)).toBe(true);
		expect(leaves(at("03", "09:00"), [])).toBe(false);
	});
});

describe("il volo da proporre", () => {
	const none = { from: null, day: null, why: null };

	it("si continua da un atterraggio che non è una tappa né casa", () => {
		expect(proposeFlight(STOPS, [AY1762])).toEqual({ from: end("Helsinki"), day: day("02"), why: "continues" });
		expect(proposeFlight(STOPS, [AY68])).toEqual({ from: end("Helsinki"), day: day("16"), why: "continues" });
	});

	it("con l'andata fatta, si torna dall'ultima tappa il suo ultimo giorno", () => {
		expect(proposeFlight(STOPS, [AY73, AY1762])).toEqual({ from: end("Osaka"), day: day("16"), why: "return" });
	});

	it("una gita dentro l'ultima città non è da dove si riparte", () => {
		const stops = [...STOPS, stop("Nara", "15", "15")];
		expect(proposeFlight(stops, [AY1762, AY73])).toEqual({ from: end("Osaka"), day: day("16"), why: "return" });
	});

	it("a parità di fine, l'ultima in ordine", () => {
		const stops = [...STOPS, stop("Nara", "16", "16")];
		expect(proposeFlight(stops, [AY1762, AY73])).toEqual({ from: end("Nara"), day: day("16"), why: "return" });
	});

	it("negli altri casi niente", () => {
		expect(proposeFlight(STOPS, FLIGHTS)).toEqual(none);
		expect(proposeFlight(STOPS, [])).toEqual(none);
		expect(proposeFlight([], [])).toEqual(none);
		// Tornati a casa, senza tappe.
		expect(proposeFlight([], FLIGHTS)).toEqual(none);
	});
});

describe("i posti già scritti", () => {
	it("una volta sola, nell'ordine del viaggio", () => {
		expect(flightPlaces(STOPS, FLIGHTS).map((p) => p.place)).toEqual(["Roma", "Helsinki", "Tokyo", "Kyoto", "Osaka"]);
		expect(flightPlaces(STOPS, []).map((p) => p.place)).toEqual(["Tokyo", "Kyoto", "Osaka"]);
		expect(flightPlaces([], [AY68]).map((p) => p.place)).toEqual(["Osaka", "Helsinki"]);
		expect(flightPlaces([], [])).toEqual([]);
	});

	it("di una tappa resta solo ciò che serve a un volo", () => {
		expect(flightPlaces([TOKYO], [])).toEqual([end("Tokyo")]);
	});

	it("di due voci dello stesso posto resta quella col punto, dove stava la prima", () => {
		const point = end("tokyo", [35.68, 139.69]);
		const home = { ...flight("home", "x", "Roma", at("09", "10:00"), at("09", "20:00")), from: point };
		expect(flightPlaces([TOKYO, KYOTO], [home])).toEqual([point, end("Kyoto"), end("Roma")]);
		// Senza punti resta la prima com'è scritta.
		expect(flightPlaces([TOKYO], [{ ...home, from: end("TOKYO") }])[0]).toEqual(end("Tokyo"));
		// E quella col punto non la scalza un altro punto.
		const other = { ...home, id: "other", from: end("Tokyo", [35.55, 139.78]), departs_at: at("10", "10:00"), arrives_at: at("10", "20:00") };
		expect(flightPlaces([], [home, other])).toEqual([point, end("Roma")]);
	});

	it("due città vicine restano due scelte: da Osaka si può scegliere Kyoto", () => {
		const kyoto = { ...KYOTO, latitude: 35.02, longitude: 135.75 };
		const osaka = { ...OSAKA, latitude: 34.69, longitude: 135.5 };
		expect(flightPlaces([kyoto, osaka], []).map((p) => p.place)).toEqual(["Kyoto", "Osaka"]);
		expect(landingPlaces([kyoto, osaka], [], end("Osaka", [34.69, 135.5])).map((p) => p.place)).toEqual(["Kyoto"]);
	});

	it("dove può andare un volo: ripartendo da una tappa prima gli scali e casa, all'indietro", () => {
		const from = (place: string, flights = [AY1762, AY73]) => landingPlaces(STOPS, flights, end(place)).map((p) => p.place);
		expect(from("Osaka")).toEqual(["Helsinki", "Roma", "Tokyo", "Kyoto"]);
		expect(from("Helsinki")).toEqual(["Roma", "Tokyo", "Kyoto", "Osaka"]);
		expect(from("Roma", [])).toEqual(["Tokyo", "Kyoto", "Osaka"]);
		expect(from("")).toEqual(["Roma", "Helsinki", "Tokyo", "Kyoto", "Osaka"]);
	});
});

describe("il giorno dell'arrivo", () => {
	const FCO = end("Roma", [41.80028, 12.23889]);
	const HEL = end("Helsinki", [60.31722, 24.96333]);
	const HND = end("Tokyo", [35.55, 139.78]);
	const LAX = end("Los Angeles", [33.94, -118.41]);
	const MAD = end("Madrid", [40.47, -3.56]);
	const HNL = end("Honolulu", [21.32, -157.92]);
	const VVO = end("Vladivostok", [43.4, 132.15]);
	const HRB = end("Harbin", [45.62, 126.25]);

	it.each([
		["Roma → Helsinki", FCO, HEL, at("02", "10:35"), "14:55", day("02")],
		["Helsinki → Tokyo, il giorno dopo", HEL, HND, at("02", "17:30"), "13:40", day("03")],
		["Tokyo → Los Angeles, arriva prima di partire", HND, LAX, at("16", "17:00"), "10:00", day("16")],
		["Los Angeles → Tokyo, l'ora è più tarda e il giorno anche", LAX, HND, at("16", "11:00"), "16:00", day("17")],
		["Los Angeles → Tokyo di notte, due giorni dopo", LAX, HND, at("16", "23:00"), "05:00", day("18")],
		["Roma → Madrid", FCO, MAD, at("02", "10:00"), "12:35", day("02")],
		["un volo breve a cavallo della mezzanotte", FCO, MAD, at("02", "23:00"), "01:35", day("03")],
		["a fine mese", HEL, HND, at("30", "17:30"), "13:40", "2026-12-01"],
		["Tokyo → Honolulu dopo mezzanotte, il giorno prima", HND, HNL, at("16", "00:30"), "12:00", day("15")],
		["Vladivostok → Harbin, due fusi e sei gradi", VVO, HRB, at("02", "12:00"), "11:10", day("02")],
	])("%s", (_, from, to, departs, time, expected) => {
		expect(arrivalDay(from, to, departs, time)).toBe(expected);
	});

	it.each([
		["la stessa ora", "10:00", day("02")],
		["più tardi", "23:59", day("02")],
		["un minuto prima", "09:59", day("03")],
	])("senza un punto vale l'orologio: %s", (_, time, expected) => {
		for (const [from, to] of [
			[end("Roma"), end("Helsinki")],
			[FCO, end("Helsinki")],
			[end("Roma"), HND],
		]) {
			expect(arrivalDay(from, to, at("02", "10:00"), time)).toBe(expected);
		}
	});

	it("a cavallo dell'antimeridiano la stima non vale, e resta il giorno di partenza", () => {
		expect(arrivalDay(end("Ovest", [0, 179]), end("Est", [0, -179]), at("02", "00:00"), "23:00")).toBe(day("02"));
	});
});

describe("fuori dalle date del viaggio", () => {
	it("un giorno non conta, da due sì", () => {
		expect(flightOutsideTrip(AY1762, TRIP)).toEqual({ before: 0, after: 0 });
		expect(flightOutsideTrip({ departs_at: at("01", "10:00"), arrives_at: at("18", "10:00") }, TRIP)).toEqual({ before: 2, after: 2 });
		expect(flightOutsideTrip({ departs_at: at("16", "22:00"), arrives_at: at("17", "07:00") }, TRIP)).toEqual({ before: 0, after: 0 });
	});

	it("senza data di ritorno non c'è un dopo", () => {
		expect(flightOutsideTrip({ departs_at: at("20", "10:00"), arrives_at: at("20", "12:00") }, { ...TRIP, end_date: null })).toEqual({
			before: 0,
			after: 0,
		});
	});
});

describe("il numero del volo", () => {
	it.each([
		["ay 1762", "AY1762"],
		["  AY73 ", "AY73"],
		["u2 4321", "U24321"],
		["ezy 12a", "EZY12A"],
		["  il mio volo ", "il mio volo"],
		["volo 12", "volo 12"],
		["12 34", "12 34"],
		["AY 123456", "AY 123456"],
		["AY 12345", "AY 12345"],
		["9w 123", "9W123"],
		["a1b 23", "a1b 23"],
		// Tre lettere e una cifra hanno la forma di un numero di volo.
		["bus 3", "BUS3"],
		["   ", null],
		["", null],
	])("«%s»", (text, expected) => {
		expect(cleanFlightNumber(text)).toBe(expected);
	});
});

describe("cosa accetta il database", () => {
	const storable = (departs: string, arrives: string, from = end("Roma"), to = end("Helsinki")) =>
		isStorableFlight({ from, to, departs_at: departs, arrives_at: arrives });
	const departs = at("02", "10:35");

	it("gli stessi limiti del vincolo sulle ore", () => {
		expect(storable(departs, at("01", "08:35"))).toBe(true);
		expect(storable(departs, at("01", "08:34"))).toBe(false);
		expect(storable(departs, at("04", "08:35"))).toBe(true);
		expect(storable(departs, at("04", "08:36"))).toBe(false);
	});

	it.each(["2026-02-31T10:00", "2026-11-02T25:00", "2026-11-02T10:60", "2026-11-02 10:00", "2026-11-02T10:00:00", "2026-11-02", ""])(
		"un'ora che non c'è: «%s»",
		(bad) => {
			expect(storable(bad, departs)).toBe(false);
			expect(storable(departs, bad)).toBe(false);
		},
	);

	// Entro i limiti fra le due ore, così a rifiutarlo è solo il giorno inesistente.
	it("un giorno che non c'è non scorre al mese dopo", () => {
		expect(storable("2026-11-31T10:00", "2026-12-01T12:00")).toBe(false);
		expect(storable("2026-11-30T10:00", "2026-11-31T12:00")).toBe(false);
		expect(storable("2026-11-30T10:00", "2026-12-01T12:00")).toBe(true);
	});

	it("i punti, ai due capi", () => {
		const half = { ...end("x"), latitude: 35 };
		expect(storable(departs, departs, end("x", [90, 180]), end("y", [-90, -180]))).toBe(true);
		expect(storable(departs, departs, half)).toBe(false);
		expect(storable(departs, departs, end("x"), half)).toBe(false);
		expect(storable(departs, departs, { ...end("x"), country: "IT" })).toBe(false);
	});
});

describe("dalla riga del database", () => {
	it("i secondi di PostgREST si tagliano", () => {
		expect(
			flightFromRow({
				id: "AY1762",
				from_place: "Roma",
				from_latitude: 41.80028,
				from_longitude: 12.23889,
				from_country: "IT",
				to_place: "Helsinki",
				to_latitude: null,
				to_longitude: null,
				to_country: null,
				departs_at: `${at("02", "10:35")}:00`,
				arrives_at: `${at("02", "14:55")}:00`,
				flight_number: "AY1762",
				notes: null,
			}),
		).toEqual({ ...AY1762, from: { place: "Roma", latitude: 41.80028, longitude: 12.23889, country: "IT" } });
	});
});

describe("roadOf e flightsAround", () => {
	const names = (items: RoadItem[]) => items.map((item) => (item.kind === "stop" ? STOPS[item.index].place : item.flight.id));

	it("la strada intera, nell'ordine in cui la si fa", () => {
		expect(names(roadOf(STOPS, FLIGHTS))).toEqual(["AY1762", "AY73", "Tokyo", "Kyoto", "Osaka", "AY68", "AY1763"]);
		expect(names(roadOf(STOPS, []))).toEqual(["Tokyo", "Kyoto", "Osaka"]);
		expect(names(roadOf([], [AY1763, AY68]))).toEqual(["AY68", "AY1763"]);
	});

	it("il volo prima e quello dopo, mai oltre una tappa", () => {
		const around = (id: string) => {
			const { before, after } = flightsAround(STOPS, FLIGHTS, id);
			return [before?.id ?? null, after?.id ?? null];
		};
		expect(around("AY1762")).toEqual([null, "AY73"]);
		expect(around("AY73")).toEqual(["AY1762", null]);
		expect(around("AY68")).toEqual([null, "AY1763"]);
		expect(around("un altro")).toEqual([null, null]);
	});
});

describe("flightTimesError", () => {
	const error = (departs_at: string, arrives_at: string) => flightTimesError({ departs_at, arrives_at });

	it("arrivare prima di partire è normale col cambio di data, due giorni prima no", () => {
		expect(error(at("16", "17:00"), at("16", "10:00"))).toBeNull();
		expect(error(at("16", "17:00"), at("15", "15:00"))).toBeNull();
		expect(error(at("16", "17:00"), at("15", "14:59"))).toBe("early");
	});

	it("troppo dopo", () => {
		expect(error(at("02", "10:00"), at("04", "08:00"))).toBeNull();
		expect(error(at("02", "10:00"), at("04", "08:01"))).toBe("late");
	});
});
