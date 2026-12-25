import { describe, expect, it } from "vitest";
import type { Point } from "./stops-motion";
import type { TripFlight } from "./trip-flights";
import { cameraWith, curveAt, mercator, stopsOnly, tripRoute, visibleCenter, worldPx, type Inset, type Leg, type Route, type Size } from "./trip-map";
import {
	altitudeAt,
	blend,
	cameraOf,
	convoy,
	descent,
	eyeOf,
	facesOf,
	hop,
	isPaper,
	journey,
	lift,
	reliefOf,
	roadDots,
	see,
	shadowOf,
	stopEye,
	tiltAt,
	tour,
	wholeEye,
	type Eye,
	type Pose,
} from "./trip-map-depth";
import { STOP_MODES, type StopMode, type TripStop } from "./trip-stops";

const stop = (place: string, latitude: number, longitude: number, arrival_mode: StopMode | null = null) => ({ id: place, place, latitude, longitude, arrival_mode });
const TOKYO = stop("Tokyo", 35.6895, 139.69171);
const trip = (...stops: ReturnType<typeof stop>[]) => tripRoute(stops);

const TRIPS: Record<string, Route> = {
	giappone: trip(TOKYO, stop("Kyoto", 35.02107, 135.75385, "treno"), stop("Osaka", 34.69379, 135.50107, "treno")),
	sola: trip(TOKYO),
	italia: trip(stop("Milano", 45.4642, 9.19), stop("Palermo", 38.11569, 13.36149, "aereo")),
	pacifico: trip(TOKYO, stop("Los Angeles", 34.05223, -118.24368, "aereo")),
	eurasia: trip(stop("Roma", 41.9028, 12.4964), stop("Tokyo", 35.6895, 139.69171, "aereo")),
	confine: trip(stop("Basilea", 47.55839, 7.57327), stop("Saint-Louis", 47.59004, 7.56595, "autobus"), stop("Lörrach", 47.61497, 7.66457, "treno")),
	mondo: trip(
		stop("Roma", 41.9028, 12.4964),
		stop("Tokyo", 35.6895, 139.69171, "aereo"),
		stop("Los Angeles", 34.05223, -118.24368, "aereo"),
		stop("New York", 40.71427, -74.00597, "aereo"),
		stop("Roma ancora", 41.9028, 12.4964, "aereo"),
	),
};

/** Una tappa a Tokyo, o anche Kyoto e Osaka, coi voli da casa e ritorno (#340), passando da Helsinki. */
const withFlights = (...cities: [ReturnType<typeof stop>, from: string, to: string][]) => {
	const end = (place: string, latitude: number, longitude: number) => ({ place, latitude, longitude, country: null });
	const [roma, helsinki] = [end("Roma", 41.89193, 12.51133), end("Helsinki", 60.1695, 24.9355)];
	const [first, last] = [cities[0][0], cities.at(-1)![0]].map(({ place, latitude, longitude }) => end(place, latitude, longitude));
	const fly = (id: string, from: typeof roma, to: typeof roma, departs_at: string, arrives_at: string): TripFlight => ({ id, from, to, departs_at, arrives_at, flight_number: null, notes: null });
	const stops = cities.map(([city, from, to]): TripStop => ({ ...city, start_date: `2026-11-${from}`, end_date: `2026-11-${to}`, lodging: null, arrival: null, notes: null, country: null }));
	return tripRoute(stops, [
		fly("andata", roma, helsinki, "2026-11-02T10:35", "2026-11-02T14:55"),
		fly("dopo lo scalo", helsinki, first, "2026-11-02T17:30", "2026-11-03T13:40"),
		fly("ritorno", last, helsinki, "2026-11-16T10:50", "2026-11-16T17:20"),
		fly("verso casa", helsinki, roma, "2026-11-16T19:10", "2026-11-16T21:40"),
	]);
};
const FLOWN = withFlights([TOKYO, "03", "08"], [stop("Kyoto", 35.02107, 135.75385, "treno"), "08", "13"], [stop("Osaka", 34.69379, 135.50107, "treno"), "13", "16"]);

// `inset` è lo spazio per inquadrare, margini compresi; `panel` è la sola parte coperta dal pannello.
const SCREENS: { nome: string; size: Size; inset: Inset; panel: Inset }[] = [
	{ nome: "telefono col pannello", size: { width: 414, height: 896 }, inset: { top: 48, right: 44, bottom: 352, left: 44 }, panel: { top: 0, right: 0, bottom: 352, left: 0 } },
	{ nome: "steso col pannello di fianco", size: { width: 844, height: 390 }, inset: { top: 24, right: 44, bottom: 24, left: 420 }, panel: { top: 0, right: 0, bottom: 0, left: 420 } },
	{ nome: "riquadro", size: { width: 374, height: 236 }, inset: { top: 48, right: 44, bottom: 52, left: 44 }, panel: { top: 0, right: 0, bottom: 0, left: 0 } },
	{ nome: "tavoletta", size: { width: 1040, height: 776 }, inset: { top: 48, right: 44, bottom: 52, left: 44 }, panel: { top: 0, right: 0, bottom: 0, left: 0 } },
];
const PHONE = SCREENS[0];

const EVERY = Object.entries(TRIPS).flatMap(([name, route]) => SCREENS.map((screen) => ({ name: `${name}, ${screen.nome}`, route, ...screen })));

const wrap = (degrees: number) => ((((degrees % 360) + 540) % 360) - 180);
const points = (route: Route) => [...route.stops.map((s) => s.at), ...route.legs.flatMap((leg) => [0.25, 0.5, 0.75].map((t) => curveAt(leg, t)))];

/** Quanto è largo a schermo il globo intorno al punto `at`: il più lontano fra i punti che si vedono. */
function globeRadius(eye: Eye, size: Size, at: Point): number {
	let widest = 0;
	for (let x = 0; x < 1; x += 1 / 360) {
		for (let y = 0.02; y < 0.99; y += 1 / 240) {
			const p = see({ x, y }, 0, eye, size);
			if (p.visible) widest = Math.max(widest, Math.hypot(p.x - at.x, p.y - at.y));
		}
	}
	return widest;
}
const wantedRadius = (size: Size, inset: Inset) => Math.min(0.38 * size.width, 0.475 * (size.height - inset.top - inset.bottom));

