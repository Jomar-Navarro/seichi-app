/**
 * La geometria del cambio di tema (29f, #284): il cerchio da cui il tema nuovo
 * si allarga, «come inchiostro sull'acqua».
 *
 * Funzione pura, senza DOM: prende il rettangolo del comando e la finestra, così
 * si prova con Vitest (`theme-reveal.test.ts`).
 *
 * ⚠️ Le misure sono quelle della FINESTRA, non del layout: gli pseudo-elementi
 * della transizione (`::view-transition-new(root)`) stanno nella finestra, e il
 * `clip-path` che li ritaglia ragiona in pixel di finestra. Qui quindi NON si
 * divide per lo zoom di `lib/app-zoom.ts` (D22, `.app-scale`), come invece deve
 * fare chi scrive uno `style` dentro `.app-scale`: `getBoundingClientRect()` e
 * `innerWidth` sono già nello stesso spazio, e dividerne uno solo sposterebbe
 * il centro fuori dal comando sugli schermi larghi.
 */

export interface RevealRect {
	left: number;
	top: number;
	width: number;
	height: number;
}

export interface RevealCircle {
	/** Centro del cerchio, in pixel di finestra. */
	x: number;
	y: number;
	/** Raggio finale: dal centro all'angolo più lontano della finestra. */
	r: number;
}

/**
 * Il cerchio che parte dal centro del comando e, a fine corsa, copre la
 * finestra intera. Il centro può cadere fuori dalla finestra (un comando
 * scorso via): il raggio si misura comunque fino all'angolo più lontano, e il
 * cerchio basta sempre.
 */
export function revealCircle(
	rect: RevealRect,
	viewport: { width: number; height: number },
): RevealCircle {
	const x = rect.left + rect.width / 2;
	const y = rect.top + rect.height / 2;
	const dx = Math.max(x, viewport.width - x);
	const dy = Math.max(y, viewport.height - y);
	return { x, y, r: Math.hypot(dx, dy) };
}
