"use client";

import { useSyncExternalStore } from "react";
import { useOffline } from "next/offline";

function subscribe(onChange: () => void) {
	window.addEventListener("online", onChange);
	window.addEventListener("offline", onChange);
	return () => {
		window.removeEventListener("online", onChange);
		window.removeEventListener("offline", onChange);
	};
}
const isDisconnected = () => !navigator.onLine;

/**
 * Se la rete manca, per Next o per il browser (`pwa.md`, «Annotare senza rete» 5): la stessa
 * risposta per l'avviso «Sei offline» e per i moduli che senza rete si fermano.
 *
 * ⚠️ Next da solo non basta: la dà per tornata se una sua prova non fallisce in 200 ms, il che
 * capita anche a un telefono che si risveglia. Con l'avviso se ne andava «Annota una spesa».
 *
 * Senza rete un'action non fallisce: Next la tiene in memoria, e la manda da sé quando la rete
 * torna, anche ore dopo. Per un movimento è ciò che si vuole; per una password o un'eliminazione
 * no, e quei moduli guardano qui prima di mandarla (#341).
 */
export function useIsOffline(): boolean {
	const disconnected = useSyncExternalStore(subscribe, isDisconnected, () => false);
	return useOffline() || disconnected;
}
