/**
 * Dalla riga al dettaglio (Fase 29d, #282; scheda del movimento §4.3): la parte
 * con il DOM del viaggio. La matematica sta in `lib/journey.ts`.
 *
 * I segni: la riga marca il suo nome e la sua cifra con `data-journey-source`,
 * la testata del dettaglio il titolo e la cifra grande con `data-journey-target`,
 * tutti con `data-journey-id` (l'id del conto o dell'obiettivo).
 *
 * Il viaggio d'andata parte al tocco, non all'arrivo della pagina: le copie si
 * staccano dalla riga e volano verso dove la testata stava l'ultima volta (o,
 * la prima, verso il titolo e la cifra della pagina di partenza). Quando la
 * testata vera compare (lo scheletro, poi la pagina), la meta si corregge da
 * dove le copie si trovano, con la loro velocità: nessuno scatto.
 *
 * Il ritorno rifà la strada: dalla freccia della testata, o da Indietro del
 * sistema verso la lista da cui si era partiti. A metà andata, si inverte da
 * dov'è. Mai quando è il sistema ad animare il ritorno (il gesto dal bordo di
 * iOS, `hasUAVisualTransition`): le due animazioni si sommerebbero.
 *
 * ⚠️ Memoria di modulo (react.md): esiste solo nel browser, e tiene posizioni e
 * copie, non dati dell'utente. Le copie nascono da `copyOf` e sono mute.
 *
 * Movimento ridotto: nessun viaggio, nessun elemento cambia posizione. La
 * pagina compare com'è, e lo scheletro dice già nome e cifra.
 */
import type { MouseEvent } from "react";
import { useUIStore } from "@/store/useUIStore";
import { layoutRect } from "@/lib/app-zoom";
import { prefersReducedMotion } from "@/lib/motion";
import {
	journeyFrames,
	journeySeconds,
	placeOf,
	retarget,
	shouldTravel,
	startJourney,
	type Box,
	type JourneyPreview,
	type JourneyRun,
	type Place,
} from "@/lib/journey";
import { onNavigationStart } from "@/lib/last-navigation";
import { copyOf } from "./sheet-motion";

export type JourneyPart = "name" | "amount";
const PARTS: JourneyPart[] = ["name", "amount"];

export const SOURCE_ATTR = "data-journey-source";
export const TARGET_ATTR = "data-journey-target";
export const ID_ATTR = "data-journey-id";
/** La lista accanto alla pagina (da 1280): da lì non si viaggia, la riga resta dov'è. */
export const SPLIT_RAIL_ATTR = "data-split-rail";
const LAYER_ATTR = "data-journey-layer";
/** L'originale mentre la sua copia viaggia: `opacity: 0` in `globals.css`. */
const HIDDEN_ATTR = "data-journey-hidden";

/** I segni di una parte, da spargere su un elemento. */
export function sourceMark(part: JourneyPart, id: string | undefined) {
	return id ? { [SOURCE_ATTR]: part, [ID_ATTR]: id } : {};
}

export function targetMark(part: JourneyPart, id: string | undefined) {
	return id ? { [TARGET_ATTR]: part, [ID_ATTR]: id } : {};
}

/**
 * Se la meta non compare entro questo tempo (una rete lenta, una pagina che non
 * arriva), le copie sfumano dove sono: un nome sospeso a metà schermo per
 * secondi direbbe che qualcosa si è rotto.
 */
const GIVE_UP_MS = 1500;
const GIVE_UP_FADE_MS = 150;

// ── misure e copie ─────────────────────────────────────────────────────────

interface Measure {
	/** Il rettangolo dell'elemento, dove si posa la sua copia. */
	rect: { left: number; top: number; width: number; height: number };
	/**
	 * Il testo dentro di lui: l'angolo in alto a sinistra delle lettere (dopo il
	 * padding e mezza interlinea) e il corpo come altezza. Due testi con corpo e
	 * interlinea diversi si allineano sulle lettere, non sulle scatole.
	 */
	box: Box;
	/** Il punto fermo della scala: lo stesso angolo, relativo all'elemento. */
	origin: string;
}