describe("la camera", () => {
	/*
	 * Valori veri: `map.project()` di MapLibre 6.23.1 in Chromium (Playwright), stile senza riquadri con
	 * `projection: { type: "globe" }`, dopo `jumpTo({ center, zoom, pitch, bearing, padding })`.
	 * Riga: larghezza, altezza, padding (sopra, destra, sotto, sinistra), centro, zoom, pitch, bearing, punto, dove cade.
	 */
	type Row = [number, number, [number, number, number, number], [number, number], number, number, number, [number, number], [number, number]];
	const P: Row[2] = [48, 44, 352, 44];
	const N: Row[2] = [0, 0, 0, 0];
	const S: Row[2] = [20, 20, 20, 420];
	const tokyo: [number, number] = [139.69171, 35.6895];
	const kyoto: [number, number] = [135.75385, 35.02107];
	const roma: [number, number] = [12.4964, 41.9028];
	const milano: [number, number] = [9.19, 45.4642];
	const la: [number, number] = [-118.24368, 34.05223];
	const TABLE: Row[] = [
		[414, 896, P, [137.7, 35.3], 5.5, 50, 0, tokyo, [332.15, 277.26]],
		[414, 896, P, [137.7, 35.3], 5.5, 50, 0, kyoto, [79.94, 310.89]],
		[414, 896, P, tokyo, 7.5, 64, 120, kyoto, [1610.03, 1068.73]],
		[414, 896, P, tokyo, 10.5, 48, -75, [139.9, 35.8], [677.53, 578.02]],
		[414, 896, N, [-8, 30], 0.9, 0, 0, roma, [252.39, 407.97]],
		[414, 896, P, [170, 40], 1.6, 0, 0, tokyo, [77.56, 297.2]],
		[414, 896, P, [170, 40], 1.6, 0, 0, la, [436.44, 219.54]],
		[844, 390, S, [75, 55], 2.4, 25, 0, tokyo, [1014.59, 243.65]],
		[844, 390, S, [75, 55], 2.4, 25, 0, roma, [255.9, 203.9]],
		[374, 236, N, roma, 6.2, 60, 200, milano, [3598.7, 1554.34]],
		[1040, 776, N, [128, 36], 4.3, 58, -140, kyoto, [319.22, 469.68]],
		[1040, 776, N, [10, 70], 3, 40, 45, milano, [1205.43, 1077.62]],
	];

	it("proietta come la libreria, entro mezzo pixel", () => {
		for (const [width, height, [top, right, bottom, left], center, zoom, pitch, bearing, point, [x, y]] of TABLE) {
			const at = mercator(center[1], center[0]);
			const eye: Eye = { ...at, zoom, pitch, bearing, dx: (left - right) / 2, dy: (top - bottom) / 2 };
			const p = see(mercator(point[1], point[0]), 0, eye, { width, height });
			expect(Math.hypot(p.x - x, p.y - y)).toBeLessThan(0.5);
		}
	});

	it("il globo nasconde l'altra faccia, e la quota fa spuntare ciò che sta appena dietro", () => {
		const size = PHONE.size;
		const eye: Eye = { ...mercator(0, 0), zoom: 1, pitch: 0, bearing: 0, dx: 0, dy: 0 };
		expect(see(mercator(0, 30), 0, eye, size).visible).toBe(true);
		expect(see(mercator(0, 180), 0, eye, size).visible).toBe(false);
		let edge = 0;
		while (see(mercator(0, edge), 0, eye, size).visible) edge += 0.5;
		expect(edge).toBeLessThan(90);
		expect(see(mercator(0, edge + 1), 1_000_000, eye, size).visible).toBe(true);
	});

	it("un punto più in basso di quello guardato si vede lo stesso, se non è dietro il globo", () => {
		const { size } = PHONE;
		const eye: Eye = { ...TRIPS.giappone.stops[0].at, zoom: 9, pitch: 50, bearing: 0, dx: 0, dy: 0 };
		const near = TRIPS.giappone.stops[1].at;
		expect(see(eye, -3000, eye, size).visible).toBe(true);
		expect(see(near, -3000, { ...eye, zoom: 6 }, size).visible).toBe(true);
		expect(see(TRIPS.mondo.stops[3].at, -3000, { ...eye, zoom: 1, pitch: 0 }, size).visible).toBe(false);
	});

	it("inclinata, ciò che sta in alto a terra sale a schermo; dall'alto, al centro, non si muove", () => {
		const eye: Eye = { ...mercator(35, 138), zoom: 6, pitch: 50, bearing: 30, dx: 0, dy: 0 };
		const up = lift(eye, 100_000, eye, PHONE.size);
		expect(up.y).toBeLessThan(-10);
		expect(Math.abs(up.x)).toBeLessThan(1);
		expect(Math.hypot(...Object.values(lift(eye, 100_000, { ...eye, pitch: 0 }, PHONE.size)))).toBeLessThan(0.01);
	});

	it("dalla piatta all'occhio e ritorno: il punto guardato è quello che cade in `at`", () => {
		const { size, inset } = PHONE;
		const at = visibleCenter(size, inset);
		const camera = cameraWith(mercator(35, 138), { x: 100, y: 200 }, 6, size);
		const eye = eyeOf(camera, size, at);
		expect(cameraOf(eye).x).toBeCloseTo(camera.x, 12);
		expect(cameraOf(eye).y).toBeCloseTo(camera.y, 12);
		const seen = see(eye, 0, eye, size);
		expect([seen.x, seen.y]).toEqual([at.x, at.y]);
		expect([eye.pitch, eye.bearing]).toEqual([0, 0]);
	});

	it("l'inclinazione cala da lontano", () => {
		expect([tiltAt(0.5, 50), tiltAt(1, 50), tiltAt(2.75, 50), tiltAt(4.5, 50), tiltAt(9, 50)]).toEqual([0, 0, 25, 50, 50]);
	});
});

