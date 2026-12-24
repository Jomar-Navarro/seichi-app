"use client";

import { Copy, Share } from "lucide-react";
import { useState } from "react";
import Button from "@/components/UI/Button";
import { logClientError } from "@/lib/client-errors";
import { tripSummary } from "@/lib/trip-summary";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { useClientToday } from "./useClientNow";

/** `true` anche se il foglio si chiude senza mandare niente: è una scelta, non un guasto. */
async function share(text: string): Promise<boolean> {
	try {
		await navigator.share({ text });
		return true;
	} catch (e) {
		if (e instanceof DOMException && e.name === "AbortError") return true;
		logClientError("[viaggio] condividi il riepilogo:", e);
		return false;
	}
}

async function copy(text: string): Promise<boolean> {
	try {
		await navigator.clipboard.writeText(text);
		return true;
	} catch (e) {
		logClientError("[viaggio] copia il riepilogo:", e);
		return false;
	}
}

/**
 * Il riepilogo da mandare al gruppo (#308), con un tocco. Niente passa da un server: è il
 * telefono che dà il testo all'app scelta.
 *
 * Dove il browser non sa condividere il bottone copia, e l'etichetta lo dice prima del tocco;
 * se la condivisione non parte, copia lo stesso. L'esito prende il posto della frase sotto,
 * una regione live che c'è già quando il testo cambia.
 */
export default function TripSummaryButton({ trip, myName }: { trip: Trip; myName: string | null }) {
	const { t, locale, currency } = useI18n();
	const words = t.trips.summary;
	const today = useClientToday();
	/** `tap` rifà il nodo a ogni tocco: lo stesso esito due volte si sente due volte. */
	const [outcome, setOutcome] = useState<{ word: "copied" | "failed"; tap: number } | null>(null);
	// Il pannello si monta dopo l'idratazione, quindi qui il browser c'è.
	const canShare = typeof navigator.share === "function";

	/** ⚠️ Nessun `await` prima di `share()` o `copy()`: il browser li concede solo dentro il tocco. */
	async function send(tap: number) {
		const text = tripSummary(trip, { myName, today, t, locale, currency });
		if (canShare && (await share(text))) setOutcome(null);
		else setOutcome({ word: (await copy(text)) ? "copied" : "failed", tap });
	}

	return (
		<>
			<Button
				variant="secondary"
				icon={canShare ? <Share size={20} strokeWidth={1.75} aria-hidden /> : <Copy size={20} strokeWidth={1.75} aria-hidden />}
				onClick={(e) => void send(e.timeStamp)}
				className="mt-5 w-full"
			>
				{canShare ? words.send : words.copy}
			</Button>
			<p role="status" className={`mt-3 text-note text-center text-balance ${outcome?.word === "failed" ? "text-aka-ink" : "text-muted"}`}>
				<span key={outcome?.tap}>{outcome ? words[outcome.word] : words.hint}</span>
			</p>
		</>
	);
}
