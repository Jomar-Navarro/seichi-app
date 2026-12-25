import { describe, expect, it } from "vitest";
import {
	bezier,
	cameraWith,
	curveAt,
	DOT_STEP,
	fitRoute,
	flight,
	flownWith,
	headingAt,
	legPath,
	lngLat,
	mercator,
	nameHolder,
	nearestWorld,
	placeLabels,
	seenPart,
	stopCamera,
	stopsOnly,
	toScreen,
	tripRoute,
	visibleCenter,
	worldPx,
	type Camera,
	type Leg,
	type Route,
	type Size,
} from "./trip-map";
import type { TripFlight } from "./trip-flights";
import type { StopMode, TripStop } from "./trip-stops";

/* Il viaggio della scheda, coi punti che dà la ricerca. */
const stop = (place: string, latitude: number | null, longitude: number | null, arrival_mode: StopMode | null = null, id = place) => ({ id, place, latitude, longitude, arrival_mode });
const TOKYO = stop("Tokyo", 35.6895, 139.69171);
const KYOTO = stop("Kyoto", 35.02107, 135.75385, "treno");
const OSAKA = stop("Osaka", 34.69379, 135.50107, "treno");
const TRIP = [TOKYO, KYOTO, OSAKA];
const CARD: Size = { width: 374, height: 236 };
const PHONE: Size = { width: 414, height: 896 };
const INSET = { top: 48, right: 44, bottom: 52, left: 44 };
const NONE = { top: 0, right: 0, bottom: 0, left: 0 };

const inside = (camera: Camera, size: Size, inset = NONE) =>
	tripRoute(TRIP).stops.every(({ at }) => {
		const p = toScreen(at, camera, size);
		return p.x >= inset.left - 0.01 && p.x <= size.width - inset.right + 0.01 && p.y >= inset.top - 0.01 && p.y <= size.height - inset.bottom + 0.01;
	});

describe("i punti", () => {
	it("andata e ritorno dalla proiezione", () => {
		for (const [latitude, longitude] of [[35.02107, 135.75385], [-41.28664, 174.77557], [0, 0], [64.13548, -21.89541]]) {
			const [lng, lat] = lngLat(mercator(latitude, longitude));
			expect(lat).toBeCloseTo(latitude, 6);
			expect(lng).toBeCloseTo(longitude, 6);
		}
	});

	it("il numero è quello dell'elenco: una tappa senza punto lascia un buco", () => {
		const { stops, legs } = tripRoute([TOKYO, stop("Casa di campagna", null, null, "autobus"), OSAKA]);
		expect(stops.map((s) => [s.place, s.n])).toEqual([["Tokyo", 1], ["Osaka", 3]]);
		// Il treno di Osaka parte dalla casa di campagna: da Tokyo non si sa.
		expect(legs.map((leg) => [leg.from, leg.to, leg.mode])).toEqual([[0, 1, null]]);
	});

	it("da Tokyo a Los Angeles si attraversa il Pacifico", () => {
		const { stops } = tripRoute([TOKYO, stop("Los Angeles", 34.05223, -118.24368, "aereo"), stop("New York", 40.71427, -74.00597, "aereo")]);
		const [tokyo, la, ny] = stops.map((s) => s.at.x);
		expect(la).toBeGreaterThan(tokyo);
		expect(la - tokyo).toBeLessThan(0.5);
		expect(ny).toBeGreaterThan(la);
	});

	it("chi torna nello stesso posto sta affiancato, con un nome solo", () => {
		const { stops, legs } = tripRoute([TOKYO, KYOTO, { ...TOKYO, id: "ritorno" }]);
		expect(stops.map((s) => [s.fan, s.together, s.named])).toEqual([[-13, 2, false], [0, 1, true], [13, 2, true]]);
		expect(legs).toHaveLength(2);
	});

	it("il nome di un posto dove si torna è accanto all'ultimo numero, da qualunque tappa lo si cerchi", () => {
		const { stops } = tripRoute([TOKYO, KYOTO, { ...TOKYO, id: "ancora" }]);
		expect(stops.map((_, i) => nameHolder(stops, i))).toEqual([2, 1, 2]);
	});

	it("un giro del mondo finisce un mondo più in là: la strada non torna indietro, e la città di partenza c'è due volte", () => {
		const london = stop("Londra", 51.50853, -0.12574);
		const { stops, legs } = tripRoute([london, TOKYO, stop("Los Angeles", 34.05223, -118.24368, "aereo"), { ...london, id: "ritorno" }]);
		expect(stops[3].at.x - stops[0].at.x).toBeCloseTo(1, 9);
		expect(legs.every((leg) => leg.end.x > leg.start.x)).toBe(true);
		// Sono a un mondo di distanza: ognuna col suo nome, e nessuna si fa da parte.
		expect(stops.map((s) => [s.fan, s.together, s.named])).toEqual(Array(4).fill([0, 1, true]));
	});

	it("due tappe di fila nello stesso posto non hanno una strada", () => {
		expect(tripRoute([KYOTO, { ...KYOTO, id: "di nuovo" }]).legs).toEqual([]);
	});

	it("nessun punto, nessuna mappa", () => {
		expect(tripRoute([stop("In volo", null, null)])).toEqual({ stops: [], legs: [] });
	});
});