describe("tutto il viaggio e le tappe", () => {
	it("wholeEye tiene tutto dentro, riempiendo lo spazio, oppure è il globo intero", () => {
		for (const { name, route, size, inset } of EVERY) {
			const eye = wholeEye(route, size, inset);
			// Anche l'arco di un aereo: verso nord saliva fuori dalla mappa.
			const arcs = route.legs.flatMap((leg) => [0.25, 0.5, 0.75].map((t) => see(curveAt(leg, t), altitudeAt(leg, t), eye, size)));
			const seen = [...points(route).map((p) => see(p, 0, eye, size)), ...arcs];
			const xs = seen.map((p) => p.x);
			const ys = seen.map((p) => p.y);
			const gaps = [Math.min(...xs) - inset.left, size.width - inset.right - Math.max(...xs), Math.min(...ys) - inset.top, size.height - inset.bottom - Math.max(...ys)];
			const all = seen.every((p) => p.visible) && gaps.every((gap) => gap >= -0.5);
			if (all && eye.pitch > 0) {
				expect(eye.pitch, name).toBeCloseTo(tiltAt(eye.zoom, 50), 9);
				expect(eye.zoom, name).toBeLessThanOrEqual(9);
				// Pieno in larghezza o in altezza, salvo il tetto dello zoom.
				if (eye.zoom < 9) expect(Math.min(gaps[0] + gaps[1], gaps[2] + gaps[3]), name).toBeLessThan(0.06 * Math.min(size.width, size.height));
			} else if (!all) {
				expect([eye.pitch, eye.bearing], name).toEqual([0, 0]);
				expect(globeRadius(eye, size, visibleCenter(size, inset)), name).toBeCloseTo(wantedRadius(size, inset), -1);
			}
			expect(eye.bearing, name).toBe(0);
		}
	});

	it("il Giappone sta inclinato, una tappa sola a zoom 9, il giro del mondo sul globo", () => {
		const { size, inset } = PHONE;
		expect(wholeEye(TRIPS.giappone, size, inset).pitch).toBe(50);
		expect(wholeEye(TRIPS.sola, size, inset).zoom).toBe(9);
		expect(wholeEye(TRIPS.mondo, size, inset).pitch).toBe(0);
		expect(wholeEye(TRIPS.mondo, size, inset).zoom).toBeLessThan(2);
	});

	it("la tappa scelta sta in mezzo, con la più vicina accanto", () => {
		const { size, inset } = PHONE;
		const eye = stopEye(TRIPS.giappone, 1, size, inset);
		const at = visibleCenter(size, inset);
		const picked = see(TRIPS.giappone.stops[1].at, 0, eye, size);
		expect(picked.x).toBeCloseTo(at.x, 6);
		expect(picked.y).toBeCloseTo(at.y, 6);
		// Osaka, da Kyoto: 1,66 volte il lato corto.
		const [a, b] = [TRIPS.giappone.stops[1].at, TRIPS.giappone.stops[2].at];
		expect(Math.hypot(a.x - b.x, a.y - b.y) * worldPx(eye.zoom)).toBeCloseTo(1.66 * 326, 6);
		expect(eye.pitch).toBe(48);
		expect(stopEye(TRIPS.sola, 0, size, inset).zoom).toBe(9.5);
		expect(stopEye(TRIPS.pacifico, 0, size, inset).zoom).toBeGreaterThanOrEqual(2);
	});

	it("il rilievo si alza di tre per un paese, meno da vicino", () => {
		// Tokyo e Kyoto: la vicina più stretta è a 365 km.
		expect(reliefOf(trip(TOKYO, stop("Kyoto", 35.02107, 135.75385, "treno")))).toBe(3);
		// Con Osaka a 43 km la tappa di Kyoto si guarda da z 10: fra 3 e 1,2.
		expect(reliefOf(TRIPS.giappone)).toBeCloseTo(2.23, 1);
		expect(reliefOf(TRIPS.italia)).toBe(3);
		expect(reliefOf(TRIPS.sola)).toBeLessThan(3);
		expect(reliefOf(TRIPS.confine)).toBeCloseTo(1.2, 6);
	});

	it("coi voli una tappa si guarda come prima, e i monti sono alti uguali: anche se la tappa è una sola", () => {
		const sapporo = stop("Sapporo", 43.0621, 141.3544, "treno");
		for (const [flown, bare] of [[FLOWN, TRIPS.giappone], [withFlights([TOKYO, "03", "16"]), TRIPS.sola], [withFlights([TOKYO, "03", "08"], [sapporo, "08", "16"]), trip(TOKYO, sapporo)]]) {
			expect(reliefOf(flown)).toBe(reliefOf(bare));
			for (const { size, inset } of SCREENS) for (const i of bare.stops.keys()) expect(stopEye(flown, i, size, inset)).toEqual(stopEye(bare, i, size, inset));
		}
	});
});

describe("fra due sguardi", () => {
	const a: Eye = { x: 0.95, y: 0.4, zoom: 4, pitch: 0, bearing: 170, dx: 0, dy: -100 };
	const b: Eye = { x: 0.05, y: 0.4, zoom: 6, pitch: 48, bearing: -170, dx: 20, dy: 0 };

	it("blend gira dalla parte corta, del mondo e del giro", () => {
		const half = blend(a, b, 0.5);
		expect(half.x).toBeCloseTo(1, 9);
		expect(half.bearing).toBeCloseTo(180, 9);
		expect([half.zoom, half.pitch, half.dx, half.dy]).toEqual([5, 24, 10, -50]);
		const end = blend(a, b, 1);
		expect(wrap(end.bearing - b.bearing)).toBeCloseTo(0, 9);
		expect(end.x - b.x).toBeCloseTo(1, 9);
	});

	it("hop parte, arriva, e a metà si allontana e si raddrizza", () => {
		const { size } = PHONE;
		const from: Eye = { ...mercator(35, 139), zoom: 8, pitch: 48, bearing: 0, dx: 0, dy: 0 };
		const to: Eye = { ...from, ...mercator(48, 2) };
		const move = hop(from, to, size);
		expect(move.ms).toBe(1400);
		expect(move.eye(0)).toBe(from);
		expect(move.eye(1400)).toBe(to);
		expect(move.eye(700).zoom).toBeLessThan(3);
		expect(move.eye(700).pitch).toBeCloseTo(48 * (move.eye(700).zoom - 1) / 3.5, 6);
		// Senza tuffo l'inclinazione è quella di `blend`.
		expect(hop(from, { ...from, pitch: 0 }, size).eye(700).pitch).toBe(24);
	});
});

describe("dal mondo al viaggio", () => {
	it("comincia col globo tutto in vista, gira verso est e finisce dove deve", () => {
		for (const { name, route, size, inset } of EVERY) {
			const to = wholeEye(route, size, inset);
			const move = descent(to, size, inset);
			const start = move.eye(0);
			expect(move.ms, name).toBe(4100);
			expect(start, name).toEqual(move.eye(500));
			expect([start.pitch, start.bearing], name).toEqual([0, 0]);
			expect(start.x, name).toBeCloseTo(to.x - 142 / 360, 9);
			const at = visibleCenter(size, inset);
			expect(see(start, 0, start, size), name).toMatchObject(at);
			let last = start.x;
			for (let ms = 0; ms <= move.ms; ms += 16) {
				const eye = move.eye(ms);
				expect(eye.x, name).toBeGreaterThanOrEqual(last);
				last = eye.x;
			}
			expect(move.eye(move.ms), name).toBe(to);
			const near = move.eye(move.ms - 1);
			for (const key of ["x", "y", "zoom", "pitch"] as const) expect(near[key], name).toBeCloseTo(to[key], 4);
		}
	});

	it("mentre ci si avvicina, il viaggio non esce di lato", () => {
		for (const { name, route, size, inset } of EVERY) {
			const to = wholeEye(route, size, inset);
			const move = descent(to, size, inset);
			const room = Math.max(wantedRadius(size, inset), 0.45 * (size.width - inset.left - inset.right));
			for (let ms = 500; ms <= move.ms; ms += 50) {
				expect(Math.abs(see(to, 0, move.eye(ms), size).x - visibleCenter(size, inset).x), `${name} a ${ms}`).toBeLessThan(room + 8);
			}
		}
	});

	it("il globo di partenza è grande quanto si è deciso", () => {
		for (const { nome, size, inset } of SCREENS) {
			const start = descent(wholeEye(TRIPS.giappone, size, inset), size, inset).eye(0);
			expect(globeRadius(start, size, visibleCenter(size, inset)), nome).toBeCloseTo(wantedRadius(size, inset), -0.5);
		}
	});

	it("prima si muove il punto guardato, poi lo zoom", () => {
		const { size, inset } = PHONE;
		const move = descent(wholeEye(TRIPS.giappone, size, inset), size, inset);
		const [start, early] = [move.eye(0), move.eye(1400)];
		expect(early.x - start.x).toBeGreaterThan(0.05);
		expect(early.zoom).toBe(start.zoom);
	});
});

