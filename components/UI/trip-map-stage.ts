import { appZoom } from "@/lib/app-zoom";
import type { MapGl } from "@/lib/map-gl";
import type { Taken } from "@/lib/map-style";
import { EASE_DRAW, EASE_OUT, EASE_TRAVEL, prefersReducedMotion } from "@/lib/motion";
import type { Point } from "@/lib/stops-motion";
import {
	bezier,
	cameraWith,
	curveAt,
	fitRoute,
	flight,
	flownWith,
	GAP_PX,
	headingAt,
	keepInWorld,
	legPath,
	lngLat,
	MAX_FIT_ZOOM,
	nameHolder,
	nearestWorld,
	partOf,
	placeLabels,
	seenPart,
	stopCamera,
	stopsOnly,
	toScreen,
	visibleCenter,
	worldPx,
	type Box as LabelBox,
	type Camera,
	type Flown,
	type Framed,
	type Inset,
	type LabelSide,
	type Leg,
	type Route,
	type Size,
} from "@/lib/trip-map";
import { altitudeAt, cameraOf, eyeOf, hop, isEye, isPaper, journey, reliefOf, roadDots, see, stopEye, tiltAt, tour, wholeEye, type Eye, type Seen, type Tour, type Vehicle } from "@/lib/trip-map-depth";
import { earlier, NEAR_FROM, nearness, sameFrame, SIGHT_GAP, type Frame } from "@/lib/trip-sights-map";
import { traveler } from "./traveler";
import { TripMapCanvas, type Riding } from "./trip-map-canvas";

/**
 * La mappa delle tappe in scena (#320; scheda `docs/design/schede/viaggi-movimento.md` § 4 e 5): dove
 * sta ogni numero, la strada, e come ci si sposta. È una sola: passa dalla card a tutto schermo con
 * il suo fondo già disegnato, e per questo aprendola non si ricarica niente.
 *
 * I voli (#340) sono strade come le altre, ma non si inquadrano: la mappa mostra le tappe, e loro escono
 * dal bordo verso casa. Scegliendone uno si vede il suo viaggio, e solo quello.
 *
 * I numeri, la strada e l'anello li disegna React dentro `overlay` (`TripMapPins`), con i nomi di
 * `MAP_PART_ATTR`; qui si mettono al loro posto. Il fondo (`MapGl`) arriva dopo, o non arriva: i
 * numeri ci sono già.
 *
 * I posti da vedere (#378) stanno su uno strato loro (`setSights()`), sotto i numeri: da vicino compaiono, e
 * il numero della loro città e la strada del viaggio svaniscono. Che cosa si guarda lo dice React con `look()`.
 *
 * Con `tilt()` la mappa si inclina: la camera diventa un `Eye`, dove cade un punto lo dice la libreria,
 * che conosce il rilievo, e la strada passa su una tela (`TripMapCanvas`), dove corre anche il mezzo.
 *
 * ⚠️ L'ECCEZIONE alla regola «mai un ciclo `requestAnimationFrame`» (`movimento.md`): la camera di
 * una mappa non è un `transform`. A ogni fotogramma la libreria ridisegna il mondo, e i numeri
 * devono stare dove l'ha disegnato: si spostano nell'evento `drawn`, lo stesso istante. Il resto
 * (l'anello, il numero che batte, il ritaglio che si apre) è `element.animate()`.
 *
 * Movimento ridotto: la mappa cambia di colpo e sfuma, nessun mezzo passa e niente cresce.
 */

export const MAP_PART_ATTR = "data-map-part";
type MapPart = "road" | "ring" | "pin" | "disc" | "label" | "mode" | "canvas" | "sights" | "day";
export const mapPart = (name: MapPart) => ({ [MAP_PART_ATTR]: name });
/** Su un numero: l'id della tappa. */
export const MAP_STOP_ATTR = "data-map-stop";
/** Su un cerchietto, il posto di un volo che non è una tappa: il suo id. Non si tocca. */
export const MAP_DOT_ATTR = "data-map-dot";
/** Su un posto da vedere, o su uno appena trovato: il suo id. */
export const MAP_SIGHT_ATTR = "data-map-sight";
/** Su un numero che il globo nasconde: non si vede e non si tocca, ma la tastiera ci arriva. */
const BEHIND_ATTR = "data-behind";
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
/** Dal viaggio dentro una città, o indietro: più di tanti livelli di zoom sono un tuffo, non un passo. */
const DIVE_MS = 1100;
const DIVE_FROM = 3;
/** Un posto che compare sulla mappa: quello appena messo, o quelli trovati. */
const SIGHT_IN_MS = 240;
const ARRIVE_AT = 0.88;
/** La mappa si alza, o si stende. */
const TILT_MS = 1000;
/** Quanto si inclina dove l'ha portata un dito. */
const TILT_FREE = 50;
const NAME_IN_MS = 240;
/** A che punto dello spostamento la mappa è quasi arrivata, e i nomi trovano posto. */
const NAMES_AT = 0.6;
/** Dove si guarda che un nome non copra la strada, e quanto spazio le si lascia da ogni parte. */
const ROAD_SAMPLES = Array.from({ length: 25 }, (_, i) => i / 24);
const ROAD_ROOM = 10;
/** Nel giro lo sguardo gira un po': un nome che al bordo ci sta appena ne uscirebbe. */
const RIM = 24;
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

/** Quanta parte di una tratta si vede: da dove a dove, in `t`. */
type Part = readonly [from: number, to: number];
const WHOLE: Part = [0, 1];
/** Che pezzo di viaggio sembra: chi entra dal bordo è già a metà, chi ne esce non va oltre. */
const lookOf = ([from, to]: Part): Part => [from > 0 ? 0.5 : 0, to < 1 ? 0.5 : 1];
/** Il passo di un mezzo per la parte che si vede: chi esce non frena sul bordo, e chi entra non ci parte da fermo. */
function easeSeen(part: Part): (t: number) => number {
	const [a, b] = lookOf(part);
	if (a === b) return (t) => t;
	const [start, end] = [easeTravel(a), easeTravel(b)];
	return (t) => (easeTravel(a + (b - a) * t) - start) / (end - start);
}

type View = Camera | Eye;
const sameView = (a: View, b: View) => {
	const [p, q] = [a, b].map((view) => [view.x, view.y, view.zoom, ...(isEye(view) ? [view.pitch, view.bearing, view.dx, view.dy] : [])]);
	return p.length === q.length && p.every((value, i) => value === q[i]);
};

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

/** Un posto da vedere, o uno trovato mentre si cerca. */
export interface MapSight {
	id: string;
	/** La sua città: da vicino il suo numero lascia il posto ai posti. `null` se è uno trovato. */
	stop: string | null;
	at: Point;
	chosen: boolean;
	/** Un altro giorno, o già a posto mentre se ne cerca uno: più chiaro, e senza nome. */
	faint: boolean;
}

