"use client";

import { useSyncExternalStore } from "react";
import { toLocalClock, todayLocalISO } from "@/lib/dates";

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

/** Quando l'app torna davanti: fra due occhiate al telefono si atterra. */
function onReturn(notify: () => void) {
	document.addEventListener("visibilitychange", notify);
	return () => document.removeEventListener("visibilitychange", notify);
}

/** `YYYY-MM-DDTHH:MM` del browser, da confrontare con le ore dei voli; `null` sul server. */
export function useClientClock(): string | null {
	return useSyncExternalStore(onReturn, () => toLocalClock(new Date()), () => null);
}

/** L'ora del browser, da 0 a 23; `null` sul server. */
export function useClientHour(): number | null {
	return useSyncExternalStore(noSubscribe, () => new Date().getHours(), () => null);
}