/** Ogni tratta, nei due versi, partendo dal viaggio intero e dalla tappa di partenza. */
function* rides() {
	for (const { name, route, size, inset } of EVERY) {
		const { panel } = SCREENS.find((screen) => screen.size === size)!;
		for (const [i, leg] of route.legs.entries()) {
			for (const backwards of [false, true]) {
				const starts = { intero: wholeEye(route, size, inset), tappa: stopEye(route, backwards ? leg.to : leg.from, size, inset) };
				for (const [start, from] of Object.entries(starts)) {
					yield { name: `${name}, tratta ${i}${backwards ? " al contrario" : ""}, da ${start}`, leg, backwards, size, inset, panel, from, ride: journey(from, leg, backwards, size, inset) };
				}
			}
		}
	}
}

describe("il viaggio di un mezzo", () => {
	it("il mezzo sta sempre sullo schermo, fuori dal pannello", () => {
		const out: string[] = [];
		for (const { name, leg, size, panel, ride } of rides()) {
			for (let ms = 0; ms < ride.arrives; ms += 16) {
				const vehicle = ride.vehicle(ms);
				if (!vehicle) continue;
				const p = see(curveAt(leg, vehicle.t), vehicle.metres, ride.eye(ms), size);
				const inside = p.x >= panel.left && p.x <= size.width - panel.right && p.y >= panel.top && p.y <= size.height - panel.bottom;
				if (!p.visible || !inside) {
					out.push(`${name} a ${ms}: ${p.x.toFixed()} ${p.y.toFixed()}`);
					break;
				}
			}
		}
		expect(out).toEqual([]);
	});

	it("la camera non fa salti, nemmeno fra una fase e l'altra", () => {
		// `turnIn`: l'avvicinamento, dove dal nord in alto si può girare fino a mezzo giro in un secondo.
		const worst = { px: 0, zoom: 0, bearing: 0, turnIn: 0, pitch: 0, dy: 0 };
		for (const { ride, from } of rides()) {
			expect(ride.eye(0)).toBe(from);
			let before = from;
			for (let ms = 16; ms < ride.ms + 16; ms += 16) {
				const eye = ride.eye(ms);
				const dx = eye.x - before.x;
				worst.px = Math.max(worst.px, Math.hypot(dx - Math.round(dx), eye.y - before.y) * worldPx(Math.min(eye.zoom, before.zoom)));
				worst.zoom = Math.max(worst.zoom, Math.abs(eye.zoom - before.zoom));
				const phase = ms <= ride.leaves ? "turnIn" : "bearing";
				worst[phase] = Math.max(worst[phase], Math.abs(wrap(eye.bearing - before.bearing)));
				worst.pitch = Math.max(worst.pitch, Math.abs(eye.pitch - before.pitch));
				worst.dy = Math.max(worst.dy, Math.hypot(eye.dx - before.dx, eye.dy - before.dy));
				before = eye;
			}
		}
		expect(worst.px).toBeLessThan(45);
		expect(worst.zoom).toBeLessThan(0.2);
		expect(worst.bearing).toBeLessThan(1);
		// Più di un quarto di giro ci mette 1500 ms, o la mappa schizza.
		expect(worst.turnIn).toBeLessThan(6);
		expect(worst.pitch).toBeLessThan(3);
		expect(worst.dy).toBeLessThan(8);
	});

	it("le fasi: si esce dal numero, si corre, ci si raddrizza", () => {
		const { size, inset } = PHONE;
		for (const [route, ms] of [[TRIPS.giappone, 4200], [TRIPS.italia, 3600]] as const) {
			const leg = route.legs[0];
			const ride = journey(wholeEye(route, size, inset), leg, false, size, inset);
			expect(ride.arrives - ride.leaves).toBe(ms);
			expect([1000, 1500]).toContain(ride.leaves);
			expect(ride.ms - ride.arrives).toBe(900);
			expect(ride.vehicle(0.5 * ride.leaves)).toBeNull();
			expect(ride.vehicle(0.8 * ride.leaves)!.scale).toBeGreaterThan(0.5);
			expect(ride.vehicle(ride.leaves)).toMatchObject({ t: 0, done: 0, scale: 1 });
			expect(ride.vehicle(ride.arrives)).toBeNull();
			expect(ride.vehicle(ride.arrives - 16)!.scale).toBeLessThan(0.3);
			const end = ride.eye(ride.ms);
			expect([end.x, end.y]).toEqual([leg.end.x, leg.end.y]);
			expect(end.pitch).toBe(48);
			expect(end.zoom).toBeCloseTo(ride.eye(ride.arrives).zoom + 0.2, 9);
			expect(end.bearing).toBe(ride.eye(ride.arrives).bearing);
			expect(ride.eye(ride.ms + 500)).toBe(end);
		}
	});

	it("le misure della scheda: Tokyo–Kyoto in treno, Fukuoka–Seul in aereo", () => {
		// «Uno schermo da 414»: tutta la larghezza libera.
		const size = PHONE.size;
		const inset = { ...PHONE.inset, left: 0, right: 0 };
		const measure = (route: Route) => {
			const ride = journey(wholeEye(route, size, inset), route.legs[0], false, size, inset);
			const middle = ride.leaves + (ride.arrives - ride.leaves) / 2;
			return { ride, ends: ride.eye(ride.leaves), middle: ride.eye(middle), vehicle: ride.vehicle(middle)! };
		};
		const train = measure(TRIPS.giappone);
		expect(train.ends.zoom).toBeCloseTo(7.5, 1);
		expect(train.middle.zoom).toBeCloseTo(7.25, 1);
		expect([train.ends.pitch, train.middle.pitch]).toEqual([64, 64]);
		expect([train.vehicle.metres, train.vehicle.climb, train.vehicle.roll]).toEqual([0, 0, 0]);
		const plane = measure(trip(stop("Fukuoka", 33.5902, 130.4017), stop("Seul", 37.566, 126.9784, "aereo")));
		expect(plane.ends.zoom).toBeCloseTo(6, 0);
		expect(plane.ends.zoom - plane.middle.zoom).toBeCloseTo(0.65, 9);
		expect(plane.middle.pitch).toBe(60);
		// Circa 540 km: 0,34 della distanza.
		expect(plane.vehicle.metres).toBeGreaterThan(170_000);
		expect(plane.vehicle.metres).toBeLessThan(200_000);
	});

	it("lo sguardo sta di lato alla rotta, e gira di 26 gradi", () => {
		const { size, inset } = PHONE;
		for (const backwards of [false, true]) {
			const leg = TRIPS.giappone.legs[0];
			const ride = journey(wholeEye(TRIPS.giappone, size, inset), leg, backwards, size, inset);
			const off = (ms: number) => wrap(ride.eye(ms).bearing - ride.vehicle(ms)!.heading);
			expect(off(ride.leaves)).toBeCloseTo(58, 6);
			expect(off(ride.arrives - 16)).toBeCloseTo(32, 0);
		}
	});

	it("l'aereo sale alla partenza, scende all'arrivo e abbassa l'ala dalla parte in cui vira", () => {
		const { size, inset } = PHONE;
		for (const backwards of [false, true]) {
			const ride = journey(wholeEye(TRIPS.eurasia, size, inset), TRIPS.eurasia.legs[0], backwards, size, inset);
			const at = (part: number) => ride.vehicle(ride.leaves + part * (ride.arrives - ride.leaves))!;
			expect(at(0).climb).toBe(24);
			expect(at(0.96).climb).toBeLessThan(-20);
			expect(at(0).roll).toBeCloseTo(0, 9);
			const turning = wrap(at(0.6).heading - at(0.4).heading);
			expect(Math.abs(at(0.5).roll)).toBeGreaterThan(5);
			expect(Math.sign(at(0.5).roll)).toBe(Math.sign(turning));
		}
	});

	it("in volo lo sguardo si abbassa di 0,4 volte quanto l'aereo sta in alto", () => {
		const { size, inset } = PHONE;
		// Un volo corto: su uno intercontinentale si guarda quasi a piombo, e la quota non si vede.
		const leg = TRIPS.italia.legs[0];
		const ride = journey(wholeEye(TRIPS.italia, size, inset), leg, false, size, inset);
		const middle = ride.leaves + 0.5 * (ride.arrives - ride.leaves);
		const eye = ride.eye(middle);
		const { t, metres } = ride.vehicle(middle)!;
		const height = see(curveAt(leg, t), 0, eye, size).y - see(curveAt(leg, t), metres, eye, size).y;
		expect(height).toBeGreaterThan(20);
		// Il centro della camera è il punto di strada un poco più avanti.
		const ahead = see(curveAt(leg, t + 0.04), 0, eye, size);
		expect(ahead.y - visibleCenter(size, inset).y).toBeCloseTo(0.4 * height, 6);
	});

	it("la quota dell'arco fermo è quella del mezzo", () => {
		const { size, inset } = PHONE;
		const leg = TRIPS.italia.legs[0];
		const ride = journey(wholeEye(TRIPS.italia, size, inset), leg, true, size, inset);
		const vehicle = ride.vehicle(ride.leaves + 900)!;
		expect(vehicle.metres).toBe(altitudeAt(leg, vehicle.t));
		expect(altitudeAt(leg, 0)).toBe(0);
		expect(altitudeAt(TRIPS.pacifico.legs[0], 0.5)).toBe(1_200_000);
		expect(altitudeAt(TRIPS.giappone.legs[0], 0.5)).toBe(0);
	});
});