/* I voli (#340): da casa in Giappone e ritorno, passando da Helsinki. */
type Coords = [latitude: number, longitude: number];
const ROMA: Coords = [41.89193, 12.51133];
const HELSINKI: Coords = [60.1695, 24.9355];
/** L'aeroporto, non la stazione: la tappa sta a 15 km. */
const HANEDA: Coords = [35.5494, 139.7798];
const KIX: Coords = [34.4347, 135.244];
const nov = (day: string, time: string) => `2026-11-${day}T${time}`;
const fly = (id: string, from: string, a: Coords | null, to: string, b: Coords | null, departs_at: string, arrives_at: string): TripFlight => {
	const end = (place: string, point: Coords | null) => ({ place, latitude: point?.[0] ?? null, longitude: point?.[1] ?? null, country: null });
	return { id, from: end(from, a), to: end(to, b), departs_at, arrives_at, flight_number: null, notes: null };
};
const dated = (at: ReturnType<typeof stop>, start: string, last: string): TripStop => ({
	...at,
	start_date: `2026-11-${start}`,
	end_date: `2026-11-${last}`,
	lodging: null,
	arrival: null,
	notes: null,
	country: null,
});
const JAPAN = [dated(TOKYO, "03", "08"), dated(KYOTO, "08", "13"), dated(OSAKA, "13", "16")];
const OUT = [
	fly("andata", "Roma", ROMA, "Helsinki", HELSINKI, nov("02", "10:35"), nov("02", "14:55")),
	fly("dopo lo scalo", "Helsinki", HELSINKI, "Tokyo", HANEDA, nov("02", "17:30"), nov("03", "13:40")),
];
const BACK = [
	fly("ritorno", "Osaka", KIX, "Helsinki", HELSINKI, nov("16", "10:50"), nov("16", "17:20")),
	fly("verso casa", "Helsinki", HELSINKI, "Roma", ROMA, nov("16", "19:10"), nov("16", "21:40")),
];
const FLOWN = tripRoute(JAPAN, [...OUT, ...BACK]);
const roads = ({ stops, legs }: Route) => legs.map(({ from, to, mode }) => `${stops[from].place} > ${stops[to].place}: ${mode}`);

