import type { Point } from "@/lib/stops-motion";
import type { StopMode, TripStop } from "@/lib/trip-stops";

/**
 * La mappa delle tappe (#320), la parte che si calcola: dove cade ogni numero, come si inquadra
 * il viaggio, le curve fra una tappa e l'altra, il volo della camera. Senza DOM e senza la
 * libreria della mappa: i numeri stanno al loro posto anche prima che arrivi, e anche se non arriva.
 *
 * Le posizioni sono nella proiezione di Mercatore, con il mondo largo 1: x da ovest a est, y da
 * nord a sud. A uno zoom `z` il mondo è largo `512 · 2^z` pixel, come nella libreria.
 *
 * Misure e tempi: `docs/design/schede/viaggi-movimento.md` § 4.
 */

const WORLD_PX = 512;
/** Oltre, Mercatore va all'infinito: è il limite di ogni mappa a riquadri. */
const MAX_LATITUDE = 85.05;
/** Una tappa sola, o due vicinissime: si vede la città con ciò che ha intorno, non la via. */
const MAX_FIT_ZOOM = 9;
const MAX_STOP_ZOOM = 11;
/** Di quanto ci si avvicina, almeno, toccando una tappa: 1,9 volte. */
const STOP_CLOSER = Math.log2(1.9);

export interface Camera {
	/** Il centro. */
	x: number;
	y: number;
	zoom: number;
}

export interface Size {
	width: number;
	height: number;
}

export interface Inset {
	top: number;
	right: number;
	bottom: number;
	left: number;
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const worldPx = (zoom: number) => WORLD_PX * 2 ** zoom;

// ── i punti ────────────────────────────────────────────────────────────────

export function mercator(latitude: number, longitude: number): Point {
	const sin = Math.sin((clamp(latitude, -MAX_LATITUDE, MAX_LATITUDE) * Math.PI) / 180);
	return { x: longitude / 360 + 0.5, y: 0.5 - Math.log((1 + sin) / (1 - sin)) / (4 * Math.PI) };
}

export function lngLat({ x, y }: Point): [longitude: number, latitude: number] {
	return [(x - 0.5) * 360, (Math.atan(Math.sinh(Math.PI * (1 - 2 * y))) * 180) / Math.PI];
}

/** Una tappa sulla mappa. `n` è il numero dell'elenco: una senza punto lascia un buco. */
export interface MapStop {
	id: string;
	n: number;
	place: string;
	at: Point;
	/** Di quanto si sposta il numero, in pixel: due tappe nello stesso posto stanno affiancate. */
	fan: number;
	/** Quante tappe sono qui: 1, o di più se si torna. */
	together: number;
	/** Il nome si scrive una volta sola per posto, accanto all'ultimo numero. */
	named: boolean;
}

export interface Leg {
	/** Posizioni in `Route.stops`. */
	from: number;
	to: number;
	/** Il mezzo, solo se le due tappe si seguono davvero: con una senza punto in mezzo non si sa. */
	mode: StopMode | null;
	start: Point;
	bend: Point;
	end: Point;
}

export interface Route {
	stops: MapStop[];
	legs: Leg[];
}

/** Accanto a quale numero è scritto il nome del posto di una tappa: il suo, o l'ultimo se ci si torna. */
export const nameHolder = (stops: readonly MapStop[], index: number): number => stops.findIndex((stop) => stop.named && near(stop.at, stops[index].at));

type Placed = Pick<TripStop, "id" | "place" | "latitude" | "longitude" | "arrival_mode">;

export const hasPoint = <T extends Pick<TripStop, "latitude" | "longitude">>(stop: T): stop is T & { latitude: number; longitude: number } =>
	stop.latitude !== null && stop.longitude !== null;

/** Circa due chilometri: sotto, è lo stesso posto. */
const SAME_PLACE = 5e-5;
const FAN_PX = 26;
const near = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y) < SAME_PLACE;

