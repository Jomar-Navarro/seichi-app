import type { MouseEvent } from "react";
import { appZoom, layoutRect } from "@/lib/app-zoom";
import { flipDeltas } from "@/lib/flip";
import { lastNavigation } from "@/lib/last-navigation";
import { EASE_DRAW, EASE_OUT, EASE_TRAVEL, prefersReducedMotion } from "@/lib/motion";
import { CITY_SEEN_KEY, citySeen, headings, rememberCity, routePoints, type CityChange, type Point, type StopsChange } from "@/lib/stops-motion";
import { ROW_KEY_ATTR, ROW_NAME_ATTR } from "./ink-motion";

/*
 * Le tappe in movimento (#326; scheda `docs/design/schede/viaggi-movimento.md` § 3): dal viaggio
 * alle tappe e ritorno, una tappa nuova, le date che cambiano, il cambio di città.
 *
 * Si muovono gli elementi VERI, con `element.animate()` e senza `fill` che resti: sotto c'è già
 * lo stato d'arrivo, quindi annullare tutto è portare a termine tutto (`scene().end`). Ciò che si
 * aggiunge (il mezzo, il pennello, la goccia) è muto e si toglie alla fine.
 *
 * ⚠️ Memoria di modulo (react.md): esiste solo nel browser, e tiene posizioni e id, non testi.
 *
 * Movimento ridotto: tappa nuova, date e ingresso sfumano; nel cambio di città il numero di oggi
 * è già pieno, e non passa nessun mezzo. Il ritorno al viaggio non si muove.
 */

/** Che pezzo di una tappa è: lo scrivono `TripStopsList` e `StopNumber`. */
export const PART_ATTR = "data-stop-part";
type StopPart = "number" | "digit" | "fill" | "row" | "text" | "when" | "detail" | "road" | "mode" | "said" | "add";
export const part = (name: StopPart) => ({ [PART_ATTR]: name });

const FADE_REDUCED_MS = 200;
/** Il foglio scende, poi l'elenco si muove. */
const AFTER_SHEET_MS = 200;
const FLIP_MS = 440;
const ROLL_MS = 420;
const NUMBER_SIZE_PX = 28;

const partsOf = (root: Element, name: StopPart) => Array.from(root.querySelectorAll<HTMLElement>(`[${PART_ATTR}="${name}"]`));
const partOf = (root: Element, name: StopPart) => root.querySelector<HTMLElement>(`[${PART_ATTR}="${name}"]`);
const rowsOf = (root: Element) => Array.from(root.querySelectorAll<HTMLElement>(`[${ROW_KEY_ATTR}]`));
const keyOf = (row: Element) => row.getAttribute(ROW_KEY_ATTR) ?? "";
const rowOf = (root: Element, id: string) => rowsOf(root).find((row) => keyOf(row) === id) ?? null;

// ── una scena ──────────────────────────────────────────────────────────────

/** Fotogrammi con il loro istante in millisecondi, su `total`. La curva vale fino al successivo. */
const timed = (total: number, ...frames: [at: number, frame: Keyframe, easing?: string][]): Keyframe[] =>
	frames.map(([at, frame, easing = "linear"]) => ({ ...frame, offset: at / total, easing }));

export interface Scene {
	play: (el: Element | null, frames: Keyframe[], timing: KeyframeAnimationOptions) => Animation | null;
	/** Un elemento che c'è solo per la durata. */
	add: (parent: Element, el: HTMLElement, first?: boolean) => void;
	onEnd: (undo: () => void) => void;
	pause: () => void;
	resume: () => void;
	/** Tutto è partito: finisce da sé, o al primo tocco o tasto, e allora avvisa (`onCut`). */
	arm: (onCut?: () => void) => void;
	/** Porta tutto a termine. */
	end: () => void;
	active: () => boolean;
}

