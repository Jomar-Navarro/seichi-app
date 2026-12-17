import { EASE_DRAW, EASE_OUT, prefersReducedMotion } from "@/lib/motion";

/** L'attesa: il tempo che la barra arrivi in fondo (la sua transizione è di 500 ms). */
const WAIT_MS = 460;
const DRAW_MS = 1100;

/**
 * Il disegno del sigillo (29f, #284; scheda del movimento §4.8): il tratto di
 * pennello si scopre dall'inizio alla fine, mascherato dalla linea mediana
 * (`strokeDashoffset` 100 → 0 su `pathLength` 100).
 *
 * Senza `fill` (movimento.md, regola 7): l'attesa non è un `delay`, durante il
 * quale si vedrebbe il sigillo intero per poi vederlo sparire, ma un
 * fotogramma tenuto a «tutto nascosto». A fine corsa lo stile a riposo, il
 * sigillo intero, è già quello dell'elemento.
 *
 * Movimento ridotto, letto adesso (scheda §7): l'ensō compare, non si disegna:
 * una dissolvenza di 200 ms.
 *
 * Restituisce le animazioni per annullarle: all'interruzione (smontaggio, un
 * altro obiettivo) si cancellano e resta il sigillo intero.
 */
export function drawSeal(mask: SVGPathElement, root: SVGSVGElement): Animation[] {
	if (prefersReducedMotion()) {
		return [root.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 200, easing: EASE_OUT })];
	}
	const total = WAIT_MS + DRAW_MS;
	return [
		mask.animate(
			[
				{ offset: 0, strokeDashoffset: 100 },
				{ offset: WAIT_MS / total, strokeDashoffset: 100, easing: EASE_DRAW },
				{ offset: 1, strokeDashoffset: 0 },
			],
			{ duration: total },
		),
	];
}
