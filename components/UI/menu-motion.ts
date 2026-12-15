import { layoutRect } from "@/lib/app-zoom";
import { menuOrigin } from "@/lib/menu-origin";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";
import { copyOf } from "./sheet-motion";

/*
 * Il movimento delle tendine (#283, scheda `docs/design/schede/movimento.md` §4.7):
 * nascono dal comando toccato crescendo del 10% mentre si mettono a fuoco, in
 * 240 ms; chiudendo spariscono in 130, verso lo stesso punto.
 *
 * Qui c'è il meccanismo, senza React; lo usa `MenuSurface`. Come per i pannelli
 * (`sheet-motion.ts`): `element.animate()` senza `fill`, e l'uscita la fa una
 * copia, perché la tendina vera si smonta subito alla chiusura (`react.md`: si
 * monta e si smonta), e con lei tornano in quell'istante il fuoco e la pagina.
 * Memoria di modulo (`react.md`, Confini 6): solo nel browser, scritta dagli
 * effetti, e porta nodi e animazioni, mai dati dell'utente.
 *
 * Movimento ridotto (scheda §7): sfuma e basta, niente scala né sfocatura.
 */

const ENTER_MS = 240;
const EXIT_MS = 130;
/** Con il movimento ridotto, come i pannelli che sfumano (`sheet-motion.ts`). */
const REDUCED_IN_MS = 200;
const ENTER_SCALE = 0.9;
/** Uscendo rimpicciolisce meno di quanto è cresciuta: ha fretta (scheda §3, regola 6). */
const EXIT_SCALE = 0.95;
const ENTER_BLUR = "blur(6px)";
/**
 * ⚠️ La tendina è coperta già qui, a poco più di metà dell'avanzamento, che con
 * la curva di chi entra è circa un quinto del tempo: crescendo trasparente, i
 * testi dietro si leggerebbero in mezzo ai suoi (scheda §8, «Trappole»).
 */
const COVERED_AT = 0.55;

/**
 * Gli strati che sfumano, ognuno per sé.
 *
 * ⚠️ Mai un'opacità sotto 1 su un antenato del vetro: ne diventa la radice del
 * `backdrop-filter`, e la sfocatura sparisce per tutta la dissolvenza (29b,
 * `movimento.md` regola 10). Per questo `MenuSurface` tiene in strati diversi il
 * materiale (fondo, ombra, anello), il vetro e il contenuto, e a crescere è il
 * guscio, che non sfuma: una scala non stacca il vetro da ciò che ha dietro.
 */
export const MENU_FADE_ATTR = "data-menu-fade";
/** Lo strato del contenuto: è lui che si mette a fuoco. */
export const MENU_CONTENT = "content";

/** Gli strati segnati; una tendina senza strati sfuma intera. */
function fadeLayers(panel: HTMLElement): HTMLElement[] {
	const layers = Array.from(panel.querySelectorAll<HTMLElement>(`[${MENU_FADE_ATTR}]`));
	return layers.length > 0 ? layers : [panel];
}

function scaleOf(el: HTMLElement): number {
	const transform = getComputedStyle(el).transform;
	if (!transform || transform === "none") return 1;
	const scale = new DOMMatrixReadOnly(transform).a;
	return Number.isFinite(scale) && scale > 0 ? scale : 1;
}

function opacityOf(el: HTMLElement): number {
	const opacity = Number(getComputedStyle(el).opacity);
	return Number.isFinite(opacity) ? opacity : 1;
}

interface MenuExit {
	/** Dove stava la tendina e quale comando l'aveva aperta: chi si apre lì,
	 *  dallo stesso comando, è la stessa tendina riaperta. */
	parent: Element;
	anchor: HTMLElement | null;
	panel: HTMLElement;
	copies: HTMLElement[];
	animations: Animation[];
}

const exits: MenuExit[] = [];

/**
 * Riaprire mentre la copia esce la riprende da dov'è arrivata (`movimento.md`
 * regola 11): con la sua opacità e la sua scala, non da capo. Solo la copia
 * della stessa tendina: uscita dallo stesso posto E aperta dallo stesso
 * comando. Il posto da solo non basta: i filtri dei Movimenti hanno ognuno la
 * sua tendina sotto lo stesso genitore, e il filtro B aperto mentre esce quello
 * di A ne avrebbe preso opacità e scala.
 */
function takeOver(parent: Element, anchor: HTMLElement | null): { opacity: number; scale: number } | null {
	const at = exits.findIndex((exit) => exit.parent === parent && exit.anchor === anchor);
	if (at === -1) return null;
	const [exit] = exits.splice(at, 1);
	// Prima si legge, poi si ferma: fermata, la copia tornerebbe opaca.
	const shown = exit.panel.isConnected;
	const opacity = shown ? opacityOf(fadeLayers(exit.panel)[0]) : 0;
	const scale = shown ? scaleOf(exit.panel) : ENTER_SCALE;
	exit.animations.forEach((animation) => animation.cancel());
	exit.copies.forEach((copy) => copy.remove());
	return { opacity, scale };
}

