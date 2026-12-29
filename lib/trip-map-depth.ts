import type { Point } from "@/lib/stops-motion";
import { curveAt, fitRoute, flight, headingAt, lngLat, mercator, nextTo, visibleCenter, worldPx, type Camera, type Framed, type Inset, type Leg, type Route, type Size } from "@/lib/trip-map";
import type { StopMode } from "@/lib/trip-stops";

/**
 * La mappa inclinata (#320; scheda `docs/design/schede/viaggi-movimento.md` § 5), la parte che si
 * calcola: da dove si guarda, come si segue un mezzo, il globo che si avvicina, la strada a puntini, le
 * facce del treno e dell'aereo. Senza DOM e senza la libreria della mappa.
 *
 * Il globo è una sfera vista da una camera, con gli stessi numeri della libreria. Qui serve per ciò che
 * sta in aria, che la libreria non sa proiettare, e per ciò che il globo nasconde: dove cade un punto a
 * terra lo dice lei (`MapGl.project`), che conosce il rilievo.
 */

/** Da dove si guarda la mappa inclinata. Il punto guardato è `x, y`, come in ogni `Camera`. */
export interface Eye extends Camera {
	/** Quanto è inclinata, in gradi: 0 è dall'alto. */
	pitch: number;
	/** La direzione che sta in alto, in gradi da nord verso est. */
	bearing: number;
	/** Dove cade a schermo il punto guardato, dal centro della mappa, in pixel: un pannello copre il resto. */
	dx: number;
	dy: number;
	/** Le tappe che inquadra: guarda alla loro quota media, non a quella del terreno sotto il centro. */
	over?: readonly Point[];
}

export const isEye = (camera: Camera): camera is Eye => "pitch" in camera;

/** Un punto a schermo. `visible` è falso dietro il globo, o alle spalle di chi guarda. */
export interface Seen extends Point {
	visible: boolean;
}

/** Un movimento della camera: quanto dura, e da dove si guarda dopo tanti millisecondi. */
export interface EyeMove {
	ms: number;
	eye: (elapsed: number) => Eye;
}

/** Il mezzo a un certo istante. */
export interface Vehicle {
	/** Il punto della tratta: 0 alla sua partenza, 1 alla fine, anche quando la si percorre al contrario. */
	t: number;
	/** Quanta strada ha fatto, da 0 a 1. */
	done: number;
	/** Dove è girato, in gradi da nord verso est. */
	heading: number;
	/** A che quota vola, in metri. A terra 0. */
	metres: number;
	/** Quanto è grande: esce crescendo dal numero, e ci rientra. */
	scale: number;
	/** Il muso in su (+) o in giù (−), e l'inclinazione in virata, in gradi. */
	climb: number;
	roll: number;
}

/** Da una tappa alla vicina: ci si inclina, si segue il mezzo, ci si raddrizza un po'. */
export interface Journey extends EyeMove {
	/** Quando il mezzo comincia a muoversi: la fine dell'avvicinamento. */
	leaves: number;
	/** Quando il mezzo raggiunge il numero. */
	arrives: number;
	/** `null` prima che esca e dopo che è rientrato. */
	vehicle: (elapsed: number) => Vehicle | null;
}

export type Part = "locomotive" | "carriage" | "bus" | "plane";

/** Una faccia piana di un mezzo, a schermo. */
export interface Face {
	points: Point[];
	/** Quanta luce prende: 0 in ombra, 1 in piena luce. */
	light: number;
	/** Un vetro o una ruota: scuri. */
	glass: boolean;
}

/** Dove e come si disegna un pezzo: `x, y` a schermo, il resto come in `Vehicle`. */
export interface Pose extends Point {
	heading: number;
	scale: number;
	climb: number;
	roll: number;
}

/** Il campo visivo verticale della camera della libreria, in radianti. */
const FOV = 0.6435011087932844;
const EARTH_M = 6371008.8;
const RAD = Math.PI / 180;
const CURVE_SAMPLES = [0.25, 0.5, 0.75];

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
/** La differenza fra due angoli, dalla parte corta: fra −180 e 180. */
const turn = (from: number, to: number) => ((((to - from) % 360) + 540) % 360) - 180;
/** La differenza fra due `x`, dalla parte corta del mondo. */
const across = (from: number, to: number) => to - from - Math.round(to - from);
const sine = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;
const smooth = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (2 - 2 * t) ** 3 / 2);
const easeOut = (t: number) => 1 - (1 - t) ** 3;

const distanceToCamera = ({ height }: Size) => (0.5 / Math.tan(FOV / 2)) * height;
const offsets = (size: Size, inset: Inset) => {
	const at = visibleCenter(size, inset);
	return { dx: at.x - size.width / 2, dy: at.y - size.height / 2 };
};
/** Il lato corto di ciò che il pannello lascia libero. */
const shortSide = ({ width, height }: Size, inset: Inset) =>
	Math.max(120, Math.min(width - inset.left - inset.right, height - inset.top - inset.bottom));

/** Quanta parte dell'inclinazione resta a quello zoom: a misura di globo, inclinata, la Terra uscirebbe. */
const tiltShare = (zoom: number) => clamp((zoom - 1) / 3.5, 0, 1);
export function tiltAt(zoom: number, full: number): number {
	return full * tiltShare(zoom);
}

/** La camera piatta, vista da un occhio che guarda il punto che le cade in `at`. */
export function eyeOf(camera: Camera, size: Size, at: Point): Eye {
	const world = worldPx(camera.zoom);
	const dx = at.x - size.width / 2;
	const dy = at.y - size.height / 2;
	return { x: camera.x + dx / world, y: camera.y + dy / world, zoom: camera.zoom, pitch: 0, bearing: 0, dx, dy };
}

