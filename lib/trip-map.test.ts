import { describe, expect, it } from "vitest";
import {
	bezier,
	cameraWith,
	curveAt,
	DOT_STEP,
	fitRoute,
	flight,
	headingAt,
	legPath,
	lngLat,
	mercator,
	nameHolder,
	nearestWorld,
	placeLabels,
	stopCamera,
	toScreen,
	tripRoute,
	visibleCenter,
	worldPx,
	type Camera,
	type Leg,
	type Size,
} from "./trip-map";
import type { StopMode } from "./trip-stops";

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
