"use client";

import { useEffect, useRef, useState } from "react";
import { logClientError } from "@/lib/client-errors";

/** Più dei 3 secondi che il server dà al servizio: qui c'è anche la rete di chi viaggia. */
const PATIENCE_MS = 6_000;

async function askTodayRate(currency: string, home: string, signal: AbortSignal): Promise<number | null> {
	// `redirect`: a sessione finita il proxy manda a /welcome, e una pagina letta come JSON sembrerebbe un guasto.
	const response = await fetch(`/api/cambio?${new URLSearchParams({ da: currency, a: home })}`, { signal, redirect: "error" });
	if (!response.ok) throw new Error(`stato ${response.status}`);
	const { rate } = (await response.json()) as { rate?: unknown };
	return typeof rate === "number" && rate > 0 ? rate : null;
}

/**
 * Quanto vale oggi un'unità di `currency` nella mia valuta (#308), chiesto la prima volta che
 * `needed` è vero. `undefined` finché non si sa, `null` se non arriva: sono due cose diverse, e
 * solo la seconda si dice.
 *
 * Ogni risposta resta della valuta per cui è stata chiesta: arrivata tardi non finisce in quella
 * a cui si è passati, e tornando indietro è ancora lì. Una arrivata non si richiede mai: gli euro già
 * proposti cambierebbero sotto le dita. Il pannello riaperto riparte da capo.
 *
 * `clock` è per chi resta a schermo tutto il giorno: quando cambia, tornando all'app, un cambio che non
 * era arrivato si richiede. Se no la rete debole di un momento lo toglierebbe fino a domani.
 */
export function useTodayRate(currency: string, home: string, needed: boolean, clock = ""): number | null | undefined {
	const [rates, setRates] = useState<Readonly<Record<string, number | null>>>({});
	const asked = useRef(new Map<string, string>());
	const missing = rates[currency] === null;

	useEffect(() => {
		const before = asked.current.get(currency);
		if (!needed || (before !== undefined && !(missing && before !== clock))) return;
		asked.current.set(currency, clock);
		// Due richieste possono essere in viaggio insieme: quella andata male non toglie il cambio dell'altra.
		const arrive = (rate: number | null) => setRates((prev) => ({ ...prev, [currency]: rate ?? prev[currency] ?? null }));
		const patience = AbortSignal.timeout(PATIENCE_MS);
		askTodayRate(currency, home, patience).then(arrive, (error: unknown) => {
			// Una rete lenta non è un guasto, e quelli del servizio li registra già il server.
			if (!patience.aborted) logClientError("[cambio di oggi]", error);
			arrive(null);
		});
	}, [needed, currency, home, missing, clock]);

	return rates[currency];
}