/** La camera piatta che mostra il punto guardato nello stesso posto. */
export function cameraOf({ x, y, zoom, dx, dy }: Eye): Camera {
	const world = worldPx(zoom);
	return { x: x - dx / world, y: y - dy / world, zoom };
}

/** Dove cade a schermo un punto che sta `metres` più in alto di quello guardato. */
export function see(p: Point, metres: number, eye: Eye, size: Size): Seen {
	const lat = lngLat(p)[1] * RAD;
	const lat0 = lngLat(eye)[1] * RAD;
	const turned = (p.x - eye.x) * 2 * Math.PI;
	const D = distanceToCamera(size);
	const R = worldPx(eye.zoom) / (2 * Math.PI) / Math.cos(lat0);
	const r = 1 + metres / EARTH_M;
	// Sulla sfera di raggio 1, rispetto al centro: est, nord, su.
	const east = r * Math.cos(lat) * Math.sin(turned);
	const north = r * (Math.sin(lat) * Math.cos(lat0) - Math.cos(lat) * Math.cos(turned) * Math.sin(lat0));
	const up = r * (Math.sin(lat) * Math.sin(lat0) + Math.cos(lat) * Math.cos(turned) * Math.cos(lat0));
	const [sb, cb] = [Math.sin(eye.bearing * RAD), Math.cos(eye.bearing * RAD)];
	const [sp, cp] = [Math.sin(eye.pitch * RAD), Math.cos(eye.pitch * RAD)];
	const x = R * (east * cb - north * sb);
	const y0 = R * (east * sb + north * cb);
	const z0 = R * (up - 1);
	const y = y0 * cp + z0 * sp;
	const depth = D + y0 * sp - z0 * cp;

	// Il globo nasconde il punto se il segmento dalla camera fin lì gli passa dentro.
	const k = D / R;
	const camera = [-k * sp * sb, -k * sp * cb, 1 + k * cp];
	const way = [east - camera[0], north - camera[1], up - camera[2]];
	const s = clamp(-(camera[0] * way[0] + camera[1] * way[1] + camera[2] * way[2]) / (way[0] ** 2 + way[1] ** 2 + way[2] ** 2), 0, 1);
	const closest = Math.hypot(camera[0] + s * way[0], camera[1] + s * way[1], camera[2] + s * way[2]);

	// Alle spalle la divisione ribalterebbe tutto: la profondità si ferma a 1.
	const near = Math.max(depth, 1);
	return {
		x: size.width / 2 + eye.dx + (D * x) / near,
		y: size.height / 2 + eye.dy - (D * y) / near,
		// Un punto più in basso di quello guardato sta dentro la sfera, e non per questo è nascosto.
		visible: depth > 1 && closest >= Math.min(1, r) - 1e-9,
	};
}

/** Di quanto si sposta a schermo ciò che sta `metres` sopra `p`, rispetto al suo piede. */
export function lift(p: Point, metres: number, eye: Eye, size: Size): Point {
	const above = see(p, metres, eye, size);
	const foot = see(p, 0, eye, size);
	return { x: above.x - foot.x, y: above.y - foot.y };
}

const middleOf = (values: number[]) => (Math.min(...values) + Math.max(...values)) / 2;

/** Il raggio del globo a schermo quando si vede tutto, con un po' d'aria intorno. */
const globeRadius = (size: Size, inset: Inset) => Math.min(0.38 * size.width, 0.475 * Math.max(1, size.height - inset.top - inset.bottom));

/** Lo zoom a cui il globo si vede tutto. */
function globeZoom(y: number, size: Size, inset: Inset): number {
	const D = distanceToCamera(size);
	const s = Math.sin(Math.atan(globeRadius(size, inset) / D));
	const R = (s * D) / (1 - s);
	return Math.log2((R * 2 * Math.PI * Math.cos(lngLat({ x: 0, y })[1] * RAD)) / worldPx(0));
}

const WHOLE_TILT = 50;
const WHOLE_MAX_ZOOM = 9;
const WHOLE_STEPS = 24;

/** Di quanti metri un punto a terra sta sopra la quota media di `over`, coi monti alzati: 0 finché non si sa. */
export type Rise = (p: Point, over: readonly Point[]) => number;

/**
 * Tutto ciò che c'è, inclinato. `closest`: più vicino di così non si va. `sway`: di quanti gradi girerà
 * lo sguardo, da una parte e dall'altra: deve starci tutto anche allora, e coi monti di `rise`.
 */
