import { fromColumn } from "@/lib/columns";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";
import { FRAME_SECONDS, springAt, springFrames, type Spring } from "@/lib/spring";

/*
 * Il movimento del grafico di Analisi (#283, scheda `docs/design/schede/movimento.md`
 * §4.6): le colonne sono ferme all'apertura e passano dall'altezza vecchia alla
 * nuova quando si cambia periodo; la fascia del periodo letto segue il
 * dito. Con il movimento ridotto tutto passa di colpo (scheda §7).
 *
 * ⚠️ Recharts non anima più (`isAnimationActive={false}`): animava al montaggio,
 * cioè mentre si vuole leggere, e la sua animazione al cambio di dati riparte da
 * zero con una `key`. Qui ogni colonna anima sé stessa con `element.animate()`,
 * una scala dal basso, senza toccare la geometria che Recharts calcola.
 *
 * ⚠️ Recharts riceve i dati in un effetto, e li disegna un commit DOPO il nostro:
 * nel primo commit di un periodo nuovo le colonne hanno ancora le altezze di
 * prima. Una colonna si registra solo quando disegna il dato del periodo che la
 * pagina mostra (`fresh` in `FlowColumns`); e se la sua altezza cambia ancora
 * poco dopo (la scala che arriva un istante dopo i dati) continua da dove si
 * trova invece di saltare.
 *
 * Memoria di un componente (un `useRef` di `FlowColumns`): nodi e altezze, nessun
 * dato dell'utente.
 */

const MOVE_MS = 460;
/** Il ritardo dell'ultima colonna: la prima parte subito, le altre in fila. */
const STAGGER_MS = 120;
/** Dopo un cambio, quanto a lungo un'altra altezza è ancora parte dello stesso cambio. */
const SAME_CHANGE_MS = 1500;
/** La fascia: una molla pronta, perché insegue un dito (scheda §3). */
const BAND_RESPONSE = 0.24;
/** Un centesimo di colonna: meno di mezzo pixel. */
const BAND_PRECISION = 0.01;

type Side = "left" | "right";

interface Slot {
	height: number;
	el: Element;
	/** La scala da cui parte l'animazione (a fine corsa è 1). */
	start: number;
	animation: Animation | null;
}

interface Shown {
	scope: string;
	count: number;
	slots: Map<string, Slot>;
	at: number;
}

export interface ColumnsMemory {
	shown: Shown | null;
	/** Le altezze A SCHERMO del periodo di prima, al momento del cambio. */
	previous: { count: number; heights: Map<string, number> } | null;
}

export function columnsMemory(): ColumnsMemory {
	return { shown: null, previous: null };
}

/**
 * La scala verticale di adesso: a metà corsa la colonna non è alla sua altezza.
 * Si legge dall'animazione, non dallo stile calcolato: al cambio di periodo
 * Recharts ha già smontato le colonne vecchie, e un elemento staccato non ha
 * stile (lo stile diceva 1, e l'interrotto ripartiva dall'altezza piena). La sua
 * animazione invece continua sul tempo del documento. `progress` porta già la
 * curva; `scaleY` verso `none` si interpola in linea retta.
 */
function scaleNow(slot: Slot): number {
	const progress = slot.animation?.effect?.getComputedTiming().progress;
	if (progress == null) return 1;
	return slot.start + (1 - slot.start) * progress;
}

/**
 * Una colonna ha disegnato il dato del periodo mostrato. Se è il primo disegno
 * della pagina, resta ferma; se il periodo è cambiato, parte dall'altezza che il
 * grafico aveva sotto di lei; se è cambiata la sola altezza molto dopo (un
 * movimento salvato), passa di colpo.
 *
 * Si chiama in un `useLayoutEffect` della colonna, a ogni sua altezza.
 */
