/**
 * Un guasto di RETE del browser: una `fetch` che non è partita o si è
 * interrotta, nei messaggi dei tre motori (Chromium, Firefox, WebKit). Dice che
 * il dispositivo ha perso la connessione, o che una pagina è stata lasciata
 * mentre caricava, non che Seichi ha un difetto.
 *
 * Una definizione per due domande: se un errore va riferito a Sentry
 * (`client-errors.ts`, #160), e quale frase dire a chi ha toccato un comando
 * (#341). «Sei senza rete» e «il servizio non risponde» sono due cause, e
 * chiedono due frasi diverse (lezione 8).
 */
const NETWORK_FAILURE =
	/TypeError: (network error|Failed to fetch|NetworkError when attempting to fetch resource\.?|Load failed|The network connection was lost\.?)$/i;

/** Per un messaggio già composto, come `"TypeError: Failed to fetch"`. */
export function isNetworkFailureMessage(message: string): boolean {
	return NETWORK_FAILURE.test(message);
}

/** Per l'errore sollevato da un'action o da una `fetch`. */
export function isNetworkFailure(error: unknown): boolean {
	return error instanceof Error && isNetworkFailureMessage(`${error.name}: ${error.message}`);
}
