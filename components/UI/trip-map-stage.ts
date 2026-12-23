import { appZoom } from "@/lib/app-zoom";
import type { MapGl } from "@/lib/map-gl";
import type { Taken } from "@/lib/map-style";
import { EASE_DRAW, EASE_OUT, EASE_TRAVEL, prefersReducedMotion } from "@/lib/motion";
import {
	bezier,
	cameraWith,
	curveAt,
	fitRoute,
	flight,
	headingAt,
	legPath,
	lngLat,
	nearestWorld,
	placeLabels,
	stopCamera,
	toScreen,
	visibleCenter,
	type Camera,
	type Inset,
	type LabelSide,
	type Leg,
	type Route,
	type Size,
} from "@/lib/trip-map";
import { traveler } from "./traveler";

/**
 * La mappa delle tappe in scena (#320; scheda `docs/design/schede/viaggi-movimento.md` § 4): dove
 * sta ogni numero, la strada, e come ci si sposta. È una sola: passa dalla card a tutto schermo con
 * il suo fondo già disegnato, e per questo aprendola non si ricarica niente.
 *
 * I numeri, la strada e l'anello li disegna React dentro `overlay` (`TripMapPins`), con i nomi di
 * `MAP_PART_ATTR`; qui si mettono al loro posto. Il fondo (`MapGl`) arriva dopo, o non arriva: i
 * numeri ci sono già.
 *
 * ⚠️ L'ECCEZIONE alla regola «mai un ciclo `requestAnimationFrame`» (`movimento.md`): la camera di
 * una mappa non è un `transform`. A ogni fotogramma la libreria ridisegna il mondo, e i numeri
 * devono stare dove l'ha disegnato: si spostano nell'evento `drawn`, lo stesso istante. Il resto
 * (l'anello, il numero che batte, il ritaglio che si apre) è `element.animate()`.
 *
 * Movimento ridotto: la mappa cambia di colpo e sfuma, nessun mezzo passa e niente cresce.
 */

export const MAP_PART_ATTR = "data-map-part";
type MapPart = "road" | "ring" | "pin" | "disc" | "label" | "mode";
export const mapPart = (name: MapPart) => ({ [MAP_PART_ATTR]: name });
/** Su un numero: l'id della tappa. */
export const MAP_STOP_ATTR = "data-map-stop";
/** Su ciò che la pagina scrive sopra la mappa: i nomi ci girano intorno. */
export const MAP_OVER_ATTR = "data-map-over";
/** Il mezzo che corre sulla mappa: lo leggono gli scenari e2e. */
export const MAP_TRAVELER_ATTR = "data-map-traveler";
/** Sulla radice: `moving` finché qualcosa si muove, poi `still`. */
export const MAP_STATE_ATTR = "data-map-state";
/** Sui comandi e sul pannello dello schermo intero: compaiono dopo la mappa, e se ne vanno prima. */
export const MAP_CHROME_ATTR = "data-map-chrome";

const OPEN_MS = 520;
const CLOSE_MS = 400;
const RIDE_MS = 1500;
const RIDE_PLANE_MS = 2000;
const FLY_MS = 620;
const FLY_FIRST_MS = 760;
const ARRIVE_AT = 0.88;
const FADE_REDUCED_MS = 200;
const CHROME_IN_MS = 240;
const CHROME_AFTER_MS = 160;
const CHROME_OUT_MS = 120;
const PAUSE_MS = 90;
/** Il secondo colpo di un doppio clic non ferma ciò che il primo ha appena avviato. */
const DOUBLE_MS = 500;

const easeOut = bezier(EASE_OUT);
const easeDraw = bezier(EASE_DRAW);
const easeTravel = bezier(EASE_TRAVEL);

interface Pin {
	el: HTMLElement;
	disc: HTMLElement;
	label: HTMLElement;
	width: number;
}

interface Box {
	left: number;
	top: number;
	width: number;
	height: number;
}

interface Drawing {
	leg: number;
	start: number;
	ms: number;
	ease: (t: number) => number;
	/** Con il mezzo che la percorre. */
	ride: boolean;
}