/** Più animazioni che finiscono insieme. `elapsed`: da quanto è cominciata, se la si riprende. */
function scene(elapsed = 0): Scene {
	const animations: Animation[] = [];
	const undo: (() => void)[] = [];
	let over = false;
	let cut = () => {};
	const end = () => {
		if (over) return;
		over = true;
		document.removeEventListener("pointerdown", cut, true);
		document.removeEventListener("keydown", cut, true);
		for (const animation of animations) animation.cancel();
		for (const back of undo) back();
	};
	return {
		play(el, frames, timing) {
			if (!el || over) return null;
			// `backwards` tiene il primo fotogramma durante l'attesa, e dopo non resta.
			const animation = el.animate(frames, { fill: "backwards", ...timing });
			if (elapsed > 0) animation.currentTime = elapsed;
			animations.push(animation);
			return animation;
		},
		add(parent, el, first = false) {
			el.setAttribute("aria-hidden", "true");
			if (first) parent.prepend(el);
			else parent.append(el);
			undo.push(() => el.remove());
		},
		onEnd: (back) => void undo.push(back),
		pause: () => animations.forEach((animation) => animation.pause()),
		resume: () => animations.forEach((animation) => animation.play()),
		arm(onCut) {
			if (over) return;
			cut = () => {
				onCut?.();
				end();
			};
			document.addEventListener("pointerdown", cut, true);
			document.addEventListener("keydown", cut, true);
			void Promise.allSettled(animations.map((animation) => animation.finished)).then(end);
		},
		end,
		active: () => !over,
	};
}

function floating(style: Partial<CSSStyleDeclaration>): HTMLElement {
	const el = document.createElement("span");
	Object.assign(el.style, { position: "absolute", pointerEvents: "none", ...style });
	return el;
}

/** La goccia che si allarga da un numero: un anello d'inchiostro, che svanisce. */
function ripple(s: Scene, root: HTMLElement, at: Point, delay: number) {
	const drop = floating({
		left: `${at.x - 22}px`,
		top: `${at.y - 22}px`,
		width: "44px",
		height: "44px",
		borderRadius: "50%",
		background: "var(--cta-bg)",
	});
	s.add(root, drop);
	s.play(
		drop,
		[
			{ transform: "scale(0.4)", opacity: 0 },
			{ transform: "none", opacity: 0.26, offset: 0.2 },
			{ transform: "scale(1.9)", opacity: 0 },
		],
		{ duration: 900, delay, easing: EASE_OUT, fill: "both" },
	);
}

/**
 * Dov'è un elemento dentro la lista, che è `relative`. ⚠️ Con gli `offset`, non con il rettangolo a
 * schermo: mentre un foglio scende la pagina dietro è ancora rimpicciolita (`data-recede`), e un
 * numero può essere in volo. Le righe si spostavano senza motivo, e la goccia cadeva accanto.
 */
function placeIn(root: HTMLElement, el: HTMLElement): Point {
	const place = { x: 0, y: 0 };
	for (let node: Element | null = el; node instanceof HTMLElement && node !== root; node = node.offsetParent) {
		place.x += node.offsetLeft;
		place.y += node.offsetTop;
	}
	return place;
}

function centerIn(root: HTMLElement, el: HTMLElement): Point {
	const { x, y } = placeIn(root, el);
	return { x: x + el.offsetWidth / 2, y: y + el.offsetHeight / 2 };
}

/** La lista ritaglia i suoi angoli: chi arriva da fuori sparirebbe sul bordo. */
function unclip(s: Scene, from: Element, root: HTMLElement) {
	for (let el = from.parentElement; el; el = el.parentElement) {
		if (getComputedStyle(el).overflow !== "visible" && el.style.overflow === "") {
			const box = el;
			box.style.overflow = "visible";
			s.onEnd(() => box.style.removeProperty("overflow"));
		}
		if (el === root) return;
	}
}

// ── dal viaggio alle tappe, e ritorno ──────────────────────────────────────

const ENTER_MS = 460;
const RETURN_MS = 380;
/** Quando finisce l'ingresso: l'ultima riga comincia a 620 e dura 300. */
const ENTRY_END_MS = 920;
/** Una rete lenta tiene la pagina di prima a schermo: le posizioni valgono finché è lei che si vede. */
const TAP_TTL_MS = 5000;
/** Il ritorno si muove solo se la pagina del viaggio c'è già: dopo uno scheletro volerebbe dal nulla. */
const SAME_MOMENT_MS = 120;

type Places = ReadonlyMap<string, Point>;

let tap: { tripId: string; from: Places; at: number; startedAt: number | null } | null = null;
let left: { tripId: string; from: Places; at: number } | null = null;
let systemAnimatedAt = Number.NEGATIVE_INFINITY;

