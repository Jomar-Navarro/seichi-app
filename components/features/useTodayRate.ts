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
 * a cui si è passati, e tornando indietro è ancora lì. Non si richiede mai: gli euro già proposti
 * cambierebbero sotto le dita. Il pannello riaperto riparte da capo.
 */
export function useTodayRate(currency: string, home: string, needed: boolean): number | null | undefined {
	const [rates, setRates] = useState<Readonly<Record<string, number | null>>>({});
	const asked = useRef(new Set<string>());

	useEffect(() => {
		if (!needed || asked.current.has(currency)) return;
		asked.current.add(currency);
		const arrive = (rate: number | null) => setRates((prev) => ({ ...prev, [currency]: rate }));
		const patience = AbortSignal.timeout(PATIENCE_MS);
		askTodayRate(currency, home, patience).then(arrive, (error: unknown) => {
			// Una rete lenta non è un guasto, e quelli del servizio li registra già il server.
			if (!patience.aborted) logClientError("[cambio di oggi]", error);
			arrive(null);
		});
	}, [needed, currency, home]);

	return rates[currency];
}
