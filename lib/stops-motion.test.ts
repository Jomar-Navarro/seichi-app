import { describe, expect, it } from "vitest";
import { cityChange, citySeen, headings, markStops, rememberCity, routePoints, stopsChange } from "./stops-motion";
import type { TripFlight } from "./trip-flights";
import type { TripStop } from "./trip-stops";

const stop = (id: string, start_date: string, end_date: string, rest: Partial<TripStop> = {}): TripStop => ({
	id,
	place: id,
	start_date,
	end_date,
	lodging: null,
	arrival_mode: null,
	arrival: null,
	notes: null,
	latitude: null,
	longitude: null,
	country: null,
	...rest,
});

const tokyo = stop("tokyo", "2026-11-03", "2026-11-08");
const kyoto = stop("kyoto", "2026-11-08", "2026-11-12", { arrival_mode: "treno" });
const osaka = stop("osaka", "2026-11-12", "2026-11-16");
const change = (before: TripStop[], after: TripStop[]) => stopsChange(markStops(before), markStops(after));

const flight = (id: string, from: string, to: string, departs_at: string, arrives_at: string): TripFlight => ({
	id,
	from: { place: from, latitude: null, longitude: null, country: null },
	to: { place: to, latitude: null, longitude: null, country: null },
	departs_at,
	arrives_at,
	flight_number: id,
	notes: null,
});
const AY1762 = flight("AY1762", "roma", "helsinki", "2026-11-02T10:35", "2026-11-02T14:55");
const AY73 = flight("AY73", "helsinki", "tokyo", "2026-11-02T17:30", "2026-11-03T13:40");
/** Il cambio di città a mezzogiorno, in un viaggio senza voli. */
const cityOn = (stops: TripStop[], day: string) => cityChange(stops, [], `${day}T12:00`);

describe("stopsChange", () => {
	it("niente di cambiato, niente da muovere: anche se cambia ciò che non si muove", () => {
		expect(change([tokyo, kyoto], [tokyo, { ...kyoto, lodging: "Machiya", notes: "Le chiavi" }])).toBeNull();
		expect(change([], [])).toBeNull();
	});

	it("una tappa in mezzo: le seguenti cambiano numero, e la loro strada resta quella", () => {
		const nagoya = stop("nagoya", "2026-11-08", "2026-11-08");
		const c = change([tokyo, kyoto, osaka], [tokyo, nagoya, kyoto, osaka]);
		expect([...c!.added]).toEqual(["nagoya"]);
		expect([...c!.renumbered]).toEqual([
			["kyoto", { from: 2, to: 3 }],
			["osaka", { from: 3, to: 4 }],
		]);
		expect(c!.rerouted.size).toBe(0);
	});

	it("una tappa in testa: quella che era la prima riceve la sua strada", () => {
		const c = change([kyoto, osaka], [tokyo, kyoto, osaka]);
		expect([...c!.added]).toEqual(["tokyo"]);
		expect([...c!.rerouted]).toEqual(["kyoto"]);
	});

	it("la prima tappa di tutte", () => {
		expect([...change([], [tokyo])!.added]).toEqual(["tokyo"]);
	});

	it("due tappe si scambiano: numeri, date e strade, ma non la strada della prima", () => {
		const c = change(
			[tokyo, kyoto, osaka],
			[tokyo, { ...osaka, start_date: "2026-11-08", end_date: "2026-11-12" }, { ...kyoto, start_date: "2026-11-12", end_date: "2026-11-16" }],
		);
		expect(c!.renumbered.size).toBe(2);
		expect([...c!.redated].sort()).toEqual(["kyoto", "osaka"]);
		expect([...c!.rerouted].sort()).toEqual(["kyoto", "osaka"]);
		// Chi diventa la prima non ha più una strada da disegnare.
		expect(change([tokyo, kyoto], [{ ...kyoto, start_date: "2026-11-01" }, tokyo])!.rerouted).toEqual(new Set(["tokyo"]));
	});

	it("il mezzo cambiato ridisegna solo la sua strada", () => {
		const c = change([tokyo, kyoto, osaka], [tokyo, { ...kyoto, arrival_mode: "aereo" }, osaka]);
		expect([...c!.rerouted]).toEqual(["kyoto"]);
		expect(c!.renumbered.size + c!.redated.size + c!.added.size).toBe(0);
	});

	it("una tappa tolta non muove niente", () => {
		expect(change([tokyo, kyoto, osaka], [tokyo, osaka])).toBeNull();
	});
});