function measure(el: HTMLElement): Measure {
	const rect = layoutRect(el);
	const style = getComputedStyle(el);
	const size = Number.parseFloat(style.fontSize) || rect.height;
	const leading = Number.parseFloat(style.lineHeight);
	const line = Number.isFinite(leading) ? leading : size * 1.2;
	const x = Number.parseFloat(style.paddingLeft) || 0;
	const y = (Number.parseFloat(style.paddingTop) || 0) + (line - size) / 2;
	return {
		rect: {
			left: rect.left,
			top: rect.top,
			width: rect.width,
			height: rect.height,
		},
		box: {
			left: rect.left + x,
			top: rect.top + y,
			width: rect.width,
			height: size,
		},
		origin: `${x}px ${y}px`,
	};
}

/** Ciò che una copia fuori dal suo posto perderebbe: lo eredita dagli antenati. */
const TEXT_STYLE = [
	"font-family",
	"font-size",
	"font-weight",
	"font-style",
	"font-variant-numeric",
	"font-feature-settings",
	"line-height",
	"letter-spacing",
	"color",
	"white-space",
	"text-overflow",
	"overflow",
	"overflow-wrap",
	"word-break",
	"text-align",
	"display",
	"align-items",
	"gap",
	"padding",
	"box-sizing",
];

const px = (n: number) => `${n}px`;

function copyAt(el: HTMLElement, at: Measure): HTMLElement {
	const { clone } = copyOf(el);
	const style = getComputedStyle(el);
	for (const name of TEXT_STYLE) clone.style.setProperty(name, style.getPropertyValue(name));
	// Una copia non è una meta: chi cerca i segni nella pagina non deve trovarla.
	for (const node of [clone, ...clone.querySelectorAll<HTMLElement>("*")]) {
		node.removeAttribute(SOURCE_ATTR);
		node.removeAttribute(TARGET_ATTR);
		node.removeAttribute(ID_ATTR);
	}
	// L'originale può essere nascosto (da un viaggio, dalle cifre che girano).
	clone.removeAttribute(HIDDEN_ATTR);
	Object.assign(clone.style, { position: "absolute", margin: "0", maxWidth: "none", flex: "none", opacity: "1" });
	return setAt(clone, at);
}

/** Posa la copia sul rettangolo misurato: la trasformazione parte da lì. */
function setAt(copy: HTMLElement, at: Measure): HTMLElement {
	Object.assign(copy.style, {
		left: px(at.rect.left),
		top: px(at.rect.top),
		width: px(at.rect.width),
		height: px(at.rect.height),
		transformOrigin: at.origin,
	});
	return copy;
}

// ── lo stato del viaggio ───────────────────────────────────────────────────

interface Leg {
	part: JourneyPart;
	/** Dove sta (o stava) il testo della riga. */
	source: Measure;
	sourceEl: HTMLElement | null;
	sourceCopy: HTMLElement;
	/** Dove sta il testo della testata; finché non compare, una previsione. */
	target: Measure | null;
	predicted: Measure | null;
	targetEl: HTMLElement | null;
	targetCopy: HTMLElement | null;
	run: JourneyRun;
	animations: Animation[];
}

interface Journey {
	id: string;
	/** La lista da cui si è partiti (`/conti`, `/risparmi`): la meta del ritorno. */
	section: string;
	direction: "out" | "back";
	legs: Leg[];
	layer: HTMLElement;
	observer: MutationObserver;
	giveUp: ReturnType<typeof setTimeout> | null;
}

let journey: Journey | null = null;

/** Dove stava la riga di ogni id quando si è partiti, e com'era: il ritorno ci torna. */
const departures = new Map<
	string,
	{
		section: string;
		legs: Partial<Record<JourneyPart, { at: Measure; copy: HTMLElement }>>;
	}
>();

/** Dove stava la testata di ogni lista all'ultimo arrivo: la previsione del prossimo viaggio. */
const arrivals = new Map<string, Partial<Record<JourneyPart, Measure>>>();

/** Gli originali nascosti mentre le copie viaggiano: si rivelano tutti alla fine. */
const hidden = new Set<HTMLElement>();

/**
 * Con un attributo, non con l'opacità inline: quella la usano anche le cifre che
 * girano (`digit-motion.ts`), e finendo la toglievano mentre la copia volava.
 */
function hide(el: HTMLElement) {
	el.setAttribute(HIDDEN_ATTR, "");
	hidden.add(el);
}

function revealAll() {
	for (const el of hidden) el.removeAttribute(HIDDEN_ATTR);
	hidden.clear();
}

