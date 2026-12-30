/**
 * I passi della cronologia che non riguardano la pagina (#389): quelli che tolgono la voce di un
 * pannello. Next non sa che quella voce c'è, e non deve vederla andar via.
 *
 * ⚠️ Per Next ogni `popstate` è un ritorno vero: scarta la risposta di un salvataggio appena
 * arrivata e rimette i dati di prima, finché non li ha richiesti al server.
 *
 * ⚠️ L'ascolto parte da `instrumentation-client.ts`, che gira prima di Next. Più tardi non serve, nemmeno
 * in cattura: per un evento che nasce su `window` gli ascoltatori vanno nell'ordine in cui si sono iscritti.
 */

/** Vero se il passo era di un pannello. `left` è l'indirizzo da cui si viene, dove il browser lo dice. */
type Taker = (left: string | null) => boolean;

let taker: Taker | null = null;

/** Chi riconosce i passi dei pannelli: `useCloseOnBack`. */
export function takeOwnSteps(take: Taker) {
	taker = take;
}

export function listenForOwnSteps() {
	let left: string | null = null;
	// La Navigation API avvisa prima del `popstate`. Dove non c'è, un Indietro del browser arriva a Next come sempre.
	const { navigation } = window as Window & { navigation?: EventTarget };
	navigation?.addEventListener("currententrychange", (event) => {
		left = (event as Event & { from?: { url: string | null } }).from?.url ?? null;
	});
	window.addEventListener("popstate", (event) => {
		if (taker?.(left)) event.stopImmediatePropagation();
	});
}