describe("stopsChange, coi voli (#340)", () => {
	const seen = (before: TripFlight[], after: TripFlight[]) => stopsChange(markStops([tokyo, kyoto], before), markStops([tokyo, kyoto], after));

	it("un volo nuovo compare e non sposta i numeri", () => {
		const c = seen([], [AY73])!;
		expect([...c.added]).toEqual(["AY73"]);
		expect(c.renumbered.size).toBe(0);
		// Chi era la prima riga riceve la sua strada.
		expect([...c.rerouted]).toEqual(["tokyo"]);
	});

	it("in mezzo a due righe cambia la strada della seconda, non quella delle altre", () => {
		const c = seen([AY73], [AY1762, AY73])!;
		expect([...c.added]).toEqual(["AY1762"]);
		expect([...c.rerouted]).toEqual(["AY73"]);
	});

	it("un'ora o un numero diverso cambiano la riga; uno scalo più corto anche la strada dopo", () => {
		expect([...seen([AY73], [{ ...AY73, flight_number: "AY74" }])!.redated]).toEqual(["AY73"]);
		const c = seen([AY1762, AY73], [{ ...AY1762, arrives_at: "2026-11-02T15:55" }, AY73])!;
		expect([...c.redated]).toEqual(["AY1762"]);
		expect([...c.rerouted]).toEqual(["AY73"]);
	});

	it("le note non si vedono nella riga: niente da muovere", () => {
		expect(seen([AY73], [{ ...AY73, notes: "Finestrino" }])).toBeNull();
	});
});

describe("cityChange", () => {
	it("se in mezzo c'è un volo, la strada la racconta la sua riga", () => {
		const back = flight("NH30", "tokyo", "kyoto", "2026-11-08T08:00", "2026-11-08T09:10");
		expect(cityChange([tokyo, kyoto], [back], "2026-11-08T12:00")).toBeNull();
		expect(cityChange([tokyo, kyoto], [AY73], "2026-11-08T12:00")).toEqual({ from: "tokyo", to: "kyoto", mode: "treno" });
	});

	it("finché si è in volo non si è arrivati", () => {
		const late = flight("NH31", "tokyo", "osaka", "2026-11-08T20:00", "2026-11-08T21:10");
		expect(cityChange([tokyo, kyoto], [late], "2026-11-08T20:30")).toBeNull();
	});

	const stops = [tokyo, kyoto, osaka];

	it("il giorno in cui si arriva, dalla tappa di prima, col suo mezzo", () => {
		expect(cityOn(stops, "2026-11-08")).toEqual({ from: "tokyo", to: "kyoto", mode: "treno" });
		expect(cityOn(stops, "2026-11-12")).toEqual({ from: "kyoto", to: "osaka", mode: null });
	});

	it("mai il giorno dopo, mai sulla prima tappa, mai fuori dalle tappe", () => {
		for (const day of ["2026-11-09", "2026-11-03", "2026-11-05", "2026-11-01", "2026-11-20"]) expect(cityOn(stops, day)).toBeNull();
		expect(cityOn([], "2026-11-08")).toBeNull();
	});

	it("una gita è un arrivo; la sera si torna dove si dormiva, e non lo è", () => {
		const nara = stop("nara", "2026-11-10", "2026-11-10");
		expect(cityOn([tokyo, kyoto, nara, osaka], "2026-11-10")).toMatchObject({ from: "kyoto", to: "nara" });
		expect(cityOn([tokyo, kyoto, nara, osaka], "2026-11-11")).toBeNull();
	});
});