export function wholeEye(
	route: Framed,
	size: Size,
	inset: Inset,
	{ closest = WHOLE_MAX_ZOOM, sway = 0, rise = () => 0 }: { closest?: number; sway?: number; rise?: Rise } = {},
): Eye {
	const over = route.stops.map((stop) => stop.at);
	const points = [...over, ...route.legs.flatMap((leg) => CURVE_SAMPLES.map((t) => curveAt(leg, t)))];
	const heights = points.map((p) => rise(p, over));
	/** L'arco di un aereo, che sta più in alto della sua ombra. */
	const arcs = route.legs.flatMap((leg) => (leg.mode === "aereo" ? CURVE_SAMPLES.map((t) => ({ p: curveAt(leg, t), metres: altitudeAt(leg, t) + rise(curveAt(leg, t), over) })) : []));
	const shift = offsets(size, inset);
	const at = visibleCenter(size, inset);
	const room = { width: Math.max(1, size.width - inset.left - inset.right), height: Math.max(1, size.height - inset.top - inset.bottom) };
	const middle = { x: middleOf(points.map((p) => p.x)), y: middleOf(points.map((p) => p.y)) };
	const whole: Eye = { ...middle, zoom: globeZoom(middle.y, size, inset), pitch: 0, bearing: 0, ...shift, over };

	// Si parte dall'inquadratura piatta e si corregge guardando dove cade davvero ogni punto.
	let { x, y, zoom } = eyeOf(fitRoute(route, size, inset), size, at);
	let best: Eye | null = null;
	// Parte sotto zero: una tappa sola non riempie niente, e deve vincere lo stesso.
	let filled = -1;
	// Sul globo lo stesso zoom è più grande lontano dall'equatore: fra due centri si confrontano i raggi.
	const radius = (eye: Eye) => worldPx(eye.zoom) / Math.cos(lngLat(eye)[1] * RAD);
	for (let i = 0; i < WHOLE_STEPS; i++) {
		zoom = Math.min(zoom, closest);
		const eye: Eye = { x, y, zoom, pitch: tiltAt(zoom, WHOLE_TILT), bearing: 0, ...shift, over };
		const looks = sway === 0 ? [eye] : [-1, 1].map((side): Eye => ({ ...eye, bearing: side * sway * tiltShare(zoom) }));
		const seen = looks.flatMap((look) => points.map((p, j) => see(p, heights[j], look, size)));
		if (seen.some((p) => !p.visible)) {
			zoom -= 0.4;
			continue;
		}
		seen.push(...looks.flatMap((look) => arcs.map(({ p, metres }) => see(p, metres, look, size))));
		const xs = seen.map((p) => p.x);
		const ys = seen.map((p) => p.y);
		const [wide, high] = [Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)];
		const inside =
			Math.min(...xs) >= inset.left - 0.5 &&
			Math.max(...xs) <= size.width - inset.right + 0.5 &&
			Math.min(...ys) >= inset.top - 0.5 &&
			Math.max(...ys) <= size.height - inset.bottom + 0.5;
		// Vince chi riempie di più lo spazio libero, purché non sia più piccolo del globo intero. A pari
		// merito l'ultimo: un punto solo non riempie niente, e ci si avvicina fino a `closest`.
		const fill = Math.max(wide / room.width, high / room.height);
		if (inside && radius(eye) >= radius(whole) && fill >= filled) {
			best = eye;
			filled = fill;
		}
		const world = worldPx(zoom);
		x += (middleOf(xs) - at.x) / world;
		y = clamp(y + (middleOf(ys) - at.y) / world / Math.cos(eye.pitch * RAD), 0.05, 0.95);
		zoom += 0.8 * Math.log2(Math.min(room.width / Math.max(wide, 1e-6), room.height / Math.max(high, 1e-6)));
	}
	return best ?? whole;
}

const STOP_TILT = 48;

/** Una tappa da vicino, inclinata. */
export function stopEye(route: Route, index: number, size: Size, inset: Inset): Eye {
	const next = nextTo(route, index);
	const zoom = next.length > 0 ? clamp(Math.log2((1.66 * shortSide(size, inset)) / Math.min(...next) / worldPx(0)), 2, 12) : 9.5;
	const { x, y } = route.stops[index].at;
	return { x, y, zoom, pitch: tiltAt(zoom, STOP_TILT), bearing: 0, ...offsets(size, inset) };
}

/** Di quante volte si alza il rilievo: tre per un paese, meno da vicino, dove i monti si vedono da sé. */
export function reliefOf(route: Route): number {
	const screen = { width: 414, height: 414 };
	const none = { top: 0, right: 0, bottom: 0, left: 0 };
	const closest = Math.max(0, ...route.stops.flatMap(({ n }, i) => (n === null ? [] : [stopEye(route, i, screen, none).zoom])));
	return lerp(3, 1.2, clamp((closest - 8.5) / 3.5, 0, 1));
}

/** A metà fra due sguardi, girando dalla parte più corta. */
export function blend(from: Eye, to: Eye, t: number): Eye {
	return {
		x: from.x + across(from.x, to.x) * t,
		y: lerp(from.y, to.y, t),
		zoom: lerp(from.zoom, to.zoom, t),
		pitch: lerp(from.pitch, to.pitch, t),
		bearing: from.bearing + turn(from.bearing, to.bearing) * t,
		dx: lerp(from.dx, to.dx, t),
		dy: lerp(from.dy, to.dy, t),
		over: to.over,
	};
}

const HOP_MS = 1400;

/** `hop` con la sua durata: anche il viaggio ci si avvicina così. */
function glide(from: Eye, to: Eye, size: Size, ms: number): EyeMove {
	const way = flight(from, { ...to, x: from.x + across(from.x, to.x) }, size);
	return {
		ms,
		eye: (elapsed) => {
			if (elapsed <= 0) return from;
			if (elapsed >= ms) return to;
			const t = smooth(elapsed / ms);
			const camera = way.camera(t);
			const mixed = blend(from, to, t);
			// Se a metà strada ci si allontana, ci si raddrizza quanto chiede lo zoom; ai capi non cambia niente.
			const usual = lerp(tiltShare(from.zoom), tiltShare(to.zoom), t);
			const share = usual > 0 ? Math.min(1, tiltShare(camera.zoom) / usual) : 1;
			return { ...mixed, ...camera, pitch: mixed.pitch * share };
		},
	};
}

/** Fra due sguardi lontani: come `flight()`, e intanto si gira e si inclina. */
export function hop(from: Eye, to: Eye, size: Size): EyeMove {
	return glide(from, to, size, HOP_MS);
}

const DESCENT_WAIT = 500;
const DESCENT_MS = 3600;
/** Quando il globo ha finito di girare, in parti della discesa: di solito, e al più presto. */
const DESCENT_TURNED = 0.82;
const DESCENT_TURNED_LEAST = 0.5;
const DESCENT_SAMPLES = Array.from({ length: 40 }, (_, i) => (i + 1) / 40);