function isCopy(el: Element) {
	return el.closest(`[${LAYER_ATTR}]`) !== null;
}

/**
 * ⚠️ Next tiene montata la pagina lasciata, nascosta con `display: none`, per
 * ritrovarla com'era: la riga della lista c'è già mentre si guarda il dettaglio,
 * e la testata di un dettaglio già visto c'è mentre si guarda la lista. Una meta
 * nascosta misura zero, e le copie volavano nell'angolo in alto a sinistra.
 */
function shown(el: Element) {
	return el.isConnected && !isCopy(el) && el.getClientRects().length > 0;
}

function find(attr: string, part: JourneyPart, id: string): HTMLElement | null {
	for (const el of document.querySelectorAll<HTMLElement>(`[${attr}="${part}"][${ID_ATTR}="${CSS.escape(id)}"]`)) {
		if (shown(el)) return el;
	}
	return null;
}

function sideBySide(): boolean {
	const rail = document.querySelector(`[${SPLIT_RAIL_ATTR}]`);
	return rail !== null && getComputedStyle(rail).display !== "none";
}

function layerNear(anchor: Element): HTMLElement {
	const layer = document.createElement("div");
	layer.setAttribute(LAYER_ATTR, "");
	layer.setAttribute("aria-hidden", "true");
	layer.inert = true;
	Object.assign(layer.style, {
		position: "fixed",
		inset: "0",
		pointerEvents: "none",
		zIndex: "40",
	});
	// Dentro `.app-scale`, dove le misure del layout valgono come `style` (#261).
	(anchor.closest(".app-scale") ?? document.body).appendChild(layer);
	return layer;
}

// ── le corse ───────────────────────────────────────────────────────────────

const elapsed = (leg: Leg) => Number(leg.animations[0]?.currentTime ?? 0) / 1000;

/** Fa partire le copie di una gamba dalla sua corsa; la vecchia animazione si ferma qui. */
function play(leg: Leg) {
	for (const animation of leg.animations) animation.cancel();
	const goal = leg.target ?? leg.predicted ?? leg.source;
	const frames = journeyFrames(leg.run, leg.source.box, goal.box);
	const duration = journeySeconds(leg.run) * 1000;
	// Senza la copia della testata non c'è ancora niente con cui incrociarsi:
	// quella della riga resta intera.
	const crossing = leg.targetCopy !== null;
	const sourceFrames = frames.map((f) => ({
		transform: f.source.transform,
		opacity: crossing ? f.source.opacity : 1,
	}));
	leg.animations = [leg.sourceCopy.animate(sourceFrames, { duration, easing: "linear" })];
	// Senza `fill`: alla fine resta lo stile, che è già l'ultimo fotogramma.
	Object.assign(leg.sourceCopy.style, sourceFrames.at(-1));
	if (leg.targetCopy) {
		const targetFrames = frames.map((f) => ({
			transform: f.target.transform,
			opacity: f.target.opacity,
		}));
		leg.animations.push(leg.targetCopy.animate(targetFrames, { duration, easing: "linear" }));
		Object.assign(leg.targetCopy.style, targetFrames.at(-1));
	}
	const current = journey;
	leg.animations[0].finished.then(
		() => journey === current && maybeLand(),
		() => {},
	);
}

/** Cambia meta da dove e come la gamba si trova adesso. */
function steer(leg: Leg, to: Place) {
	leg.run = retarget(leg.run, elapsed(leg), to);
	play(leg);
}

/**
 * La meta si è spostata (la pagina scorre: Next riporta in cima all'andata e
 * ripristina lo scorrimento al ritorno, dopo la prima misura)? Si rimisura, e la
 * corsa piega da dove si trova. `true` se qualcosa si è mosso.
 */
function remeasure(): boolean {
	const j = journey;
	if (!j) return false;
	let moved = false;
	for (const leg of j.legs) {
		const out = j.direction === "out";
		const el = out ? leg.targetEl : leg.sourceEl;
		const was = out ? leg.target : leg.source;
		if (!el || !was || !shown(el)) continue;
		const at = measure(el);
		if (Math.hypot(at.box.left - was.box.left, at.box.top - was.box.top, at.box.height - was.box.height) < 1) continue;
		if (out) {
			leg.target = at;
			if (leg.targetCopy) setAt(leg.targetCopy, at);
		} else {
			leg.source = at;
			setAt(leg.sourceCopy, at);
		}
		steer(leg, placeOf(at.box));
		moved = true;
	}
	return moved;
}

