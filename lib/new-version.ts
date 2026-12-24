import { unstable_isUnrecognizedActionError } from "next/navigation";

/**
 * «È uscita una versione nuova» (#301).
 *
 * Una scheda rimasta aperta durante un deploy ha il codice vecchio: la server
 * action che chiama può non esistere più sul server, e Next solleva
 * `UnrecognizedActionError`. Riprovare non serve finché la pagina non si
 * ricarica, quindi non è un guasto come gli altri: lo si conta qui, e
 * `NewVersionNotice` lo dice. Non va a Sentry: non è un difetto di Seichi.
 *
 * Una piccola fonte esterna per `useSyncExternalStore`. Il numero è quante
 * volte un'action non è stata riconosciuta, non un sì/no: un avviso chiuso
 * deve ricomparire al rifiuto successivo.
 *
 * ⚠️ È il solo file che importa la funzione `unstable_` di Next: il prefisso
 * dice che può cambiare, e deve rompersi in un posto solo.
 *
 * Memoria di modulo: la scrive solo il browser (`logClientError()` e
 * `ClientErrorReporter`), non porta dati di nessuno, e muore con la pagina,
 * cioè con la ricarica che risolve il caso.
 */
let count = 0;
const listeners = new Set<() => void>();

/** Se fra i valori c'è un'action non riconosciuta, lo segna e risponde `true`. */
export function noteUnrecognizedAction(values: unknown[]): boolean {
	if (!values.some((v) => unstable_isUnrecognizedActionError(v))) return false;
	count++;
	listeners.forEach((listener) => listener());
	return true;
}

export function subscribeNewVersion(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function getNewVersionCount(): number {
	return count;
}

/** Sul server nessuna action è mai stata rifiutata. */
export function getServerNewVersionCount(): number {
	return 0;
}
