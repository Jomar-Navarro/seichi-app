/**
 * Dalla riga al dettaglio (Fase 29d, #282; scheda del movimento §4.3): la parte
 * pura del viaggio, senza DOM.
 *
 * Il nome (e la cifra) della riga volano fino al loro posto nella testata. Il
 * testo della riga e quello della testata hanno corpo, interlinea e taglio
 * diversi (la riga tronca, la testata va a capo): una copia sola, ingrandita,
 * atterrerebbe a qualche pixel dal testo vero e scatterebbe allo scambio. Le
 * copie sono quindi due, una per capo, che si sovrappongono e si incrociano:
 * quella della riga sfuma mentre compare quella della testata, che atterra
 * identica all'originale.
 *
 * Entrambe seguono uno stesso **posto** — angolo in alto a sinistra e altezza,
 * nelle misure del layout (`layoutRect()`) — e ognuna lo raggiunge con una
 * trasformazione rispetto al proprio rettangolo, con l'origine in alto a
 * sinistra e una scala sola: un testo non si deforma.
 *
 * Ogni asse del posto ha la sua molla (`lib/spring.ts`), non una curva con una
 * durata: il viaggio può cambiare meta mentre corre (la testata vera al posto
 * della prevista, la riga vera al ritorno) o tornare indietro a metà strada, e
 * una molla riparte dalla posizione E dalla velocità di adesso. L'incrocio
 * dipende dal posto, non dal tempo: interrotto, riparte dall'opacità giusta.
 */
import { FRAME_SECONDS, springAt, springFrameCount, type Spring } from "./spring";

/**
 * Ciò che la riga toccata sa già del suo dettaglio: lo scheletro della pagina lo
 * mostra mentre il server risponde, e il viaggio ci atterra sopra.
 */
export interface JourneyPreview {
	/** L'id del conto o dell'obiettivo: lo scheletro lo confronta con quello dell'URL. */
	id: string;
	name: string;
	/** La cifra della testata (il saldo, il risparmiato), non il testo della riga. */
	amount: number;
}

/** Un rettangolo nelle misure del layout (`layoutRect()`). */
export interface Box {
	left: number;
	top: number;
	width: number;
	height: number;
}

/** Dove sta il testo in viaggio: angolo in alto a sinistra e altezza. */
export interface Place {
	left: number;
	top: number;
	height: number;
}

export const placeOf = ({ left, top, height }: Box): Place => ({ left, top, height });

const STILL: Place = { left: 0, top: 0, height: 0 };
const AXES = ["left", "top", "height"] as const;

/**
 * Quanto ci mette, a occhio (la `response` della molla). Un po' più calma del
 * foglio (0,4 s): fa più strada, e l'occhio deve poterla seguire.
 */
export const JOURNEY_RESPONSE = 0.46;

/** Mezzo pixel: sotto, non si vede. */
const PRECISION = 0.5;

/** Una corsa del posto: da `from` a `to`, partendo con `velocity` (pixel al secondo, per asse). */
export interface JourneyRun {
	from: Place;
	to: Place;
	velocity: Place;
	response: number;
}

export function startJourney(from: Place, to: Place, response = JOURNEY_RESPONSE): JourneyRun {
	return { from, to, velocity: STILL, response };
}

const springOf = (run: JourneyRun, axis: (typeof AXES)[number]): Spring => ({
	from: run.from[axis],
	to: run.to[axis],
	velocity: run.velocity[axis],
	response: run.response,
});

/** Quanti fotogrammi servono perché TUTTI gli assi siano arrivati. */
function frameCount(run: JourneyRun): number {
	return Math.max(1, ...AXES.map((axis) => springFrameCount(springOf(run, axis), PRECISION)));
}

/** Durata della corsa in secondi, la stessa dei fotogrammi di `journeyFrames()`. */
export function journeySeconds(run: JourneyRun): number {
	return frameCount(run) * FRAME_SECONDS;
}

/**
 * Posto e velocità dopo `seconds`. Oltre la fine dei fotogrammi il testo è
 * sulla meta, fermo: è lì che `element.animate()` l'ha lasciato.
 */