export function tripRoute(all: readonly Placed[]): Route {
	const placed = all.flatMap((stop, i) => (hasPoint(stop) ? [{ stop, i }] : []));
	const points: Point[] = [];
	for (const { stop } of placed) {
		const at = mercator(stop.latitude, stop.longitude);
		// Dalla parte più corta del mondo: Tokyo–Los Angeles attraversa il Pacifico, non l'Europa.
		const last = points.at(-1);
		points.push(last ? { x: at.x + Math.round(last.x - at.x), y: at.y } : at);
	}
	const stops = placed.map(({ stop, i }, j): MapStop => {
		const here = points.flatMap((p, k) => (near(p, points[j]) ? [k] : []));
		const place = here.indexOf(j);
		return {
			id: stop.id,
			n: i + 1,
			place: stop.place,
			at: points[j],
			fan: (place - (here.length - 1) / 2) * FAN_PX,
			together: here.length,
			named: place === here.length - 1,
		};
	});
	const legs = stops.slice(1).flatMap((stop, j): Leg[] => {
		const start = stops[j].at;
		if (near(start, stop.at)) return [];
		const mode = placed[j + 1].i === placed[j].i + 1 ? placed[j + 1].stop.arrival_mode : null;
		return [{ from: j, to: j + 1, mode, start, bend: bendOf(start, stop.at, mode), end: stop.at }];
	});
	return { stops, legs };
}

/** Quanto si incurva la strada, in parti della distanza: verso l'alto, e l'aereo di più e di lato. */
const BOW = 0.16;
const BOW_PLANE = 0.42;

function bendOf(a: Point, b: Point, mode: StopMode | null): Point {
	const middle = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
	const length = Math.hypot(b.x - a.x, b.y - a.y);
	if (mode !== "aereo") return { x: middle.x, y: middle.y - length * BOW };
	// Di lato alla rotta, dalla parte che sale.
	const side = b.x > a.x ? 1 : -1;
	return { x: middle.x + (b.y - a.y) * side * BOW_PLANE, y: middle.y - (b.x - a.x) * side * BOW_PLANE };
}

export function curveAt({ start, bend, end }: Pick<Leg, "start" | "bend" | "end">, t: number): Point {
	const u = 1 - t;
	return {
		x: u * u * start.x + 2 * u * t * bend.x + t * t * end.x,
		y: u * u * start.y + 2 * u * t * bend.y + t * t * end.y,
	};
}

/** Il verso della strada in quel punto, in gradi: 0 è verso destra. */
export function headingAt({ start, bend, end }: Leg, t: number, backwards = false): number {
	const x = (1 - t) * (bend.x - start.x) + t * (end.x - bend.x);
	const y = (1 - t) * (bend.y - start.y) + t * (end.y - bend.y);
	return (Math.atan2(y, x) * 180) / Math.PI + (backwards ? 180 : 0);
}

// ── la camera ──────────────────────────────────────────────────────────────

export function toScreen(p: Point, camera: Camera, size: Size): Point {
	const world = worldPx(camera.zoom);
	return { x: (p.x - camera.x) * world + size.width / 2, y: (p.y - camera.y) * world + size.height / 2 };
}

/** La camera che porta `p` in quel punto dello schermo. */
export function cameraWith(p: Point, screen: Point, zoom: number, size: Size): Camera {
	const world = worldPx(zoom);
	return keepInWorld({ x: p.x - (screen.x - size.width / 2) / world, y: p.y - (screen.y - size.height / 2) / world, zoom }, size);
}

/** Il mondo riempie sempre l'altezza, come fa la libreria: senza, i numeri e la mappa divergono. */
export function keepInWorld(camera: Camera, { height }: Size): Camera {
	const zoom = Math.max(camera.zoom, Math.log2(height / WORLD_PX));
	const half = Math.min(0.5, height / 2 / worldPx(zoom));
	return { x: camera.x, y: clamp(camera.y, half, 1 - half), zoom };
}

/** La libreria riporta la longitudine fra −180 e 180; il viaggio può stare un giro più in là. */
export function nearestWorld<C extends Camera>(camera: C, { stops }: Route): C {
	if (stops.length === 0) return camera;
	const xs = stops.map((stop) => stop.at.x);
	const middle = (Math.min(...xs) + Math.max(...xs)) / 2;
	return { ...camera, x: camera.x + Math.round(middle - camera.x) };
}

/** Il centro di ciò che si vede: un pannello copre il resto. */
export const visibleCenter = ({ width, height }: Size, inset: Inset): Point => ({
	x: (inset.left + width - inset.right) / 2,
	y: (inset.top + height - inset.bottom) / 2,
});

const CURVE_SAMPLES = [0.25, 0.5, 0.75];

