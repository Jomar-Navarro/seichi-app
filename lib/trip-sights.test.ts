import { describe, expect, it } from "vitest";

import { applySightChange, canTick, dayEvent, dropSight, orderRows, sendSight, sightsAt, sightsOn, sightsToday, sightTime, stopAfter, stopDays, type TripSight } from "./trip-sights";

/* I posti da vedere (#378), nel viaggio della scheda: Tokyo 3–8, Kyoto 8–13 con Nara il 10, Osaka 13–16. */
const day = (d: string) => `2026-11-${d}`;
const stop = (id: string, start: string, end: string) => ({ id, place: id, start_date: day(start), end_date: day(end) });
const [TOKYO, KYOTO, NARA, OSAKA] = [stop("Tokyo", "03", "08"), stop("Kyoto", "08", "13"), stop("Nara", "10", "10"), stop("Osaka", "13", "16")];
const STOPS = [TOKYO, KYOTO, NARA, OSAKA];
const TRIP = { stops: STOPS, end_date: day("16") };
const sight = (id: string, stop_id: string, d: string | null, over: Partial<TripSight> = {}): TripSight => ({
	id,
	stop_id,
	name: id,
	day: d && day(d),
	visit_time: null,
	notes: null,
	seen: false,
	latitude: null,
	longitude: null,
	...over,
});
const SIGHTS = [sight("torre", "Tokyo", null), sight("ghibli", "Tokyo", "04"), sight("shibuya", "Tokyo", "03"), sight("gion", "Kyoto", "08"), sight("ueno", "Tokyo", "04"), sight("cervi", "Nara", "10")];
const ids = (sights: readonly TripSight[]) => sights.map(({ id }) => id);
const TOKYO_SIGHTS = sightsAt(SIGHTS, TOKYO);

describe("i giorni di una tappa", () => {
	it("ci sono quello in cui si arriva e quello in cui si parte", () => {
		expect(stopDays(TOKYO)).toEqual(["03", "04", "05", "06", "07", "08"].map(day));
		expect(stopDays(NARA)).toEqual([day("10")]);
	});

	it("passano il cambio dell'ora e la fine del mese", () => {
		expect(stopDays({ start_date: "2026-10-24", end_date: "2026-10-26" })).toEqual(["2026-10-24", "2026-10-25", "2026-10-26"]);
		expect(stopDays({ start_date: "2026-11-30", end_date: "2026-12-01" })).toEqual(["2026-11-30", "2026-12-01"]);
	});

	it("i posti si leggono sotto il loro, nell'ordine in cui sono", () => {
		expect(ids(sightsOn(TOKYO_SIGHTS, day("04")))).toEqual(["ghibli", "ueno"]);
		expect(ids(sightsOn(TOKYO_SIGHTS, null))).toEqual(["torre"]);
		expect(ids(sightsOn(TOKYO_SIGHTS, day("08")))).toEqual([]);
	});
});

it.each([
	["09:30:00", "9:30"],
	["14:05:00", "14:05"],
	["00:15:00", "0:15"],
	[null, ""],
])("l'ora %s si legge «%s»", (visit_time, expected) => {
	expect(sightTime({ visit_time })).toBe(expected);
});