describe("il giro di tutte le tratte", () => {
	const tours = [...EVERY, ...SCREENS.map((screen) => ({ ...screen, name: `da casa, ${screen.nome}`, route: FLOWN }))].map(({ name, route, size, inset }) => {
		const whole = wholeEye(stopsOnly(route), size, inset);
		return { name, route, size, inset, whole, trip: tour(route, whole, size, inset) };
	});

	it("dal mondo a tutto il viaggio, poi una tratta alla volta, e di nuovo tutto il viaggio", () => {
		for (const { name, route, size, inset, whole, trip } of tours) {
			if (route === FLOWN) continue;
			const globe = descent(whole, size, inset);
			for (const ms of [0, 1500, 3000, globe.ms]) expect(trip.eye(ms), name).toEqual(globe.eye(ms));
			expect(trip.rides.map(({ leg }) => leg), name).toEqual([...route.legs.keys()]);
			let last = globe.ms;
			for (const { starts, leaves, arrives } of trip.rides) {
				expect(starts, name).toBeGreaterThanOrEqual(last);
				expect(leaves, name).toBeGreaterThan(starts);
				expect(arrives, name).toBeGreaterThan(leaves);
				last = arrives;
			}
			if (route.legs.length === 0) expect(trip.ms, name).toBe(globe.ms);
			// Prima di andare sulla prima tratta si guarda per mezzo secondo tutto il viaggio.
			else for (const ms of [globe.ms + 100, trip.rides[0].starts]) expect(trip.eye(ms), name).toEqual(whole);
			expect(trip.eye(trip.ms), name).toBe(whole);
		}
	});

	it("da casa: dal mondo si scende sul primo volo, che parte subito, e tutto il viaggio si vede solo alla fine", () => {
		for (const { name, route, size, inset, whole, trip } of tours) {
			if (route !== FLOWN) continue;
			const lands = trip.eye(trip.rides[0].starts);
			const globe = descent(lands, size, inset);
			for (const ms of [0, 1500, 3000, globe.ms]) expect(trip.eye(ms), name).toEqual(globe.eye(ms));
			expect(trip.rides.map(({ leg }) => leg), name).toEqual([0, 1, 2, 3, 4, 5]);
			const [{ starts, leaves, arrives }] = trip.rides;
			expect([starts, leaves], name).toEqual([globe.ms, globe.ms + 500]);
			// Ferma sulla tratta mentre l'aereo esce dal cerchietto.
			for (const ms of [starts, starts + 250, leaves]) expect(trip.eye(ms), name).toEqual(lands);
			expect(trip.vehicle(0, starts + 400)!.scale, name).toBeGreaterThan(0);
			for (const end of [route.legs[0].start, route.legs[0].end]) expect(see(end, 0, trip.eye(arrives), size).visible, name).toBe(true);
			expect(trip.eye(trip.ms), name).toBe(whole);
		}
	});

	it("solo dal volo scelto in poi: si parte da dove si è, e si finisce sul suo viaggio", () => {
		for (const { size, inset } of SCREENS) {
			const here = wholeEye(stopsOnly(FLOWN), size, inset);
			const back = wholeEye({ stops: FLOWN.stops.slice(2), legs: FLOWN.legs.slice(4) }, size, inset);
			const trip = tour(FLOWN, back, size, inset, { legs: [5], from: here });
			expect(trip.rides).toHaveLength(1);
			expect(trip.rides[0]).toMatchObject({ leg: 5, starts: 0 });
			expect(trip.eye(0)).toBe(here);
			expect(trip.eye(trip.ms)).toBe(back);
			expect(trip.views.map(({ ride }) => ride)).toEqual([0, undefined]);
			// L'aereo va da Helsinki a Roma, e i due capi si vedono.
			const { leaves, arrives } = trip.rides[0];
			expect(trip.vehicle(0, (leaves + arrives) / 2)).not.toBeNull();
			for (const end of [FLOWN.legs[5].start, FLOWN.legs[5].end]) expect(see(end, 0, trip.eye(leaves), size).visible).toBe(true);
		}
	});

	it("mentre un mezzo va si vedono i due capi, e la tratta riempie lo schermo", () => {
		for (const { name, route, size, inset, trip } of tours) {
			for (const [i, leg] of route.legs.entries()) {
				const { leaves, arrives } = trip.rides[i];
				for (let ms = leaves; ms <= arrives; ms += 100) {
					const eye = trip.eye(ms);
					for (const end of [leg.start, leg.end]) {
						const p = see(end, 0, eye, size);
						expect(p.visible, name).toBe(true);
						const out = Math.max(inset.left - p.x, p.x - (size.width - inset.right), inset.top - p.y, p.y - (size.height - inset.bottom));
						expect(out, `${name}, tratta ${i} a ${ms}`).toBeLessThan(3);
					}
				}
				const { from } = trip.views[i];
				const looks = [trip.eye(leaves), trip.eye(arrives)];
				const seen = looks.flatMap((eye) => [0, 0.25, 0.5, 0.75, 1].flatMap((t) => [0, altitudeAt(leg, t)].map((metres) => see(curveAt(leg, t), metres, eye, size))));
				const span = (values: number[]) => Math.max(...values) - Math.min(...values);
				const fill = Math.max(span(seen.map((p) => p.x)) / (size.width - inset.left - inset.right), span(seen.map((p) => p.y)) / (size.height - inset.top - inset.bottom));
				if (from.zoom < 12) expect(fill, `${name}, tratta ${i}`).toBeGreaterThan(0.9);
			}
		}
	});

	it("fra i monti si guarda alla quota delle tappe, e chi sta in basso non finisce sotto il pannello", () => {
		const route = trip(stop("Valle", 46.68387, 7.86638), stop("Cima", 46.54749, 7.9854, "treno"));
		const [valley, peak] = route.stops;
		// Una valle e una cima a 18 km, con la cresta in mezzo, coi monti alzati.
		const ground = (p: Point) => (p.y === valley.at.y ? 1000 : p.y === peak.at.y ? 6000 : 7000);
		const rise = (p: Point, over: readonly Point[]) => ground(p) - over.reduce((sum, q) => sum + ground(q), 0) / over.length;
		const outside = (used?: typeof rise) =>
			SCREENS.map(({ size, inset }) => {
				const { views, eye, rides } = tour(route, wholeEye(route, size, inset), size, inset, { rise: used });
				expect(views[0].from.over).toEqual([valley.at, peak.at]);
				// Non il globo intero, dove ci starebbero sempre.
				const [a, b] = [valley.at, peak.at].map((p) => see(p, rise(p, [valley.at, peak.at]), views[0].from, size));
				expect([a.visible, b.visible]).toEqual([true, true]);
				expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(60);
				return Math.max(
					...[rides[0].leaves, rides[0].arrives].flatMap((ms) =>
						[valley.at, peak.at].map((p) => {
							const { x, y } = see(p, rise(p, [valley.at, peak.at]), eye(ms), size);
							return Math.max(inset.left - x, x - (size.width - inset.right), inset.top - y, y - (size.height - inset.bottom));
						}),
					),
				);
			});
		for (const out of outside(rise)) expect(out).toBeLessThan(3);
		// Senza contarli almeno su uno schermo un capo uscirebbe.
		expect(Math.max(...outside())).toBeGreaterThan(10);
	});

	it("due tappe vicine, un puntino nel viaggio intero, si leggono", () => {
		const { size, inset } = PHONE;
		const between = (leg: Leg, eye: Eye) => {
			const [a, b] = [see(leg.start, 0, eye, size), see(leg.end, 0, eye, size)];
			return Math.hypot(a.x - b.x, a.y - b.y);
		};
		// Kyoto–Osaka, 43 km; Basilea–Saint-Louis, meno di quattro.
		for (const [route, i, wide] of [[TRIPS.giappone, 1, 400], [TRIPS.confine, 0, 150]] as const) {
			const whole = wholeEye(route, size, inset);
			expect(between(route.legs[i], whole)).toBeLessThan(35);
			expect(between(route.legs[i], tour(route, whole, size, inset).views[i].from)).toBeGreaterThan(wide);
		}
	});

	it("un mezzo alla volta, che esce quando si è quasi arrivati: da lì ci sono anche i nomi", () => {
		for (const { name, route, whole, trip } of tours) {
			expect(trip.views.map(({ ride }) => ride), name).toEqual(route.legs.length === 0 ? [] : [...route.legs.keys(), undefined]);
			if (trip.views.length > 0) expect(trip.views.at(-1)!.from, name).toBe(whole);
			for (const [i, { starts, leaves, arrives }] of trip.rides.entries()) {
				const { at } = trip.views[i];
				expect((at - starts) / (leaves - starts), name).toBeCloseTo(0.55, 9);
				expect(trip.vehicle(i, at - 1), name).toBeNull();
				expect(trip.vehicle(i, at + 1), name).not.toBeNull();
				expect(trip.vehicle(i, arrives + 1), name).toBeNull();
				let done = 0;
				for (let ms = leaves; ms < arrives; ms += 50) {
					const vehicle = trip.vehicle(i, ms)!;
					expect(vehicle.done, name).toBeGreaterThanOrEqual(done);
					done = vehicle.done;
					expect(route.legs.filter((_, j) => trip.vehicle(j, ms) !== null), name).toHaveLength(1);
				}
				expect(done, name).toBeGreaterThan(0.95);
			}
		}
	});

	it("la camera non fa salti", () => {
		const worst = { px: 0, zoom: 0, bearing: 0, pitch: 0 };
		for (const { trip } of tours) {
			let before = trip.eye(4100);
			for (let ms = 4116; ms < trip.ms + 16; ms += 16) {
				const eye = trip.eye(ms);
				const dx = eye.x - before.x;
				worst.px = Math.max(worst.px, Math.hypot(dx - Math.round(dx), eye.y - before.y) * worldPx(Math.min(eye.zoom, before.zoom)));
				worst.zoom = Math.max(worst.zoom, Math.abs(eye.zoom - before.zoom));
				worst.bearing = Math.max(worst.bearing, Math.abs(wrap(eye.bearing - before.bearing)));
				worst.pitch = Math.max(worst.pitch, Math.abs(eye.pitch - before.pitch));
				before = eye;
			}
		}
		expect(worst.px).toBeLessThan(45);
		expect(worst.zoom).toBeLessThan(0.2);
		expect(worst.bearing).toBeLessThan(1);
		expect(worst.pitch).toBeLessThan(3);
	});

	it("il mondo si attraversa senza chiederne i riquadri, e a ogni arrivo si chiedono i suoi", () => {
		let crossed = 0;
		for (const { name, trip } of tours) {
			// Dove ci si ferma: dopo la discesa dal mondo, prima di ogni partenza e alla fine.
			const ends = [trip.rides[0]?.starts ?? trip.ms, ...trip.rides.map(({ leaves }) => leaves), trip.ms];
			const level = (ms: number) => Math.floor(trip.eye(ms).zoom);
			const arrival = (ms: number) => level(ends.find((end) => end >= ms)!);
			for (let ms = 0; ms < trip.ms; ms += 10) {
				const passing = trip.passes.some(([from, to]) => ms >= from && ms < to);
				// La scelta si fa su un centinaio di istanti per spostamento: a ridosso di un cambio può essere già l'altra.
				if ([ms - 50, ms + 50].some((near) => near < 0 || near > trip.ms || level(near) !== level(ms) || arrival(near) !== arrival(ms))) continue;
				if (trip.rides.some(({ leaves, arrives }) => ms >= leaves && ms < arrives)) expect(passing, `${name}, una corsa a ${ms}`).toBe(false);
				else if (level(ms) === arrival(ms)) expect(passing, `${name}, arrivati a ${ms}`).toBe(false);
				else if (level(ms) < 3) {
					crossed++;
					expect(passing, `${name}, di passaggio a ${ms}`).toBe(true);
				}
			}
		}
		expect(crossed).toBeGreaterThan(1000);
		// Coi voli si torna a vedere il mondo per ogni oceano: non basta la prima discesa.
		const { trip } = tours.find(({ route }) => route === FLOWN)!;
		expect(trip.passes.length).toBeGreaterThan(4);
		expect(tour(TRIPS.giappone, wholeEye(TRIPS.giappone, PHONE.size, PHONE.inset), PHONE.size, PHONE.inset).passes).toHaveLength(1);
	});

	it("con tante tratte si va più in fretta, fino a un limite", () => {
		const { size, inset } = PHONE;
		const length = (legs: number) => {
			const route = trip(...Array.from({ length: legs + 1 }, (_, i) => stop(`${i}`, 35 + (i % 2), 135 + 0.8 * i, "treno")));
			const { rides } = tour(route, wholeEye(route, size, inset), size, inset);
			return { ride: rides[0].arrives - rides[0].leaves, all: rides.at(-1)!.arrives - rides[0].starts };
		};
		expect(length(2).ride).toBe(2200);
		expect(length(7).all).toBeCloseTo(15_000, 6);
		expect(length(20).ride).toBeCloseTo(0.6 * 2200, 6);
	});
});