describe("i voli sulla mappa", () => {
	it("prima le tappe, dov'erano; poi casa e lo scalo, una volta sola e senza numero", () => {
		const { stops } = FLOWN;
		expect(stops.slice(0, 3)).toEqual(tripRoute(TRIP).stops);
		expect(stops.slice(3).map(({ place, n, named }) => [place, n, named])).toEqual([["Roma", null, true], ["Helsinki", null, true]]);
	});

	it("la strada è quella che si fa, da casa a casa, e un aeroporto della città finisce sul numero", () => {
		expect(roads(FLOWN)).toEqual([
			"Roma > Helsinki: aereo",
			"Helsinki > Tokyo: aereo",
			"Tokyo > Kyoto: treno",
			"Kyoto > Osaka: treno",
			"Osaka > Helsinki: aereo",
			"Helsinki > Roma: aereo",
		]);
		expect(FLOWN.legs[1].end).toEqual(FLOWN.stops[0].at);
		expect(FLOWN.legs.map((leg) => leg.flight)).toEqual(["andata", "dopo lo scalo", undefined, undefined, "ritorno", "verso casa"]);
	});

	it("la strada già fatta, anche al contrario, si riconosce; con un altro mezzo è un'altra curva", () => {
		expect(FLOWN.legs.map((leg) => leg.twin)).toEqual([undefined, undefined, undefined, undefined, undefined, 0]);
		const thereAndBack = (mode: StopMode) => tripRoute([TOKYO, KYOTO, { ...TOKYO, id: "ritorno", arrival_mode: mode }]).legs[1].twin;
		expect(thereAndBack("treno")).toBe(0);
		expect(thereAndBack("aereo")).toBeUndefined();
	});

	it("scegliere un volo prende anche quelli uniti a lui da uno scalo, e l'aereo parte da lui", () => {
		const places = (id: string) => flownWith(FLOWN, id)!.stops.map((i) => FLOWN.stops[i].place);
		expect(flownWith(FLOWN, "andata")).toMatchObject({ legs: [0, 1], rides: [0, 1] });
		expect(flownWith(FLOWN, "dopo lo scalo")).toMatchObject({ legs: [0, 1], rides: [1] });
		expect(places("dopo lo scalo")).toEqual(["Tokyo", "Roma", "Helsinki"]);
		expect(places("verso casa")).toEqual(["Osaka", "Roma", "Helsinki"]);
		// Ventisette ore a Helsinki non sono uno scalo: due viaggi.
		const stay = tripRoute(JAPAN, [{ ...OUT[0], departs_at: nov("01", "10:05"), arrives_at: nov("01", "14:25") }, OUT[1]]);
		expect(flownWith(stay, "andata")).toMatchObject({ legs: [0], rides: [0] });
	});

	it("chi ci torna ha due numeri nello stesso posto, e di un volo che ci arriva si vedono tutti e due", () => {
		const again = tripRoute([...JAPAN, dated({ ...TOKYO, id: "ancora", arrival_mode: "treno" }, "16", "18")], OUT);
		expect(flownWith(again, "dopo lo scalo")!.stops.map((i) => again.stops[i].n)).toEqual([1, 4, null, null]);
	});

	it("fra due numeri nello stesso posto un volo parte da quello dove si è, e arriva su quello dove si va", () => {
		const sapporo: Coords = [43.0621, 141.3544];
		const { stops, legs } = tripRoute(
			[JAPAN[0], dated(stop("Sapporo", ...sapporo), "08", "11"), dated({ ...TOKYO, id: "ancora" }, "11", "14")],
			[fly("su", "Tokyo", HANEDA, "Sapporo", sapporo, nov("08", "09:00"), nov("08", "10:35")), fly("giù", "Sapporo", sapporo, "Tokyo", HANEDA, nov("11", "09:00"), nov("11", "10:40"))],
		);
		expect(legs.map(({ from, to }) => [stops[from].n, stops[to].n])).toEqual([[1, 2], [2, 3]]);
	});

	it("chi arriva da oltre il cambio di data non sposta la prima tappa: da un mondo più in là ci sta casa", () => {
		const { stops, legs } = tripRoute([JAPAN[0]], [fly("andata", "Honolulu", [21.32, -157.92], "Tokyo", HANEDA, nov("02", "13:00"), nov("03", "17:00"))]);
		expect(stops[0].at).toEqual(tripRoute([TOKYO]).stops[0].at);
		expect(stops[1].at.x).toBeGreaterThan(1);
		expect(legs[0].start.x - legs[0].end.x).toBeCloseTo(0.173, 3);
	});

	it("un capo senza punto si cerca per nome; se non si trova, la strada che lo salta non sa con che mezzo", () => {
		const bare = tripRoute(JAPAN, [OUT[0], { ...OUT[1], from: { ...OUT[1].from, latitude: null, longitude: null }, to: { ...OUT[1].to, latitude: null, longitude: null } }]);
		expect(roads(bare).slice(0, 2)).toEqual(["Roma > Helsinki: aereo", "Helsinki > Tokyo: aereo"]);

		const unknown = tripRoute(JAPAN, [OUT[0], fly("a mano", "Vantaa", null, "Tokyo", HANEDA, nov("02", "17:30"), nov("03", "13:40"))]);
		expect(roads(unknown).slice(0, 2)).toEqual(["Roma > Helsinki: aereo", "Helsinki > Tokyo: null"]);
		expect(flownWith(unknown, "a mano")).toBeNull();
		// Prima della prima tappa, un volo che non si sa dove sia non cambia niente.
		expect(tripRoute(JAPAN, [fly("a mano", "Casa", null, "Vantaa", null, nov("02", "10:35"), nov("02", "14:55"))])).toEqual(tripRoute(TRIP));
	});

	it("un volo interno che atterra lontano dalla tappa: il resto si fa come dice la tappa, mai in aereo", () => {
		const north = (mode: StopMode) =>
			tripRoute([JAPAN[0], dated(stop("Abashiri", 44.0206, 144.2734, mode), "08", "11")], [fly("interno", "Tokyo", HANEDA, "Sapporo", [43.0621, 141.3544], nov("08", "09:00"), nov("08", "10:35"))]);
		expect(roads(north("treno"))).toEqual(["Tokyo > Sapporo: aereo", "Sapporo > Abashiri: treno"]);
		expect(roads(north("aereo"))).toEqual(["Tokyo > Sapporo: aereo", "Sapporo > Abashiri: null"]);
	});

	it("un volo fra due posti della stessa città non ha una strada", () => {
		const hop = tripRoute(JAPAN, [fly("breve", "Kyoto", [35.02107, 135.75385], "Osaka", KIX, nov("13", "09:00"), nov("13", "09:40"))]);
		expect(roads(hop)).toEqual(["Tokyo > Kyoto: treno", "Kyoto > Osaka: treno"]);
		expect(flownWith(hop, "breve")).toBeNull();
	});

	it("un giro del mondo torna a casa un mondo più in là, e casa c'è due volte", () => {
		const la: Coords = [34.05223, -118.24368];
		const { stops, legs } = tripRoute(
			[JAPAN[0], dated(stop("Los Angeles", ...la, "aereo"), "08", "12")],
			[
				fly("1", "Roma", ROMA, "Tokyo", HANEDA, nov("02", "11:00"), nov("03", "08:00")),
				fly("2", "Tokyo", HANEDA, "Los Angeles", la, nov("08", "17:00"), nov("08", "10:00")),
				fly("3", "Los Angeles", la, "Roma", ROMA, nov("12", "15:00"), nov("13", "11:00")),
			],
		);
		expect(stops.map((s) => [s.place, s.n])).toEqual([["Tokyo", 1], ["Los Angeles", 2], ["Roma", null], ["Roma", null]]);
		expect(stops[0].at).toEqual(tripRoute([TOKYO]).stops[0].at);
		expect(stops[3].at.x - stops[2].at.x).toBeCloseTo(1, 9);
		expect(legs.every((leg) => leg.end.x > leg.start.x)).toBe(true);
		expect(legs.map((leg) => leg.twin)).toEqual([undefined, undefined, undefined]);
	});

	it("si inquadrano solo le tappe: coi voli è la stessa mappa di prima, anche con una tappa sola", () => {
		const alone = tripRoute([JAPAN[0]], OUT);
		for (const [flown, bare] of [[FLOWN, tripRoute(TRIP)], [alone, tripRoute([TOKYO])]]) {
			expect(fitRoute(stopsOnly(flown), PHONE, INSET)).toEqual(fitRoute(bare, PHONE, INSET));
			for (const i of bare.stops.keys()) expect(stopCamera(flown, i, PHONE, INSET)).toEqual(stopCamera(bare, i, PHONE, INSET));
			// Con casa dentro si vedrebbe mezzo mondo.
			expect(fitRoute(flown, PHONE, INSET).zoom).toBeLessThan(fitRoute(bare, PHONE, INSET).zoom - 1);
		}
		// Con un volo in mezzo, e uno scalo lontano, la tappa accanto è ancora quella accanto.
		const far = [fly("a", "Tokyo", HANEDA, "Seoul", [37.566, 126.9784], nov("08", "08:00"), nov("08", "10:30")), fly("b", "Seoul", [37.566, 126.9784], "Osaka", KIX, nov("08", "12:00"), nov("08", "14:00"))];
		expect(stopCamera(tripRoute(JAPAN, far), 0, PHONE, INSET)).toEqual(stopCamera(tripRoute(TRIP), 0, PHONE, INSET));
		// Di soli voli non resta niente da inquadrare, tranne loro.
		const only = tripRoute([], OUT);
		expect(stopsOnly(only)).toEqual(only);
	});

	it("una strada che esce dallo schermo si percorre finché si vede", () => {
		const camera = fitRoute(stopsOnly(FLOWN), PHONE, INSET);
		const parts = FLOWN.legs.map((leg) => seenPart(leg, camera, PHONE));
		expect([parts[0], parts[5]]).toEqual([null, null]);
		expect([parts[2], parts[3]]).toEqual([[0, 1], [0, 1]]);
		const [[enters, arrives], [leaves, exits]] = [parts[1]!, parts[4]!];
		expect([arrives, leaves]).toEqual([1, 0]);
		// Appena fuori dal bordo, dove del mezzo non si vede più niente.
		for (const [leg, t] of [[FLOWN.legs[1], enters], [FLOWN.legs[4], exits]] as const) {
			const { x, y } = toScreen(curveAt(leg, t), camera, PHONE);
			expect(Math.min(x, PHONE.width - x, y, PHONE.height - y)).toBeCloseTo(-20, 3);
		}
	});
});

