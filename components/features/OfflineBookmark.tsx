"use client";

import { useEffect } from "react";
import { todayLocalISO } from "@/lib/dates";
import type { Currency } from "@/lib/i18n/config";
import { currentTripCurrency, setOfflineBookmark, type OpenTrip } from "@/lib/offline-notes";

/** Scrive sul telefono chi può annotare senza rete, o lo toglie se l'account non ha viaggi aperti (#309). */
export function WriteOfflineBookmark({ account, home, trips }: { account: string; home: Currency; trips: OpenTrip[] }) {
	useEffect(() => {
		const trip = currentTripCurrency(trips, todayLocalISO());
		setOfflineBookmark(trip === null ? null : { account, trip, home });
	}, [account, home, trips]);
	return null;
}

/**
 * Toglie il segnalibro: dove finisce ogni uscita, e dove non c'è un viaggio aperto.
 * ⚠️ Mai nella pagina senza rete, né in un pezzo che ha in comune con quelle di accesso: è lì che serve.
 */
export function ClearOfflineBookmark() {
	useEffect(() => setOfflineBookmark(null), []);
	return null;
}