export class TripMapStage {
	/** Ciò che passa da un posto all'altro. */
	readonly root: HTMLDivElement;
	/** Dove la libreria disegna il fondo. */
	readonly ground: HTMLDivElement;
	/** I numeri, la strada e l'anello: li disegna React, qui dentro. */
	readonly overlay: HTMLDivElement;

	private route: Route = { stops: [], legs: [] };
	private today: string | null = null;
	private size: Size = { width: 0, height: 0 };
	/** Quanto spazio coprono i comandi e il pannello, letto a ogni spostamento: la mappa non insegue un pannello che cambia altezza. */
	private inset: () => Inset = () => ({ top: 0, right: 0, bottom: 0, left: 0 });
	private camera: Camera | null = null;
	/** Che cosa si sta inquadrando: tutto, una tappa, o ciò che ha scelto chi trascina. */
	private aim: "all" | "stop" | "free" = "all";
	private chosen: string | null = null;
	/** Dove sta l'anello: lo segue con un po' di ritardo rispetto alla scelta. */
	private ringed: { id: string; to?: string; t?: number } | null = null;
	/** Quanta strada di ogni tratta è disegnata. */
	private drawn: number[] = [];

	private pins = new Map<string, Pin>();
	private road: SVGPathElement[] = [];
	private ring: HTMLElement | null = null;

	private gl: MapGl | null = null;
	private lit = false;
	/** Il nome della mappa per chi la usa; `null` = è una figura, e la tocca solo chi la contiene. */
	private hands: string | null = null;
	private stopMotion: (() => void) | null = null;
	/** Le animazioni che accompagnano un movimento: l'anello, un numero che batte o che compare. */
	private extras: Animation[] = [];
	/** Fino a quando un tocco non la ferma, ma solo chi trascina: mentre si apre e si chiude, sempre. */
	private firmUntil = 0;
	private readonly watcher: ResizeObserver;

	constructor() {
		this.root = document.createElement("div");
		// `clip` e non `hidden`: un numero fuori schermo che riceve il fuoco farebbe scorrere la mappa dentro sé stessa.
		// `isolate`: il numero di oggi sta sopra gli altri, non sopra il pannello.
		Object.assign(this.root.style, { position: "absolute", inset: "0", overflow: "clip", isolation: "isolate" });
		this.root.className = "bg-map-sea";
		this.root.setAttribute(MAP_STATE_ATTR, "still");
		this.ground = document.createElement("div");
		Object.assign(this.ground.style, { position: "absolute", inset: "0" });
		this.overlay = document.createElement("div");
		Object.assign(this.overlay.style, { position: "absolute", inset: "0", pointerEvents: "none" });
		this.root.append(this.ground, this.overlay);
		// Un dito sulla mappa ferma ciò che si muove, dove si trova: poi trascina, o sceglie.
		for (const type of ["pointerdown", "wheel"] as const) {
			this.root.addEventListener(type, () => performance.now() >= this.firmUntil && this.halt(), { capture: true, passive: true });
		}
		this.watcher = new ResizeObserver(() => this.resized());
	}

	watch(): () => void {
		this.watcher.observe(this.root);
		return () => {
			this.watcher.disconnect();
			this.halt();
		};
	}

	// ── ciò che dice React ───────────────────────────────────────────────────

	/** Dove sta la mappa quando non è a tutto schermo. */
	dock(host: HTMLElement, inset: () => Inset) {
		this.halt();
		if (this.root.parentElement !== host) host.append(this.root);
		this.inset = inset;
		this.aim = this.chosenIndex() >= 0 ? "stop" : "all";
		this.settleIn();
	}

	/** Da dove parte il fondo quando arriva. */
	get view(): Camera {
		return this.camera ?? { x: 0.5, y: 0.5, zoom: 0 };
	}

	/** Se si può toccare, e con che nome. */
	setHands(label: string | null) {
		this.hands = label;
		this.root.inert = label === null;
		this.root.style.touchAction = label === null ? "" : "none";
		this.gl?.interactive(label);
	}

