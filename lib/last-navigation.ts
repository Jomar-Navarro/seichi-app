/**
 * Com'è cominciata l'ultima navigazione (#279): un gesto in avanti (`push`),
 * una sostituzione, o la cronologia (`traverse`: Indietro, Avanti, il gesto dal
 * bordo). `null` finché la pagina è quella caricata dal server.
 *
 * Lo scrive `instrumentation-client.ts`, dove Next avvisa prima di ogni
 * navigazione; lo legge chi decide se una pagina entra muovendosi.
 *
 * ⚠️ Memoria di modulo (react.md): esiste solo nel browser, e non riguarda dati
 * dell'utente.
 */
export type NavigationKind = "push" | "replace" | "traverse";

let last: NavigationKind | null = null;

type NavigationListener = (url: string, kind: NavigationKind) => void;
const listeners = new Set<NavigationListener>();

export function rememberNavigation(kind: NavigationKind, url = "") {
	last = kind;
	for (const listener of listeners) listener(url, kind);
}

/**
 * Chi deve sapere che una navigazione COMINCIA (29d, #282: il viaggio dalla riga
 * al dettaglio, che chiude le sue copie se si va altrove). Non l'evento
 * `navigate` del browser: Next scrive l'URL nella cronologia solo quando la
 * pagina nuova è pronta, centinaia di millisecondi dopo il tocco. Restituisce
 * la funzione che toglie l'ascolto.
 */
export function onNavigationStart(listener: NavigationListener): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}

export function lastNavigation(): NavigationKind | null {
	return last;
}