/** Dal mondo al viaggio: il globo sta fermo un attimo, gira, si avvicina. */
export function descent(to: Eye, size: Size, inset: Inset): EyeMove {
	const [longitude, latitude] = lngLat(to);
	const y = mercator(latitude * 0.84, longitude).y;
	// Non `blend`: deve girare sempre verso est, anche dove l'altra parte sarebbe più corta.
	const from: Eye = { x: to.x - 142 / 360, y, zoom: globeZoom(y, size, inset), pitch: 0, bearing: 0, ...offsets(size, inset) };
	const at = (part: number, turned: number): Eye => {
		const g = sine(Math.min(1, part / turned));
		const z = smooth(Math.max(0, (part - 0.28) / 0.72));
		return { ...blend(from, to, z), x: lerp(from.x, to.x, g), y: lerp(from.y, to.y, g) };
	};
	// Il viaggio resta in vista mentre cresce: più ci si avvicina, prima il globo finisce di girare.
	const room = Math.max(globeRadius(size, inset), 0.45 * (size.width - inset.left - inset.right));
	const strays = (turned: number) => DESCENT_SAMPLES.some((part) => Math.abs(see(to, 0, at(part, turned), size).x - size.width / 2 - to.dx) > room);
	let turned = DESCENT_TURNED;
	while (turned > DESCENT_TURNED_LEAST && strays(turned)) turned -= 0.02;
	const ms = DESCENT_WAIT + DESCENT_MS;
	return {
		ms,
		eye: (elapsed) => (elapsed >= ms ? to : at(clamp((elapsed - DESCENT_WAIT) / DESCENT_MS, 0, 1), turned)),
	};
}

/** Il verso da un punto a un altro, in gradi da nord verso est. */
const towards = (a: Point, b: Point) => Math.atan2(b.y - a.y, b.x - a.x) / RAD + 90;
const course = (leg: Leg, t: number, backwards: boolean) => headingAt(leg, t, backwards) + 90;

/** La distanza sul cerchio massimo, in metri. */
function metresBetween(a: Point, b: Point): number {
	const [from, to] = [lngLat(a), lngLat(b)];
	const half =
		Math.sin(((to[1] - from[1]) * RAD) / 2) ** 2 +
		Math.cos(from[1] * RAD) * Math.cos(to[1] * RAD) * Math.sin(((to[0] - from[0]) * RAD) / 2) ** 2;
	return 2 * EARTH_M * Math.asin(Math.min(1, Math.sqrt(half)));
}

/** Un mezzo esce dal numero quando ci si è quasi arrivati: da qui, in parti dell'avvicinamento. */
const OUT_FROM = 0.55;

/** La strada di un mezzo nel tempo: `x` è la parte del tempo passata, `done` quella di strada. */
function wayOf(leg: Leg, backwards: boolean) {
	const along = (x: number) => 0.75 * sine(x) + 0.25 * x;
	const onLeg = (done: number) => (backwards ? 1 - done : done);
	const heading = (x: number) => course(leg, onLeg(along(x)), backwards);

	/** Il mezzo a `elapsed`: parte a `leaves` e corre per `ms`. `null` prima che esca e dopo che è rientrato. */
	const vehicle = (elapsed: number, leaves: number, ms: number): Vehicle | null => {
		const x = clamp((elapsed - leaves) / ms, 0, 1);
		const done = along(x);
		// Esce crescendo mentre ci si avvicina, rientra nell'ultimo ventesimo della strada.
		const out = clamp((elapsed / leaves - OUT_FROM) / (1 - OUT_FROM), 0, 1);
		const scale = elapsed < leaves ? easeOut(out) : Math.min(1, (1 - x) / 0.05);
		if (scale <= 0 || elapsed >= leaves + ms) return null;
		const plane = leg.mode === "aereo";
		const h = 1e-3;
		const [before, after] = [Math.max(0, x - h), Math.min(1, x + h)];
		const rate = turn(heading(before), heading(after)) / (after - before);
		return {
			t: onLeg(done),
			done,
			heading: course(leg, onLeg(done), backwards),
			metres: altitudeAt(leg, onLeg(done)),
			scale,
			climb: plane ? 24 * Math.cos(Math.PI * done) : 0,
			roll: plane ? clamp(0.12 * rate, -24, 24) * Math.max(0, Math.min(1, x / 0.1, (1 - x) / 0.1)) : 0,
		};
	};
	return { along, onLeg, heading, vehicle };
}

/** La quota del volo nel punto `t` della tratta, in metri. A terra 0. */
export function altitudeAt(leg: Leg, t: number): number {
	if (leg.mode !== "aereo") return 0;
	// Esagerata apposta: con quella vera l'arco non si vedrebbe.
	const top = Math.min(0.34 * metresBetween(leg.start, leg.end), 1_200_000);
	return top * Math.max(0, Math.sin(Math.PI * t)) ** 0.8;
}

/** Come si segue un mezzo: `reach` è quante volte il lato corto è lunga la tratta ai capi. */
const GROUND = { ms: 4200, reach: 2.52, dip: 0.25, side: 58, follow: 1, pitch: 64 };
/** `follow` 0,44: con l'arco dell'aereo di questa mappa, di più la camera girerebbe di 80°. */
const AIR = { ms: 3600, reach: 1.31, dip: 0.65, side: 48, follow: 0.44, pitch: 60 };
const SETTLE_MS = 900;