export function journeyAt(run: JourneyRun, seconds: number): { place: Place; velocity: Place } {
	if (seconds <= 0) return { place: run.from, velocity: run.velocity };
	if (seconds >= journeySeconds(run)) return { place: run.to, velocity: STILL };
	const place = { ...STILL };
	const velocity = { ...STILL };
	for (const axis of AXES) {
		const now = springAt(springOf(run, axis), seconds);
		place[axis] = now.value;
		velocity[axis] = now.velocity;
	}
	return { place, velocity };
}

/** La corsa nuova verso `to`, che parte da dove e come la vecchia si trova dopo `seconds`. */
export function retarget(run: JourneyRun, seconds: number, to: Place): JourneyRun {
	const { place, velocity } = journeyAt(run, seconds);
	return { from: place, to, velocity, response: run.response };
}

const round = (n: number, digits: number) => {
	const r = Math.round(n * 10 ** digits) / 10 ** digits;
	return Object.is(r, -0) ? 0 : r;
};

/**
 * La trasformazione che porta un testo misurato in `box` al posto `place`.
 * Sempre traslazione e scala, anche a zero: interpolare da `none` è un'altra cosa.
 */
export function transformTo(place: Place, box: Box): string {
	const scale = box.height > 0 ? place.height / box.height : 1;
	return `translate(${round(place.left - box.left, 2)}px, ${round(place.top - box.top, 2)}px) scale(${round(scale, 4)})`;
}

const distance = (a: Place, b: Place) => Math.hypot(a.left - b.left, a.top - b.top, a.height - b.height);

/**
 * Quanto il posto è vicino alla testata: 0 sulla riga, 1 sulla testata. Si misura
 * sul posto e non sul tempo, così una corsa interrotta o rivolta riparte
 * dall'incrocio in cui si trovava.
 */
export function towardTarget(place: Place, source: Box, target: Box): number {
	const fromSource = distance(place, placeOf(source));
	const toTarget = distance(place, placeOf(target));
	const total = fromSource + toTarget;
	return total < PRECISION ? 1 : fromSource / total;
}

/**
 * L'opacità della copia della testata a un punto del viaggio. La copia della
 * riga ha l'opposta: insieme fanno sempre un testo intero. L'incrocio sta nel
 * tratto centrale (dal 15 al 65%): partendo si legge la riga, arrivando la
 * testata, e la parte veloce del viaggio copre lo scambio.
 */
export function targetOpacity(progress: number): number {
	const t = Math.min(1, Math.max(0, (progress - 0.15) / 0.5));
	return round(t * t * (3 - 2 * t), 3);
}

export interface JourneyFrame {
	/** La copia del testo della riga. */
	source: { transform: string; opacity: number };
	/** La copia del testo della testata. */
	target: { transform: string; opacity: number };
}

/**
 * I fotogrammi delle due copie, l'ultimo esattamente sulla meta: da dare a
 * `element.animate()`, con durata `journeySeconds(run)`.
 */
export function journeyFrames(run: JourneyRun, source: Box, target: Box): JourneyFrame[] {
	const count = frameCount(run);
	return Array.from({ length: count + 1 }, (_, i) => {
		const place = i === count ? run.to : journeyAt(run, i * FRAME_SECONDS).place;
		const opacity = targetOpacity(towardTarget(place, source, target));
		return {
			source: { transform: transformTo(place, source), opacity: round(1 - opacity, 3) },
			target: { transform: transformTo(place, target), opacity },
		};
	});
}

/**
 * Se il viaggio si fa. Mai con il movimento ridotto (nessun elemento cambia
 * posizione), mai con elenco e dettaglio affiancati (la riga resta dov'è), mai
 * quando il sistema anima già il ritorno (il gesto indietro di iOS: le due
 * animazioni si sommerebbero).
 */
export function shouldTravel({
	reduced,
	sideBySide,
	systemAnimated,
}: {
	reduced: boolean;
	sideBySide: boolean;
	systemAnimated: boolean;
}): boolean {
	return !reduced && !sideBySide && !systemAnimated;
}
