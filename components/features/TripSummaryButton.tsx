"use client";

import { Copy, Share } from "lucide-react";
import { useRef, useState } from "react";
import Button from "@/components/UI/Button";
import { ARM_MS } from "@/components/UI/useArmed";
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
 * telefono che dà il testo all'app scelta. Dove il browser non sa condividere il bottone copia,
 * e l'etichetta lo dice prima. L'esito prende il posto della frase sotto.
 *
 * ⚠️ Una condivisione non riuscita non ripiega da sola sugli appunti: `share()` consuma il
 * permesso del tocco, e Safari rifiuterebbe la copia. Il bottone diventa «Copia il riepilogo»,
 * e la copia ha un tocco suo.
 */
export default function TripSummaryButton({ trip, myName }: { trip: Trip; myName: string | null }) {
	const { t, locale, currency } = useI18n();
	const words = t.trips.summary;
	const today = useClientToday();
	// Il pannello si monta dopo l'idratazione, quindi qui il browser c'è.
	const [canShare, setCanShare] = useState(() => typeof navigator.share === "function");
	/** `tap` rifà il nodo a ogni tocco: lo stesso esito due volte si sente due volte. */
	const [outcome, setOutcome] = useState<{ word: "copied" | "notSent" | "failed"; tap: number } | null>(null);
	const lastTap = useRef(0);

	async function send(tap: number) {
		// Il secondo di un doppio tocco: il foglio si sta già aprendo, e il browser lo rifiuterebbe.
		if (tap - lastTap.current < ARM_MS) return;
		lastTap.current = tap;
		// ⚠️ Nessun `await` prima di `share()` o `copy()`: il permesso è quello di questo tocco.
		const text = tripSummary(trip, { myName, today, t, locale, currency });
		if (canShare) {
			const done = await share(text);
			setCanShare(done);
			setOutcome(done ? null : { word: "notSent", tap });
		} else {
			setOutcome({ word: (await copy(text)) ? "copied" : "failed", tap });
		}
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
			<p role="status" className={`mt-3 text-note text-center text-balance ${!outcome || outcome.word === "copied" ? "text-muted" : "text-aka-ink"}`}>
				<span key={outcome?.tap}>{outcome ? words[outcome.word] : words.hint}</span>
			</p>
		</>
	);
}