describe("le curve", () => {
	const leg = (mode: StopMode | null, backwards = false) => tripRoute(backwards ? [KYOTO, { ...TOKYO, arrival_mode: mode }] : [TOKYO, { ...KYOTO, arrival_mode: mode }]).legs[0];
	const rise = (l: Leg) => {
		const middle = curveAt(l, 0.5);
		const chord = { x: (l.start.x + l.end.x) / 2, y: (l.start.y + l.end.y) / 2 };
		return Math.hypot(middle.x - chord.x, middle.y - chord.y) / Math.hypot(l.end.x - l.start.x, l.end.y - l.start.y);
	};

	it("salgono sempre, e quella dell'aereo di più", () => {
		for (const mode of ["treno", "aereo", null] as const) {
			for (const backwards of [false, true]) {
				const l = leg(mode, backwards);
				expect(curveAt(l, 0.5).y).toBeLessThan((l.start.y + l.end.y) / 2);
			}
		}
		// A metà una curva sta a metà strada dal suo vertice: 0,16 e 0,42 dimezzati.
		expect(rise(leg("treno"))).toBeCloseTo(0.08, 6);
		expect(rise(leg("aereo"))).toBeCloseTo(0.21, 6);
	});

	it("il verso è quello della marcia, anche tornando indietro", () => {
		const l = leg("treno");
		// Kyoto è a ovest di Tokyo: si va verso sinistra.
		expect(Math.cos((headingAt(l, 0.5) * Math.PI) / 180)).toBeLessThan(0);
		expect(Math.cos((headingAt(l, 0.5, true) * Math.PI) / 180)).toBeGreaterThan(0);
	});
});

