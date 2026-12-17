/**
 * Il sigillo dell'obiettivo raggiunto (29f, #284; scheda del movimento §4.8):
 * quando l'ensō si disegna, e che cosa mostra la pagina mentre è coperta.
 *
 * Funzione pura: il componente la chiama durante il render (il pattern
 * «adjusting state when a prop changes») e tiene il risultato in uno `useState`.
 *
 * Si disegna solo se, sulla STESSA istanza e per lo STESSO obiettivo, il
 * traguardo passa da non raggiunto a raggiunto mentre la pagina NON è coperta.
 * - All'apertura, anche di un obiettivo già raggiunto: sigillo fermo e intero.
 * - Da 1280 la lista sta accanto e cambiare obiettivo può non rimontare il
 *   componente: un altro `goalId` riparte da zero, mai un disegno.
 * - Un obiettivo che smette di essere raggiunto (versamento eliminato) perde il
 *   sigillo di colpo: `reached` torna falso senza gettone.
 *
 * Coperta = il pannello del movimento o la modifica dell'obiettivo aperti
 * (movimento.md, regola 15): la risposta dell'action porta già la pagina
 * rivalidata, e il traguardo verrebbe superato DIETRO il foglio. Finché è
 * coperta resta tutto quello di prima, `shown` compreso: alla chiusura la barra
 * corre in fondo e il sigillo si disegna dove si vede.
 */

/** Il blocco del progresso come si mostra: solo primitive, si confronta per campi. */
export type SealShown = Record<string, string | number | boolean | null | undefined>;

export interface SealState<T extends SealShown = SealShown> {
	goalId: string;
	/** Il traguardo è raggiunto, nel «prima» che vale per il sigillo. */
	reached: boolean;
	/** Cresce di uno a ogni disegno da fare; sempre crescente, anche cambiando obiettivo. */
	drawToken: number;
	/**
	 * Il gettone «già assorbito»: il sigillo si disegna solo se `drawToken` ne
	 * differisce. Il sigillo nasce proprio nel render del disegno (prima non c'è),
	 * quindi al montaggio non basterebbe sapere se il gettone è cambiato.
	 */
	settledToken: number;
	/** Il blocco mostrato (barra, percentuale, riga, scadenza): congelato se coperta. */
	shown: T;
}

export function initialSeal<T extends SealShown>(goalId: string, reached: boolean, shown: T, token = 0): SealState<T> {
	return { goalId, reached, drawToken: token, settledToken: token, shown };
}

function sameShown(a: SealShown, b: SealShown): boolean {
	const keys = Object.keys(a);
	return keys.length === Object.keys(b).length && keys.every((k) => Object.is(a[k], b[k]));
}

/**
 * Lo stato seguente. Restituisce `prev` (la stessa identità) se non cambia
 * niente: chiamata durante il render, un oggetto nuovo a ogni giro la farebbe
 * ripartire all'infinito.
 */
export function advanceSeal<T extends SealShown>(
	prev: SealState<T>,
	input: { goalId: string; reached: boolean; covered: boolean; shown: T },
): SealState<T> {
	if (input.goalId !== prev.goalId) return initialSeal(input.goalId, input.reached, input.shown, prev.drawToken);
	if (input.covered) return prev;
	const draw = !prev.reached && input.reached;
	if (!draw && prev.reached === input.reached && sameShown(prev.shown, input.shown)) return prev;
	return {
		goalId: prev.goalId,
		reached: input.reached,
		drawToken: prev.drawToken + (draw ? 1 : 0),
		// Un sigillo perso (versamento eliminato) assorbe il gettone: niente disegno al ritorno di un altro.
		settledToken: input.reached ? prev.settledToken : prev.drawToken,
		shown: input.shown,
	};
}
