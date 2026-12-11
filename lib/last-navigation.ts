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

export function rememberNavigation(kind: NavigationKind) {
	last = kind;
}

export function lastNavigation(): NavigationKind | null {
	return last;
}