/**
 * La tendina appena montata entra: cresce dal comando e si mette a fuoco, e il
 * velo, se c'è, si scurisce insieme. Restituisce le animazioni, che l'uscita
 * legge prima di fermarle.
 */
export function enterMenu(panel: HTMLElement, anchor: HTMLElement | null, veil: HTMLElement | null): Animation[] {
	const inherited = panel.parentElement ? takeOver(panel.parentElement, anchor) : null;
	const reduced = prefersReducedMotion();
	const options = { duration: reduced ? REDUCED_IN_MS : ENTER_MS, easing: EASE_OUT };
	const from = inherited?.opacity ?? 0;
	const running: Animation[] = [];

	for (const layer of fadeLayers(panel)) {
		// Fino all'opacità vera dello strato, non a 1 (29b: un elemento più tenue
		// entrava acceso e si spegneva di scatto).
		const to = opacityOf(layer);
		const start = Math.min(from, to);
		// Si mette a fuoco il contenuto, mai il vetro: un filtro sul vetro ne
		// sfocherebbe anche i bordi. Ripresa al volo, è già a fuoco.
		const focus = !reduced && !inherited && (layer === panel || layer.getAttribute(MENU_FADE_ATTR) === MENU_CONTENT);
		running.push(
			layer.animate(
				reduced
					? { opacity: [start, to] }
					: [
							{ opacity: start, ...(focus ? { filter: ENTER_BLUR } : {}) },
							{ opacity: to, offset: COVERED_AT },
							{ opacity: to, ...(focus ? { filter: "blur(0px)" } : {}) },
						],
				options,
			),
		);
	}

	if (!reduced) {
		if (anchor) {
			const origin = menuOrigin(layoutRect(anchor), layoutRect(panel));
			panel.style.transformOrigin = `${origin.x}px ${origin.y}px`;
		}
		running.push(panel.animate({ transform: [`scale(${inherited?.scale ?? ENTER_SCALE})`, "none"] }, options));
	}

	if (veil) {
		const to = opacityOf(veil);
		running.push(veil.animate({ opacity: [Math.min(from, to), to] }, options));
	}
	return running;
}

/**
 * La tendina si sta smontando: la sua copia, e quella del velo, escono da dove
 * erano arrivate. Si chiama nella pulizia di un `useLayoutEffect`, quando il
 * nodo è ancora nella pagina.
 */
export function exitMenu(panel: HTMLElement, anchor: HTMLElement | null, veil: HTMLElement | null, entering: Animation[]) {
	// ⚠️ Prima si legge, poi si fermano le entrate: fermate, l'opacità torna
	// quella d'arrivo, e una tendina chiusa a metà entrata uscirebbe opaca.
	const levels = fadeLayers(panel).map(opacityOf);
	const scale = scaleOf(panel);
	const veilLevel = veil ? opacityOf(veil) : 0;
	entering.forEach((animation) => animation.cancel());

	const parent = panel.parentElement;
	if (!parent) return;
	// Le copie vanno dove stavano gli originali, prima di ciò che li seguiva.
	const own = new Set<Node>(veil ? [panel, veil] : [panel]);
	let after = panel.nextSibling;
	while (after && own.has(after)) after = after.nextSibling;

	const panelCopy = copyOf(panel);
	const veilCopy = veil ? copyOf(veil).clone : null;

	queueMicrotask(() => {
		// Non è uscita (lo smontaggio di prova dello sviluppo), o non c'è più dove
		// mostrarla (la pagina intera se n'è andata): niente copia.
		if (panel.isConnected || !parent.isConnected) return;
		const place = (node: HTMLElement) => {
			if (after && after.parentNode === parent) parent.insertBefore(node, after);
			else parent.append(node);
		};
		if (veilCopy) place(veilCopy);
		place(panelCopy.clone);
		for (const [el, top] of panelCopy.scrolls) el.scrollTop = top;

		const options = { duration: EXIT_MS, easing: EASE_OUT };
		// Gli strati della copia sono quelli della tendina, nello stesso ordine.
		const animations = fadeLayers(panelCopy.clone).map((layer, i) => {
			layer.style.opacity = "0";
			return layer.animate({ opacity: [levels[i] ?? 1, 0] }, options);
		});
		if (!prefersReducedMotion()) {
			animations.push(panelCopy.clone.animate({ transform: [`scale(${scale})`, `scale(${scale * EXIT_SCALE})`] }, options));
		}
		if (veilCopy) {
			veilCopy.style.opacity = "0";
			animations.push(veilCopy.animate({ opacity: [veilLevel, 0] }, options));
		}

		const exit: MenuExit = {
			parent,
			anchor,
			panel: panelCopy.clone,
			copies: veilCopy ? [veilCopy, panelCopy.clone] : [panelCopy.clone],
			animations,
		};
		exits.push(exit);
		animations[0].finished.then(
			() => {
				const at = exits.indexOf(exit);
				if (at !== -1) exits.splice(at, 1);
				exit.copies.forEach((copy) => copy.remove());
			},
			// Annullata: l'ha ripresa una tendina riaperta, che ha già tolto le copie.
			() => {},
		);
	});
}
