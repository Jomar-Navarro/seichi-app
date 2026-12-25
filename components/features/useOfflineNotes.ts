"use client";

import { useEffect, useSyncExternalStore } from "react";
import {
	getOfflineBookmark,
	getOfflineNotes,
	removeOfflineNotes,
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

/**
 * Quelle che aspettano ancora di essere salvate. Un'annotazione ha già l'id di ciò che nasce: se
 * la risposta del server si è persa la riga c'è (`savedIds`), e l'annotazione se ne va da sola.
 * Riproposta, sembrerebbe ancora da salvare.
 */
export function usePendingNotes(account: string, savedIds: readonly string[]): readonly OfflineNote[] {
	const noted = useOfflineNotes(account);
	const saved = noted.filter((note) => savedIds.includes(note.id)).map((note) => note.id).join(",");
	useEffect(() => {
		if (saved) removeOfflineNotes(account, saved.split(","));
	}, [account, saved]);
	return noted.filter((note) => !savedIds.includes(note.id));
}