describe("l'inquadratura", () => {
	const route = tripRoute(TRIP);

	it("il viaggio intero sta fra i margini, e ne tocca due", () => {
		const camera = fitRoute(route, CARD, INSET);
		expect(inside(camera, CARD, INSET)).toBe(true);
		const xs = route.stops.map((s) => toScreen(s.at, camera, CARD).x);
		expect(Math.min(...xs)).toBeCloseTo(INSET.left, 4);
		expect(Math.max(...xs)).toBeCloseTo(CARD.width - INSET.right, 4);
	});

	it("un pannello in basso sposta il viaggio più in alto", () => {
		const y = (bottom: number) => {
			const camera = fitRoute(route, PHONE, { ...INSET, bottom });
			return toScreen(route.stops[0].at, camera, PHONE).y;
		};
		expect(y(300)).toBeLessThan(y(52));
	});

	it("una tappa sola non finisce in una strada", () => {
		const one = tripRoute([KYOTO]);
		const camera = fitRoute(one, CARD, INSET);
		expect(camera.zoom).toBe(9);
		expect(toScreen(one.stops[0].at, camera, CARD)).toEqual({ x: expect.closeTo(visibleCenter(CARD, INSET).x, 4), y: expect.closeTo(visibleCenter(CARD, INSET).y, 4) });
	});

	it("il mondo riempie l'altezza anche per un viaggio che lo gira tutto", () => {
		const world = tripRoute([stop("Reykjavik", 64.1, -21.9), stop("Ushuaia", -54.8, -68.3, "aereo"), stop("Wellington", -41.3, 174.8, "aereo")]);
		const camera = fitRoute(world, PHONE, INSET);
		expect(worldPx(camera.zoom)).toBeGreaterThanOrEqual(PHONE.height - 0.01);
		const half = PHONE.height / 2 / worldPx(camera.zoom);
		expect(camera.y).toBeGreaterThanOrEqual(half - 1e-9);
		expect(camera.y).toBeLessThanOrEqual(1 - half + 1e-9);
	});

	it("una tappa scelta sta al centro di ciò che si vede, più vicina di prima", () => {
		const inset = { top: 80, right: 24, bottom: 300, left: 24 };
		const whole = fitRoute(route, PHONE, inset);
		for (const [i, s] of route.stops.entries()) {
			const camera = stopCamera(route, i, PHONE, inset);
			const p = toScreen(s.at, camera, PHONE);
			expect(p.x).toBeCloseTo(207, 3);
			expect(p.y).toBeCloseTo((80 + 596) / 2, 3);
			expect(camera.zoom).toBeGreaterThanOrEqual(whole.zoom + Math.log2(1.9) - 1e-9);
			expect(camera.zoom).toBeLessThanOrEqual(11);
		}
		// Kyoto ha Osaka a due passi, Tokyo no: ci si avvicina di più.
		expect(stopCamera(route, 1, PHONE, inset).zoom).toBeGreaterThan(stopCamera(route, 0, PHONE, inset).zoom);
	});

	it("un giro di mondo più in là è lo stesso posto", () => {
		const pacific = tripRoute([TOKYO, stop("Los Angeles", 34.05, -118.24, "aereo")]);
		const middle = (pacific.stops[0].at.x + pacific.stops[1].at.x) / 2;
		expect(nearestWorld({ x: middle - 1, y: 0.4, zoom: 2 }, pacific).x).toBeCloseTo(middle, 9);
		expect(nearestWorld({ x: middle + 0.2, y: 0.4, zoom: 2 }, pacific).x).toBeCloseTo(middle + 0.2, 9);
	});
});