export function journey(from: Eye, leg: Leg, backwards: boolean, size: Size, inset: Inset): Journey {
	const plane = leg.mode === "aereo";
	const style = plane ? AIR : GROUND;
	const shift = offsets(size, inset);
	const short = shortSide(size, inset);
	const length = Math.hypot(leg.end.x - leg.start.x, leg.end.y - leg.start.y);
	const ends = clamp(Math.log2((style.reach * short) / length / worldPx(0)), 1.2, 12);
	const [first, last] = backwards ? [leg.end, leg.start] : [leg.start, leg.end];
	const chord = towards(first, last);

	const { along, onLeg, heading, vehicle } = wayOf(leg, backwards);

	/** Lo sguardo durante il viaggio; `x` è la parte del tempo passata. */
	const following = (x: number): Eye => {
		const t = along(x);
		const zoom = ends - style.dip * Math.max(0, Math.sin(Math.PI * t)) ** 0.7;
		const eye: Eye = {
			...curveAt(leg, onLeg(Math.min(1, t + 0.04))),
			zoom,
			pitch: tiltAt(zoom, style.pitch),
			bearing: chord + style.follow * turn(chord, heading(x)) + style.side - 26 * t,
			...shift,
		};
		// L'aereo sta in alto: si abbassa lo sguardo perché resti in mezzo.
		if (!plane) return eye;
		return { ...eye, dy: eye.dy - 0.4 * lift(curveAt(leg, onLeg(t)), altitudeAt(leg, onLeg(t)), eye, size).y };
	};

	const begin = following(0);
	const gap = Math.hypot(across(from.x, begin.x), begin.y - from.y) * worldPx(from.zoom);
	const far = Math.abs(begin.zoom - from.zoom) > 1.2 || gap > short || Math.abs(turn(from.bearing, begin.bearing)) > 90;
	const approach = glide(from, begin, size, far ? 1500 : 1000);
	const leaves = approach.ms;
	const arrives = leaves + style.ms;
	const ms = arrives + SETTLE_MS;
	const landed = following(1);
	const rest: Eye = { ...last, zoom: landed.zoom + 0.2, pitch: tiltAt(landed.zoom + 0.2, STOP_TILT), bearing: landed.bearing, ...shift };

	return {
		ms,
		leaves,
		arrives,
		vehicle: (elapsed) => vehicle(elapsed, leaves, style.ms),
		eye: (elapsed) => {
			if (elapsed <= leaves) return approach.eye(elapsed);
			if (elapsed <= arrives) return following((elapsed - leaves) / style.ms);
			return elapsed >= ms ? rest : blend(landed, rest, easeOut((elapsed - arrives) / SETTLE_MS));
		},
	};
}

/**
 * Tutto l'itinerario: dal mondo al viaggio, poi una tratta alla volta col suo mezzo, e di nuovo il
 * viaggio. Se comincia da casa, dal mondo si scende sulla sua prima tratta.
 */
export interface Tour extends EyeMove {
	/** Quando si attraversa il mondo di passaggio: i riquadri dei livelli in mezzo arriverebbero a movimento finito. */
	passes: (readonly [from: number, to: number])[];
	/** Una per tratta: quale, quando ci si va, quando il mezzo parte, quando arriva. */
	rides: { leg: number; starts: number; leaves: number; arrives: number }[];
	/** Dove si sta per arrivare, e da quando i numeri sono abbastanza lontani fra loro da scriverci i nomi. `ride` manca quando si torna a tutto il viaggio. */
	views: { at: number; from: Eye; ride?: number }[];
	/** Il mezzo di una tratta: `null` prima che esca e dopo che è rientrato. */
	vehicle: (ride: number, elapsed: number) => Vehicle | null;
}

const TOUR_GROUND_MS = 2200;
const TOUR_AIR_MS = 2600;
/** Fin dove ci si avvicina: due tappe a pochi chilometri si staccano già bene. */
const TOUR_CLOSEST = 12;
/** Di quanti gradi gira lo sguardo mentre il mezzo va. Il nord resta in alto: fra una tratta e l'altra ci si perderebbe. */
const TOUR_SWAY = 6;
/** Prima della prima tratta: il viaggio intero, o lei col mezzo che esce, se ci si è già scesi sopra. */
const TOUR_HOLD_MS = 500;
const TOUR_BACK_MS = 1400;
/** Con tante tratte si va più in fretta, ma non più di così. */
const TOUR_MOST_MS = 15_000;
const TOUR_FASTEST = 0.6;
/** Di quanto può correre la camera in un millesimo di secondo, in pixel e in livelli di zoom. */
const CALM_PX = 42 / 16;
const CALM_ZOOM = 0.19 / 16;
const CALM_SAMPLES = 48;

/** Il tempo che ci vuole, come minimo, fra due sguardi: da una via di Osaka all'Eurasia il mondo schizzerebbe via. */
function calm(from: Eye, to: Eye, size: Size): number {
	const { eye } = glide(from, to, size, CALM_SAMPLES);
	let most = 0;
	for (let i = 1; i <= CALM_SAMPLES; i++) {
		const [a, b] = [eye(i - 1), eye(i)];
		const px = Math.hypot(across(a.x, b.x), b.y - a.y) * worldPx(Math.min(a.zoom, b.zoom));
		most = Math.max(most, px / CALM_PX, Math.abs(b.zoom - a.zoom) / CALM_ZOOM);
	}
	return most * CALM_SAMPLES;
}

/** Da questo zoom in giù in un riquadro c'è un pezzo di mondo, e pesa anche mezzo megabyte. */
const WORLD_ZOOM = 3;
const PASS_SAMPLES = 96;

/** Uno spostamento che comincia a `starts`: da quando guarda il mondo da lontano, fino al livello di zoom dove arriva. */
function passage({ ms, eye }: EyeMove, starts: number): Tour["passes"] {
	const level = (elapsed: number) => Math.floor(eye(elapsed).zoom);
	const times = Array.from({ length: PASS_SAMPLES + 1 }, (_, i) => (i / PASS_SAMPLES) * ms);
	const from = times.find((time) => level(time) < WORLD_ZOOM && level(time) !== level(ms));
	return from === undefined ? [] : [[starts + from, starts + (times.find((time) => time > from && level(time) === level(ms)) ?? ms)]];
}

/**
 * Di ogni tratta si vedono sempre i due capi: è così che si capisce chi va dove, anche se nel viaggio
 * intero sono vicini. Con `legs` se ne fanno solo alcune, e con `from` si parte da lì, senza il mondo.
 */
