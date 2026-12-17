import { flushSync } from "react-dom";
import { EASE_DRAW, prefersReducedMotion } from "@/lib/motion";
import { revealCircle } from "@/lib/theme-reveal";

/** Quanto dura l'allargarsi del tema nuovo (scheda movimento §4.10). */
const REVEAL_MS = 560;

/**
 * Il tema nuovo si allarga dal comando che l'ha scelto, come inchiostro
 * sull'acqua (29f, #284, scheda `movimento.md` §4.10).
 *
 * Restituisce `true` se ha preso in mano il cambio (e allora `setStates` e
 * `setClass` girano dentro la transizione), `false` se non può animare: il
 * chiamante allora cambia di colpo, come prima.
 *
 * Non anima se il browser non ha `document.startViewTransition`.
 * Movimento ridotto: non parte proprio, il tema cambia di colpo. Per questo la
 * regola CSS accanto a `::view-transition-*` in `globals.css` non ha bisogno di
 * un ramo `prefers-reduced-motion`: la transizione non esiste.
 *
 * Perché non `<ViewTransition>` di React: non sa limitarsi a un cambio di sola
 * classe su `<html>` e non porta il cerchio (scheda §8). Qui si usa l'API del
 * browser, adattata al solo tema.
 *
 * ⚠️ Gli pseudo-elementi della transizione stanno nelle misure della finestra,
 * non del layout: NON si divide per lo zoom di `lib/app-zoom.ts` (al contrario
 * di chi scrive uno `style` dentro `.app-scale`). Dettaglio in `theme-reveal`.
 *
 * ⚠️ Durante i 560 ms lo strato della transizione cattura i tocchi: la pagina
 * non risponde. Accettato per un momento raro (scheda §3, regola 2).
 *
 * `flushSync` perché la fotografia nuova deve già avere lo stato di React nuovo
 * (l'icona di `ThemeSection`), non solo la classe.
 *
 * ⚠️ Il rettangolo è quello dell'elemento, mai `clientX/clientY` dell'evento:
 * una scelta da tastiera ha le coordinate a 0.
 */
export function revealTheme(
	from: Element,
	setStates: () => void,
	setClass: () => void,
): boolean {
	if (prefersReducedMotion()) return false;
	if (typeof document === "undefined" || typeof document.startViewTransition !== "function") {
		return false;
	}

	const { x, y, r } = revealCircle(from.getBoundingClientRect(), {
		width: window.innerWidth,
		height: window.innerHeight,
	});

	const transition = document.startViewTransition(() => {
		flushSync(setStates);
		setClass();
	});

	// Una transizione saltata (scheda nascosta, un'altra in corso) rifiuta
	// `ready`: il cambio avviene comunque, senza cerchio.
	transition.ready
		.then(() => {
			document.documentElement.animate(
				{
					clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${r}px at ${x}px ${y}px)`],
				},
				{
					duration: REVEAL_MS,
					easing: EASE_DRAW,
					pseudoElement: "::view-transition-new(root)",
				},
			);
		})
		.catch(() => {});
	transition.finished.catch(() => {});
	return true;
}
