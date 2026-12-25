/**
 * Mettere in ordine un elenco trascinando una riga (#345): dove cadrebbe, e di quanto si scostano
 * le altre. Funzioni pure sulle altezze delle righe, che non sono tutte uguali.
 */

/** L'elenco con la voce `from` messa al posto `to`. */
export function moveItem<T>(items: readonly T[], from: number, to: number): T[] {
	const next = [...items];
	next.splice(to, 0, ...next.splice(from, 1));
	return next;
}

/** Il posto in cui cadrebbe la riga `from` trascinata di `offset` pixel: ha superato chi ha passato per metà. */
export function placeAt(heights: readonly number[], from: number, offset: number): number {
	const step = offset < 0 ? -1 : 1;
	let left = Math.abs(offset);
	let to = from;
	for (let i = from + step; i >= 0 && i < heights.length && left > heights[i] / 2; i += step) {
		left -= heights[i];
		to = i;
	}
	return to;
}

/** Di quanto si sposta la riga `i` quando `from` va al posto `to`: chi sta in mezzo le lascia il posto. */
export function rowShift(heights: readonly number[], i: number, from: number, to: number): number {
	if (i === from) {
		const passed = to > from ? heights.slice(from + 1, to + 1) : heights.slice(to, from);
		return passed.reduce((sum, height) => sum + height, 0) * (to > from ? 1 : -1);
	}
	if (from < i && i <= to) return -heights[from];
	if (to <= i && i < from) return heights[from];
	return 0;
}