/** Dove sono numeri e nomi. Del nome si misura la prima riga di testo: le due pagine lo incolonnano in modo diverso. */
function movers(root: Element): Map<string, { el: HTMLElement; at: Point }> {
	const found = new Map<string, { el: HTMLElement; at: Point }>();
	for (const row of rowsOf(root)) {
		const number = partOf(row, "number");
		const name = row.querySelector<HTMLElement>(`[${ROW_NAME_ATTR}]`);
		if (!number || !name) continue;
		const box = layoutRect(number);
		found.set(`${keyOf(row)} number`, { el: number, at: { x: box.left, y: box.top } });
		const range = document.createRange();
		range.selectNodeContents(name);
		const line = range.getClientRects()[0];
		if (!line) continue;
		const zoom = appZoom(name);
		found.set(`${keyOf(row)} name`, { el: name, at: { x: line.left / zoom, y: line.top / zoom } });
	}
	return found;
}

const placesOf = (root: Element): Places => new Map(Array.from(movers(root), ([key, { at }]) => [key, at]));

/**
 * Numeri e nomi volano dal posto che avevano nell'altra pagina a quello che hanno qui. La pagina
 * può scorrere durante il volo (Indietro ripristina lo scorrimento dopo il primo fotogramma): si
 * ripete il conto da dove la lista si trova.
 */
function fly(s: Scene, root: HTMLElement, from: Places, duration: number): Set<string> {
	const flown: { animation: Animation; dx: number; dy: number }[] = [];
	const ids = new Set<string>();
	const frames = (dx: number, dy: number) => [{ transform: `translate(${dx}px, ${dy}px)` }, { transform: "none" }];
	for (const [key, { el, at }] of movers(root)) {
		const start = from.get(key);
		if (!start) continue;
		const dx = start.x - at.x;
		const dy = start.y - at.y;
		const animation = s.play(el, frames(dx, dy), { duration, easing: EASE_OUT });
		if (!animation) continue;
		unclip(s, el, root);
		flown.push({ animation, dx, dy });
		ids.add(key.split(" ")[0]);
	}
	const top = layoutRect(root).top;
	const follow = () => {
		const moved = top - layoutRect(root).top;
		for (const { animation, dx, dy } of flown) (animation.effect as KeyframeEffect).setKeyframes(frames(dx, dy + moved));
	};
	window.addEventListener("scroll", follow, { capture: true, passive: true });
	s.onEnd(() => window.removeEventListener("scroll", follow, true));
	return ids;
}

/** Il tocco che porta alle tappe, dalla loro sezione nella pagina del viaggio. `true` se si parte davvero. */
export function tapToStops(event: MouseEvent, root: HTMLElement, tripId: string): boolean {
	// Un clic che apre una scheda nuova non porta da nessuna parte, qui.
	if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return false;
	if (!(event.target instanceof Element) || !event.target.closest("a")) return false;
	tap = { tripId, from: placesOf(root), at: performance.now(), startedAt: null };
	return true;
}

function playEntry(root: HTMLElement, from: Places, elapsed: number): Scene {
	const s = scene(elapsed);
	const fade = (el: Element | null, delay: number, duration = 260) =>
		s.play(el, [{ opacity: 0 }, { opacity: 1 }], { duration, delay, easing: EASE_OUT });
	const shared = fly(s, root, from, ENTER_MS);
	for (const row of rowsOf(root)) {
		const flown = shared.has(keyOf(row));
		drawRoad(s, row, flown ? 220 : 460, flown ? 380 : 300);
		for (const el of [partOf(row, "mode"), partOf(row, "said")]) fade(el, flown ? 380 : 560);
		if (!flown) fade(partOf(row, "row"), 620, 300);
		else for (const el of [...partsOf(row, "when"), ...partsOf(row, "detail")]) fade(el, 140);
	}
	fade(partOf(root, "add"), 300, 300);
	return s;
}

const drawRoad = (s: Scene, row: Element, delay: number, duration: number) =>
	s.play(partOf(row, "road"), [{ clipPath: "inset(0 0 100% 0)" }, { clipPath: "inset(0)" }], { duration, delay, easing: EASE_DRAW });