/** Tutto il viaggio, curve comprese. */
export function fitRoute({ stops, legs }: Route, size: Size, inset: Inset): Camera {
	const points = [...stops.map((stop) => stop.at), ...legs.flatMap((leg) => CURVE_SAMPLES.map((t) => curveAt(leg, t)))];
	const xs = points.map((p) => p.x);
	const ys = points.map((p) => p.y);
	const [left, right, top, bottom] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
	const room = { width: Math.max(1, size.width - inset.left - inset.right), height: Math.max(1, size.height - inset.top - inset.bottom) };
	const scale = Math.min(room.width / Math.max(right - left, 1e-9), room.height / Math.max(bottom - top, 1e-9));
	const zoom = Math.min(MAX_FIT_ZOOM, Math.log2(scale / WORLD_PX));
	return cameraWith({ x: (left + right) / 2, y: (top + bottom) / 2 }, visibleCenter(size, inset), Math.max(zoom, Math.log2(size.height / WORLD_PX)), size);
}

/**
 * Una tappa da vicino: quanto basta a vedere anche la più vicina fra quelle accanto. Mai meno di
 * 1,9 volte il viaggio intero, o il tocco sembrerebbe non aver fatto niente.
 */
export function stopCamera(route: Route, index: number, size: Size, inset: Inset): Camera {
	const near = route.legs.filter((leg) => leg.from === index || leg.to === index).map(({ start, end }) => Math.hypot(end.x - start.x, end.y - start.y));
	const whole = fitRoute(route, size, inset).zoom;
	const room = Math.min(size.width - inset.left - inset.right, size.height - inset.top - inset.bottom);
	const wanted = near.length > 0 ? Math.log2((0.55 * Math.max(room, 120)) / Math.min(...near) / WORLD_PX) : MAX_STOP_ZOOM;
	const zoom = Math.min(MAX_STOP_ZOOM, Math.max(wanted, whole + STOP_CLOSER));
	return cameraWith(route.stops[index].at, visibleCenter(size, inset), zoom, size);
}

export interface Flight {
	/** La camera a `t`, da 0 a 1. */
	camera: (t: number) => Camera;
	/** Quanta strada è fatta a `t`: 0 alla partenza, 1 all'arrivo. */
	along: (t: number) => number;
}

/** Quanto cala lo zoom a metà strada: 0,16 e 0,62 volte su 1,9. */
const DIP = Math.log2(1.9 / (1.9 - 0.16));
const DIP_PLANE = Math.log2(1.9 / (1.9 - 0.62));
const FLIGHT_STEPS = 60;

/**
 * Da una camera all'altra. Senza `leg` va dritta; con una tratta segue il mezzo, che resta fermo
 * sullo schermo mentre il mondo gli scorre sotto.
 *
 * ⚠️ La strada si percorre a velocità costante SULLO SCHERMO, non sulla terra: chi si avvicina mentre
 * si sposta vedrebbe altrimenti la mappa schizzare via alla fine. Per questo i punti non saltano
 * nemmeno aprendo la mappa: vanno dritti da dove sono a dove devono stare. E un oceano si passa da
 * lontano: lo zoom cala quanto serve perché a metà la tratta stia in uno schermo e mezzo.
 */
export function flight(from: Camera, to: Camera, size: Size, ride?: { leg: Leg; backwards: boolean }): Flight {
	const [a, b] = ride ? [ride.leg.start, ride.leg.end] : [from, to];
	const distance = Math.hypot(b.x - a.x, b.y - a.y);
	const least = ride ? (ride.leg.mode === "aereo" ? DIP_PLANE : DIP) : 0;
	const comfortable = Math.log2((1.5 * Math.min(size.width, size.height)) / Math.max(distance, 1e-9) / WORLD_PX);
	const dip = Math.max(least, (from.zoom + to.zoom) / 2 - comfortable);
	const floor = Math.log2(size.height / WORLD_PX);
	const zoomAt = (t: number) => Math.max(Math.min(floor, from.zoom, to.zoom), lerp(from.zoom, to.zoom, t) - dip * Math.sin(Math.PI * t));

	const travelled = [0];
	for (let i = 1; i <= FLIGHT_STEPS; i++) travelled.push(travelled[i - 1] + 2 ** -zoomAt((i - 0.5) / FLIGHT_STEPS));
	const along = (t: number) => {
		const at = clamp(t, 0, 1) * FLIGHT_STEPS;
		const i = Math.min(FLIGHT_STEPS - 1, Math.floor(at));
		return lerp(travelled[i], travelled[i + 1], at - i) / travelled[FLIGHT_STEPS];
	};
	if (!ride) return { along, camera: (t) => ({ x: lerp(from.x, to.x, along(t)), y: lerp(from.y, to.y, along(t)), zoom: zoomAt(t) }) };

	const { leg, backwards } = ride;
	const curve = (t: number) => curveAt(leg, backwards ? 1 - along(t) : along(t));
	const leaves = toScreen(curve(0), from, size);
	const arrives = toScreen(curve(1), to, size);
	return {
		along,
		camera: (t) => {
			const zoom = zoomAt(t);
			const world = worldPx(zoom);
			const p = curve(t);
			return { x: p.x - (lerp(leaves.x, arrives.x, t) - size.width / 2) / world, y: p.y - (lerp(leaves.y, arrives.y, t) - size.height / 2) / world, zoom };
		},
	};
}