describe("i pezzi di un mezzo a terra", () => {
	const leg: Leg = TRIPS.giappone.legs[0];
	const eye: Eye = { ...curveAt(leg, 0.5), zoom: 7.5, pitch: 60, bearing: 0, dx: 0, dy: 0 };
	const vehicle = (done: number) => ({ t: done, done, heading: 0, metres: 0, scale: 1, climb: 0, roll: 0 });
	const step = 39 / (Math.hypot(leg.end.x - leg.start.x, leg.end.y - leg.start.y) * worldPx(7.5));

	it("l'autobus è uno solo, dove sta il mezzo", () => {
		const bus = { ...leg, mode: "autobus" as const };
		expect(convoy(bus, { ...vehicle(0.3), heading: 70 }, false, eye)).toEqual([{ part: "bus", t: 0.3, heading: 70 }]);
		expect(convoy(bus, { ...vehicle(0), heading: 70 }, true, eye)).toHaveLength(1);
		expect(([...STOP_MODES, null] as const).filter(isPaper)).toEqual(["treno", "aereo", "autobus"]);
	});

	it("tre carrozze, a 39 px l'una dall'altra, l'ultima girata, dalla più lontana", () => {
		const train = convoy(leg, vehicle(0.5), false, eye);
		const byT = [...train].sort((a, b) => a.t - b.t);
		expect(byT.map((c) => c.part)).toEqual(["locomotive", "carriage", "locomotive"]);
		expect(byT[1].t - byT[0].t).toBeCloseTo(step, 9);
		expect(byT[2].t - byT[1].t).toBeCloseTo(step, 9);
		expect(Math.abs(wrap(byT[0].heading - byT[2].heading))).toBeGreaterThan(150);
		// Verso ovest e nord in alto: la più a nord, cioè più lontana, per prima.
		const north = train.map((c) => curveAt(leg, c.t).y);
		expect(north).toEqual([...north].sort((a, b) => a - b));
		const south = convoy(leg, vehicle(0.5), false, { ...eye, bearing: 180 });
		expect(south.map((c) => c.t)).toEqual(train.map((c) => c.t).reverse());
	});

	it("escono dal numero e ci rientrano, anche al contrario", () => {
		expect(convoy(leg, vehicle(0), false, eye).map((c) => c.t)).toEqual([step]);
		expect(convoy(leg, vehicle(1), false, eye)).toHaveLength(1);
		const back = convoy(leg, vehicle(0), true, eye);
		expect(back).toHaveLength(1);
		expect(back[0].t).toBeCloseTo(1 - step, 9);
	});
});