describe("cosa succede quel giorno", () => {
	const event = (index: number, d: string, today: string | null = day("01")) => dayEvent(TRIP, index, day(d), today);
	it.each([
		["si arriva", 0, "03", { kind: "arrive" }],
		["in mezzo niente", 0, "05", null],
		["si parte, se dopo c'è un'altra tappa", 0, "08", { kind: "leave" }],
		["lo stesso giorno, nell'altra città, si arriva", 1, "08", { kind: "arrive" }],
		["la gita fatta da lì", 1, "10", { kind: "outing", place: "Nara" }],
		["dall'ultima si torna a casa", 3, "16", { kind: "home" }],
		["in una gita non si arriva e non si parte", 2, "10", null],
	])("%s", (_, index, d, expected) => {
		expect(event(index, d)).toEqual(expected);
	});

	it("a casa si torna quando finisce il viaggio, non dopo l'ultima tappa scritta fin lì", () => {
		expect(dayEvent({ stops: [TOKYO], end_date: day("16") }, 0, day("08"), day("01"))).toEqual({ kind: "leave" });
		expect(dayEvent({ stops: [TOKYO], end_date: null }, 0, day("08"), day("01"))).toEqual({ kind: "leave" });
		expect(dayEvent({ stops: [TOKYO], end_date: day("08") }, 0, day("08"), day("01"))).toEqual({ kind: "home" });
		expect(dayEvent({ stops: [TOKYO], end_date: day("07") }, 0, day("08"), day("01"))).toEqual({ kind: "home" });
	});

	it("oggi vince, e di un giorno passato non si dice più niente", () => {
		expect(event(0, "03", day("03"))).toEqual({ kind: "today" });
		expect(event(0, "03", day("04"))).toBeNull();
		expect(event(0, "08", day("04"))).toEqual({ kind: "leave" });
	});

	it("a viaggio chiuso niente", () => {
		expect(event(0, "03", null)).toBeNull();
	});

	it("la tappa dopo salta la gita, che ha la sua città", () => {
		expect(stopAfter(STOPS, 0)).toBe(KYOTO);
		expect(stopAfter(STOPS, 1)).toBe(OSAKA);
		expect(stopAfter(STOPS, 2)).toBeNull();
		expect(stopAfter(STOPS, 3)).toBeNull();
	});

	it("neanche quella fatta il giorno in cui si parte", () => {
		const stops = [KYOTO, stop("Uji", "13", "13"), OSAKA, stop("Kobe", "16", "16")];
		expect(stopAfter(stops, 0)).toBe(OSAKA);
		expect(stopAfter(stops, 2)).toBeNull();
		expect(dayEvent({ stops, end_date: day("16") }, 2, day("16"), day("01"))).toEqual({ kind: "home" });
	});

	it("da una tappa dentro un'altra si torna nella prima, che può essere cominciata prima", () => {
		const stops = [TOKYO, stop("Hakone", "05", "06"), KYOTO];
		expect(stopAfter(stops, 1)).toBe(TOKYO);
		expect(dayEvent({ stops, end_date: day("16") }, 1, day("06"), day("01"))).toEqual({ kind: "leave" });
		expect(stopAfter(stops, 0)).toBe(KYOTO);
	});

	it("se due si sovrappongono è quella dove si dorme quella notte, non la prima che comincia dopo", () => {
		const stops = [TOKYO, stop("Nikko", "07", "10"), stop("Osaka", "10", "16")];
		expect(stopAfter(stops, 0)).toBe(stops[1]);
		expect(stopAfter(stops, 1)).toBe(stops[2]);
	});

	it("con dei giorni liberi in mezzo è la prima che viene", () => {
		expect(stopAfter([TOKYO, stop("Osaka", "10", "13"), stop("Kobe", "13", "16")], 0)?.id).toBe("Osaka");
	});
});

describe("la casella", () => {
	it.each([
		["domani no", "06", false],
		["oggi sì", "05", true],
		["ieri sì", "04", true],
	])("%s", (_, d, expected) => {
		expect(canTick(day(d), day("05"), false)).toBe(expected);
		expect(canTick(day(d), day("05"), true)).toBe(false);
	});
	it("senza un giorno no", () => {
		expect(canTick(null, day("05"), false)).toBe(false);
	});
});

describe("i posti di oggi", () => {
	it("il giorno in cui si cambia città sono di tutte e due", () => {
		const sights = [...SIGHTS, sight("mercato", "Tokyo", "08")];
		expect(sightsToday(STOPS, sights, day("08")).map((x) => [x.stop.id, ids(x.sights)])).toEqual([
			["Tokyo", ["mercato"]],
			["Kyoto", ["gion"]],
		]);
	});
	it("quelli da decidere no, e una tappa senza niente non c'è", () => {
		expect(sightsToday(STOPS, SIGHTS, day("05"))).toEqual([]);
		expect(sightsToday(STOPS, SIGHTS, day("10")).map((x) => x.stop.id)).toEqual(["Nara"]);
		expect(sightsToday(STOPS, SIGHTS, day("11"))).toEqual([]);
	});
});