export function tour(route: Route, whole: Eye, size: Size, inset: Inset, { rise, legs, from }: { rise?: Rise; legs?: readonly number[]; from?: Eye } = {}): Tour {
	const plans = (legs ?? [...route.legs.keys()]).map((i) => {
		const leg = route.legs[i];
		const eye = wholeEye({ stops: [route.stops[leg.from], route.stops[leg.to]], legs: [leg] }, size, inset, { closest: TOUR_CLOSEST, sway: TOUR_SWAY, rise });
		// Sul globo intero non si gira: si vedrebbe la Terra dondolare.
		const sway = (leg.end.x < leg.start.x ? -TOUR_SWAY : TOUR_SWAY) * tiltShare(eye.zoom);
		const look = (x: number): Eye => ({ ...eye, bearing: lerp(-sway, sway, sine(x)) });
		return { leg: i, eye, look, ms: leg.mode === "aereo" ? TOUR_AIR_MS : TOUR_GROUND_MS, vehicle: wayOf(leg, false).vehicle };
	});
	/** Chi parte da casa è lontano da tutto il viaggio: ci si scende sopra, e il mezzo esce subito. */
	const away = !from && plans.length > 0 && route.stops[route.legs[plans[0].leg].from].n === null;
	const lands = from ? null : away ? plans[0].look(0) : whole;
	const globe = lands ? descent(lands, size, inset) : { ms: 0, eye: () => whole };
	if (plans.length === 0) return { ...globe, passes: passage(globe, 0), rides: [], views: [], vehicle: () => null };
	/** Da dove si parte per ogni tratta. */
	const before = [from ?? lands ?? whole, ...plans.map(({ look }) => look(1))];
	/** Più è lontana, e più lo zoom cambia, più ci si mette. */
	const nears = plans.map(({ eye }, i) => {
		const last = before[i];
		const far = (Math.hypot(across(last.x, eye.x), eye.y - last.y) * worldPx(Math.min(last.zoom, eye.zoom))) / shortSide(size, inset);
		return clamp(600 + 170 * Math.abs(eye.zoom - last.zoom) + 400 * far, 800, 1700);
	});
	const pace = clamp(TOUR_MOST_MS / plans.reduce((sum, { ms }, i) => sum + nears[i] + ms, 0), TOUR_FASTEST, 1);

	let clock = globe.ms + (from || away ? 0 : TOUR_HOLD_MS);
	const steps = plans.map((plan, i) => {
		const starts = clock;
		const look = plan.look(0);
		const near = glide(before[i], look, size, away && i === 0 ? TOUR_HOLD_MS : Math.max(nears[i] * pace, calm(before[i], look, size)));
		const leaves = starts + near.ms;
		const arrives = (clock = leaves + plan.ms * pace);
		return { ...plan, starts, leaves, arrives, near };
	});
	const last = before[plans.length];
	const back = glide(last, whole, size, Math.max(TOUR_BACK_MS, calm(last, whole, size)));
	return {
		ms: clock + back.ms,
		passes: [...passage(globe, 0), ...steps.flatMap(({ near, starts }) => passage(near, starts)), ...passage(back, clock)],
		rides: steps.map(({ leg, starts, leaves, arrives }) => ({ leg, starts, leaves, arrives })),
		views: [...steps.map(({ starts, near, eye }, ride) => ({ at: starts + OUT_FROM * near.ms, from: eye, ride })), { at: clock + OUT_FROM * back.ms, from: whole }],
		vehicle: (ride, elapsed) => {
			const { starts, leaves, arrives, vehicle } = steps[ride];
			return elapsed < starts ? null : vehicle(elapsed - starts, leaves - starts, arrives - leaves);
		},
		eye: (elapsed) => {
			if (lands && elapsed <= globe.ms) return globe.eye(elapsed);
			const step = steps.findLast(({ starts }) => elapsed >= starts);
			if (!step) return whole;
			if (elapsed <= step.leaves) return step.near.eye(elapsed - step.starts);
			if (elapsed <= step.arrives) return step.look((elapsed - step.leaves) / (step.arrives - step.leaves));
			return back.eye(elapsed - clock);
		},
	};
}

// ── i mezzi ────────────────────────────────────────────────────────────────

/** Quelli di carta. Gli altri, e una strada di cui non si sa il mezzo, hanno il disco della mappa piatta. */
export const isPaper = (mode: StopMode | null): boolean => mode === "aereo" || mode === "treno" || mode === "autobus";

/** Quanto distano le carrozze lungo la strada, in pixel. */
const CARRIAGE_PX = 39;

/**
 * I pezzi di un mezzo che va a terra, ognuno sul suo punto della strada, dal più lontano. L'autobus è
 * uno solo; il treno ha tre carrozze, che escono dal numero e ci rientrano una alla volta.
 */
export function convoy(leg: Leg, vehicle: Vehicle, backwards: boolean, eye: Eye): { part: Part; t: number; heading: number }[] {
	if (leg.mode === "autobus") return [{ part: "bus", t: vehicle.t, heading: vehicle.heading }];
	const step = CARRIAGE_PX / (Math.hypot(leg.end.x - leg.start.x, leg.end.y - leg.start.y) * worldPx(eye.zoom));
	const away = { x: Math.sin(eye.bearing * RAD), y: -Math.cos(eye.bearing * RAD) };
	return [1, 0, -1]
		.flatMap((k) => {
			const done = vehicle.done + k * step;
			if (done <= 0.004 || done >= 0.996) return [];
			const t = backwards ? 1 - done : done;
			const p = curveAt(leg, t);
			const part: Part = k === 0 ? "carriage" : "locomotive";
			return [{ part, t, heading: course(leg, t, backwards) + (k < 0 ? 180 : 0), far: p.x * away.x + p.y * away.y }];
		})
		.sort((a, b) => b.far - a.far)
		.map(({ part, t, heading }) => ({ part, t, heading }));
}

