import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";

/*
 * Il movimento dell'importo che si scrive (29c, #281, scheda
 * `docs/design/schede/movimento.md` §4.5): ogni cifra che arriva entra, e quelle
 * già scritte le fanno posto. Qui c'è il meccanismo, senza React; lo usa
 * `AmountTyped` in `TransactionModal.tsx`.
 *
 * Si anima con `element.animate()` e senza `fill` (`movimento.md`, regola 7): alla
 * fine resta lo stile vero. Le due animazioni usano proprietà diverse apposta:
 * l'entrata è `opacity` + `transform`, lo spostamento è `translate`. Così
 * interrompere uno spostamento (si scrive in fretta) non taglia un'entrata in corso.
 *
 * Movimento ridotto (#153, scheda §7: «cifre, colonne, barre: di colpo»): con
 * `prefersReducedMotion()`, letto al momento del cambio, non parte nessuna
 * animazione. Le cifre compaiono e basta; le posizioni si registrano lo stesso,
 * perché il tasto dopo potrebbe trovare il movimento di nuovo permesso.
 */

const DURATION_MS = 200;

/** Lo spostamento in corso di ogni carattere, per poterlo cancellare da solo. */
const shifts = new WeakMap<HTMLElement, Animation>();

/** Lo scostamento orizzontale `translate` che il carattere ha adesso, in pixel. */
function currentShift(el: HTMLElement): number {
	const t = getComputedStyle(el).translate;
	if (!t || t === "none") return 0;
	return parseFloat(t) || 0;
}

/**
 * Posizione di layout di ogni carattere, cioè dove starebbe senza `translate`.
 * Si misura il centro, non il bordo: l'entrata scala attorno al centro, e il centro
 * non si muove. Dallo `getBoundingClientRect` si toglie lo scostamento che ha ora.
 */
export type AmountLayout = Map<string, number>;

/**
 * Da chiamare in `useLayoutEffect` a ogni cambio dell'importo.
 *
 * - `root`: il <p> dell'importo; i caratteri sono i suoi `[data-key]`.
 * - `prev`: le posizioni del giro prima, o `null` al primo render (all'apertura
 *   del passo non entra niente: si anima solo un cambio).
 * - `comparable`: falso quando la misura è cambiata (`text-amount` ↔
 *   `text-amount-summary`): le posizioni non si confrontano, niente spostamento,
 *   solo l'entrata del carattere nuovo.
 *
 * Restituisce le posizioni di layout di adesso, da tenere per il giro dopo.
 */
export function playAmountMotion(
	root: HTMLElement,
	prev: AmountLayout | null,
	comparable: boolean,
): AmountLayout {
	const reduced = prefersReducedMotion();
	const next: AmountLayout = new Map();

	for (const el of root.querySelectorAll<HTMLElement>("[data-key]")) {
		const key = el.dataset.key!;
		// Lo scostamento che ha ADESSO, anche a metà animazione: da lì si riparte
		// (scheda §3, regola 3: tutto si interrompe, riparte da dove si trova).
		const offset = currentShift(el);
		const rect = el.getBoundingClientRect();
		const layout = rect.left + rect.width / 2 - offset;
		next.set(key, layout);

		// Solo lo spostamento si cancella: le entrate in corso restano.
		shifts.get(el)?.cancel();
		shifts.delete(el);

		if (prev === null || reduced) continue;

		const before = prev.get(key);
		if (before === undefined) {
			// Lo zero che tiene il posto a importo vuoto non è una cifra scritta:
			// compare senza entrare.
			if (key === "z") continue;
			// Un carattere che non c'era: entra.
			el.animate(
				[
					{ opacity: 0, transform: "translateY(40%) scale(.85)" },
					{ opacity: 1, transform: "none" },
				],
				{ duration: DURATION_MS, easing: EASE_OUT },
			);
			continue;
		}

		if (!comparable) continue;
		// Dov'era in layout + lo scostamento che aveva - dov'è ora in layout.
		const start = before + offset - layout;
		if (Math.abs(start) < 0.5) continue;
		shifts.set(
			el,
			el.animate([{ translate: `${start}px 0` }, { translate: "0 0" }], {
				duration: DURATION_MS,
				easing: EASE_OUT,
			}),
		);
	}
	return next;
}