function maybeLand() {
	const j = journey;
	if (!j) return;
	const arrived = j.legs.every(
		(leg) =>
			leg.animations.every((a) => a.playState === "finished") &&
			(j.direction === "out" ? leg.targetEl : leg.sourceEl) != null &&
			shown((j.direction === "out" ? leg.targetEl : leg.sourceEl)!),
	);
	if (!arrived || remeasure()) return;
	if (j.direction === "out") {
		const seen: Partial<Record<JourneyPart, Measure>> = {};
		for (const leg of j.legs) if (leg.targetEl) seen[leg.part] = measure(leg.targetEl);
		arrivals.set(j.section, seen);
	}
	settle();
}

/** Il viaggio finisce subito: copie via, originali visibili. */
const onScroll = () => void remeasure();

export function settle() {
	const j = journey;
	journey = null;
	window.removeEventListener("scroll", onScroll, true);
	if (j) {
		j.observer.disconnect();
		if (j.giveUp) clearTimeout(j.giveUp);
		for (const leg of j.legs) for (const a of leg.animations) a.cancel();
		j.layer.remove();
	}
	revealAll();
}

/** La meta non arriva: le copie sfumano dove sono, e gli originali tornano visibili. */
function abandon() {
	const j = journey;
	if (!j) return;
	revealAll();
	for (const leg of j.legs) {
		for (const copy of [leg.sourceCopy, leg.targetCopy]) {
			if (!copy) continue;
			const opacity = getComputedStyle(copy).opacity;
			const transform = getComputedStyle(copy).transform;
			copy.getAnimations().forEach((a) => a.cancel());
			Object.assign(copy.style, { transform, opacity: "0" });
			copy.animate({ opacity: [opacity, "0"] }, { duration: GIVE_UP_FADE_MS, easing: "linear" });
		}
	}
	j.observer.disconnect();
	window.removeEventListener("scroll", onScroll, true);
	journey = null;
	setTimeout(() => j.layer.remove(), GIVE_UP_FADE_MS);
}

function armGiveUp(j: Journey) {
	if (j.giveUp) clearTimeout(j.giveUp);
	j.giveUp = setTimeout(() => {
		if (journey === j) abandon();
	}, GIVE_UP_MS);
}

/**
 * La pagina è cambiata: forse è comparsa la meta. Gira come microtask dopo il
 * commit di React, prima del disegno: l'originale si nasconde senza lampi.
 */
function look() {
	const j = journey;
	if (!j) return;
	for (const leg of j.legs) {
		if (j.direction === "out") {
			const el = find(TARGET_ATTR, leg.part, j.id);
			if (!el || el === leg.targetEl) continue;
			hide(el);
			const at = measure(el);
			// Lo scheletro che diventa pagina dà un elemento nuovo: la copia si rifà da
			// lui, perché uno scheletro senza anteprima ha un titolo vuoto, e la copia
			// di un vuoto faceva sparire il nome a metà strada.
			const fresh = copyAt(el, at);
			if (leg.targetCopy) leg.targetCopy.replaceWith(fresh);
			else j.layer.appendChild(fresh);
			leg.targetCopy = fresh;
			leg.target = at;
			leg.targetEl = el;
			steer(leg, placeOf(at.box));
		} else {
			const el = find(SOURCE_ATTR, leg.part, j.id);
			if (!el || el === leg.sourceEl) continue;
			hide(el);
			const at = measure(el);
			// La riga di adesso, non quella della partenza: il saldo può essere cambiato.
			const fresh = copyAt(el, at);
			leg.sourceCopy.replaceWith(fresh);
			leg.sourceCopy = fresh;
			leg.source = at;
			leg.sourceEl = el;
			steer(leg, placeOf(at.box));
		}
	}
	const goals = j.legs.map((leg) => (j.direction === "out" ? leg.targetEl : leg.sourceEl));
	if (goals.every((el) => el && shown(el))) {
		if (j.giveUp) clearTimeout(j.giveUp);
		j.giveUp = null;
	} else if (!j.giveUp && goals.some((el) => el && !shown(el))) {
		// La meta trovata è sparsa senza che ne arrivasse un'altra: senza un timer
		// le copie resterebbero sospese sopra la pagina nuova (revisione 29d).
		armGiveUp(j);
	}
}