describe("il volo della camera", () => {
	const route = tripRoute(TRIP);
	const from = fitRoute(route, PHONE, INSET);
	const to = stopCamera(route, 1, PHONE, INSET);
	const steps = Array.from({ length: 101 }, (_, i) => i / 100);

	it("parte e arriva esattamente dove deve", () => {
		for (const ride of [undefined, { leg: route.legs[0], backwards: false }, { leg: route.legs[0], backwards: true }]) {
			const a = stopCamera(route, ride?.backwards ? 1 : 0, PHONE, INSET);
			const b = stopCamera(route, ride?.backwards ? 0 : 1, PHONE, INSET);
			const { camera } = flight(a, b, PHONE, ride);
			for (const [t, end] of [[0, a], [1, b]] as const) {
				expect(camera(t).x).toBeCloseTo(end.x, 9);
				expect(camera(t).y).toBeCloseTo(end.y, 9);
				expect(camera(t).zoom).toBeCloseTo(end.zoom, 9);
			}
		}
	});

	it("aprendo la mappa i punti vanno dritti, senza saltare", () => {
		const { camera } = flight(from, to, PHONE);
		for (const { at } of route.stops) {
			const [a, b] = [toScreen(at, camera(0), PHONE), toScreen(at, camera(1), PHONE)];
			const length = Math.hypot(b.x - a.x, b.y - a.y);
			for (const t of steps) {
				const p = toScreen(at, camera(t), PHONE);
				// Quanto si scosta dalla retta fra partenza e arrivo.
				const off = Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / Math.max(length, 1);
				expect(off).toBeLessThan(1.5);
			}
		}
	});

	it("il mezzo resta fermo sullo schermo, e la mappa gli scorre sotto", () => {
		const [a, b] = [stopCamera(route, 0, PHONE, INSET), stopCamera(route, 1, PHONE, INSET)];
		const { camera, along } = flight(a, b, PHONE, { leg: route.legs[0], backwards: false });
		const center = visibleCenter(PHONE, INSET);
		for (const t of steps) {
			const p = toScreen(curveAt(route.legs[0], along(t)), camera(t), PHONE);
			expect(p.x).toBeCloseTo(center.x, 3);
			expect(p.y).toBeCloseTo(center.y, 3);
		}
	});

	it("a metà strada si vede da più lontano, in aereo di più", () => {
		const drop = (mode: StopMode) => {
			const near = tripRoute([KYOTO, { ...OSAKA, arrival_mode: mode }]);
			const [a, b] = [stopCamera(near, 0, PHONE, INSET), stopCamera(near, 1, PHONE, INSET)];
			return (a.zoom + b.zoom) / 2 - flight(a, b, PHONE, { leg: near.legs[0], backwards: false }).camera(0.5).zoom;
		};
		expect(drop("treno")).toBeCloseTo(Math.log2(1.9 / 1.74), 6);
		expect(drop("aereo")).toBeCloseTo(Math.log2(1.9 / 1.28), 6);
	});

	it("un oceano non sfreccia: fra due fotogrammi la mappa si sposta di poco", () => {
		const far = tripRoute([stop("Roma", 41.89193, 12.51133), { ...TOKYO, arrival_mode: "aereo" as const }]);
		const [a, b] = [{ ...stopCamera(far, 0, PHONE, INSET), zoom: 9 }, { ...stopCamera(far, 1, PHONE, INSET), zoom: 9 }];
		const { camera } = flight(a, b, PHONE, { leg: far.legs[0], backwards: false });
		const frames = 120; // due secondi
		let most = 0;
		for (let i = 1; i <= frames; i++) {
			const [p, q] = [camera((i - 1) / frames), camera(i / frames)];
			most = Math.max(most, Math.hypot(q.x - p.x, q.y - p.y) * worldPx(q.zoom));
		}
		expect(most).toBeLessThan(PHONE.width / 4);
	});

	it("la strada fatta cresce sempre, da 0 a 1", () => {
		const { along } = flight(from, to, PHONE);
		expect(along(0)).toBe(0);
		expect(along(1)).toBe(1);
		for (const [i, t] of steps.entries()) if (i > 0) expect(along(t)).toBeGreaterThan(along(steps[i - 1]));
	});
});