/**
 * L'elenco delle tappe è comparso. Lo chiama due volte lo stesso ingresso: lo scheletro, che ha
 * già le tappe, e la pagina vera quando ne prende il posto. La seconda prosegue da dove si era.
 *
 * ⚠️ In un microtask: Next riporta la pagina in cima nello stesso commit, ma dopo gli effetti dei
 * figli, e misurato prima l'elenco starebbe altrove. Il microtask arriva comunque prima del disegno.
 */
export function enterStops(root: HTMLElement, tripId: string, change: CityChange | null, day: string): () => void {
	const stops: (() => void)[] = [];
	let gone = false;
	queueMicrotask(() => {
		if (gone) return;
		const now = performance.now();
		const reduced = prefersReducedMotion();
		if (tap && (tap.tripId !== tripId || now - (tap.startedAt ?? tap.at) > (tap.startedAt === null ? TAP_TTL_MS : ENTRY_END_MS))) tap = null;
		const flight = tap;
		// Prima il cambio di città: misura i numeri fermi, e l'ingresso che gli va sopra ha la precedenza.
		if (change && !reduced) stops.push(startCityChange(root, change, day, flight !== null));
		if (flight) {
			flight.startedAt ??= now;
			const elapsed = now - flight.startedAt;
			const s = reduced ? scene(elapsed) : playEntry(root, flight.from, elapsed);
			if (reduced) s.play(root, [{ opacity: 0 }, { opacity: 1 }], { duration: FADE_REDUCED_MS, easing: EASE_OUT });
			// Portato a termine con un tocco, non ricomincia nella pagina che prende il posto dello scheletro.
			s.arm(() => (tap = null));
			stops.push(s.end);
		}
	});
	return () => {
		gone = true;
		for (const stop of stops) stop();
	};
}

/** Si lasciano le tappe: dove stavano numeri e nomi, se si torna subito al viaggio. */
export function leaveStops(root: HTMLElement, tripId: string) {
	const at = performance.now();
	left = at - systemAnimatedAt < 1000 ? null : { tripId, from: placesOf(root), at };
}

/** Il gesto dal bordo di iOS anima già il ritorno: le due animazioni si sommerebbero (`journey-motion.ts`). */
export function watchSystemBack(): () => void {
	const navigation = (window as Window & { navigation?: EventTarget }).navigation;
	const target: EventTarget = navigation ?? window;
	const type = navigation ? "navigate" : "popstate";
	const note = (event: Event) => {
		if ((event as Event & { hasUAVisualTransition?: boolean }).hasUAVisualTransition) systemAnimatedAt = performance.now();
	};
	target.addEventListener(type, note, true);
	return () => target.removeEventListener(type, note, true);
}

/** La sezione delle tappe nella pagina del viaggio è comparsa: se si torna dalle tappe, i numeri rientrano. */
export function returnToTrip(root: HTMLElement, tripId: string): () => void {
	const from = left;
	left = null;
	if (!from || from.tripId !== tripId || performance.now() - from.at > SAME_MOMENT_MS) return () => {};
	if (lastNavigation() !== "traverse" || prefersReducedMotion()) return () => {};
	const s = scene();
	let gone = false;
	queueMicrotask(() => {
		if (gone) return;
		fly(s, root, from.from, RETURN_MS);
		s.arm();
	});
	return () => {
		gone = true;
		s.end();
	};
}

// ── una tappa nuova, le date che cambiano ──────────────────────────────────

/** Dov'è ogni riga dall'alto della lista: la riga, non la tappa intera, che comincia dalla sua strada. */
export function stopTops(root: HTMLElement): Map<string, number> {
	const tops = new Map<string, number>();
	for (const row of rowsOf(root)) {
		const line = partOf(row, "row");
		if (line) tops.set(keyOf(row), placeIn(root, line).y);
	}
	return tops;
}