describe("le facce dei mezzi", () => {
	const pose: Pose = { x: 100, y: 100, heading: 90, scale: 1, climb: 0, roll: 0 };
	const above = { pitch: 0, bearing: 0 };
	const all = (part: "plane" | "carriage" | "locomotive", p = pose, eye = above) => facesOf(part, p, eye).flatMap((f) => f.points);
	const box = (list: Point[]) => [Math.max(...list.map((p) => p.x)) - Math.min(...list.map((p) => p.x)), Math.max(...list.map((p) => p.y)) - Math.min(...list.map((p) => p.y))];

	it("il verso gira il modello, e la scala lo ingrandisce", () => {
		expect(box(all("plane"))).toEqual([41, 36]);
		expect(box(all("plane", { ...pose, heading: 0 }))[1]).toBeCloseTo(41, 9);
		expect(box(all("plane", { ...pose, scale: 2 }))).toEqual([82, 72]);
		// Est: il muso va a destra. Con l'est in alto, va in alto.
		expect(Math.max(...all("plane").map((p) => p.x))).toBeCloseTo(124, 9);
		expect(Math.min(...all("plane", pose, { pitch: 0, bearing: 90 }).map((p) => p.y))).toBeCloseTo(76, 9);
	});

	it("il rollio positivo abbassa l'ala destra, il muso in su lo alza", () => {
		const side = { pitch: 90, bearing: 0 };
		// Verso nord visto da sud: l'ala destra è a destra.
		const wing = (roll: number) => all("plane", { ...pose, heading: 0, roll }, side).reduce((a, b) => (b.x > a.x ? b : a));
		expect(wing(20).y).toBeGreaterThan(wing(0).y);
		const nose = (climb: number) => all("plane", { ...pose, climb }, side).reduce((a, b) => (b.x > a.x ? b : a));
		expect(nose(20).y).toBeLessThan(nose(0).y);
	});

	it("le facce vanno dalla più lontana, la luce sta fra 0 e 1 e cambia col verso", () => {
		const faces = facesOf("carriage", pose, above);
		// Dall'alto il tetto è il più vicino, ed è il più alto della lista.
		const roof = faces.filter((f) => !f.glass).at(-1)!;
		expect(box(roof.points)).toEqual([32, expect.closeTo(10.4, 9)]);
		expect(roof.light).toBeCloseTo(0.22 + 0.85 * 0.83, 9);
		for (const heading of [0, 90, 180, 270]) {
			for (const face of facesOf("locomotive", { ...pose, heading }, { pitch: 60, bearing: 30 })) {
				expect(face.light).toBeGreaterThanOrEqual(0.22);
				expect(face.light).toBeLessThanOrEqual(1);
			}
		}
		const lights = (heading: number) => facesOf("plane", { ...pose, heading }, above).map((f) => f.light).join();
		expect(lights(0)).not.toBe(lights(180));
	});

	it("un finestrino segue la sua faccia", () => {
		const faces = facesOf("locomotive", pose, { pitch: 60, bearing: 0 });
		expect(faces.filter((f) => f.glass)).toHaveLength(3);
		faces.forEach((face, i) => {
			if (face.glass) expect([faces[i - 1].glass, faces[i - 1].light]).toEqual([false, face.light]);
		});
		expect(facesOf("carriage", pose, above).filter((f) => f.glass)).toHaveLength(2);
		// L'autobus: su ogni fiancata quattro finestrini e due ruote, e un vetro davanti e uno dietro.
		expect(facesOf("bus", pose, above).filter((f) => f.glass)).toHaveLength(14);
		expect(facesOf("plane", pose, above).filter((f) => f.glass)).toHaveLength(0);
	});

	it("l'ombra sta a terra: non sente né rollio né muso", () => {
		const eye = { pitch: 60, bearing: 0 };
		expect(shadowOf("plane", { ...pose, roll: 20, climb: 20 }, eye)).toEqual(shadowOf("plane", pose, eye));
		expect(box(shadowOf("carriage", pose, eye))).toEqual([34, expect.closeTo(14.4 / 2, 9)]);
	});
});