export interface SightsOnMap {
	pins: readonly MapSight[];
	/** La strada del giorno scelto. */
	road: readonly Leg[];
	/** Se ne cerca uno: le tappe non si vedono, e i posti sì a qualunque distanza. */
	hunting: boolean;
}

/** Ciò che sulla mappa può avere un nome accanto. */
interface Mark {
	id: string;
	at: Point;
	fan: number;
	pin: Pin | undefined;
	/** Chi sceglie prima da che parte scrivere il nome. */
	rank: number;
	/** Metà del segno, per i nomi degli altri. */
	radius: number;
	/** Quanto ne tiene lontani i nomi della mappa. */
	clear: number;
	named: boolean;
	shown: boolean;
}

interface Drawing {
	leg: number;
	part: Part;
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
	private camera: View | null = null;
	/** Il 3D è acceso. Spegnendolo la camera resta un `Eye` finché non si è raddrizzata. */
	private tilted = false;
	private canvas: TripMapCanvas | null = null;
	/** Il mezzo di carta che corre adesso. */
	private riding: Riding | null = null;
	/** Il giro di tutte le tratte è in corso: richiesto di nuovo, si salta alla fine. */
	private touring = false;
	/** Quando si è chiesto di vederle tutte. */
	private asked = -Infinity;
	/** Che cosa si sta inquadrando: tutto, una tappa, il viaggio di un volo, ciò che dice `look()`, o ciò che ha scelto chi trascina. */
	private aim: "all" | "stop" | "flight" | "look" | "free" = "all";
	/** L'id di una tappa, o di un volo. */
	private chosen: string | null = null;
	/** Se è un volo, il suo viaggio: il resto non si vede, anche dopo aver trascinato la mappa. */
	private flown: Flown | null = null;
	/** Dove sta l'anello: lo segue con un po' di ritardo rispetto alla scelta. */
	private ringed: { id: string; to?: string; t?: number } | null = null;
	/** Quanta strada di ogni tratta è disegnata. */
	private drawn: number[] = [];

	private pins = new Map<string, Pin>();
	private road: SVGPathElement[] = [];
	private ring: HTMLElement | null = null;

	private sights: SightsOnMap = { pins: [], road: [], hunting: false };
	/** Le tappe che hanno dei posti sulla mappa. */
	private opened: ReadonlySet<string> = new Set();
	private sightPins = new Map<string, Pin>();
	private sightLayer: HTMLElement | null = null;
	private dayRoad: SVGPathElement[] = [];
	/** I posti che si guardano, e a quale richiesta risponde. */
	private frame: Frame | null = null;
	private framed = 0;
	/** Di quanto i posti anticipano sui numeri adesso, e dove si sta andando (`earlier()`). */
	private early = 0;
	private earlyTo = 0;
	/** Un mezzo sta andando da una tappa all'altra: anche da vicino si guardano i numeri e la strada. */
	private travelling = false;
	private on: { moved: (zoom: number, at: Point) => void; tapped: () => void } | null = null;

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
		this.flatten();
		if (this.root.parentElement !== host) host.append(this.root);
		this.inset = inset;
		this.aim = this.flown ? "flight" : this.chosenIndex() >= 0 ? "stop" : this.frame ? "look" : "all";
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
		const known = new Set([...before.stops.map((stop) => stop.id), ...before.legs.map((leg) => leg.flight)]);
		const added = route.stops.flatMap((stop, i) => (known.has(stop.id) ? [] : [i]));
		const same = JSON.stringify(before) === JSON.stringify(route);
		this.route = route;
		this.today = today;
		this.flown = this.chosen === null ? null : flownWith(route, this.chosen);
		this.collect();
		if (same && this.camera) {
			this.rest();
			return;
		}
		this.halt();
		this.drawn = route.legs.map(() => 1);
		if (this.tilted) this.gl?.tilt(reliefOf(route));
		if (this.chosen !== null && this.chosenIndex() < 0 && !this.flown) this.choose(null);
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
		// La mappa si allarga sul viaggio nuovo; la tappa nuova compare, e la sua strada si disegna. Quella di un volo nuovo, fin dove si vede.
		const target = this.target();
		const move = this.toward(target, FLY_MS);
		const drawings = route.legs.flatMap((leg, i): Drawing[] => {
			const fresh = added.includes(leg.from) || added.includes(leg.to) || (leg.flight !== undefined && !known.has(leg.flight));
			const part = fresh && this.sees("legs", i) ? this.partSeen(leg, target) : null;
			return part ? [{ leg: i, part, start: 0, ms: 0, ease: easeDraw, ride: false }] : [];
		});
		drawings.forEach((drawing, i) => Object.assign(drawing, { start: 180 + (i === 0 ? 0 : 560 + (i - 1) * 320), ms: i === 0 ? 560 : 320 }));
		for (const i of added) this.pulse(route.stops[i].id, [{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], 360, 640);
		this.run(Math.max(move.ms, ...drawings.map(({ start, ms }) => start + ms)), (elapsed) => {
			this.draw(drawings, elapsed);
			this.show(move.camera(elapsed));
		});
	}

	/** I posti da vedere, dopo che React ne ha scritto i cerchietti. */
	setSights(sights: SightsOnMap) {
		const before = new Set(this.sights.pins.map(({ id }) => id));
		const first = this.sightLayer === null;
		this.sights = sights;
		const had = this.opened.size > 0;
		this.opened = new Set(sights.pins.flatMap(({ stop }) => stop ?? []));
		this.collect();
		// Il viaggio si guarda da più lontano se da vicino ci sono dei posti (`whole()`): qui le tappe ci sono già.
		if (had !== this.opened.size > 0 && this.aim === "all" && this.camera && !this.stopMotion) this.show(this.target());
		if (!first && !prefersReducedMotion()) {
			for (const { id } of sights.pins) {
				if (!before.has(id)) this.sightPins.get(id)?.disc.animate([{ opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1 }], { duration: SIGHT_IN_MS, easing: EASE_OUT });
			}
		}
		if (this.stopMotion) this.paint();
		else if (this.camera) this.rest();
	}

	/**
	 * Che cosa si guarda quando non è una tappa né un volo: un posto, quelli di un giorno, quelli di una città.
	 * `null`: niente in particolare, e la mappa resta dov'è. `asked` cresce a ogni richiesta: la stessa
	 * inquadratura si rifà, se intanto la mappa è andata altrove.
	 */
	look(frame: Frame | null, asked: number) {
		const again = asked !== this.framed;
		if (sameFrame(frame, this.frame) && !(again && frame && this.aim === "free")) {
			this.framed = asked;
			return;
		}
		this.framed = asked;
		this.frame = frame;
		if (!frame) {
			if (this.aim === "look") this.aim = "free";
			return;
		}
		this.halt();
		this.aim = "look";
		this.fly();
	}

