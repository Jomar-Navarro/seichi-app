"use client";

import { useSyncExternalStore } from "react";
import {
	getOfflineBookmark,
	getOfflineNotes,
	subscribeOffline,
	type OfflineBookmark,
	type OfflineNote,
} from "@/lib/offline-notes";

/*
 * Ciò che sta solo su questo telefono (#309). Il server non lo può leggere: rende «niente», e
 * il browser il valore vero subito dopo l'idratazione, senza un errore.
 */
const NONE: readonly OfflineNote[] = [];

/** Chi può annotare senza rete, o `null`. */
export function useOfflineBookmark(): OfflineBookmark | null {
	return useSyncExternalStore(subscribeOffline, getOfflineBookmark, () => null);
}

/** Le spese annotate da quell'account e non ancora confermate, dalla più recente. */
export function useOfflineNotes(account: string | null): readonly OfflineNote[] {
	return useSyncExternalStore(
		subscribeOffline,
		() => (account === null ? NONE : getOfflineNotes(account)),
		() => NONE,
	);
}
