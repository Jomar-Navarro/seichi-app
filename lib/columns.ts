/**
 * Il cambio di periodo in Analisi (#283, scheda `docs/design/schede/movimento.md`
 * §4.6): ogni colonna nuova parte dall'altezza che il grafico aveva in quel
 * punto, e cresce o scende fino alla sua.
 *
 * Fra due periodi il numero delle colonne cambia (sei mesi, dodici, sette
 * giorni): la colonna `index` di `count` prende quella di prima che stava sotto
 * il suo centro. Con lo stesso numero è la stessa colonna.
 *
 * @returns l'indice nella disposizione di prima, o -1 se prima non c'era niente.
 */
export function fromColumn(index: number, count: number, previousCount: number): number {
	if (count <= 0 || previousCount <= 0) return -1;
	const at = Math.floor(((index + 0.5) * previousCount) / count);
	return Math.min(previousCount - 1, Math.max(0, at));
}