	/** Tutto il viaggio, senza rifarlo: si torna da una città. */
	showAll() {
		this.halt();
		this.aim = "all";
		this.fly();
	}

	/** Verso ciò che si inquadra adesso. */
	private fly() {
		const { camera } = this;
		if (!camera || this.size.width === 0) return;
		const target = this.target();
		if (prefersReducedMotion()) {
			this.show(target);
			this.fade();
			this.rest();
			return;
		}
		const move = this.toward(target, Math.abs(target.zoom - camera.zoom) > DIVE_FROM ? DIVE_MS : FLY_MS);
		let named = false;
		this.run(move.ms, (elapsed) => {
			if (!named && elapsed >= NAMES_AT * move.ms) {
				named = true;
				this.nameFrom(target, null);
			}
			this.show(move.camera(elapsed));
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
		this.halt();
		this.flatten();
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
	drawnAt(camera: View) {
		// Finché il fondo non si vede comanda la scena, tranne sotto il dito di chi trascina.
		if (!this.lit && this.aim !== "free") return;
		this.camera = nearestWorld(camera, this.route);
		this.paint();
	}

	grabbed() {
		this.halt();
		this.aim = "free";
	}

	/** `moved`: un gesto l'ha portata altrove, a questo zoom (contando l'anticipo) e con questo punto in mezzo a ciò che si vede. `tapped`: un tocco dove non c'è niente. */
	listen(on: { moved: (zoom: number, at: Point) => void; tapped: () => void }) {
		this.on = on;
	}

	tapped() {
		this.on?.tapped();
	}

	settled() {
		this.rest();
		const { camera, size } = this;
		if (!camera || this.aim !== "free") return;
		const { x, y } = visibleCenter(size, this.inset());
		const world = worldPx(camera.zoom);
		// Inclinata si guarda già il punto in mezzo a ciò che si vede.
		const at = isEye(camera) ? camera : { x: camera.x + (x - size.width / 2) / world, y: camera.y + (y - size.height / 2) / world };
		this.on?.moved(camera.zoom + this.early, at);
	}

	/** Accende e spegne il 3D, da dove si è. Vuole il fondo acceso. */
	tilt(on: boolean) {
		if (on === this.tilted) return;
		// Se si stava ancora raddrizzando, adesso è piatta.
		this.halt();
		const { gl, camera, size } = this;
		if (!gl || !camera) return;
		this.tilted = on;
		const at = visibleCenter(size, this.inset());
		let to: View;
		let flat: Camera | null = null;
		if (on) {
			gl.tilt(reliefOf(this.route));
			this.root.classList.replace("bg-map-sea", "bg-map-sky");
			this.canvas = new TripMapCanvas((p) => gl.project(p));
			this.canvas.el.setAttribute(MAP_PART_ATTR, "canvas" satisfies MapPart);
			this.canvas.resize(size, this.ratio);
			this.overlay.prepend(this.canvas.el);
			const from = eyeOf(camera, size, at);
			this.camera = from;
			to = this.aim === "free" ? { ...from, pitch: tiltAt(from.zoom, TILT_FREE) } : this.target();
		} else {
			flat = this.aim === "free" && isEye(camera) ? keepInWorld(cameraOf(camera), size) : this.target();
			to = eyeOf(flat, size, at);
		}
		let arrived = false;
		const end = () => {
			if (!flat) return;
			// Fermata a metà da un dito si raddrizza dov'è, e il dito la trascina.
			this.flatten();
			if (arrived) this.show(flat);
		};
		if (prefersReducedMotion()) {
			this.show(to);
			arrived = true;
			end();
			this.fade();
			this.rest();
			return;
		}
		const move = this.toward(to, TILT_MS, TILT_MS);
		this.run(
			move.ms,
			(elapsed) => {
				arrived = elapsed >= move.ms;
				this.show(move.camera(elapsed));
			},
			end,
			// Spegnendosi cede subito: raddrizzata a trascinamento cominciato, la libreria perderebbe il gesto.
			on ? DOUBLE_MS : 0,
		);
	}

	/** Piatta, subito. */
	private flatten() {
		const { camera } = this;
		this.tilted = false;
		this.root.classList.replace("bg-map-sky", "bg-map-sea");
		this.canvas?.el.remove();
		this.canvas = null;
		if (!camera || !isEye(camera)) return;
		const flat = keepInWorld(cameraOf(camera), this.size);
		this.camera = flat;
		this.gl?.tilt(null);
		this.gl?.jump(flat);
	}

	/**
	 * Una tappa, un volo, o niente. Fra due tappe che si seguono il mezzo fa la strada; se no la mappa ci
	 * vola. Quella già scelta si ritrova, se intanto la mappa è andata altrove; un volo già scelto riparte.
	 */
	choose(id: string | null) {
		if (id === this.chosen && (id === null || this.stopMotion || (!this.flown && this.there()))) return;
		const { stops, legs } = this.route;
		const before = this.chosenIndex();
		this.chosen = id;
		this.flown = id === null ? null : flownWith(this.route, id);
		const index = this.chosenIndex();
		this.halt();
		if (this.flown) return this.board(this.flown);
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
			const move = this.toward(target, before < 0 ? FLY_FIRST_MS : FLY_MS);
			this.mark(at, before < 0 ? undefined : stops[before].id);
			if (before < 0) this.animateRing([{ transform: "scale(1.7)", opacity: 0 }, { transform: "none", opacity: 1 }], move.ms, EASE_OUT);
			this.run(move.ms, (elapsed) => {
				if (this.ringed) this.ringed.t = easeOut(elapsed / move.ms);
				this.show(move.camera(elapsed));
			}, () => this.mark(at));
			return;
		}

		const backwards = leg.from === index;
		this.depart();
		if (isEye(from)) return this.follow(from, leg, backwards);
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

	/** Un volo: si inquadra tutto il suo viaggio, e l'aereo fa la strada da lui in poi, passando dallo scalo. */
	private board({ rides }: Flown) {
		this.mark(null);
		this.aim = "flight";
		const { camera } = this;
		if (!camera) return this.paint();
		const target = this.target();
		if (prefersReducedMotion()) {
			this.show(target);
			this.fade();
			this.rest();
			return;
		}
		if (isEye(target)) this.visit(tour(this.route, target, this.size, this.inset(), { rise: this.rise, legs: rides, from: isEye(camera) ? camera : target }));
		else this.play(target, rides, FLY_MS);
	}

	/** Un mezzo sulla mappa inclinata: di carta lo dipinge la tela, gli altri sono un disco. */
	private carrier(leg: Leg, backwards: boolean) {
		const paper = isPaper(leg.mode);
		// Nasce quando parte: prima non saprebbe che aspetto avere, e coprirebbe un numero.
		let disc: ReturnType<TripMapStage["mover"]> | null = null;
		if (paper) this.canvas?.el.setAttribute(MAP_TRAVELER_ATTR, leg.mode ?? "");
		const remove = () => {
			disc?.remove();
			disc = null;
		};
		return {
			at: (vehicle: Vehicle | null) => {
				if (paper) this.riding = vehicle && { leg, vehicle, backwards };
				else if (vehicle) (disc ??= this.mover(leg, 1.25)).at(vehicle.t, vehicle.done, backwards);
				else remove();
			},
			remove: () => {
				remove();
				this.riding = null;
				this.canvas?.el.removeAttribute(MAP_TRAVELER_ATTR);
			},
		};
	}

	/** Inclinata si segue il mezzo da vicino. */
	private follow(from: Eye, leg: Leg, backwards: boolean) {
		const ends = [this.route.stops[leg.from].id, this.route.stops[leg.to].id];
		const [before, at] = backwards ? ends.reverse() : ends;
		const trip = journey(from, leg, backwards, this.size, this.inset());
		const carrier = this.carrier(leg, backwards);
		this.select(null);
		this.ringed = { id: before };
		const [leaves, arrives] = [trip.leaves / trip.ms, trip.arrives / trip.ms];
		this.animateRing(
			[
				{ transform: "none", opacity: 1, offset: 0 },
				{ transform: "none", opacity: 1, offset: leaves * 0.5 },
				{ transform: "scale(1.5)", opacity: 0, offset: leaves },
				{ transform: "scale(1.8)", opacity: 0, offset: arrives - 0.05, easing: EASE_OUT },
				{ transform: "none", opacity: 1, offset: arrives + 0.05 },
				{ transform: "none", opacity: 1, offset: 1 },
			],
			trip.ms,
			"linear",
		);
		let arrived = false;
		this.run(
			trip.ms,
			(elapsed) => {
				if (elapsed > trip.leaves) this.ringed = { id: at };
				if (elapsed >= trip.arrives && !arrived) {
					arrived = true;
					this.select(at);
					this.beat(at);
				}
				carrier.at(trip.vehicle(elapsed));
				this.show(trip.eye(elapsed));
			},
			() => {
				carrier.remove();
				this.mark(at);
			},
		);
	}

	/** Il fuoco della tastiera è su questo segno: se non si vede, la mappa ci si sposta, senza sceglierlo. */
	reveal(id: string) {
		const mark = [...this.route.stops.map(({ id, at, fan }) => ({ id, at, fan })), ...this.sights.pins.map(({ id, at }) => ({ id, at, fan: 0 }))].find((other) => other.id === id);
		if (!mark || !this.camera) return;
		const { x, y, visible } = this.markAt(mark);
		const { width, height } = this.size;
		const inset = this.inset();
		if (visible && x > inset.left && x < width - inset.right && y > inset.top && y < height - inset.bottom) return;
		this.halt();
		this.aim = "free";
		const { at } = mark;
		this.show(isEye(this.camera) ? { ...this.camera, x: at.x, y: at.y } : cameraWith(at, visibleCenter(this.size, inset), this.camera.zoom, this.size));
		this.rest();
	}

	/** Tutto l'itinerario: la mappa si allarga e il mezzo disegna la strada, una tappa alla volta. Inclinata si arriva dal mondo, e si va a vedere ogni tratta. */
	playAll() {
		const now = performance.now();
		// Un doppio clic vale uno: il secondo colpo salterebbe il giro appena partito, o lo rifarebbe appena saltato.
		if (this.aim === "all" && now < this.asked + DOUBLE_MS) return;
		this.asked = now;
		const { touring } = this;
		this.halt();
		this.chosen = null;
		this.flown = null;
		this.mark(null);
		this.aim = "all";
		if (!this.camera) return;
		const target = this.target();
		if (prefersReducedMotion()) {
			this.show(target);
			this.fade();
			this.rest();
			return;
		}
		if (isEye(target)) {
			if (!touring) {
				this.touring = true;
				return this.visit(tour(this.route, target, this.size, this.inset(), { rise: this.rise }));
			}
			// Il giro dura: chi ha già visto preme ancora, e ha tutto il viaggio.
			const move = this.toward(target, FLY_MS);
			return this.run(move.ms, (elapsed) => this.show(move.camera(elapsed)));
		}
		this.play(target, [...this.route.legs.keys()], OPEN_MS);
	}

	/** La mappa va su `target`, e il mezzo fa le strade di `rides` una alla volta. Una che da lì non si vede non prende tempo, e di una che esce si fa la parte che si vede. */
	private play(target: Camera, rides: readonly number[], opens: number) {
		const from = this.camera ?? target;
		const moved = Math.abs(from.zoom - target.zoom) > 0.01 || Math.hypot(from.x - target.x, from.y - target.y) > 1e-6;
		const move = this.toward(target, opens);
		let start = moved ? opens - 100 : 60;
		const drawings = rides.flatMap((i): Drawing[] => {
			const leg = this.route.legs[i];
			const part = seenPart(leg, target, this.size);
			if (!part) return [];
			const [a, b] = part.map((t) => toScreen(curveAt(leg, t), target, this.size));
			const all = part[0] === 0 && part[1] === 1;
			const ms = leg.mode === "aereo" && all ? 1300 : Math.hypot(b.x - a.x, b.y - a.y) > 60 ? 900 : 560;
			const drawing = { leg: i, part, start, ms, ease: easeSeen(part), ride: true };
			start += ms + PAUSE_MS;
			return [drawing];
		});
		const beats = this.beats(drawings);
		let named = false;
		this.run(Math.max(opens, start), (elapsed) => {
			// Il giro dura, e i posti di un volo scelto adesso un nome non l'hanno ancora.
			if (!named && elapsed >= (moved ? NAMES_AT * opens : 0)) {
				named = true;
				this.nameFrom(target, null);
			}
			beats(elapsed);
			this.draw(drawings, elapsed);
			this.show(moved ? move.camera(elapsed) : target);
		});
	}

	/** Si va su una tratta alla volta, dove il suo mezzo parte e disegna la strada, e alla fine si guarda tutto. Il giro intero comincia dal mondo, che gira e si avvicina. */
	private visit(trip: Tour) {
		const { legs } = this.route;
		const beats = this.beats(trip.rides.map(({ leg, leaves, arrives }) => ({ leg, part: WHOLE, start: leaves, ms: arrives - leaves })));
		const views = [...trip.views];
		const turns = new Map(trip.rides.map(({ leg }, i) => [leg, i]));
		let ride = -1;
		let carrier: ReturnType<TripMapStage["carrier"]> | null = null;
		this.depart();
		// Da lontano i numeri sono uno sull'altro: i nomi tornano una tratta alla volta.
		this.writeSides([]);
		this.run(
			trip.ms,
			(elapsed) => {
				const eye = trip.eye(elapsed);
				this.gl?.passing(trip.passes.some(([from, to]) => elapsed >= from && elapsed < to));
				const now = trip.rides.findLastIndex(({ starts }) => elapsed >= starts);
				if (now !== ride) {
					ride = now;
					carrier?.remove();
					carrier = this.carrier(legs[trip.rides[ride].leg], false);
				}
				const vehicle = ride < 0 ? null : trip.vehicle(ride, elapsed);
				while (views.length > 0 && elapsed >= views[0].at) {
					const view = views.shift()!;
					this.nameFrom(view.from, view.ride === undefined ? null : legs[trip.rides[view.ride].leg]);
				}
				// La strada è dietro al mezzo; quella delle tratte già fatte resta.
				this.drawn = legs.map((_, i) => {
					const turn = turns.get(i);
					if (turn === undefined || turn < ride) return 1;
					return turn > ride ? 0 : (vehicle?.done ?? (elapsed < trip.rides[turn].arrives ? 0 : 1));
				});
				carrier?.at(vehicle);
				beats(elapsed);
				this.show(eye);
			},
			() => {
				carrier?.remove();
				this.touring = false;
				this.gl?.passing(false);
			},
		);
	}

	/** Un numero risponde quando la strada lo lascia, e quando lo raggiunge. */
	private beats(drawings: readonly Pick<Drawing, "leg" | "part" | "start" | "ms">[]) {
		const { stops, legs } = this.route;
		const due = drawings
			.flatMap(({ leg, part: [from, to], start, ms }) => [...(from > 0 ? [] : [{ stop: legs[leg].from, at: start }]), ...(to < 1 ? [] : [{ stop: legs[leg].to, at: start + ms }])])
			.filter(({ stop, at }, i, all) => i === 0 || stop !== all[i - 1].stop || at - all[i - 1].at > PAUSE_MS + 1);
		return (elapsed: number) => {
			while (due.length > 0 && elapsed >= due[0].at) this.beat(stops[due.shift()!.stop].id);
		};
	}

	// ── a tutto schermo, e ritorno ───────────────────────────────────────────

	/** Dalla card allo schermo: cresce dal suo riquadro, e i punti partono da dove sono. `frame`: ciò che si guarda aprendola. */
	enter(shell: HTMLElement, host: HTMLElement, from: Box, inset: () => Inset, frame: Frame | null) {
		this.halt();
		const before = this.camera;
		const seen = { width: from.width, height: from.height };
		host.append(this.root);
		this.inset = inset;
		this.frame = frame;
		this.aim = frame ? "look" : "all";
		this.measure();
		const target = this.target();
		this.gl?.resize(appZoom(this.root));
		// Senza una card da cui crescere, finché nessun posto ha un punto, compare.
		if (!before || from.width === 0 || prefersReducedMotion()) {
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
			Infinity,
		);
	}

	/** Dallo schermo alla card, che inquadra `frame` o il viaggio. `then` quando è finito: da lì in poi la rimette al suo posto `dock()`. */
	leave(shell: HTMLElement, to: Box, inset: Inset, frame: Frame | null, then: () => void) {
		this.halt();
		this.chosen = null;
		this.flown = null;
		this.frame = frame;
		this.mark(null);
		const from = this.camera;
		if (!from || prefersReducedMotion()) return then();
		// Nessuna card in cui tornare: nessun posto ha un punto.
		if (to.width === 0) {
			shell.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_REDUCED_MS, easing: EASE_OUT, fill: "forwards" });
			return this.run(FADE_REDUCED_MS, () => {}, then, Infinity);
		}
		const card = { width: to.width, height: to.height };
		const [framed, closest] = this.whole();
		const fit = fitRoute(framed, card, inset, closest);
		this.earlyTo = frame ? earlier(fit.zoom) : 0;
		const target = this.fromBox(fit, card, to);
		// Inclinata si raddrizza chiudendosi: piatta davvero la rimette `dock()`.
		const move = this.toward(isEye(from) ? eyeOf(target, this.size, { x: to.left + to.width / 2, y: to.top + to.height / 2 }) : target, CLOSE_MS, CLOSE_MS);
		// Tengono l'ultimo fotogramma: fra la fine e lo smontaggio lo schermo intero tornerebbe a vedersi.
		for (const el of shell.querySelectorAll(`[${MAP_CHROME_ATTR}]`)) {
			el.animate([{ opacity: 1 }, { opacity: 0 }], { duration: CHROME_OUT_MS, easing: EASE_OUT, fill: "forwards" });
		}
		shell.animate([{ clipPath: "inset(0px round 0px)" }, { clipPath: this.clip(to, 28) }], { duration: CLOSE_MS, easing: EASE_OUT, fill: "forwards" });
		this.run(CLOSE_MS, (elapsed) => this.show(move.camera(elapsed)), then, Infinity);
	}

	/** La camera di una card, spostata perché dallo schermo intero si veda la stessa cosa nello stesso punto. */
	private fromBox(camera: Camera, seen: Size, box: Box): Camera {
		return cameraWith(camera, { x: box.left + seen.width / 2, y: box.top + seen.height / 2 }, camera.zoom, this.size);
	}

	private clip({ left, top, width, height }: Box, radius: number): string {
		return `inset(${top}px ${this.size.width - left - width}px ${this.size.height - top - height}px ${left}px round ${radius}px)`;
	}

	// ── un movimento alla volta ──────────────────────────────────────────────

	/** Da qui a lì. Inclinata si gira e si alza intanto, e ci mette il tempo suo se non se ne dice un altro. */
	private toward(to: View, ms: number, tilted?: number): { ms: number; camera: (elapsed: number) => View } {
		const from = this.camera ?? to;
		if (isEye(from) && isEye(to)) {
			const move = hop(from, to, this.size);
			const lasts = tilted ?? move.ms;
			return { ms: lasts, camera: (elapsed) => move.eye(Math.min(1, elapsed / lasts) * move.ms) };
		}
		const move = flight(from, to, this.size);
		return { ms, camera: (elapsed) => move.camera(easeOut(elapsed / ms)) };
	}

	/** `firm`: per quanto un tocco non la ferma. Di solito il tempo del secondo clic di un doppio clic. */
	private run(ms: number, frame: (elapsed: number) => void, end: () => void = () => {}, firm = DOUBLE_MS) {
		const started = performance.now();
		const [early, earlyTo] = [this.early, this.earlyTo];
		let handle = 0;
		let over = false;
		const finish = () => {
			if (over) return;
			over = true;
			cancelAnimationFrame(handle);
			this.stopMotion = null;
			this.firmUntil = 0;
			this.early = earlyTo;
			this.arrived();
			this.rider?.remove();
			this.rider = null;
			this.riding = null;
			this.drawn = this.route.legs.map(() => 1);
			end();
			this.rest();
		};
		const step = () => {
			const elapsed = Math.min(ms, performance.now() - started);
			this.early = early + ((earlyTo - early) * elapsed) / ms;
			frame(elapsed);
			if (over) return;
			if (elapsed >= ms) finish();
			else handle = requestAnimationFrame(step);
		};
		this.root.setAttribute(MAP_STATE_ATTR, "moving");
		this.stopMotion = finish;
		this.firmUntil = started + firm;
		step();
	}

	/** Ferma ciò che si muove. La camera resta dov'è: chi riparte, riparte da lì. */
	halt() {
		this.stopMotion?.();
		for (const extra of this.extras.splice(0)) extra.finish();
	}

	/** Un mezzo parte: per strada i posti non si vedono, nemmeno da vicino. */
	private depart() {
		const near = this.camera ? this.sightsShown(this.camera.zoom) : 0;
		this.travelling = true;
		// Da adesso lo strato è `hidden`: senza la visibilità scritta qui la dissolvenza non si vedrebbe.
		if (near > 0) this.sightLayer?.animate([{ opacity: near, visibility: "visible" }, { opacity: 0, visibility: "visible" }], { duration: SIGHT_IN_MS, easing: EASE_OUT });
	}

	private arrived() {
		if (!this.travelling) return;
		this.travelling = false;
		const near = this.camera ? this.sightsShown(this.camera.zoom) : 0;
		if (near > 0) this.sightLayer?.animate([{ opacity: 0 }, { opacity: near }], { duration: SIGHT_IN_MS, easing: EASE_OUT });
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

	/** Scelto un volo si vede solo il suo viaggio. */
	private sees(what: "stops" | "legs", index: number): boolean {
		return this.flown === null || this.flown[what].includes(index);
	}

	/** Quanta parte di una tratta si vede da uno sguardo. Inclinata si disegna tutta: dove finisce lo dice il globo. */
	private partSeen(leg: Leg, from: View): Part | null {
		return isEye(from) ? WHOLE : seenPart(leg, from, this.size);
	}

	private readonly rise = (p: Point, over: readonly Point[] = []) => this.gl?.rise(p, over) ?? 0;

	/** Ciò che si inquadra senza una tappa scelta, e fin dove ci si avvicina: ciò che dice `look()`, o il viaggio. */
	private whole(): [framed: Framed, closest: number] {
		if (this.frame) return [{ stops: this.frame.points.map((at) => ({ at })), legs: [] }, this.frame.closest];
		// Il viaggio si guarda dai suoi numeri: più vicino lascerebbero il posto ai posti da vedere.
		return [stopsOnly(this.route), this.opened.size > 0 ? NEAR_FROM : MAX_FIT_ZOOM];
	}

	private target(): View {
		const view = this.aimed();
		this.earlyTo = this.aim === "look" && this.frame ? earlier(view.zoom) : 0;
		return view;
	}

	private aimed(): View {
		const { route, size, flown } = this;
		const index = this.chosenIndex();
		const inset = this.inset();
		if (route.stops.length === 0 && !this.frame) return cameraWith({ x: 0.5, y: 0.5 }, visibleCenter(size, inset), 0, size);
		if (this.aim === "stop" && index >= 0) return this.tilted ? stopEye(route, index, size, inset) : stopCamera(route, index, size, inset);
		const [framed, closest] = this.aim === "flight" && flown ? [partOf(route, flown), MAX_FIT_ZOOM] : this.whole();
		return this.tilted ? wholeEye(framed, size, inset, { rise: this.rise, closest }) : fitRoute(framed, size, inset, closest);
	}

	/** La tappa scelta è già dove la si guarda. */
	private there(): boolean {
		const index = this.chosenIndex();
		if (!this.camera || index < 0) return true;
		// Inclinata ci si arriva in due modi, dietro un mezzo o volando: basta che sia lei al centro, e che nessuno l'abbia spostata.
		if (isEye(this.camera)) {
			const { at } = this.route.stops[index];
			return this.aim === "stop" && Math.hypot(at.x - this.camera.x, at.y - this.camera.y) * worldPx(this.camera.zoom) < 2;
		}
		const target = stopCamera(this.route, index, this.size, this.inset());
		const off = toScreen(target, this.camera, this.size);
		return Math.abs(target.zoom - this.camera.zoom) < 0.01 && Math.hypot(off.x - this.size.width / 2, off.y - this.size.height / 2) < 2;
	}

	private measure() {
		this.size = { width: this.root.clientWidth, height: this.root.clientHeight };
		this.canvas?.resize(this.size, this.ratio);
	}

	/** Pixel veri per pixel del layout. */
	private get ratio() {
		return window.devicePixelRatio * appZoom(this.root);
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

	private show(camera: View) {
		const still = this.camera !== null && sameView(this.camera, camera);
		this.camera = camera;
		if (!this.stopMotion) this.early = this.earlyTo;
		if (!still) this.gl?.jump(camera);
		// Col fondo acceso dipinge `drawnAt`, nello stesso fotogramma in cui il mondo si sposta.
		if (still || !this.gl || !this.lit) this.paint();
	}

	/** Gli elementi scritti da React: si ritrovano a ogni cambiamento delle tappe. */
	private collect() {
		const part = <E extends Element>(root: ParentNode, name: MapPart) => root.querySelector<E>(`[${MAP_PART_ATTR}="${name}"]`);
		const pinsBy = (...attrs: string[]) =>
			new Map(
				Array.from(this.overlay.querySelectorAll<HTMLElement>(attrs.map((attr) => `[${attr}]`).join())).flatMap((el): [string, Pin][] => {
					const id = attrs.map((attr) => el.getAttribute(attr)).find((value) => value !== null) ?? "";
					const disc = part<HTMLElement>(el, "disc");
					const label = part<HTMLElement>(el, "label");
					return disc && label ? [[id, { el, disc, label, width: label.offsetWidth }]] : [];
				}),
			);
		this.pins = pinsBy(MAP_STOP_ATTR, MAP_DOT_ATTR);
		this.sightPins = pinsBy(MAP_SIGHT_ATTR);
		this.sightLayer = part<HTMLElement>(this.overlay, "sights");
		const paths = (name: MapPart) => Array.from(part(this.overlay, name)?.querySelectorAll("path") ?? []);
		this.road = paths("road");
		this.dayRoad = paths("day");
		this.ring = part<HTMLElement>(this.overlay, "ring");
		// Dopo «Riprova» i numeri sono nuovi, e la tappa scelta è ancora quella.
		if (!this.stopMotion) this.select(this.chosen);
	}

	/** Dove cade un punto a schermo, e se il globo lo nasconde. */
	private place(p: Point): Seen {
		const { gl, size } = this;
		const camera = this.camera!;
		if (gl && isEye(camera)) return { ...gl.project(p), visible: see(p, 0, camera, size).visible };
		return { ...toScreen(p, camera, size), visible: true };
	}

	private markAt({ at, fan }: { at: Point; fan: number }): Seen {
		const { x, y, visible } = this.place(at);
		return { x: x + fan, y, visible };
	}

	private pinAt(index: number): Seen {
		return this.markAt(this.route.stops[index]);
	}

	/** Quanto si vedono i posti da vedere, da 0 a 1: con un volo scelto si vede solo il suo viaggio. */
	private sightsShown(zoom: number): number {
		if (this.flown || this.travelling || this.sights.pins.length === 0) return 0;
		return this.sights.hunting ? 1 : nearness(zoom + this.early);
	}

	/** Quanto si vede un numero: quello di una città sfuma quando compaiono i suoi posti, a meno che non sia scelto. */
	private stopShown(id: string, near: number): number {
		if (this.sights.hunting) return 0;
		return this.opened.has(id) && id !== this.chosen ? 1 - near : 1;
	}

	/** La strada fra le tappe se ne va coi numeri; da una tappa scelta si vede dove porta. */
	private roadShown(near: number): number {
		if (this.sights.hunting) return 0;
		return this.opened.size === 0 || this.chosenIndex() >= 0 ? 1 : 1 - near;
	}

	/** Quanta strada si dipinge di una tratta: niente se non si vede, o se la stessa è già lì, fatta da un'altra. */
	private inked(index: number): number {
		const { twin } = this.route.legs[index];
		const done = (i: number) => (this.sees("legs", i) ? (this.drawn[i] ?? 1) : 0);
		return twin !== undefined && done(twin) >= 1 ? 0 : done(index);
	}

	private paint() {
		const { camera, size, route } = this;
		if (!camera || size.width === 0) return;
		const pins = route.stops.map((_, i) => this.pinAt(i));
		const near = this.sightsShown(camera.zoom);
		const roads = this.roadShown(near);
		const { sights } = this;
		// Da lontano non si chiede nemmeno dove cadono.
		const spots = near > 0 ? sights.pins.map(({ at }) => this.place(at)) : [];
		// Prima la tela, che legge i colori: dopo aver spostato i numeri il browser rifarebbe i conti dello stile.
		if (isEye(camera)) {
			const holes = [
				...pins.flatMap(({ x, y }, i) => (this.sees("stops", i) && this.stopShown(route.stops[i].id, near) > 0 ? [{ x, y, radius: GAP_PX + (route.stops[i].id === this.chosen ? 8 : 0) }] : [])),
				...spots.map(({ x, y }, i) => ({ x, y, radius: GAP_PX + SIGHT_GAP + (sights.pins[i].chosen ? 5 : 0) })),
			];
			this.canvas?.paint({ eye: camera, size, route, drawn: route.legs.map((_, i) => this.inked(i)), shown: roads, day: near > 0 ? sights.road : [], dayShown: near, holes, riding: this.riding });
		}
		for (const [i, stop] of route.stops.entries()) {
			const pin = this.pins.get(stop.id);
			if (!pin) continue;
			const { x, y, visible } = pins[i];
			const shown = this.stopShown(stop.id, near);
			pin.el.style.transform = `translate(${x}px, ${y}px)`;
			pin.el.style.visibility = this.sees("stops", i) && shown > 0 ? "visible" : "hidden";
			// Mentre svanisce segue lo zoom: la dissolvenza che ha per il globo gli andrebbe dietro.
			pin.el.style.opacity = shown < 1 ? String(shown) : "";
			pin.el.style.transition = shown < 1 ? "none" : "";
			pin.el.toggleAttribute(BEHIND_ATTR, !visible);
		}
		if (this.sightLayer) {
			this.sightLayer.style.opacity = near < 1 ? String(near) : "";
			this.sightLayer.style.visibility = near > 0 ? "" : "hidden";
		}
		for (const [i, { x, y, visible }] of spots.entries()) {
			const el = this.sightPins.get(sights.pins[i].id)?.el;
			if (!el) continue;
			el.style.transform = `translate(${x}px, ${y}px)`;
			el.style.visibility = visible ? "" : "hidden";
		}
		// Più lontano da un numero grande, o da una fila di numeri nello stesso posto.
		const gap = (index: number) => {
			const { id, together } = route.stops[index];
			return (id === this.chosen ? 8 : 0) + (together - 1) * 13;
		};
		const lay = (lines: readonly SVGPathElement[], path: string) => {
			for (const line of lines) if (line.getAttribute("d") !== path) line.setAttribute("d", path);
		};
		lay(this.road, isEye(camera) || roads === 0 ? "" : route.legs.map((leg, i) => legPath(leg, camera, size, { from: gap(leg.from), to: gap(leg.to) }, this.inked(i))).join(""));
		lay(this.dayRoad, isEye(camera) || near === 0 ? "" : sights.road.map((leg) => legPath(leg, camera, size, { from: SIGHT_GAP, to: SIGHT_GAP })).join(""));
		const [far, day] = [this.road[0], this.dayRoad[0]].map((line) => line?.parentElement);
		if (far) far.style.opacity = roads < 1 ? String(roads) : "";
		if (day) day.style.opacity = near < 1 ? String(near) : "";

		if (this.ring) {
			const index = (id?: string) => route.stops.findIndex((stop) => stop.id === id);
			const [a, b] = [index(this.ringed?.id), index(this.ringed?.to)];
			const [p, q, t] = [pins[a], pins[b < 0 ? a : b], this.ringed?.t ?? 0];
			this.ring.style.visibility = p?.visible && q.visible && !sights.hunting ? "visible" : "hidden";
			if (p) this.ring.style.transform = `translate(${p.x + (q.x - p.x) * t}px, ${p.y + (q.y - p.y) * t}px)`;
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
			const p = this.place(curveAt(leg, on));
			el.style.transform = `translate(${p.x}px, ${p.y}px) scale(${scale})`;
		};
		this.moved = place;
		return {
			/** `t` è il punto della curva, `done` quanta strada sembra aver fatto: tornando indietro sono opposti. */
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
		let riding: { leg: number; t: number; done: number } | null = null;
		for (const { leg, part, start, ms, ease, ride } of drawings) {
			const time = Math.min(1, Math.max(0, (elapsed - start) / ms));
			const [[from, to], [a, b]] = [part, lookOf(part)];
			const x = ease(time);
			const t = from + (to - from) * x;
			this.drawn[leg] = time <= 0 ? 0 : time >= 1 ? 1 : t;
			if (ride && time > 0 && time < 1) riding = { leg, t, done: a + (b - a) * x };
		}
		if (this.rider && this.rider.leg !== riding?.leg) {
			this.rider.remove();
			this.rider = null;
		}
		if (!riding) return;
		this.rider ??= { leg: riding.leg, ...this.mover(this.route.legs[riding.leg], 0.92) };
		this.rider.at(riding.t, riding.done);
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
		if (!this.camera || this.size.width === 0) return;
		const marks = this.marks(this.camera.zoom);
		this.writeSides(this.sides(marks, this.order(marks), (mark) => this.markAt(mark), this.over(), [this.roads(this.camera)]));
	}

	/** Tutti i segni, visti da uno zoom: prima quelli di `Route.stops`, nello stesso ordine, poi i posti da vedere. */
	private marks(zoom: number): Mark[] {
		const near = this.sightsShown(zoom);
		return [
			...this.route.stops.map(({ id, at, fan, n, named }, i): Mark => {
				const chosen = id === this.chosen;
				return {
					id,
					at,
					fan,
					pin: this.pins.get(id),
					rank: chosen ? 0 : id === this.today ? 1 : n !== null ? 2 : 4,
					radius: n === null ? 8 : chosen ? 23 : 15,
					clear: n === null ? 10 : chosen ? 24 : 17,
					named,
					shown: this.sees("stops", i) && this.stopShown(id, near) > 0.5,
				};
			}),
			...this.sights.pins.map(({ id, at, chosen, faint }): Mark => ({
				id,
				at,
				fan: 0,
				pin: this.sightPins.get(id),
				rank: chosen ? 0 : 3,
				radius: chosen ? 13 : 9,
				clear: chosen ? 15 : 11,
				named: !faint,
				shown: near > 0.5,
			})),
		];
	}

	/** Chi scrive per primo il suo nome: ciò che si è scelto, la tappa di oggi, le altre, i posti da vedere, quelli dei voli. */
	private order(marks: readonly Mark[]): number[] {
		return marks.map((_, i) => i).sort((a, b) => marks[a].rank - marks[b].rank || a - b);
	}

	/** I nomi per lo sguardo a cui si sta arrivando: tutti, o i due capi di una tratta. */
	private nameFrom(from: View, leg: Leg | null) {
		const { size } = this;
		const { stops } = this.route;
		const marks = this.marks(from.zoom);
		const seen = ({ at, fan }: Mark): Seen => {
			const spot = isEye(from) ? see(at, this.rise(at, from.over), from, size) : { ...toScreen(at, from, size), visible: true };
			return { ...spot, x: spot.x + fan };
		};
		const order = leg ? [leg.from, leg.to].map((i) => nameHolder(stops, i)).filter((i) => i >= 0) : this.order(marks);
		const sides = this.sides(marks, order, seen, this.over(), leg ? this.shy(leg, from) : [this.roads(from)]);
		const before = marks.map(({ pin }) => pin?.label.getAttribute("data-side"));
		this.writeSides(sides, marks);
		for (const [i, { pin }] of marks.entries()) {
			if (sides[i] && sides[i] !== before[i]) this.accompany(pin?.label, [{ opacity: 0 }, { opacity: 1 }], { duration: NAME_IN_MS, easing: EASE_OUT });
		}
	}

	/** Un punto di una tratta da uno sguardo, che può essere quello a cui si sta arrivando; `null` dietro il globo. */
	private along(leg: Leg, t: number, from: View): Point | null {
		const p = curveAt(leg, t);
		if (!isEye(from)) return toScreen(p, from, this.size);
		const { x, y, visible } = see(p, altitudeAt(leg, t) + this.rise(p, from.over), from, this.size);
		return visible ? { x, y } : null;
	}

	/** I puntini delle strade: un nome li copre solo se non c'è altro posto. ⚠️ Un conto lungo: mai a ogni fotogramma. */
	private roads(from: View): LabelBox[] {
		const near = this.sightsShown(from.zoom);
		const trip = this.roadShown(near) > 0.5 ? this.route.legs.filter((_, i) => this.sees("legs", i)) : [];
		return [...trip, ...(near > 0.5 ? this.sights.road : [])]
			.flatMap((leg) => roadDots((t) => this.along(leg, t, from), this.size, []))
			.map(({ x, y }) => ({ left: x, right: x, top: y, bottom: y }));
	}

	/** Dove i nomi dei capi di una tratta stanno solo se non c'è altro posto: contro il bordo, e per ultima la sua strada, dove passa il mezzo. */
	private shy(leg: Leg, from: View): LabelBox[][] {
		const { width, height } = this.size;
		const all = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
		const rim = [{ ...all, right: RIM }, { ...all, left: width - RIM }, { ...all, bottom: RIM }, { ...all, top: height - RIM }];
		const road = ROAD_SAMPLES.flatMap((t): LabelBox[] => {
			const p = this.along(leg, t, from);
			return p ? [{ left: p.x - ROAD_ROOM, right: p.x + ROAD_ROOM, top: p.y - ROAD_ROOM, bottom: p.y + ROAD_ROOM }] : [];
		});
		return [rim, road];
	}

	/** Ciò che la pagina scrive sopra la mappa. ⚠️ Misura la pagina: mai a ogni fotogramma. */
	private over(): LabelBox[] {
		const base = this.root.getBoundingClientRect();
		const zoom = appZoom(this.root);
		return Array.from(this.root.parentElement?.parentElement?.querySelectorAll(`[${MAP_OVER_ATTR}]`) ?? []).map((el) => {
			const box = el.getBoundingClientRect();
			return { left: (box.left - base.left) / zoom, right: (box.right - base.left) / zoom, top: (box.top - base.top) / zoom, bottom: (box.bottom - base.top) / zoom };
		});
	}

	/** Da che parte sta il nome di ogni segno di `order`, coi segni dove dice `at`. */
	private sides(marks: readonly Mark[], order: readonly number[], at: (mark: Mark) => Seen, taken: readonly LabelBox[], shy: readonly LabelBox[][] = []): (LabelSide | null)[] {
		return placeLabels(
			marks.map((mark) => {
				// Nascosto non c'è: né il suo nome, né il posto che toglierebbe agli altri.
				const nowhere = { x: -Infinity, y: -Infinity, radius: 0, label: 0 };
				if (!mark.shown) return nowhere;
				const { x, y, visible } = at(mark);
				return visible ? { x, y, radius: mark.radius, label: mark.named ? (mark.pin?.width ?? 0) : 0 } : nowhere;
			}),
			this.size,
			order,
			taken,
			shy,
		);
	}

	/** Scrive i nomi, e dice al fondo quanto spazio si prendono. Senza un lato un nome non c'è. */
	private writeSides(sides: readonly (LabelSide | null)[], marks = this.marks(this.camera?.zoom ?? 0)) {
		const taken = marks.flatMap(({ at, fan, pin, clear, shown }, i): Taken[] => {
			const side = sides[i] ?? null;
			const width = pin?.width ?? 0;
			pin?.label.setAttribute("data-side", side ?? "none");
			if (!shown) return [];
			const out = (toward: LabelSide, length: number) => (side === toward ? clear + 8 + length : clear);
			const across = side === "top" || side === "bottom" ? Math.max(clear, width / 2) : clear;
			// `fan`: il numero sta di lato al suo punto, e lo spazio con lui.
			return [
				{
					at: lngLat(at),
					reach: [out("top", 22), Math.max(0, Math.max(across, out("right", width)) + fan), out("bottom", 22), Math.max(0, Math.max(across, out("left", width)) - fan)],
				},
			];
		});
		this.gl?.keepClear(taken);
	}
}