function begin(j: Omit<Journey, "observer" | "giveUp">): Journey {
	// Le copie cambiano stile a ogni corsa: i loro cambi non dicono niente.
	const observer = new MutationObserver((records) => {
		if (records.some((r) => !(r.target instanceof Element) || !isCopy(r.target))) look();
	});
	const full: Journey = { ...j, observer, giveUp: null };
	// Anche gli attributi: una pagina nascosta che torna visibile cambia uno stile, non i figli.
	observer.observe(full.layer.parentElement ?? document.body, {
		childList: true,
		subtree: true,
		attributes: true,
		attributeFilter: ["style", "class", "hidden"],
	});
	journey = full;
	window.addEventListener("scroll", onScroll, { capture: true, passive: true });
	listenForBack();
	for (const leg of full.legs) play(leg);
	armGiveUp(full);
	look();
	return full;
}

// ── andata ─────────────────────────────────────────────────────────────────

/** La prima volta non si sa dove sta la testata: si punta al titolo e alla cifra di questa pagina. */
function guess(part: JourneyPart): Measure | null {
	const el = [...document.querySelectorAll<HTMLElement>(part === "name" ? "h1" : ".text-hero")].find(shown);
	return el ? measure(el) : null;
}

/**
 * Il tocco sulla riga, dal suo `onClick`. La navigazione parte comunque: qui si
 * dà nome e cifra allo scheletro del dettaglio, e si stacca il viaggio.
 */
export function departFrom(event: MouseEvent<HTMLAnchorElement>, preview: JourneyPreview) {
	// Un clic che apre una scheda nuova non porta da nessuna parte, qui.
	if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
	const row = event.currentTarget;
	const href = new URL(row.href);
	// La riga della pagina già aperta (la colonna accanto, sul computer): non si va
	// da nessuna parte, e un'anteprima posata qui nessuna pagina la consumerebbe.
	if (href.pathname === window.location.pathname) return;
	useUIStore.getState().setJourneyPreview(preview);
	settle();

	const section = href.pathname.replace(/\/[^/]+$/, "");
	if (
		!shouldTravel({
			reduced: prefersReducedMotion(),
			sideBySide: row.closest(`[${SPLIT_RAIL_ATTR}]`) !== null || sideBySide(),
			systemAnimated: false,
		})
	) {
		departures.delete(preview.id);
		return;
	}

	const legs: Leg[] = [];
	const remembered: Partial<Record<JourneyPart, { at: Measure; copy: HTMLElement }>> = {};
	const layer = layerNear(row);
	for (const part of PARTS) {
		const el = row.querySelector<HTMLElement>(`[${SOURCE_ATTR}="${part}"]`);
		if (!el) continue;
		const at = measure(el);
		const copy = copyAt(el, at);
		remembered[part] = { at, copy: copy.cloneNode(true) as HTMLElement };
		layer.appendChild(copy);
		hide(el);
		const predicted = arrivals.get(section)?.[part] ?? guess(part);
		legs.push({
			part,
			source: at,
			sourceEl: el,
			sourceCopy: copy,
			target: null,
			predicted,
			targetEl: null,
			targetCopy: null,
			run: startJourney(placeOf(at.box), placeOf((predicted ?? at).box)),
			animations: [],
		});
	}
	if (legs.length === 0) {
		layer.remove();
		return;
	}
	// Una sola: il ritorno è verso l'ultima lista lasciata, e le copie tenute in
	// memoria portano nomi e saldi dell'utente (react.md, la memoria di modulo).
	departures.clear();
	departures.set(preview.id, { section, legs: remembered });
	begin({ id: preview.id, section, direction: "out", legs, layer });
}

// ── ritorno ────────────────────────────────────────────────────────────────

/**
 * Il dettaglio non tornerà più alla sua riga: il conto archiviato sta fra gli
 * archiviati, che non hanno meta. Senza, il ritorno volerebbe dove la riga
 * stava e resterebbe lì sospeso fino alla resa.
 */
export function forgetDeparture(id: string) {
	departures.delete(id);
}

/**
 * Si torna alla lista da cui si era partiti: dalla freccia della testata, o da
 * Indietro del sistema. Senza una partenza registrata (la pagina aperta da un
 * link, ricaricata) non c'è una strada da rifare.
 */
