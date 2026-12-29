"use client";

import { useRef, useState } from "react";
import { announce } from "@/components/UI/Announcer";
import type { SwitchResult } from "@/lib/cambio-account";
import { logClientError } from "@/lib/client-errors";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { fill } from "@/lib/i18n/format";
import { isNetworkFailure } from "@/lib/network-failure";
import { setOfflineBookmark } from "@/lib/offline-notes";
import type { OtherAccount } from "@/lib/portachiavi";
import { useI18n } from "./I18nProvider";

/** Come l'uscita: oltre, si dà per non riuscito. */
const TIMEOUT_MS = 10_000;

type Failure = Extract<SwitchResult, { error: string }>;

/**
 * Cambia account e apre una pagina intera: ciò che l'app teneva in memoria era dell'altro. Torna il
 * motivo se non ci riesce, o `null`: allora la pagina nuova sta arrivando, e chi chiama resta in attesa.
 */
export async function requestSwitch(
	body: { userId: string } | { email: string; password: string },
	t: Dictionary,
): Promise<Failure | null> {
	try {
		const res = await fetch("/auth/cambio", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify(body),
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (!res.ok) throw new Error(`cambio rifiutato: ${res.status}`);
		const result: SwitchResult = await res.json();
		if ("error" in result) return result;
		// La home ne scrive uno nuovo, ma chi perdesse la rete prima annoterebbe per l'account di prima.
		setOfflineBookmark(null);
		window.location.replace(result.next);
		return null;
	} catch (e) {
		logClientError("[cambio account]", e);
		return { error: isNetworkFailure(e) ? t.accountSwitch.offline : t.errors.authUnavailable };
	}
}

/**
 * Passare a un altro account con un tocco, dal menu del nome e da Impostazioni (#292). Se la sua
 * sessione è finita si apre il foglio per rientrare, `sheet`.
 *
 * @param beforeSheet Prima che il foglio si apra: una tendina si chiude, e ridà il fuoco al suo comando.
 */
export function useAccountSwitch(beforeSheet?: () => void) {
	const { t } = useI18n();
	const [goingTo, setGoingTo] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);
	const [sheet, setSheet] = useState<{ account: OtherAccount | null } | null>(null);
	// Il secondo tocco di un doppio tocco, prima che `goingTo` arrivi al render.
	const running = useRef(false);

	function openSheet(account: OtherAccount | null) {
		beforeSheet?.();
		setError(null);
		setSheet({ account });
	}

	async function go(account: OtherAccount) {
		if (running.current) return;
		running.current = true;
		setGoingTo(account.userId);
		setError(null);
		announce(fill(t.accountSwitch.switching, { name: account.displayName }));
		const failure = await requestSwitch({ userId: account.userId }, t);
		if (!failure) return;
		running.current = false;
		setGoingTo(null);
		if (failure.expired) openSheet(account);
		else setError(failure.error);
	}

	return {
		go,
		/** L'account a cui si sta passando: resta fino alla pagina nuova. */
		goingTo,
		error,
		dismiss: () => setError(null),
		add: () => openSheet(null),
		sheet,
		closeSheet: () => setSheet(null),
	};
}

export type AccountSwitch = ReturnType<typeof useAccountSwitch>;
