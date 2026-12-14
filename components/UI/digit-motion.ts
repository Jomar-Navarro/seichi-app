import { copyOf } from "@/components/UI/sheet-motion";
import { planDigits, type DigitDirection, type DigitChange } from "@/lib/digits";
import { EASE_OUT } from "@/lib/motion";

/*
 * Le cifre che girano (29c, #281; scheda `docs/design/schede/movimento.md` §5.1,
 * D27 e §8). Il meccanismo, senza React; lo usa `useRollingDigits`.
 *
 * L'elemento VERO non cambia mai: il suo testo e il suo nome accessibile restano
 * quelli di React, e gli scenari end-to-end leggono lo stesso DOM di prima. Si
 * anima una COPIA muta posata sopra di lui, e l'originale, per la durata, sta a
 * `opacity: 0` (non `visibility` né `display`: uno screen reader lo legge intero
 * e non sente le cifre girare, scheda §8).
 *
 * Movimento ridotto (scheda §7: «cifre, colonne, barre: di colpo»): il gancio
 * chiede `prefersReducedMotion()` al momento del cambio, e in quel caso non
 * chiama niente di qui; il numero cambia di colpo, com'era prima della 29c.
 *
 * Tutto con `element.animate()`, solo `transform` e `opacity`, mai
 * `requestAnimationFrame` (`movimento.md`, 7). Sull'elemento vero nessun `fill`
 * che resti (al più `backwards`, per il ritardo); sulle copie, che poi si
 * tolgono, `both`. ⚠️ L'opacità va solo sull'elemento del numero, che non
 * contiene vetri: mai su un loro antenato (`movimento.md`, 10).
 */

const ROLL_MS = 480;
/** Fra una cifra e la successiva, da destra: la cadenza del prototipo. */
const ROLL_STAGGER_MS = 28;
const SWAP_OUT_MS = 140;
const SWAP_IN_MS = 300;
const SWAP_IN_DELAY_MS = 40;

/** Ciò che resta dopo ogni commit: il testo, il valore, e com'era l'elemento. */
export interface DigitsMemory {
	text: string;
	value: number;
	/** Una copia muta dell'elemento com'era: il «prima» di uno scambio. */
	snapshot: HTMLElement;
	/** Il numero era scoperto? Coperto dall'occhio, scoprirlo non è un gesto sul numero. */
	enabled: boolean;
}

export function remember(el: HTMLElement, value: number, enabled: boolean): DigitsMemory {
	return { text: el.textContent ?? "", value, snapshot: copyOf(el).clone, enabled };
}

/**
 * Un giro: `stop()` toglie le copie e riporta l'originale com'era; `active()`
 * dice se sta ancora girando (finito da sé, non lo è più).
 */
export interface DigitsRun {
	stop: () => void;
	active: () => boolean;
}

/** Posa una copia sopra l'originale, nello stesso contenitore posizionato. */
function overlay(el: HTMLElement, copy: HTMLElement) {
	copy.style.position = "absolute";
	copy.style.margin = "0";
	copy.style.left = `${el.offsetLeft}px`;
	copy.style.top = `${el.offsetTop}px`;
	copy.style.width = `${el.offsetWidth}px`;
	copy.style.height = `${el.offsetHeight}px`;
	copy.style.pointerEvents = "none";
	el.after(copy);
}

/** Tiene l'originale invisibile (ma letto) finché dura il giro, poi lo restituisce. */
function hideOriginal(el: HTMLElement): () => void {
	const saved = el.style.opacity;
	el.style.opacity = "0";
	return () => {
		if (saved) el.style.opacity = saved;
		else el.style.removeProperty("opacity");
	};
}

function finish(animations: Animation[], done: () => void) {
	// Fermate a mano (`cancel`), `finished` rifiuta: ci pensa già `stop()`.
	Promise.all(animations.map((animation) => animation.finished)).then(done, () => {});
}

/**
 * Ogni cifra cambiata diventa una finestrella: la nuova entra, la vecchia esce.
 * Gli indici sono in caratteri sul `textContent`, percorrendo i nodi di testo:
 * gli stessi di `planDigits`, qualunque sia la struttura degli span interni.
 */
