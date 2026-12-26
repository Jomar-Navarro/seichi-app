"use client";

import { useState, useTransition } from "react";
import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { signOutOtherDevices } from "@/app/(main)/impostazioni/account/actions";
import { announce } from "@/components/UI/Announcer";
import { logClientError } from "@/lib/client-errors";
import { useI18n } from "./I18nProvider";
import { useIsOffline } from "./useIsOffline";

/**
 * L'uscita dagli altri dispositivi (#292). Sta in chi mostra la riga e non nella
 * conferma: chi la chiude mentre la richiesta è in volo legge lo stesso com'è finita.
 *
 * @param onDone A uscita riuscita: la conferma si chiude, e l'esito resta nella riga.
 */
export function useSignOutOthers(onDone: () => void) {
	const { t } = useI18n();
	const isOffline = useIsOffline();
	const [error, setError] = useState<string | null>(null);
	const [done, setDone] = useState(false);
	const [pending, startTransition] = useTransition();

	function signOutOthers() {
		if (isOffline) return setError(t.account.offline.needed);
		setError(null);
		startTransition(async () => {
			try {
				const result = await signOutOtherDevices();
				if ("error" in result) return setError(result.error);
				setDone(true);
				announce(t.settings.signOutOthers.done);
				onDone();
			} catch (e) {
				// Un'action che non esiste più, dopo un deploy, la dice l'avviso di versione
				// nuova: parte da `logClientError()`.
				unstable_rethrow(e);
				logClientError("[uscita] altri dispositivi:", e);
				if (!unstable_isUnrecognizedActionError(e)) setError(t.settings.signOutOthers.noAnswer);
			}
		});
	}

	return {
		signOutOthers,
		pending,
		done,
		// Senza rete un'action già partita non fallisce, aspetta (#341).
		message: pending && isOffline ? t.account.offline.dropped : error,
		/** A ogni apertura si riparte da zero: l'esito di prima parlava di un'altra volta. */
		reset: () => {
			setError(null);
			setDone(false);
		},
	};
}
