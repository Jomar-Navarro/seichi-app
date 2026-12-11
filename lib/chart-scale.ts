/**
 * La scala di un grafico a colonne (v2 §9, D26): lo zero e due valori tondi, con
 * un po' d'aria sopra.
 *
 * Due passi e non quattro: la scala serve a dire «più o meno duemila» senza
 * toccare il grafico, e il valore esatto lo scrive la riga di lettura. Recharts
 * ne sceglierebbe cinque, con passi come 550.
 */

/** Le cifre con cui comincia un passo tondo, per ogni ordine di grandezza. */
const ROUND_STEPS = [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10];

/** Quanti passi è alto il grafico: il secondo valore sta a cinque sesti, come nel canvas. */
const STEPS_HIGH = 2.4;

/** Senza niente da misurare la scala resta: un grafico nudo sembrerebbe rotto. */
const EMPTY_STEP = 100;

export function chartScale(max: number): { ticks: number[]; top: number } {
	const step = roundStep(max);
	return { ticks: [0, step, step * 2], top: step * STEPS_HIGH };
}

/** Il più piccolo passo tondo con cui la colonna più alta sta nel grafico. */
function roundStep(max: number): number {
	if (!(max > 0)) return EMPTY_STEP;
	const needed = max / STEPS_HIGH;
	// Sotto l'unità i tondi sarebbero centesimi: la scala si ferma a 1.
	if (needed <= 1) return 1;
	const magnitude = 10 ** Math.floor(Math.log10(needed));
	const round = ROUND_STEPS
		.map((s) => s * magnitude)
		// Fra 1 e 10 «1,5» e «2,5» non sono valori tondi: lì contano solo gli interi.
		.filter((s) => Number.isInteger(s));
	return round.find((s) => s >= needed) ?? 10 * magnitude;
}
