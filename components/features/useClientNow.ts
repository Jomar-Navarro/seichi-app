"use client";

import { useSyncExternalStore } from "react";
import { todayLocalISO } from "@/lib/dates";

/*
 * L'ora e il giorno del BROWSER, per ciò che la home scrive in base al
 * momento: il saluto (Buongiorno…) e i gruppi della lista («Oggi», «Ieri»).
 *
 * Il server è in UTC (CLAUDE.md, «L'oggi lo dice il client»): calcolati durante
 * il render del server, a Roma alle 00:30 direbbero «Buonasera» e metterebbero
 * il movimento appena registrato sotto «Ieri», e l'idratazione non
 * coinciderebbe. Con `useSyncExternalStore` il server rende `null` — il chiamante
 * mostra la forma che non dipende dall'ora — e il browser rende subito dopo il
 * valore vero, senza un errore di idratazione.
 *
 * Nessuna iscrizione: una home aperta a cavallo della mezzanotte cambia gruppo
 * alla prossima lettura (un salvataggio, un cambio di conto), non da sola.
 */
const noSubscribe = () => () => {};

/** `YYYY-MM-DD` del browser; `null` sul server. */
export function useClientToday(): string | null {
	return useSyncExternalStore(noSubscribe, todayLocalISO, () => null);
}

/** L'ora del browser, da 0 a 23; `null` sul server. */
export function useClientHour(): number | null {
	return useSyncExternalStore(noSubscribe, () => new Date().getHours(), () => null);
}