/** La cifra gira dentro il suo cerchio: due copie, e l'originale invisibile ma letto. */
function rollNumber(s: Scene, number: HTMLElement, from: number, to: number, delay: number) {
	const digit = partOf(number, "digit");
	if (!digit) return;
	const total = delay + ROLL_MS;
	s.play(digit, timed(total, [0, { opacity: 0 }], [total, { opacity: 0 }]), { duration: total });
	const window = floating({ inset: "0", overflow: "hidden", borderRadius: "50%" });
	const way = to > from ? 1 : -1;
	for (const [n, start, stop] of [
		[from, 0, -way],
		[to, way, 0],
	]) {
		const copy = floating({ inset: "0", display: "flex", alignItems: "center", justifyContent: "center" });
		copy.textContent = String(n);
		window.append(copy);
		s.play(copy, [{ transform: `translateY(${start * 100}%)` }, { transform: `translateY(${stop * 100}%)` }], {
			duration: ROLL_MS,
			delay,
			easing: EASE_OUT,
			fill: "both",
		});
	}
	s.add(number, window);
}

/** Il pennello chiude il cerchio di una tappa nuova, e la cifra vi compare. */
function brushNumber(s: Scene, number: HTMLElement, delay: number) {
	const digit = partOf(number, "digit");
	const fill = partOf(number, "fill");
	s.play(digit, [{ opacity: 0 }, { opacity: 1 }], { duration: 240, delay: delay + 220, easing: EASE_OUT });
	if (fill) {
		s.play(
			fill,
			[
				{ transform: "scale(0)", opacity: 0 },
				{ transform: "scale(0.36)", opacity: 1, offset: 0.01 },
				{ transform: "none", opacity: 1 },
			],
			{ duration: 420, delay, easing: EASE_OUT },
		);
		return;
	}
	const total = delay + 520;
	s.play(number, timed(total, [0, { boxShadow: "none" }], [total, { boxShadow: "none" }]), { duration: total });
	const NS = "http://www.w3.org/2000/svg";
	const svg = document.createElementNS(NS, "svg");
	svg.setAttribute("viewBox", `0 0 ${NUMBER_SIZE_PX} ${NUMBER_SIZE_PX}`);
	Object.assign(svg.style, { position: "absolute", inset: "0", overflow: "visible", transform: "rotate(-90deg)" });
	const circle = document.createElementNS(NS, "circle");
	for (const [name, value] of Object.entries({ cx: 14, cy: 14, r: 13.25, fill: "none", pathLength: 100 })) circle.setAttribute(name, String(value));
	circle.style.stroke = "var(--line-strong)";
	svg.append(circle);
	const brush = floating({ inset: "0" });
	brush.append(svg);
	s.add(number, brush);
	s.play(
		circle,
		[
			{ strokeDasharray: "0 100", strokeWidth: "3px" },
			{ strokeDasharray: "100 0", strokeWidth: "1.5px" },
		],
		{ duration: 520, delay, easing: EASE_DRAW, fill: "both" },
	);
}

/**
 * L'elenco è cambiato per un gesto, e il foglio è appena sceso. `before`: dov'era ogni riga.
 */
export function playStopsChange(root: HTMLElement, change: StopsChange, before: ReadonlyMap<string, number>): Scene {
	const s = scene();
	const touched = new Set([...change.added, ...change.renumbered.keys(), ...change.rerouted, ...change.redated]);
	if (prefersReducedMotion()) {
		for (const row of rowsOf(root)) {
			if (touched.has(keyOf(row))) s.play(row, [{ opacity: 0 }, { opacity: 1 }], { duration: FADE_REDUCED_MS, easing: EASE_OUT });
		}
		s.arm();
		return s;
	}

	const deltas = flipDeltas(before, stopTops(root));
	const isNew = change.added.size > 0;
	for (const row of rowsOf(root)) {
		const id = keyOf(row);
		const number = partOf(row, "number");
		const words = [partOf(row, "mode"), partOf(row, "said")];
		if (change.added.has(id)) {
			drawRoad(s, row, AFTER_SHEET_MS + 180, 420);
			const rise = (el: Element | null, delay: number) =>
				s.play(
					el,
					[
						{ opacity: 0, transform: "translateY(6px)" },
						{ opacity: 1, transform: "none" },
					],
					{ duration: 300, delay: AFTER_SHEET_MS + delay, easing: EASE_OUT },
				);
			for (const el of words) rise(el, 280);
			rise(partOf(row, "text"), 620);
			if (number) {
				brushNumber(s, number, AFTER_SHEET_MS + 480);
				ripple(s, root, centerIn(root, number), AFTER_SHEET_MS + 820);
			}
			continue;
		}
		const dy = deltas.get(id);
		if (dy !== undefined) {
			s.play(row, [{ transform: `translateY(${dy}px)` }, { transform: "none" }], { duration: FLIP_MS, delay: AFTER_SHEET_MS, easing: EASE_OUT });
		}
		const n = change.renumbered.get(id);
		if (n && number) rollNumber(s, number, n.from, n.to, AFTER_SHEET_MS + 60);
		const fade = (el: Element | null) =>
			s.play(el, [{ opacity: 0 }, { opacity: 1 }], { duration: 260, delay: AFTER_SHEET_MS + 160, easing: EASE_OUT });
		if (change.redated.has(id)) for (const el of [...partsOf(row, "when"), ...partsOf(row, "detail")]) fade(el);
		if (change.rerouted.has(id)) {
			// In testa a una tappa nuova la strada si disegna dopo il suo cerchio.
			drawRoad(s, row, AFTER_SHEET_MS + (isNew ? 700 : 240), 380);
			for (const el of words) fade(el);
		}
	}
	s.arm();
	return s;
}

