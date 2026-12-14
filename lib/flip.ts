/**
 * La lista che fa posto (Fase 29c, #281; scheda del movimento §4.2): la parte
 * pura del FLIP, senza DOM.
 *
 * Si registrano le posizioni verticali di ogni riga a ogni render, RELATIVE al
 * contenitore della lista (la pagina può scorrere fra un render e l'altro, il
 * contenitore no). Dopo il render si confrontano con le nuove: chi c'era già e si
 * è spostato riceve la distanza da percorrere, per partire dal posto vecchio e
 * arrivare al nuovo.
 */

/** Sotto mezzo pixel non si è mosso nessuno: animarlo sarebbe solo un tremolio. */
const FLIP_EPSILON = 0.5;

/**
 * Di quanto va spostata, all'inizio, ogni riga che c'era già: `vecchia - nuova`,
 * cioè il `translateY` che la rimette dov'era. Le righe nuove (senza posizione
 * vecchia) e quelle ferme non compaiono.
 */
export function flipDeltas(before: ReadonlyMap<string, number>, after: ReadonlyMap<string, number>): Map<string, number> {
	const deltas = new Map<string, number>();
	for (const [key, top] of after) {
		const was = before.get(key);
		if (was === undefined) continue;
		const dy = was - top;
		if (Math.abs(dy) >= FLIP_EPSILON) deltas.set(key, dy);
	}
	return deltas;
}