	/** Le tappe, dopo che React ne ha scritto i numeri. `moves`: sono cambiate per un gesto. */
	setRoute(route: Route, today: string | null, moves: boolean) {
		const before = this.route;
		const known = new Set(before.stops.map((stop) => stop.id));
		const added = route.stops.flatMap((stop, i) => (known.has(stop.id) ? [] : [i]));
		const same = JSON.stringify(before) === JSON.stringify(route);
		this.route = route;
		this.today = today;
		this.collect();
		if (same && this.camera) {
			this.rest();
			return;
		}
		this.halt();
		this.drawn = route.legs.map(() => 1);
		if (this.chosen !== null && this.chosenIndex() < 0) this.choose(null);
		if (this.size.width === 0) return this.resized();
		if (this.aim === "free" || route.stops.length === 0) {
			this.show(this.camera ?? this.target());
			this.rest();
			return;
		}
		const from = this.camera;
		if (!from || !moves || before.stops.length === 0 || prefersReducedMotion()) {
			this.show(this.target());
			if (from && moves && added.length > 0) this.fade();
			this.rest();
			return;
		}
		// La mappa si allarga sul viaggio nuovo; la tappa nuova compare, e la sua strada si disegna.
		const target = this.target();
		const move = flight(from, target, this.size);
		const drawings = route.legs.flatMap((leg, i): Drawing[] => (added.includes(leg.from) || added.includes(leg.to) ? [{ leg: i, start: 0, ms: 0, ease: easeDraw, ride: false }] : []));
		drawings.forEach((drawing, i) => Object.assign(drawing, { start: 180 + (i === 0 ? 0 : 560 + (i - 1) * 320), ms: i === 0 ? 560 : 320 }));
		for (const i of added) this.pulse(route.stops[i].id, [{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], 360, 640);
		this.run(Math.max(FLY_MS, ...drawings.map(({ start, ms }) => start + ms)), (elapsed) => {
			this.draw(drawings, elapsed);
			this.show(move.camera(easeOut(elapsed / FLY_MS)));
		});
	}

	/** Il fondo: si accende quando ha qualcosa da mostrare. */
	attach(gl: MapGl) {
		this.gl = gl;
		gl.interactive(this.hands);
		this.rehome((overlay) => gl.hold(overlay));
		gl.resize(appZoom(this.root));
		if (this.camera) gl.jump(this.camera);
	}

	light() {
		this.lit = true;
		this.writeLabels();
		this.gl?.seen(true);
	}

	/** Il fondo non si vede più: i numeri li sposta la scena da sola. */
	dim() {
		this.lit = false;
		this.gl?.seen(false);
		this.paint();
	}

	detach() {
		this.rehome((overlay) => this.root.append(overlay));
		this.gl = null;
		this.dim();
	}

	/** I numeri cambiano contenitore, e chi ci è sopra con la tastiera ci resta. */
	private rehome(move: (overlay: HTMLElement) => void) {
		const focused = document.activeElement;
		move(this.overlay);
		if (focused instanceof HTMLElement && this.overlay.contains(focused)) focused.focus({ preventScroll: true });
	}

	/** La libreria ha disegnato: i numeri vanno dove il mondo è adesso. */
	drawnAt(camera: Camera) {
		// Finché il fondo non si vede comanda la scena, tranne sotto il dito di chi trascina.
		if (!this.lit && this.aim !== "free") return;
		this.camera = nearestWorld(camera, this.route);
		this.paint();
	}

	grabbed() {
		this.halt();
		this.aim = "free";
	}

	settled() {
		this.rest();
	}

	/**
	 * Una tappa, o nessuna. Fra due che si seguono il mezzo fa la strada; se no la mappa ci vola.
	 * Quella già scelta si ritrova, se intanto la mappa è andata altrove.
	 */
	choose(id: string | null) {
		if (id === this.chosen && (id === null || this.stopMotion || this.there())) return;
		const { stops, legs } = this.route;
		const before = this.chosenIndex();
		this.chosen = id;
		const index = this.chosenIndex();
		this.halt();
		if (index < 0 || !this.camera) {
			this.mark(index < 0 ? null : id);
			this.aim = index < 0 ? this.aim : "stop";
			this.paint();
			return;
		}
		this.aim = "stop";
		const from = this.camera;
		const target = this.target();
		const at = stops[index].id;
		if (prefersReducedMotion()) {
			this.mark(at);
			this.show(target);
			this.fade();
			this.rest();
			return;
		}

		const leg = before < 0 ? undefined : legs.find((l) => (l.from === before && l.to === index) || (l.from === index && l.to === before));
		if (!leg) {
			const ms = before < 0 ? FLY_FIRST_MS : FLY_MS;
			const move = flight(from, target, this.size);
			this.mark(at, before < 0 ? undefined : stops[before].id);
			if (before < 0) this.animateRing([{ transform: "scale(1.7)", opacity: 0 }, { transform: "none", opacity: 1 }], ms, EASE_OUT);
			this.run(ms, (elapsed) => {
				const t = easeOut(elapsed / ms);
				if (this.ringed) this.ringed.t = t;
				this.show(move.camera(t));
			}, () => this.mark(at));
			return;
		}

		const backwards = leg.from === index;
		const ms = leg.mode === "aereo" ? RIDE_PLANE_MS : RIDE_MS;
		const move = flight(from, target, this.size, { leg, backwards });
		const mover = this.mover(leg, 1.25);
		this.select(null);
		this.ringed = { id: stops[before].id };
		this.animateRing(
			[
				{ transform: "none", opacity: 1, offset: 0 },
				{ transform: "scale(1.5)", opacity: 0, offset: 0.12 },
				{ transform: "scale(1.8)", opacity: 0, offset: 0.76, easing: EASE_OUT },
				{ transform: "none", opacity: 1, offset: 1 },
			],
			ms * 1.12,
			"linear",
		);
		let arrived = false;
		this.run(
			ms * 1.12,
			(elapsed) => {
				const time = Math.min(1, elapsed / ms);
				const t = easeTravel(time);
				if (time > 0.4) this.ringed = { id: at };
				if (time >= ARRIVE_AT && !arrived) {
					arrived = true;
					this.select(at);
					this.beat(at);
				}
				const along = move.along(t);
				mover.at(backwards ? 1 - along : along, along, backwards);
				this.show(move.camera(t));
			},
			() => {
				mover.remove();
				this.mark(at);
			},
		);
	}

	/** Il fuoco della tastiera è su questo numero: se non si vede, la mappa ci si sposta, senza sceglierlo. */
	reveal(id: string) {
		const index = this.route.stops.findIndex((stop) => stop.id === id);
		if (index < 0 || !this.camera) return;
		const { x, y } = this.pinAt(index);
		const { width, height } = this.size;
		const inset = this.inset();
		if (x > inset.left && x < width - inset.right && y > inset.top && y < height - inset.bottom) return;
		this.halt();
		this.aim = "free";
		this.show(cameraWith(this.route.stops[index].at, visibleCenter(this.size, inset), this.camera.zoom, this.size));
		this.rest();
	}

	/** Tutto l'itinerario: la mappa si allarga e il mezzo disegna la strada, una tappa alla volta. */
	playAll() {
		this.halt();
		this.chosen = null;
		this.mark(null);
		this.aim = "all";
		if (!this.camera) return;
		const from = this.camera;
		const target = this.target();
		if (prefersReducedMotion()) {
			this.show(target);
			this.fade();
			this.rest();
			return;
		}
		const { stops, legs } = this.route;
		const moved = Math.abs(from.zoom - target.zoom) > 0.01 || Math.hypot(from.x - target.x, from.y - target.y) > 1e-6;
		const move = flight(from, target, this.size);
		let start = moved ? 420 : 60;
		const drawings = legs.map((leg, i): Drawing => {
			const [a, b] = [toScreen(leg.start, target, this.size), toScreen(leg.end, target, this.size)];
			const ms = leg.mode === "aereo" ? 1300 : Math.hypot(b.x - a.x, b.y - a.y) > 60 ? 900 : 560;
			const drawing = { leg: i, start, ms, ease: easeTravel, ride: true };
			start += ms + PAUSE_MS;
			return drawing;
		});
		const beats = drawings.flatMap(({ leg, start: at, ms }) => [{ stop: legs[leg].from, at }, { stop: legs[leg].to, at: at + ms }]).filter(({ stop, at }, i, all) => i === 0 || stop !== all[i - 1].stop || at - all[i - 1].at > PAUSE_MS + 1);
		this.run(Math.max(OPEN_MS, start), (elapsed) => {
			while (beats.length > 0 && elapsed >= beats[0].at) this.beat(stops[beats.shift()!.stop].id);
			this.draw(drawings, elapsed);
			this.show(moved ? move.camera(easeOut(elapsed / OPEN_MS)) : target);
		});
	}

	// ── a tutto schermo, e ritorno ───────────────────────────────────────────

	/** Dalla card allo schermo: cresce dal suo riquadro, e i punti partono da dove sono. */
	enter(shell: HTMLElement, host: HTMLElement, from: Box, inset: () => Inset) {
		this.halt();
		const before = this.camera;
		const seen = { width: from.width, height: from.height };
		host.append(this.root);
		this.inset = inset;
		this.aim = "all";
		this.measure();
		const target = this.target();
		this.gl?.resize(appZoom(this.root));
		if (!before || prefersReducedMotion()) {
			this.show(target);
			this.gl?.redraw();
			this.paint();
			shell.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_REDUCED_MS, easing: EASE_OUT });
			this.rest();
			return;
		}
		for (const el of shell.querySelectorAll(`[${MAP_CHROME_ATTR}]`)) {
			el.animate([{ opacity: 0 }, { opacity: 1 }], { duration: CHROME_IN_MS, delay: CHROME_AFTER_MS, easing: EASE_OUT, fill: "backwards" });
		}
		const start = this.fromBox(before, seen, from);
		this.show(start);
		this.gl?.redraw();
		this.paint();
		const move = flight(start, target, this.size);
		const clip = shell.animate([{ clipPath: this.clip(from, 28) }, { clipPath: "inset(0px round 0px)" }], { duration: OPEN_MS, easing: EASE_OUT });
		this.run(
			OPEN_MS,
			(elapsed) => this.show(move.camera(easeOut(elapsed / OPEN_MS))),
			() => clip.cancel(),
			true,
		);
	}

	/** Dallo schermo alla card. `then` quando è finito: da lì in poi la rimette al suo posto `dock()`. */
	leave(shell: HTMLElement, to: Box, inset: Inset, then: () => void) {
		this.halt();
		this.chosen = null;
		this.mark(null);
		const from = this.camera;
		if (!from || to.width === 0 || prefersReducedMotion()) return then();
		const card = { width: to.width, height: to.height };
		const target = this.fromBox(fitRoute(this.route, card, inset), card, to);
		const move = flight(from, target, this.size);
		// Tengono l'ultimo fotogramma: fra la fine e lo smontaggio lo schermo intero tornerebbe a vedersi.
		for (const el of shell.querySelectorAll(`[${MAP_CHROME_ATTR}]`)) {
			el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CHROME_OUT_MS, easing: EASE_OUT, fill: "forwards" });
		}
		shell.animate([{ clipPath: "inset(0px round 0px)" }, { clipPath: this.clip(to, 28) }], { duration: CLOSE_MS, easing: EASE_OUT, fill: "forwards" });
		this.run(CLOSE_MS, (elapsed) => this.show(move.camera(easeOut(elapsed / CLOSE_MS))), then, true);
	}

	/** La camera di una card, spostata perché dallo schermo intero si veda la stessa cosa nello stesso punto. */
	private fromBox(camera: Camera, seen: Size, box: Box): Camera {
		return cameraWith(camera, { x: box.left + seen.width / 2, y: box.top + seen.height / 2 }, camera.zoom, this.size);
	}

	private clip({ left, top, width, height }: Box, radius: number): string {
		return `inset(${top}px ${this.size.width - left - width}px ${this.size.height - top - height}px ${left}px round ${radius}px)`;
	}

	// ── un movimento alla volta ──────────────────────────────────────────────

	private run(ms: number, frame: (elapsed: number) => void, end: () => void = () => {}, firm = false) {
		const started = performance.now();
		let handle = 0;
		let over = false;
		const finish = () => {
			if (over) return;
			over = true;
			cancelAnimationFrame(handle);
			this.stopMotion = null;
			this.firmUntil = 0;
			this.rider?.remove();
			this.rider = null;
			this.drawn = this.route.legs.map(() => 1);
			end();
			this.rest();
		};
		const step = () => {
			const elapsed = Math.min(ms, performance.now() - started);
			frame(elapsed);
			if (over) return;
			if (elapsed >= ms) finish();
			else handle = requestAnimationFrame(step);
		};
		this.root.setAttribute(MAP_STATE_ATTR, "moving");
		this.stopMotion = finish;
		this.firmUntil = firm ? Infinity : started + DOUBLE_MS;
		step();
	}

	/** Ferma ciò che si muove. La camera resta dov'è: chi riparte, riparte da lì. */
	halt() {
		this.stopMotion?.();
		for (const extra of this.extras.splice(0)) extra.finish();
	}

	/** Fermi: i nomi trovano posto accanto ai numeri. */
	private rest() {
		if (this.stopMotion) return;
		this.root.setAttribute(MAP_STATE_ATTR, "still");
		this.writeLabels();
		this.paint();
	}

	private fade() {
		this.overlay.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_REDUCED_MS, easing: EASE_OUT });
	}

	// ── misure ───────────────────────────────────────────────────────────────

	private chosenIndex() {
		return this.route.stops.findIndex((stop) => stop.id === this.chosen);
	}

	private target(): Camera {
		const index = this.chosenIndex();
		const inset = this.inset();
		if (this.route.stops.length === 0) return cameraWith({ x: 0.5, y: 0.5 }, visibleCenter(this.size, inset), 0, this.size);
		return this.aim === "stop" && index >= 0 ? stopCamera(this.route, index, this.size, inset) : fitRoute(this.route, this.size, inset);
	}

	/** La tappa scelta è già dove la si guarda. */
	private there(): boolean {
		const index = this.chosenIndex();
		if (!this.camera || index < 0) return true;
		const target = stopCamera(this.route, index, this.size, this.inset());
		const off = toScreen(target, this.camera, this.size);
		return Math.abs(target.zoom - this.camera.zoom) < 0.01 && Math.hypot(off.x - this.size.width / 2, off.y - this.size.height / 2) < 2;
	}

	private measure() {
		this.size = { width: this.root.clientWidth, height: this.root.clientHeight };
	}

	/** In un posto nuovo si vede subito l'inquadratura giusta. */
	private settleIn() {
		this.measure();
		if (this.size.width === 0) return;
		this.gl?.resize(appZoom(this.root));
		this.show(this.target());
		this.gl?.redraw();
		this.paint();
		this.rest();
	}

	private resized() {
		const { width, height } = this.size;
		if (this.root.clientWidth === width && this.root.clientHeight === height) return;
		if (this.aim !== "free") {
			this.halt();
			this.settleIn();
			return;
		}
		this.measure();
		this.gl?.resize(appZoom(this.root));
		this.rest();
	}

	// ── il disegno ───────────────────────────────────────────────────────────

	private show(camera: Camera) {
		const still = this.camera?.x === camera.x && this.camera.y === camera.y && this.camera.zoom === camera.zoom;
		this.camera = camera;
		if (!still) this.gl?.jump(camera);
		// Col fondo acceso dipinge `drawnAt`, nello stesso fotogramma in cui il mondo si sposta.
		if (still || !this.gl || !this.lit) this.paint();
	}

	/** Gli elementi scritti da React: si ritrovano a ogni cambiamento delle tappe. */
	private collect() {
		const part = <E extends Element>(root: ParentNode, name: MapPart) => root.querySelector<E>(`[${MAP_PART_ATTR}="${name}"]`);
		this.pins = new Map(
			Array.from(this.overlay.querySelectorAll<HTMLElement>(`[${MAP_STOP_ATTR}]`)).flatMap((el): [string, Pin][] => {
				const disc = part<HTMLElement>(el, "disc");
				const label = part<HTMLElement>(el, "label");
				return disc && label ? [[el.getAttribute(MAP_STOP_ATTR) ?? "", { el, disc, label, width: label.offsetWidth }]] : [];
			}),
		);
		this.road = Array.from(part(this.overlay, "road")?.querySelectorAll("path") ?? []);
		this.ring = part<HTMLElement>(this.overlay, "ring");
		// Dopo «Riprova» i numeri sono nuovi, e la tappa scelta è ancora quella.
		if (!this.stopMotion) this.select(this.chosen);
	}

	private pinAt(index: number) {
		const stop = this.route.stops[index];
		const at = toScreen(stop.at, this.camera!, this.size);
		return { x: at.x + stop.fan, y: at.y };
	}

	private paint() {
		const { camera, size, route } = this;
		if (!camera || size.width === 0) return;
		for (const [i, stop] of route.stops.entries()) {
			const pin = this.pins.get(stop.id);
			if (!pin) continue;
			const { x, y } = this.pinAt(i);
			pin.el.style.transform = `translate(${x}px, ${y}px)`;
			pin.el.style.visibility = "visible";
		}
		// Più lontano da un numero grande, o da una fila di numeri nello stesso posto.
		const gap = (index: number) => {
			const { id, together } = route.stops[index];
			return (id === this.chosen ? 8 : 0) + (together - 1) * 13;
		};
		const path = route.legs.map((leg, i) => legPath(leg, camera, size, { from: gap(leg.from), to: gap(leg.to) }, this.drawn[i] ?? 1)).join("");
		for (const line of this.road) line.setAttribute("d", path);

		if (this.ring) {
			const index = (id?: string) => route.stops.findIndex((stop) => stop.id === id);
			const [a, b] = [index(this.ringed?.id), index(this.ringed?.to)];
			this.ring.style.visibility = a < 0 ? "hidden" : "visible";
			if (a >= 0) {
				const [p, q, t] = [this.pinAt(a), this.pinAt(b < 0 ? a : b), this.ringed?.t ?? 0];
				this.ring.style.transform = `translate(${p.x + (q.x - p.x) * t}px, ${p.y + (q.y - p.y) * t}px)`;
			}
		}
		this.moved?.();
	}

	/** Riposiziona il mezzo dopo che la camera è cambiata. */
	private moved: (() => void) | null = null;

	private mover(leg: Leg, scale: number) {
		const icon = leg.mode ? this.overlay.querySelector<SVGElement>(`[${MAP_PART_ATTR}="mode"][data-mode="${leg.mode}"] svg`) : null;
		const { el, parts } = traveler(leg.mode, icon, "var(--map-edge)");
		el.setAttribute(MAP_TRAVELER_ATTR, leg.mode ?? "");
		el.setAttribute("aria-hidden", "true");
		this.overlay.append(el);
		let on = 0;
		const place = () => {
			if (!this.camera) return;
			const p = toScreen(curveAt(leg, on), this.camera, this.size);
			el.style.transform = `translate(${p.x}px, ${p.y}px) scale(${scale})`;
		};
		this.moved = place;
		return {
			/** `t` è il punto della curva, `done` quanta strada ha fatto: tornando indietro sono opposti. */
			at: (t: number, done: number, backwards = false) => {
				on = t;
				const turn = headingAt(leg, t, backwards);
				for (const { el: shape, frame } of parts) Object.assign(shape.style, frame(done, turn));
				place();
			},
			remove: () => {
				el.remove();
				if (this.moved === place) this.moved = null;
			},
		};
	}

	/** Le strade che si disegnano, a questo istante; con `ride` il mezzo è in punta. */
	private draw(drawings: readonly Drawing[], elapsed: number) {
		let riding: { leg: number; t: number } | null = null;
		for (const { leg, start, ms, ease, ride } of drawings) {
			const t = ease((elapsed - start) / ms);
			this.drawn[leg] = t;
			if (ride && t > 0 && t < 1) riding = { leg, t };
		}
		if (this.rider && this.rider.leg !== riding?.leg) {
			this.rider.remove();
			this.rider = null;
		}
		if (!riding) return;
		this.rider ??= { leg: riding.leg, ...this.mover(this.route.legs[riding.leg], 0.92) };
		this.rider.at(riding.t, riding.t);
	}

	private rider: ({ leg: number } & ReturnType<TripMapStage["mover"]>) | null = null;

	/** La tappa scelta ha il numero più grande: lo dice un attributo, che scrive solo la scena. */
	private select(id: string | null) {
		for (const [stop, { el }] of this.pins) el.toggleAttribute("data-chosen", stop === id);
	}

	/** Anello e numero su una tappa, subito; con `from` l'anello ci scivola da quella. */
	private mark(id: string | null, from?: string) {
		this.select(id);
		this.ringed = id === null ? null : from ? { id: from, to: id, t: 0 } : { id };
	}

	private accompany(el: Element | null | undefined, frames: Keyframe[], options: KeyframeAnimationOptions) {
		if (el) this.extras.push(el.animate(frames, options));
	}

	private animateRing(frames: Keyframe[], duration: number, easing: string) {
		this.accompany(this.ring?.firstElementChild, frames, { duration, easing });
	}

	private pulse(id: string, frames: Keyframe[], duration: number, delay = 0) {
		this.accompany(this.pins.get(id)?.disc, frames, { duration, delay, easing: EASE_OUT, fill: "backwards" });
	}

	/** Il numero risponde quando il mezzo lo raggiunge. */
	private beat(id: string) {
		this.pulse(id, [{ scale: 1 }, { scale: 1.28, offset: 0.3 }, { scale: 1 }], 480);
	}

	private writeLabels() {
		const { stops } = this.route;
		if (!this.camera || this.size.width === 0) return;
		const base = this.root.getBoundingClientRect();
		const zoom = appZoom(this.root);
		const over = Array.from(this.root.parentElement?.parentElement?.querySelectorAll(`[${MAP_OVER_ATTR}]`) ?? []).map((el) => {
			const box = el.getBoundingClientRect();
			return { left: (box.left - base.left) / zoom, right: (box.right - base.left) / zoom, top: (box.top - base.top) / zoom, bottom: (box.bottom - base.top) / zoom };
		});
		const rank = (id: string) => (id === this.chosen ? 0 : id === this.today ? 1 : 2);
		const order = stops.map((_, i) => i).sort((a, b) => rank(stops[a].id) - rank(stops[b].id) || a - b);
		const sides = placeLabels(
			stops.map((stop, i) => ({ ...this.pinAt(i), radius: stop.id === this.chosen ? 23 : 15, label: stop.named ? (this.pins.get(stop.id)?.width ?? 0) : 0 })),
			this.size,
			order,
			over,
		);
		const taken = stops.map((stop, i): Taken => {
			const side = sides[i];
			const chosen = stop.id === this.chosen;
			const width = this.pins.get(stop.id)?.width ?? 0;
			this.pins.get(stop.id)?.label.setAttribute("data-side", side ?? "none");
			const disc = chosen ? 24 : 17;
			const out = (toward: LabelSide, length: number) => (side === toward ? disc + 8 + length : disc);
			const across = side === "top" || side === "bottom" ? Math.max(disc, width / 2) : disc;
			// `fan`: il numero sta di lato al suo punto, e lo spazio con lui.
			return {
				at: lngLat(stop.at),
				reach: [out("top", 22), Math.max(0, Math.max(across, out("right", width)) + stop.fan), out("bottom", 22), Math.max(0, Math.max(across, out("left", width)) - stop.fan)],
			};
		});
		this.gl?.keepClear(taken);
	}
}
