/**
 * Il prossimo gruppo da decidere a cui portare chi importa (#102).
 *
 * Il primo dopo l'ultimo mostrato, nell'ordine della pagina; finiti quelli, si
 * ricomincia. L'ultimo mostrato si cerca fra TUTTI i gruppi e non fra quelli
 * rimasti: di solito è appena stato deciso, e ripartire dal primo riporterebbe
 * ogni volta a quello che si è scelto di saltare.
 */
export function nextUndecided(
	all: readonly string[],
	undecided: ReadonlySet<string>,
	last: string | null,
): string | null {
	const from = last === null ? 0 : all.indexOf(last) + 1;
	return [...all.slice(from), ...all.slice(0, from)].find((id) => undecided.has(id)) ?? null;
}