describe("riordinare", () => {
	const rows = orderRows(TOKYO, TOKYO_SIGHTS);
	const at = (id: string | null) => rows.findIndex((row) => ("sight" in row ? row.sight.id === id : row.day === id));

	it("ogni posto è sotto il suo giorno, quelli da decidere per primi", () => {
		expect(rows.map((row) => ("sight" in row ? row.sight.id : (row.day?.slice(8) ?? "?")))).toEqual(["?", "torre", "03", "shibuya", "04", "ghibli", "ueno", "05", "06", "07", "08"]);
	});

	it("un posto prende il giorno sotto cui lo si lascia", () => {
		// Lasciato sulla riga del 5, che gli sale sopra.
		expect(dropSight(rows, at("shibuya"), at(day("05")))).toEqual({ ids: ["torre", "ghibli", "ueno", "shibuya"], moved: "shibuya", day: day("05") });
		// Fra due posti del 4.
		expect(dropSight(rows, at("torre"), at("ghibli"))).toEqual({ ids: ["shibuya", "ghibli", "torre", "ueno"], moved: "torre", day: day("04") });
		// Subito sotto «Da decidere».
		expect(dropSight(rows, at("ueno"), 1)).toEqual({ ids: ["ueno", "torre", "shibuya", "ghibli"], moved: "ueno", day: null });
	});

	it("un giorno non si sposta, e sopra il primo non c'è niente", () => {
		expect(dropSight(rows, 0, 3)).toBeNull();
		expect(dropSight(rows, at("ueno"), 0)).toBeNull();
	});

	it("in una gita c'è solo il suo giorno", () => {
		expect(orderRows(NARA, sightsAt(SIGHTS, NARA)).length).toBe(2);
	});
});

describe("ciò che si vede subito", () => {
	it("un posto mandato in un giorno va dopo gli altri, e cambia giorno solo lui", () => {
		const after = applySightChange(SIGHTS, { kind: "move", today: day("04"), ...sendSight(TOKYO_SIGHTS, "torre", day("04")) });
		expect(ids(sightsOn(sightsAt(after, TOKYO), day("04")))).toEqual(["ghibli", "ueno", "torre"]);
		expect(ids(sightsAt(after, KYOTO))).toEqual(["gion"]);
		expect(after.find(({ id }) => id === "shibuya")?.day).toBe(day("03"));
		expect(after.length).toBe(SIGHTS.length);
	});
	it.each([
		["oggi resta visto", "05", true],
		["a domani non lo è più", "06", false],
		["né fra quelli da decidere", null, false],
	])("mandato %s", (_, d, seen) => {
		const sights = [sight("ghibli", "Tokyo", "04", { seen: true }), sight("ueno", "Tokyo", "04", { seen: true })];
		const after = applySightChange(sights, { kind: "move", today: day("05"), ...sendSight(sights, "ghibli", d && day(d)) });
		expect(after.map((s) => [s.id, s.seen])).toEqual([
			["ueno", true],
			["ghibli", seen],
		]);
	});
	it("uno aggiunto non raddoppia quando arriva quello vero", () => {
		const added = sight("ginza", "Tokyo", null);
		const once = applySightChange(SIGHTS, { kind: "add", sight: added });
		expect(ids(once).at(-1)).toBe("ginza");
		expect(applySightChange(once, { kind: "add", sight: added })).toBe(once);
	});
	it("il punto è di uno solo", () => {
		const placed = applySightChange(SIGHTS, { kind: "place", id: "ueno", latitude: 35.71183, longitude: 139.77611 });
		expect(placed.filter(({ latitude }) => latitude !== null).map(({ id, longitude }) => [id, longitude])).toEqual([["ueno", 139.77611]]);
	});
	it("la spunta è di uno solo", () => {
		expect(ids(applySightChange(SIGHTS, { kind: "seen", id: "ueno", seen: true }).filter(({ seen }) => seen))).toEqual(["ueno"]);
	});
});