describe("la strada a puntini", () => {
	const size = { width: 414, height: 896 };
	/** Una strada dritta da `a` a `b`, che ricorda a quale `t` sta ogni punto. */
	function road(a: Point, b: Point, seen: (t: number) => boolean = () => true) {
		const times = new Map<string, number>();
		let calls = 0;
		const place = (t: number) => {
			calls++;
			const p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
			times.set(`${p.x},${p.y}`, t);
			return seen(t) ? p : null;
		};
		return { place, t: (p: Point) => times.get(`${p.x},${p.y}`)!, calls: () => calls };
	}

	it("punti a distanza regolare, mai sui numeri né sui capi", () => {
		const { place } = road({ x: 40, y: 400 }, { x: 360, y: 400 });
		const holes = [{ x: 200, y: 400, radius: 18 }];
		const dots = roadDots(place, size, holes).sort((a, b) => a.x - b.x);
		expect(dots.length).toBeGreaterThan(20);
		expect(dots.every((d) => d.x > 40 && d.x < 360 && d.size > 0 && d.size <= 1)).toBe(true);
		expect(dots.some((d) => Math.abs(d.x - 200) < 18)).toBe(false);
		const gaps = dots.slice(1).map((d, i) => d.x - dots[i].x).filter((gap) => gap < 30);
		expect(Math.min(...gaps)).toBeGreaterThanOrEqual(5.5);
		expect(Math.max(...gaps)).toBeLessThanOrEqual(16);
	});

	it("stanno fermi sul terreno: spostando o avvicinando di poco, restano gli stessi `t`", () => {
		const times = (a: Point, b: Point) => {
			const r = road(a, b);
			return roadDots(r.place, size, []).map(r.t).sort();
		};
		const base = times({ x: 40, y: 400 }, { x: 370, y: 500 });
		expect(times({ x: 43, y: 396 }, { x: 373, y: 496 })).toEqual(base);
		const closer = times({ x: 30, y: 400 }, { x: 380, y: 506 });
		expect(base.filter((t) => !closer.includes(t))).toEqual([]);
	});

	it("avvicinandosi i nuovi nascono piccoli, in mezzo", () => {
		const grow = (length: number) => roadDots(road({ x: 40, y: 400 }, { x: 40 + length, y: 400 }).place, size, []);
		expect(grow(10)).toEqual([]);
		expect(grow(12).map((d) => d.size)).toEqual([expect.closeTo(0.2, 9)]);
		expect(grow(16).map((d) => d.size)).toEqual([1]);
		expect(grow(23)).toHaveLength(3);
	});

	it("niente oltre ciò che è disegnato, dentro un tratto nascosto, o fuori dallo schermo", () => {
		const half = road({ x: 40, y: 400 }, { x: 360, y: 400 });
		const drawn = roadDots(half.place, size, [], 0.5);
		expect(drawn.length).toBeGreaterThan(5);
		expect(Math.max(...drawn.map(half.t))).toBeLessThanOrEqual(0.5);
		const hidden = road({ x: 40, y: 400 }, { x: 360, y: 400 }, (t) => t < 0.3 || t > 0.7);
		const shown = roadDots(hidden.place, size, []).map(hidden.t);
		expect(shown.filter((t) => t > 0.3 && t < 0.7)).toEqual([]);
		// Il bordo si trova: ci si arriva fino a pochi pixel.
		expect(Math.max(...shown.filter((t) => t < 0.3))).toBeGreaterThan(0.26);
		expect(roadDots(road({ x: 40, y: 400 }, { x: 360, y: 400 }, () => false).place, size, [])).toEqual([]);
		const out = roadDots(road({ x: -500, y: 400 }, { x: 900, y: 400 }).place, size, []);
		expect(out.length).toBeGreaterThan(20);
		expect(out.every((d) => d.x >= -40 && d.x <= 454)).toBe(true);
	});

	it("una tratta lunghissima vista da vicino non fa migliaia di chiamate", () => {
		const long = road({ x: -3e8, y: 400 }, { x: 3e8 + 414, y: 400 });
		const dots = roadDots(long.place, size, []);
		expect(dots.length).toBeGreaterThan(20);
		expect(long.calls()).toBeLessThan(1000);
		// Dove si vede tutta si chiede solo di chi diventa un puntino, e dei capi.
		const plain = road({ x: 40, y: 400 }, { x: 360, y: 400 });
		expect(roadDots(plain.place, size, []).length).toBeGreaterThanOrEqual(plain.calls() - 2);
		// Una dietro il globo si riconosce subito, e di una nascosta per metà si cerca solo il bordo.
		const behind = road({ x: 40, y: 400 }, { x: 360, y: 400 }, () => false);
		roadDots(behind.place, size, []);
		expect(behind.calls()).toBeLessThan(40);
		const half = road({ x: 40, y: 400 }, { x: 360, y: 400 }, (t) => t < 0.3);
		expect(roadDots(half.place, size, []).length).toBeGreaterThan(5);
		expect(half.calls()).toBeLessThan(90);
		// Anche dove niente si può scartare c'è un tetto.
		const tangle = road({ x: 0, y: 0 }, { x: 0, y: 0 }, () => false);
		let calls = 0;
		roadDots((t) => {
			calls++;
			tangle.place(t);
			return calls % 2 ? { x: (calls * 97) % 414, y: (calls * 53) % 896 } : { x: (calls * 31) % 414, y: (calls * 89) % 896 };
		}, size, []);
		expect(calls).toBeLessThan(3100);
	});
});