export function settleColumn(
	memory: ColumnsMemory,
	{ scope, count, index, side, height, el }: { scope: string; count: number; index: number; side: Side; height: number; el: Element },
) {
	let shown = memory.shown;
	if (!shown || shown.scope !== scope) {
		// Un altro periodo: ciò che si vedeva diventa il «prima», all'altezza che
		// ha a schermo (interrotto a metà, riparte da lì). Le colonne del commit
		// hanno già la geometria nuova, ma le loro animazioni stanno ancora
		// girando: la scala di adesso, per l'altezza registrata, è quella vista.
		if (shown) {
			const heights = new Map<string, number>();
			for (const [key, slot] of shown.slots) heights.set(key, slot.height * scaleNow(slot));
			memory.previous = { count: shown.count, heights };
		}
		shown = memory.shown = { scope, count, slots: new Map(), at: performance.now() };
	}

	const key = `${index}:${side}`;
	const existing = shown.slots.get(key);
	if (existing && existing.height === height && existing.el === el) return;

	let from: number | null = null;
	const inChange = performance.now() - shown.at < SAME_CHANGE_MS;
	if (existing) {
		// Lo stesso periodo, un'altra altezza: dentro il cambio continua da dov'è.
		if (inChange) from = existing.height * scaleNow(existing);
	} else if (memory.previous && inChange) {
		// Una colonna nuova del cambio parte da quella di prima sotto di lei.
		// Molto dopo (un movimento salvato che aggiunge una colonna) il «prima»
		// non è più suo: compare di colpo.
		const at = fromColumn(index, count, memory.previous.count);
		from = memory.previous.heights.get(`${at}:${side}`) ?? 0;
	}
	// Letta la scala, si ferma: un salvataggio molto dopo passa di colpo. Anche
	// ciò che il nodo porta dal periodo di prima: Recharts lo riusa, e una scala
	// vecchia lasciata girare lo deformerebbe proprio quando deve stare fermo.
	existing?.animation?.cancel();
	for (const running of el.getAnimations()) running.cancel();
	const slot: Slot = { height, el, start: 1, animation: null };
	shown.slots.set(key, slot);

	if (from === null || height <= 0 || prefersReducedMotion()) return;
	const scale = from / height;
	if (Math.abs(scale - 1) < 0.01) return;
	slot.start = scale;
	slot.animation = el.animate([{ transform: `scaleY(${scale})` }, { transform: "none" }], {
		duration: MOVE_MS,
		// In fila da sinistra; una correzione dentro lo stesso cambio non aspetta.
		delay: existing ? 0 : (index * STAGGER_MS) / Math.max(count, 1),
		easing: EASE_OUT,
		// Solo `backwards`: durante il ritardo la colonna resta all'altezza di
		// prima; alla fine non resta niente, e la geometria è già quella vera.
		fill: "backwards",
	});
}

/** La fascia in movimento, per riprenderla da dove si trova. */
export interface BandRun {
	spring: Spring;
	animation: Animation;
}

const bandFrame = (at: number) => `translateX(${Math.round(at * 10000) / 100}%)`;

/** Dove sta la fascia adesso, in colonne, e con che velocità. */
export function bandNow(run: BandRun | null, fallback: number) {
	if (!run) return { value: fallback, velocity: 0 };
	const { animation, spring } = run;
	if (animation.playState === "finished") return { value: spring.to, velocity: 0 };
	return springAt(spring, Number(animation.currentTime ?? 0) / 1000);
}

/**
 * La fascia va al periodo letto. `translate` in percentuale è la sua misura,
 * cioè una colonna: le posizioni sono in colonne, e ruotando il telefono resta
 * al suo posto. La meta la scrive React nello `style`; qui solo il viaggio.
 */
export function moveBand(band: HTMLElement, from: { value: number; velocity: number }, to: number): BandRun | null {
	if (prefersReducedMotion() || Math.abs(from.value - to) < BAND_PRECISION) return null;
	const spring: Spring = { from: from.value, to, velocity: from.velocity, response: BAND_RESPONSE };
	const frames = springFrames(spring, BAND_PRECISION);
	const animation = band.animate(
		frames.map((at) => ({ transform: bandFrame(at) })),
		{ duration: (frames.length - 1) * FRAME_SECONDS * 1000 },
	);
	return { spring, animation };
}

export { bandFrame };