/** Un punto del modello: avanti, a destra, in su. */
type Corner = readonly [number, number, number];

interface Model {
	/** `dark`: i vetri, e le ruote, disegnati sopra la loro faccia. */
	faces: readonly { points: readonly Corner[]; dark?: readonly (readonly Corner[])[] }[];
	shadow: readonly Corner[];
}

const NOSE: Corner = [24, 0, 0];
const LEFT_WING: Corner = [-17, -18, 5];
const RIGHT_WING: Corner = [-17, 18, 5];
const LEFT_FOLD: Corner = [-13, -2.6, 0];
const RIGHT_FOLD: Corner = [-13, 2.6, 0];
const KEEL: Corner = [-15, 0, -9];

/** L'aereo di carta. */
const PLANE: Model = {
	faces: [[NOSE, LEFT_WING, LEFT_FOLD], [NOSE, RIGHT_FOLD, RIGHT_WING], [NOSE, LEFT_FOLD, KEEL], [NOSE, KEEL, RIGHT_FOLD]].map((points) => ({ points })),
	shadow: [NOSE, [-17, -18, 0], [-13, 0, 0], [-17, 18, 0]],
};

/** Un vetro su una fiancata: da `a` a `b` nella lunghezza, da `low` a `high` in altezza. */
const pane = (a: number, b: number, r: number, low: number, high: number): Corner[] => [[a, r, low], [b, r, low], [b, r, high], [a, r, high]];

/** Una carrozza; la motrice ha il muso spiovente, col suo vetro. */
function wagon(nose: boolean): Model {
	const [w, h, L] = [5.2, 9.5, 16];
	const end = nose ? L - 15 : L;
	const low = nose ? 2.6 : h;
	const side = (r: number) => ({
		points: [[-L, r, 0], [L, r, 0], [L, r, low], [end, r, h], [-L, r, h]] as Corner[],
		dark: [pane(-L + 1.5, end - 1.5, r, 5, 7.4)],
	});
	const faces: Model["faces"] = [
		side(-w),
		side(w),
		{ points: [[-L, -w, h], [end, -w, h], [end, w, h], [-L, w, h]] },
		{ points: [[-L, -w, 0], [-L, w, 0], [-L, w, h], [-L, -w, h]] },
		{ points: [[L, -w, 0], [L, w, 0], [L, w, low], [L, -w, low]] },
	];
	const shadow: Corner[] = [[-L - 1, -w - 2, 0], [L + 1, -w - 2, 0], [L + 1, w + 2, 0], [-L - 1, w + 2, 0]];
	if (!nose) return { faces, shadow };
	const slope = (t: number, r: number): Corner => [end + 15 * t, r, h - (h - low) * t];
	const glass = [slope(0.14, -w + 1.3), slope(0.46, -w + 1.3), slope(0.46, w - 1.3), slope(0.14, w - 1.3)];
	return { faces: [...faces, { points: [[end, -w, h], [L, -w, low], [L, w, low], [end, w, h]], dark: [glass] }], shadow };
}

/** L'autobus: è solo, e più grande di una carrozza, coi finestrini uno per uno, il parabrezza e le ruote. */
function bus(): Model {
	const [w, h, L, floor] = [8.4, 16.8, 21, 2.2];
	const wheel = (a: number, r: number) => Array.from({ length: 8 }, (_, i): Corner => [a + 3.8 * Math.cos((i * Math.PI) / 4), r, 3.8 + 3.8 * Math.sin((i * Math.PI) / 4)]);
	const side = (r: number) => ({
		points: [[-L, r, floor], [L, r, floor], [L, r, h], [-L, r, h]] as Corner[],
		dark: [...[-18.8, -9.2, 0.4, 10].map((a) => pane(a, a + 7.8, r, 8.4, 13.7)), wheel(-12, r), wheel(12, r)],
	});
	const across = (a: number, low: number, high: number, r: number): Corner[] => [[a, -r, low], [a, r, low], [a, r, high], [a, -r, high]];
	return {
		faces: [
			side(-w),
			side(w),
			{ points: [[-L, -w, h], [L, -w, h], [L, w, h], [-L, w, h]] },
			{ points: across(-L, floor, h, w), dark: [across(-L, 9.2, 13.7, w - 2.2)] },
			{ points: across(L, floor, h, w), dark: [across(L, 7, 14.6, w - 1.3)] },
		],
		shadow: [[-L - 1, -w - 2, 0], [L + 1, -w - 2, 0], [L + 1, w + 2, 0], [-L - 1, w + 2, 0]],
	};
}

const MODELS: Record<Part, Model> = { plane: PLANE, locomotive: wagon(true), carriage: wagon(false), bus: bus() };

/** Da dove viene la luce: est, nord, su. Fissa sul mondo, così girando le facce cambiano. */
const SUN: Corner = [-0.5, 0.25, 0.83];

const dot = (a: Corner, b: Corner) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Gira un punto del modello secondo il verso: est, nord, su. */
const headed = ([a, r, u]: Corner, heading: number): Corner => {
	const [s, c] = [Math.sin(heading * RAD), Math.cos(heading * RAD)];
	return [a * s + r * c, a * c - r * s, u];
};

/** Un punto del mondo del modello sullo schermo, intorno alla posa. */
function project([e, n, u]: Corner, pose: Pose, eye: Pick<Eye, "pitch" | "bearing">): Point {
	const [sb, cb] = [Math.sin(eye.bearing * RAD), Math.cos(eye.bearing * RAD)];
	const [sp, cp] = [Math.sin(eye.pitch * RAD), Math.cos(eye.pitch * RAD)];
	return { x: pose.x + (e * cb - n * sb) * pose.scale, y: pose.y - ((e * sb + n * cb) * cp + u * sp) * pose.scale };
}