describe("la curva del tempo", () => {
	it("è quella del CSS: agli estremi, al centro di una simmetrica, e su un valore noto", () => {
		const draw = bezier("cubic-bezier(0.65, 0, 0.35, 1)");
		expect([draw(0), draw(1), draw(-1), draw(2)]).toEqual([0, 1, 0, 1]);
		expect(draw(0.5)).toBeCloseTo(0.5, 5);
		// `ease` a un quarto: il valore che dà il browser.
		expect(bezier("cubic-bezier(0.25, 0.1, 0.25, 1)")(0.25)).toBeCloseTo(0.40851, 4);
	});
});

describe("la strada di punti", () => {
	const route = tripRoute([TOKYO, KYOTO]);
	const [leg] = route.legs;
	const camera = fitRoute(route, CARD, INSET);
	const numbers = (path: string) => path.match(/-?\d+(\.\d+)?/g)!.map(Number);

	it("si ferma prima dei due numeri, più lontano dove un numero è grande", () => {
		const [a, b] = route.stops.map((s) => toScreen(s.at, camera, CARD));
		const ends = (gaps: { from: number; to: number }) => {
			const n = numbers(legPath(leg, camera, CARD, gaps));
			return [Math.hypot(n[0] - a.x, n[1] - a.y), Math.hypot(n.at(-2)! - b.x, n.at(-1)! - b.y)];
		};
		const [near, far] = ends({ from: 0, to: 0 });
		expect(near).toBeCloseTo(18, 0);
		expect(far).toBeCloseTo(18, 0);
		expect(ends({ from: 8, to: 0 })[0]).toBeCloseTo(26, 0);
	});

	it("due numeri che quasi si toccano non hanno strada fra loro", () => {
		const close = tripRoute([KYOTO, OSAKA]);
		expect(legPath(close.legs[0], { ...cameraWith(close.stops[0].at, { x: 100, y: 100 }, 5, CARD) }, CARD, { from: 0, to: 0 })).toBe("");
	});

	it("si disegna un pezzo alla volta, dalla partenza", () => {
		const length = (drawn: number) => {
			const path = legPath(leg, camera, CARD, { from: 0, to: 0 }, drawn);
			if (path === "") return 0;
			const n = numbers(path);
			return Math.hypot(n.at(-2)! - n[0], n.at(-1)! - n[1]);
		};
		expect(length(0)).toBe(0);
		expect(length(0.5)).toBeGreaterThan(40);
		expect(length(0.5)).toBeLessThan(length(1));
	});

	it("la strada finisce sotto il mezzo che la disegna, anche in una tratta lunga vista da vicino", () => {
		const [, long] = FLOWN.legs;
		const near = fitRoute(stopsOnly(FLOWN), PHONE, INSET);
		const [enters] = seenPart(long, near, PHONE)!;
		const on = enters + (1 - enters) / 2;
		const [x, y] = numbers(legPath(long, near, PHONE, { from: 0, to: 0 }, on)).slice(-2);
		const rider = toScreen(curveAt(long, on), near, PHONE);
		expect(Math.hypot(rider.x - x, rider.y - y)).toBeLessThan(0.5);
	});

	it("da vicino si disegna solo ciò che si vede", () => {
		const middle = curveAt(leg, 0.5);
		const path = legPath(leg, { ...middle, zoom: 15 }, PHONE, { from: 0, to: 0 });
		const n = numbers(path);
		expect(path.match(/M/g)).toHaveLength(1);
		for (const value of n) expect(Math.abs(value)).toBeLessThan(1200);
	});

	it("trascinando la mappa i punti restano fermi sulla strada", () => {
		const middle = curveAt(leg, 0.5);
		const zoom = 14;
		const world = worldPx(zoom);
		// Dove cade il primo punto disegnato, in pixel dalla partenza del mondo.
		const first = (shift: number) => {
			const at = { x: middle.x + shift / world, y: middle.y, zoom };
			const [x, y] = numbers(legPath(leg, at, PHONE, { from: 0, to: 0 }));
			return { x: x + at.x * world, y: y + at.y * world };
		};
		const a = first(0);
		for (const shift of [3, 11, 37, 120]) {
			const b = first(shift);
			const apart = Math.hypot(b.x - a.x, b.y - a.y) / DOT_STEP;
			expect(Math.abs(apart - Math.round(apart))).toBeLessThan(0.02);
		}
	});

	it("fuori dallo schermo non si disegna niente", () => {
		expect(legPath(leg, { x: 0.1, y: 0.5, zoom: 8 }, CARD, { from: 0, to: 0 })).toBe("");
	});
});

