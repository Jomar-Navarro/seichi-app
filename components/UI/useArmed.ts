"use client";

import { useEffect, useState } from "react";

/**
 * Per quanto una conferma appena comparsa non prende tocchi. Più di un doppio tocco (350 ms su
 * iOS), meno del tempo che serve a leggerla.
 */
export const ARM_MS = 400;

/**
 * Vero quando una conferma che perde dati può ricevere il tocco (#319).
 *
 * La usano `DangerButton`, `ConfirmActions` e `ConfirmDialog`.
 *
 * ⚠️ Il bottone rosso compare dove stava il comando appena toccato: i pannelli sono ancorati in
 * basso e si accorciano. Un doppio tocco su «Elimina viaggio» lo eliminava senza che nessuno
 * avesse letto la domanda, e sul telefono vero un tocco solo può arrivare due volte
 * (`lib/duplicate-press.ts`).
 *
 * Chi lo usa toglie i tocchi con `pointer-events-none`, non con `disabled`: il bottone non
 * lampeggia spento, e la tastiera funziona da subito.
 */
export function useArmed(): boolean {
	const [armed, setArmed] = useState(false);
	useEffect(() => {
		const timer = setTimeout(() => setArmed(true), ARM_MS);
		return () => clearTimeout(timer);
	}, []);
	return armed;
}