/** Le facce di un pezzo, dalla più lontana alla più vicina. */
export function facesOf(part: Part, pose: Pose, eye: Pick<Eye, "pitch" | "bearing">): Face[] {
	const [sr, cr] = [Math.sin(pose.roll * RAD), Math.cos(pose.roll * RAD)];
	const [sc, cc] = [Math.sin(pose.climb * RAD), Math.cos(pose.climb * RAD)];
	// Prima il rollio, poi il muso, poi il verso.
	const world = ([a, r, u]: Corner): Corner => {
		const right = r * cr + u * sr;
		const up = u * cr - r * sr;
		return headed([a * cc - up * sc, right, a * sc + up * cc], pose.heading);
	};
	const sp = Math.sin(eye.pitch * RAD);
	const view: Corner = [-sp * Math.sin(eye.bearing * RAD), -sp * Math.cos(eye.bearing * RAD), Math.cos(eye.pitch * RAD)];

	return MODELS[part].faces
		.map((face) => {
			const corners = face.points.map(world);
			const [p, q, r] = corners;
			const [u, v] = [[q[0] - p[0], q[1] - p[1], q[2] - p[2]], [r[0] - p[0], r[1] - p[1], r[2] - p[2]]];
			const normal: Corner = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
			// Sono fogli senza un dentro: conta il lato che guarda chi guarda.
			const facing = (dot(normal, view) < 0 ? -1 : 1) / (Math.hypot(...normal) || 1);
			const light = clamp(0.22 + 0.85 * Math.max(0, facing * dot(normal, SUN)), 0, 1);
			const depth = corners.reduce((sum, corner) => sum + dot(corner, view), 0) / corners.length;
			const flat = (points: readonly Corner[], glass: boolean): Face => ({ points: points.map((corner) => project(corner, pose, eye)), light, glass });
			return { depth, drawn: [flat(corners, false), ...(face.dark ?? []).map((points) => flat(points.map(world), true))] };
		})
		.sort((a, b) => a.depth - b.depth)
		.flatMap((face) => face.drawn);
}

/** La sua ombra a terra. */
export function shadowOf(part: Part, pose: Pose, eye: Pick<Eye, "pitch" | "bearing">): Point[] {
	return MODELS[part].shadow.map((corner) => project(headed(corner, pose.heading), pose, eye));
}

/** Un numero, o qualunque cosa su cui la strada non passa. */
export interface Hole extends Point {
	radius: number;
}

/** Un punto della strada; `size` è quanto è grande, da 0 a 1. */
export interface Dot extends Point {
	size: number;
}

/** Metà della distanza fra due punti: sotto, in mezzo non ne nasce un altro; sopra, per questi pixel cresce. */
const DOT_HALF = 5.5;
const DOT_GROW = 2.5;
const DOT_MARGIN = 40;
/** Quante volte si divide sempre; fin dove si cerca il bordo di ciò che non si vede; e i due tetti. */
const DOT_SURE = 4;
const DOT_EDGE = 9;
const DOT_DEEPEST = 32;
const DOT_CALLS = 3000;

/**
 * La strada a schermo, a puntini. Stanno fermi sul terreno: girando la mappa non scivolano, e
 * avvicinandosi ne nascono altri in mezzo, crescendo. `place` dice dove cade il punto `t` della tratta, o
 * `null` se non si vede; `drawn` è quanta se n'è già disegnata.
 */
export function roadDots(place: (t: number) => Point | null, size: Size, holes: readonly Hole[], drawn = 1): Dot[] {
	const dots: Dot[] = [];
	const offScreen = (a: Point, b: Point, margin: number) =>
		Math.max(a.x, b.x) < -margin || Math.min(a.x, b.x) > size.width + margin || Math.max(a.y, b.y) < -margin || Math.min(a.y, b.y) > size.height + margin;
	// Per livelli, non in profondità: se si arriva al tetto manca il dettaglio, non metà della strada.
	const spans = [{ from: 0, to: 1, a: place(0), b: place(1), level: 0 }];
	for (let i = 0; i < spans.length && i < DOT_CALLS; i++) {
		const { from, to, a, b, level } = spans[i];
		const sure = level < DOT_SURE;
		const apart = a && b ? Math.hypot(b.x - a.x, b.y - a.y) / 2 : null;
		// ⚡ Dove un puntino non può esserci non si chiede nemmeno dove cade: è ciò che costa. Fuori dallo schermo
		// ci vuole mezza lunghezza di margine: la strada curva, e fra due capi fuori può rientrare.
		if (!sure && (from >= drawn || (apart !== null && (apart < DOT_HALF || offScreen(a!, b!, DOT_MARGIN + apart))))) continue;
		const t = (from + to) / 2;
		const p = place(t);
		const seenEnd = a ?? b;
		// Lo spazio è la distanza dai capi che si vedono.
		const half = apart ?? (p && seenEnd ? Math.hypot(p.x - seenEnd.x, p.y - seenEnd.y) : Infinity);
		const grown = clamp((half - DOT_HALF) / DOT_GROW, 0, 1);
		if (p && grown > 0 && t <= drawn && !offScreen(p, p, DOT_MARGIN) && !holes.some((hole) => Math.hypot(hole.x - p.x, hole.y - p.y) < hole.radius)) {
			dots.push({ x: p.x, y: p.y, size: grown });
		}
		// Dove è tutto nascosto un bordo non c'è: cercandolo, un volo dietro il globo costava più di tutto il resto.
		if (sure || (level < DOT_DEEPEST && (apart !== null || (level < DOT_EDGE && (a || b || p))))) {
			spans.push({ from, to: t, a, b: p, level: level + 1 }, { from: t, to, a: p, b, level: level + 1 });
		}
	}
	return dots;
}
