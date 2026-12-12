/**
 * Il foglio preso col dito (#280): la matematica del trascinamento, senza DOM.
 *
 * Il guscio dei pannelli (`components/UI/sheet-motion.ts`) registra dove sta il
 * dito e quando, e chiede qui tre cose: quanto segue oltre il bordo, con che
 * velocità è stato lasciato, e se lasciandolo lì il foglio si chiude.
 *
 * Le soglie vengono dal prototipo approvato (`docs/design/schede/movimento.md`,
 * §4.1 e «Trappole da non pagare due volte»), dove sono state provate a mano.
 */

/** Un punto del dito: la distanza dalla cima del foglio a riposo, e quando. */
export interface PointerSample {
	y: number;
	/** In millisecondi, dall'orologio degli eventi (`event.timeStamp`). */
	t: number;
}

/**
 * Quanto segue il dito tirato oltre il bordo: sempre meno, e mai più della
 * misura del foglio. È la gomma dei sistemi operativi: si sente il limite
 * senza che il dito perda il foglio.
 */
export function rubberBand(overshoot: number, dimension: number): number {
	if (overshoot <= 0 || dimension <= 0) return 0;
	return (overshoot * dimension * 0.55) / (dimension + 0.55 * overshoot);
}

/** Per la velocità contano solo gli ultimi 80 ms del gesto. */
export const VELOCITY_WINDOW_MS = 80;

/**
 * Dopo una pausa di 60 ms il dito è fermo: lasciato così, il foglio non va da
 * nessuna parte da solo. Senza, si chiudeva a chi ci aveva ripensato.
 */
export const VELOCITY_STALE_MS = 60;

/** Toglie i campioni più vecchi della finestra, tenendone almeno due. */
export function trimSamples(samples: PointerSample[], now: number): PointerSample[] {
	let start = 0;
	while (samples.length - start > 2 && now - samples[start].t > VELOCITY_WINDOW_MS) start++;
	return start === 0 ? samples : samples.slice(start);
}

/**
 * La velocità al rilascio, in pixel al secondo (positiva verso il basso).
 *
 * ⚠️ Il primo campione è il punto dove il dito si è posato: un colpo rapido può
 * arrivare come un solo `pointermove`, e senza il punto di partenza non avrebbe
 * velocità.
 */
export function releaseVelocity(samples: PointerSample[], releasedAt: number): number {
	const first = samples[0];
	const last = samples.at(-1);
	if (!first || !last || last.t <= first.t) return 0;
	if (releasedAt - last.t > VELOCITY_STALE_MS) return 0;
	return ((last.y - first.y) / (last.t - first.t)) * 1000;
}

/** Oltre questa parte dell'altezza, dove andrebbe a finire, il foglio si chiude. */
export const DISMISS_FRACTION = 0.42;

/**
 * Lasciato a `offset` pixel dalla posizione aperta, con questa velocità, il
 * foglio si chiude?
 *
 * Conta dove andrebbe a finire, non dove si trova: un colpo secco verso il
 * basso basta anche partendo da vicino, e un ripensamento verso l'alto lo
 * tiene aperto anche lasciandolo in basso.
 */
export function shouldDismiss(offset: number, velocity: number, height: number): boolean {
	const projected = offset + velocity * 0.25;
	return projected > height * DISMISS_FRACTION && velocity > -200;
}

/**
 * La pagina dietro il foglio (scheda §4.1): a foglio aperto è il 7,5% più
 * piccola, 14 pixel più in basso, con gli angoli a 28.
 */
export const RECEDE = { scale: 0.075, shift: 14, radius: 28 } as const;

/**
 * Quanto il foglio è salito, da 0 (fuori) a 1 (aperto), sapendo dove si trova
 * e quanto è alto. Tirato oltre la cima resta 1.
 */
export function sheetProgress(offset: number, height: number): number {
	if (height <= 0) return 0;
	return Math.min(1, Math.max(0, 1 - offset / height));
}

/** La trasformazione della pagina, per un foglio salito di `progress`. */
export function recedeTransform(progress: number): string {
	if (progress <= 0) return "none";
	const p = Math.min(1, progress);
	return `translateY(${round(p * RECEDE.shift)}px) scale(${round(1 - p * RECEDE.scale)})`;
}

/**
 * Dove sta il bordo alto di un elemento nella pagina, senza la trasformazione
 * che lo fa arretrare: `getBoundingClientRect()` dà quello disegnato. Con
 * `translateY(shift) scale(scale)` e l'origine `originY` pixel sotto il bordo,
 * il bordo disegnato è `top + originY · (1 − scale) + shift`.
 *
 * ⚠️ Serve quando la finestra cambia a pagina già arretrata (rotazione; la
 * tastiera di Android, che con `interactive-widget=resizes-content` ridimensiona
 * la pagina): misurata così com'è, l'origine e il ritaglio scivolavano.
 */
export function untransformedTop(drawnTop: number, originY: number, scale: number, shift: number): number {
	return drawnTop - originY * (1 - scale) - shift;
}

/** Quattro decimali: un pixel su un telefono è già meno di 0,001 della pagina. */
function round(n: number): number {
	return Math.round(n * 10000) / 10000;
}