function splitDigits(root: HTMLElement, changes: DigitChange[]): Array<{ box: HTMLElement; from: string; to: string }> {
	const byIndex = new Map(changes.map((change) => [change.index, change]));
	const found = new Map<number, { box: HTMLElement; from: string; to: string }>();

	const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
	const nodes: Text[] = [];
	for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node as Text);

	let offset = 0;
	for (const node of nodes) {
		const chars = [...node.data];
		const fragment = document.createDocumentFragment();
		let plain = "";
		chars.forEach((char, i) => {
			const change = byIndex.get(offset + i);
			if (!change) {
				plain += char;
				return;
			}
			if (plain) fragment.append(plain);
			plain = "";

			const box = document.createElement("span");
			box.style.display = "inline-block";
			box.style.position = "relative";
			// Ritaglio ai lati stretto e una maschera in verticale: la cifra non
			// sembra tagliata con le forbici.
			box.style.clipPath = "inset(0 -2px)";
			const mask = "linear-gradient(transparent 4%, #000 34%, #000 66%, transparent 96%)";
			box.style.maskImage = mask;
			box.style.setProperty("-webkit-mask-image", mask);
			const entering = document.createElement("span");
			entering.style.display = "inline-block";
			entering.textContent = change.to;
			const leaving = document.createElement("span");
			leaving.style.position = "absolute";
			leaving.style.left = "0";
			leaving.style.top = "0";
			leaving.textContent = change.from;
			box.append(entering, leaving);
			fragment.append(box);
			found.set(change.index, { box, from: change.from, to: change.to });
		});
		if (plain) fragment.append(plain);
		node.replaceWith(fragment);
		offset += chars.length;
	}
	// Nell'ordine dei cambi: da destra.
	return changes.flatMap((change) => {
		const entry = found.get(change.index);
		return entry ? [entry] : [];
	});
}

function roll(el: HTMLElement, fresh: HTMLElement, changes: DigitChange[], direction: DigitDirection): DigitsRun {
	const copy = fresh.cloneNode(true) as HTMLElement;
	const digits = splitDigits(copy, changes);
	overlay(el, copy);
	const restore = hideOriginal(el);

	const s = direction === "up" ? 1 : -1;
	const animations: Animation[] = [];
	digits.forEach(({ box }, k) => {
		const [entering, leaving] = Array.from(box.children) as HTMLElement[];
		const options = { duration: ROLL_MS, delay: k * ROLL_STAGGER_MS, easing: EASE_OUT, fill: "both" as const };
		animations.push(
			entering.animate([{ transform: `translateY(${s * 100}%)` }, { transform: "none" }], options),
			leaving.animate([{ transform: "none" }, { transform: `translateY(${-s * 100}%)` }], options),
		);
	});

	let over = false;
	const stop = () => {
		if (over) return;
		over = true;
		animations.forEach((animation) => animation.cancel());
		copy.remove();
		restore();
	};
	finish(animations, stop);
	return { stop, active: () => !over };
}

function swap(el: HTMLElement, old: HTMLElement): DigitsRun {
	// La copia del «prima» è quella conservata: già muta, con le sue cifre.
	const copy = old;
	overlay(el, copy);

	const leaving = copy.animate(
		[
			{ opacity: 1, transform: "translateY(0)" },
			{ opacity: 0, transform: "translateY(-35%)" },
		],
		{ duration: SWAP_OUT_MS, easing: EASE_OUT, fill: "both" },
	);
	// Sull'originale `backwards`: tiene la prima posa durante il ritardo, poi
	// niente resta, e il numero è com'è scritto.
	const entering = el.animate(
		[
			{ opacity: 0, transform: "translateY(35%)" },
			{ opacity: 1, transform: "none" },
		],
		{ duration: SWAP_IN_MS, delay: SWAP_IN_DELAY_MS, easing: EASE_OUT, fill: "backwards" },
	);

	let over = false;
	const stop = () => {
		if (over) return;
		over = true;
		leaving.cancel();
		entering.cancel();
		copy.remove();
	};
	finish([leaving, entering], stop);
	return { stop, active: () => !over };
}

/**
 * Decide e avvia. `fresh` è una copia muta dell'originale com'è ADESSO (il
 * nuovo), presa prima che l'originale si nasconda.
 */
export function startDigits(
	el: HTMLElement,
	before: DigitsMemory,
	now: { text: string; value: number },
	fresh: HTMLElement,
	options: { other?: boolean } = {},
): DigitsRun | null {
	const plan = planDigits(before, now, options);
	if (plan.kind === "roll") return roll(el, fresh, plan.changes, plan.direction);
	if (plan.kind === "swap") return swap(el, before.snapshot);
	return null;
}