describe("i nomi accanto ai numeri", () => {
	const pin = (x: number, y: number, label = 50) => ({ x, y, radius: 14, label });

	it("a destra, e sopra dove il bordo è vicino", () => {
		expect(placeLabels([pin(60, 140), pin(330, 80)], CARD, [0, 1])).toEqual(["right", "top"]);
	});

	it("due vicini non si scrivono uno sull'altro", () => {
		const sides = placeLabels([pin(100, 100), pin(110, 104)], CARD, [0, 1]);
		expect(sides[0]).not.toBeNull();
		expect(sides[1]).not.toBe(sides[0]);
	});

	it("dove non c'è posto il nome manca, e lo perde chi viene dopo", () => {
		// Un nome così largo sta solo sopra o sotto: il terzo e il quarto restano senza.
		const crowd = Array.from({ length: 4 }, () => pin(187, 118, 170));
		expect(placeLabels(crowd, CARD, [3, 0, 1, 2])).toEqual(["bottom", null, null, "top"]);
	});

	it("non copre ciò che la pagina scrive sopra la mappa", () => {
		expect(placeLabels([pin(60, 200)], CARD, [0], [{ left: 70, right: 374, top: 180, bottom: 236 }])).toEqual(["top"]);
	});

	it("un numero senza nome resta senza", () => {
		expect(placeLabels([pin(60, 140, 0)], CARD, [0])).toEqual([null]);
	});

	it("dove non c'è posto rinuncia prima al bordo, poi alla strada, e ognuno per conto suo", () => {
		const everywhere = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
		const rim = [{ ...everywhere, right: 40 }];
		const road = [{ ...everywhere, left: 70, right: 300, top: 130, bottom: 150 }];
		const near = pin(60, 140);
		expect(placeLabels([near], CARD, [0], [], [rim])).toEqual(["right"]);
		expect(placeLabels([near], CARD, [0], [], [rim, road])).toEqual(["top"]);
		// Sopra e sotto scrive la pagina: un nome sulla strada è meglio di nessun nome. L'altro ha ancora posto.
		const page = [{ left: 0, right: 100, top: 0, bottom: 125 }, { left: 0, right: 100, top: 155, bottom: 236 }];
		expect(placeLabels([near, pin(270, 140)], CARD, [0, 1], page, [rim, road])).toEqual(["right", "top"]);
	});
});