describe("cityChange, da dove si parte", () => {
	it("dopo una gita, dalla città in cui si dormiva e non dalla gita", () => {
		const nara = stop("nara", "2026-11-10", "2026-11-10");
		expect(cityOn([tokyo, kyoto, nara, osaka], "2026-11-12")).toMatchObject({ from: "kyoto", to: "osaka" });
	});

	it("il giorno dopo una gita, dalla gita: ieri si era lì", () => {
		const nara = stop("nara", "2026-11-11", "2026-11-11");
		expect(cityOn([tokyo, kyoto, nara, osaka], "2026-11-12")).toMatchObject({ from: "nara", to: "osaka" });
	});

	it("con dei giorni scoperti in mezzo, dall'ultima tappa", () => {
		expect(cityOn([tokyo, stop("sapporo", "2026-11-11", "2026-11-14")], "2026-11-11")).toMatchObject({ from: "tokyo", to: "sapporo" });
	});
});

describe("il ricordo dei cambi già visti", () => {
	it("vale per la tappa e per il giorno", () => {
		const raw = rememberCity(rememberCity(null, "2026-11-08", "kyoto"), "2026-11-08", "nara");
		expect(citySeen(raw, "2026-11-08", "kyoto")).toBe(true);
		expect(citySeen(raw, "2026-11-08", "nara")).toBe(true);
		expect(citySeen(raw, "2026-11-08", "osaka")).toBe(false);
		expect(citySeen(raw, "2026-11-09", "kyoto")).toBe(false);
	});

	it("il giorno dopo ricomincia, e non cresce", () => {
		const raw = rememberCity(rememberCity(null, "2026-11-08", "kyoto"), "2026-11-12", "osaka");
		expect(JSON.parse(raw)).toEqual({ day: "2026-11-12", stops: ["osaka"] });
	});

	it("un contenuto rovinato vale come niente visto", () => {
		for (const raw of ["", "{", "null", "[]", "7", '{"day":"2026-11-08"}', '{"day":"2026-11-08","stops":3}']) {
			expect(citySeen(raw, "2026-11-08", "kyoto")).toBe(false);
			expect(citySeen(rememberCity(raw, "2026-11-08", "kyoto"), "2026-11-08", "kyoto")).toBe(true);
		}
	});
});

describe("la rotta", () => {
	it("dritta, comincia e finisce sui numeri", () => {
		const points = routePoints({ x: 34, y: 10 }, { x: 34, y: 90 }, 0, 8);
		expect(points).toHaveLength(9);
		expect(points[0]).toEqual({ x: 34, y: 10 });
		expect(points[8].y).toBeCloseTo(90);
		expect(points.every((p) => Math.abs(p.x - 34) < 1e-9)).toBe(true);
	});

	it("incurvata, si allontana al massimo a metà e torna", () => {
		const points = routePoints({ x: 34, y: 10 }, { x: 34, y: 90 }, 10, 8);
		expect(points[4].x).toBeCloseTo(44);
		expect(points[8].x).toBeCloseTo(34);
	});

	it("il verso: in giù sono 90 gradi, in curva si gira senza salti", () => {
		expect(headings(routePoints({ x: 0, y: 0 }, { x: 0, y: 50 }, 0, 4)).every((d) => Math.abs(d - 90) < 1e-9)).toBe(true);
		const round = headings(Array.from({ length: 25 }, (_, i) => ({ x: Math.cos((i / 24) * 2 * Math.PI), y: Math.sin((i / 24) * 2 * Math.PI) })));
		for (let i = 1; i < round.length; i++) expect(Math.abs(round[i] - round[i - 1])).toBeLessThan(30);
		expect(round[23] - round[1]).toBeGreaterThan(300);
	});
});