export function returnFromClick(event: MouseEvent<HTMLAnchorElement>, id: string) {
	if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
	returnFrom(id);
}

export function returnFrom(id: string, systemAnimated = false) {
	const departure = departures.get(id);
	if (
		!departure ||
		!shouldTravel({
			reduced: prefersReducedMotion(),
			sideBySide: sideBySide(),
			systemAnimated,
		})
	) {
		settle();
		return;
	}

	// A metà andata: si inverte da dov'è, con la sua velocità.
	if (journey?.id === id && journey.direction === "out") {
		const j = journey;
		j.direction = "back";
		for (const leg of j.legs) {
			leg.sourceEl = null;
			steer(leg, placeOf(leg.source.box));
		}
		armGiveUp(j);
		return;
	}

	settle();
	const legs: Leg[] = [];
	let anchor: HTMLElement | null = null;
	for (const part of PARTS) {
		const from = departure.legs[part];
		const el = find(TARGET_ATTR, part, id);
		if (!from || !el) continue;
		anchor ??= el;
		const at = measure(el);
		legs.push({
			part,
			source: from.at,
			sourceEl: null,
			sourceCopy: from.copy.cloneNode(true) as HTMLElement,
			target: at,
			predicted: null,
			targetEl: el,
			targetCopy: copyAt(el, at),
			run: startJourney(placeOf(at.box), placeOf(from.at.box)),
			animations: [],
		});
	}
	if (!anchor || legs.length === 0) return;
	const layer = layerNear(anchor);
	for (const leg of legs) {
		layer.append(leg.sourceCopy, leg.targetCopy!);
		hide(leg.targetEl!);
	}
	begin({ id, section: departure.section, direction: "back", legs, layer });
}

let listening = false;

/** Indietro del sistema, verso `path`: si rifà la strada solo verso la lista da cui si era partiti. */
function back(path: string, systemAnimated: boolean) {
	const id = journey?.id ?? [...document.querySelectorAll(`[${TARGET_ATTR}][${ID_ATTR}]`)].find(shown)?.getAttribute(ID_ATTR);
	if (!id) return;
	const departure = departures.get(id);
	// Verso il dettaglio stesso è un pannello che si chiude (`useCloseOnBack`): il volo continua.
	if (departure && path === `${departure.section}/${id}`) return;
	// Altrove non c'è una riga da raggiungere.
	if (!departure || departure.section !== path) {
		settle();
		return;
	}
	returnFrom(id, systemAnimated);
}

/**
 * Una navigazione in avanti durante il volo (un'altra voce della barra, un
 * link): se non va né al dettaglio né alla lista del viaggio, le copie non hanno
 * più una meta, e spariscono subito invece di restare sospese sulla pagina nuova.
 */
function leaving(path: string) {
	if (!journey) return;
	if (path === journey.section || path === `${journey.section}/${journey.id}`) return;
	settle();
}

/** Quanto serve della Navigation API, che TypeScript non dichiara ancora. */
interface TraverseEvent extends Event {
	navigationType: string;
	destination: { url: string };
	hasUAVisualTransition?: boolean;
}

/**
 * Indietro del sistema (il tasto, il gesto dal bordo). ⚠️ Next 16 risponde già
 * all'evento `navigate` della Navigation API: al `popstate` il dettaglio è già
 * tolto, e non c'è più una testata da misurare (provato: il ritorno dopo
 * l'arrivo non partiva). Si ascolta `navigate`, che arriva prima e porta la
 * destinazione; `popstate` solo dove la Navigation API non c'è.
 */
function listenForBack() {
	if (listening) return;
	listening = true;
	onNavigationStart((url, kind) => {
		if (kind !== "traverse") leaving(new URL(url, location.href).pathname);
	});
	const navigation = (window as Window & { navigation?: EventTarget }).navigation;
	if (navigation) {
		navigation.addEventListener("navigate", (event) => {
			const e = event as TraverseEvent;
			const path = new URL(e.destination.url).pathname;
			if (e.navigationType === "traverse") back(path, e.hasUAVisualTransition === true);
		});
		return;
	}
	window.addEventListener("popstate", (event) => {
		back(location.pathname, (event as PopStateEvent & { hasUAVisualTransition?: boolean }).hasUAVisualTransition === true);
	});
}