/** La curva di un movimento come funzione, per chi non può darla a un'animazione: gli stessi quattro numeri. */
export function bezier(css: string): (t: number) => number {
	const [x1, y1, x2, y2] = css.replace(/[^\d.,-]/g, "").replace(/^-+/, "").split(",").map(Number);
	const at = (p1: number, p2: number, s: number) => 3 * (1 - s) ** 2 * s * p1 + 3 * (1 - s) * s * s * p2 + s ** 3;
	return (t) => {
		if (t <= 0) return 0;
		if (t >= 1) return 1;
		let low = 0;
		let high = 1;
		// Per bisezione: x cresce sempre con s, e venti passi sono un milionesimo.
		for (let i = 0; i < 20; i++) {
			const middle = (low + high) / 2;
			if (at(x1, x2, middle) < t) low = middle;
			else high = middle;
		}
		return at(y1, y2, (low + high) / 2);
	};
}

// ── la strada di punti ─────────────────────────────────────────────────────

/** Un punto ogni 8 pixel: lo sa anche `stroke-dasharray` di `TripMapStage`. */
export const DOT_STEP = 8;
/** I punti si fermano prima del numero. */
export const GAP_PX = 18;
/** Quanto si disegna fuori dal bordo, perché scorrendo non si veda nascere. */
const MARGIN_PX = 40;

/** Gauss–Legendre a cinque punti: queste curve piegano poco, e l'errore sta sotto il millesimo di pixel. */
const GAUSS = [
	[0, 0.5688888888888889],
	[0.5384693101056831, 0.47862867049936647],
	[-0.5384693101056831, 0.47862867049936647],
	[0.906179845938664, 0.23692688505618908],
	[-0.906179845938664, 0.23692688505618908],
] as const;

type Curve = Pick<Leg, "start" | "bend" | "end">;

const speedAt = ({ start, bend, end }: Curve, t: number) =>
	2 * Math.hypot((1 - t) * (bend.x - start.x) + t * (end.x - bend.x), (1 - t) * (bend.y - start.y) + t * (end.y - bend.y));

const lengthTo = (curve: Curve, t: number) => (t / 2) * GAUSS.reduce((sum, [x, w]) => sum + w * speedAt(curve, (t / 2) * (x + 1)), 0);

/** A che `t` si sono fatti `length` pixel. */
function paramAt(curve: Curve, length: number, total: number): number {
	let t = clamp(length / total, 0, 1);
	for (let i = 0; i < 5; i++) t = clamp(t - (lengthTo(curve, t) - length) / Math.max(speedAt(curve, t), 1e-9), 0, 1);
	return t;
}

/** Dove la curva attraversa la riga `coordinate = value`. */
function crossings(p0: number, p1: number, p2: number, value: number): number[] {
	const a = p0 - 2 * p1 + p2;
	const b = 2 * (p1 - p0);
	const c = p0 - value;
	if (Math.abs(a) < 1e-9) return Math.abs(b) < 1e-9 ? [] : [-c / b];
	const d = b * b - 4 * a * c;
	return d < 0 ? [] : [(-b - Math.sqrt(d)) / (2 * a), (-b + Math.sqrt(d)) / (2 * a)];
}

const px = (value: number) => Number(value.toFixed(2));

/**
 * La strada di una tratta, da dare a un `<path>`: solo ciò che si vede, dal bordo di un numero a
 * quello dell'altro. `drawn` è quanta se n'è già disegnata.
 *
 * ⚠️ Ogni pezzo comincia su un punto intero contato dalla partenza (`DOT_STEP`): tagliando dove
 * capita, i punti scivolerebbero lungo la strada mentre si trascina la mappa.
 */
