/**
 * La goccia d'inchiostro sulla riga appena salvata (Fase 29c, #281; scheda del
 * movimento §4.2, primo punto della #172).
 *
 * Dopo un salvataggio lo store ricorda QUALE movimento è stato scritto e
 * quando. La lista che lo mostra, alla prima volta che lo vede arrivare, gli fa
 * posare la goccia e consuma il ricordo: la goccia compare una volta sola.
 *
 * Il ricordo scade: se la lista che si sta guardando non contiene la riga (un
 * altro conto, un altro filtro), nessuna lista deve mostrarla minuti dopo,
 * quando ci si arriva navigando. È la differenza fra «ecco dove è finito» e un
 * segno che compare senza un gesto (scheda §3, regola 1).
 */
export interface InkDrop {
	/** L'id del movimento salvato. */
	id: string;
	/** `Date.now()` del salvataggio. */
	at: number;
}

/**
 * Quanto aspetta la goccia la lista aggiornata. Copre il ritorno di
 * `router.refresh()` o della rilettura della pagina su una rete lenta; oltre,
 * chi guarda ha già smesso di aspettarsi una risposta al suo gesto.
 */
export const INK_DROP_TTL_MS = 6000;

/** La goccia vale per questa riga, adesso? */
export function inkDropFor(drop: InkDrop | null, id: string, now: number): boolean {
	if (!drop || drop.id !== id) return false;
	const age = now - drop.at;
	return age >= 0 && age <= INK_DROP_TTL_MS;
}