// ── si cambia città ────────────────────────────────────────────────────────

/** Il tempo di guardare dove si era, e che l'ingresso o lo splash finiscano. */
const CITY_LEAD_MS = 900;
const LEAVE_MS = 200;
const RUN_MS = 1150;
const RUN_PLANE_MS = 1500;
/** Il numero di oggi si riempie prima che il mezzo si fermi, o per un attimo non c'è né l'uno né l'altro. */
const FILL_AT = 0.88;
const FILL_MS = 420;
const STEPS = 36;
const RING = "inset 0 0 0 1.5px var(--line-strong)";
/** Il segno del mezzo che corre: lo leggono gli scenari e2e. */
export const TRAVELER_ATTR = "data-stop-traveler";

let city: { stopId: string; startedAt: number } | null = null;

/** `localStorage` può lanciare in navigazione privata: chi non può ricordare non mostra. */
function readSeen(): { raw: string | null } | null {
	try {
		const raw = localStorage.getItem(CITY_SEEN_KEY);
		localStorage.setItem(CITY_SEEN_KEY, raw ?? "");
		return { raw };
	} catch {
		return null;
	}
}

function markSeen(day: string, stopId: string) {
	try {
		localStorage.setItem(CITY_SEEN_KEY, rememberCity(localStorage.getItem(CITY_SEEN_KEY), day, stopId));
	} catch {
		// `readSeen()` ha già provato a scrivere: qui non c'è altro da fare.
	}
}

/**
 * Parte da sola, una volta per tappa e per telefono (D29). Le parole sono già quelle di oggi:
 * aspetta solo il pieno del numero. Non parte dietro il blocco né in una scheda nascosta, e se i
 * due numeri sono fuori schermo aspetta che ci arrivino.
 */
function startCityChange(root: HTMLElement, change: CityChange, day: string, entering: boolean): () => void {
	// Già partita nello scheletro: prosegue da dove si era.
	const age = city?.stopId === change.to ? performance.now() - city.startedAt : Number.POSITIVE_INFINITY;
	const resumed = age < cityTimes(change).total ? age : null;
	if (resumed === null) {
		const seen = readSeen();
		if (!seen || citySeen(seen.raw, day, change.to)) return () => {};
	}
	if (root.closest("[inert]") || document.visibilityState !== "visible") return () => {};
	const from = rowOf(root, change.from);
	const to = rowOf(root, change.to);
	const numbers = [from && partOf(from, "number"), to && partOf(to, "number")];
	if (!to || !numbers[0] || !numbers[1]) return () => {};

	const s = scene(resumed ?? 0);
	playCityChange(s, root, numbers[0], numbers[1], to, change, entering);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const run = (elapsed: number) => {
		// Vista da quando il mezzo parte: chi esce prima la ritrova.
		timer = setTimeout(() => markSeen(day, change.to), Math.max(0, CITY_LEAD_MS - elapsed));
		s.arm(() => (city = null));
	};
	s.onEnd(() => clearTimeout(timer));
	if (resumed !== null) {
		run(resumed);
		return s.end;
	}

	s.pause();
	const visible = new Set<Element>();
	const watcher = new IntersectionObserver(
		(entries) => {
			for (const entry of entries) {
				if (entry.isIntersecting) visible.add(entry.target);
				else visible.delete(entry.target);
			}
			if (visible.size < 2) return;
			watcher.disconnect();
			city = { stopId: change.to, startedAt: performance.now() };
			s.resume();
			run(0);
		},
		// La barra in basso copre gli ultimi 96 pixel del telefono.
		{ threshold: 0.9, rootMargin: "0px 0px -96px 0px" },
	);
	for (const number of numbers) if (number) watcher.observe(number);
	s.onEnd(() => watcher.disconnect());
	return s.end;
}