export function legPath(leg: Leg, camera: Camera, size: Size, gaps: { from: number; to: number }, drawn = 1): string {
	const curve = { start: toScreen(leg.start, camera, size), bend: toScreen(leg.bend, camera, size), end: toScreen(leg.end, camera, size) };
	const total = lengthTo(curve, 1);
	const first = GAP_PX + gaps.from;
	const last = Math.min(total - GAP_PX - gaps.to, total * drawn);
	if (last <= first) return "";

	const { start, bend, end } = curve;
	const [left, right, top, bottom] = [-MARGIN_PX, size.width + MARGIN_PX, -MARGIN_PX, size.height + MARGIN_PX];
	const cuts = [
		...[left, right].flatMap((value) => crossings(start.x, bend.x, end.x, value)),
		...[top, bottom].flatMap((value) => crossings(start.y, bend.y, end.y, value)),
	].filter((t) => t > 0 && t < 1);
	const marks = [0, ...cuts.sort((a, b) => a - b), 1];

	let path = "";
	for (const [i, from] of marks.slice(0, -1).entries()) {
		const middle = curveAt(curve, (from + marks[i + 1]) / 2);
		if (middle.x < left || middle.x > right || middle.y < top || middle.y > bottom) continue;
		const s0 = first + Math.max(0, Math.floor((lengthTo(curve, from) - first) / DOT_STEP)) * DOT_STEP;
		const s1 = Math.min(last, lengthTo(curve, marks[i + 1]));
		if (s1 <= s0) continue;
		const [t0, t1] = [paramAt(curve, s0, total), paramAt(curve, s1, total)];
		const p = curveAt(curve, t0);
		const q = curveAt(curve, t1);
		const mix = (a: number, b: number, c: number) => (1 - t0) * (1 - t1) * a + ((1 - t0) * t1 + t0 * (1 - t1)) * b + t0 * t1 * c;
		path += `M${px(p.x)} ${px(p.y)}Q${px(mix(start.x, bend.x, end.x))} ${px(mix(start.y, bend.y, end.y))} ${px(q.x)} ${px(q.y)}`;
	}
	return path;
}

// ── i nomi accanto ai numeri ───────────────────────────────────────────────

export type LabelSide = "right" | "left" | "top" | "bottom";

export interface Box {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export interface LabelPin extends Point {
	/** Metà del numero. */
	radius: number;
	/** Quanto è largo il nome; 0 = non ne ha. */
	label: number;
}

const LABEL_HEIGHT = 22;
const LABEL_GAP = 6;

const boxAt = ({ x, y, radius, label }: LabelPin, side: LabelSide): Box => {
	const reach = radius + LABEL_GAP;
	if (side === "right") return { left: x + reach, right: x + reach + label, top: y - LABEL_HEIGHT / 2, bottom: y + LABEL_HEIGHT / 2 };
	if (side === "left") return { left: x - reach - label, right: x - reach, top: y - LABEL_HEIGHT / 2, bottom: y + LABEL_HEIGHT / 2 };
	const top = side === "top" ? y - reach - LABEL_HEIGHT : y + reach;
	return { left: x - label / 2, right: x + label / 2, top, bottom: top + LABEL_HEIGHT };
};

const overlap = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

const SIDES: readonly LabelSide[] = ["right", "top", "left", "bottom"];

/**
 * Da che parte sta ogni nome, o `null` se non c'è posto: meglio un numero senza nome che due nomi
 * uno sull'altro, e il nome è comunque nell'elenco e nel pannello. Sceglie prima chi viene prima in
 * `order` (la tappa scelta, quella di oggi). `taken` è ciò che la pagina scrive sopra la mappa.
 * `shy` è ciò che un nome evita finché può, dal meno importante: dove non c'è posto si rinuncia a un
 * riguardo alla volta, e ogni nome per conto suo.
 */
export function placeLabels(
	pins: readonly LabelPin[],
	size: Size,
	order: readonly number[],
	taken: readonly Box[] = [],
	shy: readonly (readonly Box[])[] = [],
): (LabelSide | null)[] {
	const sides = pins.map((): LabelSide | null => null);
	const numbers = pins.map(({ x, y, radius }): Box => ({ left: x - radius, right: x + radius, top: y - radius, bottom: y + radius }));
	const written: Box[] = [...taken];
	for (const i of order) {
		const pin = pins[i];
		if (pin.label === 0) continue;
		const open = SIDES.filter((side) => {
			const box = boxAt(pin, side);
			const inside = box.left >= 4 && box.right <= size.width - 4 && box.top >= 4 && box.bottom <= size.height - 4;
			return inside && !written.some((other) => overlap(box, other)) && !numbers.some((other, j) => j !== i && overlap(box, other));
		});
		let free: LabelSide | undefined;
		for (let given = 0; !free && given <= shy.length; given++) {
			const avoid = shy.slice(given).flat();
			free = open.find((side) => !avoid.some((other) => overlap(boxAt(pin, side), other)));
		}
		if (!free) continue;
		sides[i] = free;
		written.push(boxAt(pin, free));
	}
	return sides;
}