/** Gli istanti del cambio, dalla prima attesa. */
function cityTimes({ mode }: CityChange) {
	const run = mode === "aereo" ? RUN_PLANE_MS : RUN_MS;
	const start = CITY_LEAD_MS;
	return { run, start, arrive: start + LEAVE_MS + run * FILL_AT, total: start + LEAVE_MS + run + FILL_MS };
}

function playCityChange(
	s: Scene,
	root: HTMLElement,
	from: HTMLElement,
	to: HTMLElement,
	toRow: HTMLElement,
	change: CityChange,
	entering: boolean,
) {
	const { mode } = change;
	const flies = mode === "aereo";
	const { run, start, arrive, total } = cityTimes(change);
	const play = (el: Element | null, frames: Keyframe[], timing: KeyframeAnimationOptions = { duration: total }) => s.play(el, frames, timing);
	const fromDigit = partOf(from, "digit");
	const plain = getComputedStyle(from).color;
	const onInk = "var(--cta-text)";

	// 1. L'inchiostro lascia il numero di ieri.
	const ghost = floating({ inset: "0", borderRadius: "50%", background: "var(--cta-bg)" });
	s.add(from, ghost, true);
	play(
		ghost,
		timed(
			total,
			[0, { transform: "none", opacity: 1 }],
			[start, { transform: "none", opacity: 1 }, EASE_OUT],
			[start + 240, { transform: "scale(0.36)", opacity: 1 }],
			[start + 241, { transform: "scale(0.36)", opacity: 0 }],
			[total, { transform: "scale(0.36)", opacity: 0 }],
		),
		{ duration: total, fill: "both" },
	);
	play(
		fromDigit,
		timed(
			total,
			[0, { opacity: 1, color: onInk }],
			[start, { opacity: 1, color: onInk }],
			[start + 110, { opacity: 0, color: onInk }],
			[start + 111, { opacity: 0, color: plain }],
			[start + 410, { opacity: 0, color: plain }, EASE_OUT],
			[start + 610, { opacity: 1, color: plain }],
			[total, { opacity: 1, color: plain }],
		),
	);

	// 2. Il numero di oggi aspetta vuoto; arrivando dalla pagina del viaggio, dove era pieno, si svuota in volo.
	const emptied = 260;
	play(
		partOf(to, "fill"),
		timed(
			total,
			[0, { transform: "none", opacity: entering ? 1 : 0 }],
			[emptied, { transform: "none", opacity: 0 }],
			[emptied + 1, { transform: "scale(0.36)", opacity: 0 }],
			[arrive - 1, { transform: "scale(0.36)", opacity: 0 }],
			[arrive, { transform: "scale(0.36)", opacity: 1 }, EASE_OUT],
			[arrive + FILL_MS, { transform: "none", opacity: 1 }],
			[total, { transform: "none", opacity: 1 }],
		),
	);
	play(to, timed(total, [0, { boxShadow: RING }], [arrive, { boxShadow: RING }], [arrive + 1, { boxShadow: "none" }], [total, { boxShadow: "none" }]));
	play(
		partOf(to, "digit"),
		timed(
			total,
			[0, { opacity: 1, color: entering ? onInk : plain }],
			[emptied, { opacity: 1, color: plain }],
			[arrive - 240, { opacity: 1, color: plain }],
			[arrive - 130, { opacity: 0, color: plain }],
			[arrive - 129, { opacity: 0, color: onInk }],
			[arrive + 120, { opacity: 0, color: onInk }, EASE_OUT],
			[arrive + 340, { opacity: 1, color: onInk }],
			[total, { opacity: 1, color: onInk }],
		),
	);
	const still = partOf(toRow, "mode");
	play(
		still,
		timed(
			total,
			[0, { opacity: 1 }],
			[start, { opacity: 1 }],
			[start + 160, { opacity: 0 }],
			[arrive + 80, { opacity: 0 }, EASE_OUT],
			[arrive + 380, { opacity: 1 }],
			[total, { opacity: 1 }],
		),
	);

	// 3. Il mezzo fa la strada, e la goccia si allarga dove arriva.
	const points = routePoints(centerIn(root, from), centerIn(root, to), flies ? 10 : 0, STEPS);
	const timing: KeyframeAnimationOptions = { duration: run, delay: start + LEAVE_MS, easing: EASE_TRAVEL, fill: "both" };
	const traveler = floating({ left: "0", top: "0", width: "0", height: "0", zIndex: "2" });
	traveler.setAttribute(TRAVELER_ATTR, mode ?? "");
	s.add(root, traveler);
	play(
		traveler,
		points.map((p) => ({ transform: `translate(${p.x}px, ${p.y}px)` })),
		timing,
	);
	const icon = still?.querySelector("svg") ?? null;
	const along = (frame: (t: number, i: number) => Keyframe) => points.map((_, i) => frame(i / STEPS, i));
	/** Esce crescendo dal numero nel primo decimo, rientra nell'ultimo ventesimo. */
	const size = (t: number) => Math.min(1, t / 0.1, (1 - t) / 0.05);
	if (flies && icon) {
		const turn = headings(points);
		const height = (t: number) => Math.sin(Math.PI * t);
		// La sagoma di Lucide guarda in alto a destra: per seguire la rotta gira di altri 45 gradi.
		const plane = (shadow: boolean) => {
			const el = vehicle(30, icon, 30);
			el.style.color = shadow ? "#000" : "var(--cta-bg)";
			if (shadow) el.style.filter = "blur(2px)";
			const svg = el.firstElementChild as SVGElement;
			svg.style.overflow = "visible";
			for (const path of svg.querySelectorAll<SVGElement>("path")) {
				Object.assign(path.style, { fill: "currentColor", stroke: shadow ? "none" : "var(--sheet)", strokeWidth: "3", paintOrder: "stroke" });
			}
			traveler.append(el);
			return el;
		};
		play(
			plane(true),
			along((t, i) => ({
				transform: `translateY(${9 * height(t)}px) rotate(${turn[i] + 45}deg) scale(${0.35 + 0.45 * size(t) + 0.1 * height(t)})`,
				opacity: 0.34 * height(t),
			})),
			timing,
		);
		play(
			plane(false),
			along((t, i) => ({
				transform: `translateY(${-9 * height(t)}px) rotate(${turn[i] + 45}deg) scale(${0.35 + 0.5 * size(t) + 0.4 * height(t)})`,
				opacity: Math.min(1, size(t) * 2),
			})),
			timing,
		);
	} else {
		const disc = vehicle(icon ? 30 : 10, icon, 18);
		Object.assign(disc.style, { borderRadius: "50%", background: "var(--cta-bg)", color: "var(--cta-text)" });
		if (icon) disc.style.boxShadow = "0 0 0 2px var(--sheet), 0 6px 14px rgb(0 0 0 / 0.3)";
		traveler.append(disc);
		play(
			disc,
			along((t) => ({ transform: `scale(${0.93 * (0.35 + 0.65 * size(t))})`, opacity: Math.min(1, size(t) * 2) })),
			timing,
		);
	}
	ripple(s, root, centerIn(root, to), arrive);
}

/** Il mezzo, centrato sul punto in cui si trova: l'icona è quella ferma sulla strada. */
function vehicle(size: number, icon: SVGElement | null, iconSize: number): HTMLElement {
	const el = floating({
		left: `${-size / 2}px`,
		top: `${-size / 2}px`,
		width: `${size}px`,
		height: `${size}px`,
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
	});
	if (icon) {
		const copy = icon.cloneNode(true) as SVGElement;
		copy.setAttribute("width", String(iconSize));
		copy.setAttribute("height", String(iconSize));
		el.append(copy);
	}
	return el;
}
