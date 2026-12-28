"use client";

import { startTransition, useState } from "react";
import { announce } from "@/components/UI/Announcer";
import { logClientError } from "@/lib/client-errors";
import { useI18n } from "./I18nProvider";

interface Outcome {
	/** Ciò che si annuncia quando è salvato. */
	saved?: string;
	/** Il server l'ha rifiutato, e a schermo è già tornato com'era. */
	lost?: () => void;
}

/**
 * Una modifica subito a schermo, e il server dopo: se rifiuta torna com'era, e lo dice. `change` è
 * quello di `useOptimistic`; chi mostra `error` sta fuori da ciò che la modifica può smontare.
 */
export function useInstantChange<C>(change: (next: C) => void) {
	const { t } = useI18n();
	const [error, setError] = useState<string | null>(null);

	function run(next: C, save: () => Promise<{ error?: string }>, scope: string, { saved, lost }: Outcome = {}) {
		setError(null);
		startTransition(async () => {
			change(next);
			const refuse = (message: string) =>
				startTransition(() => {
					setError(message);
					lost?.();
				});
			try {
				const result = await save();
				if (result.error) refuse(result.error);
				else if (saved) announce(saved);
			} catch (e) {
				logClientError(scope, e);
				refuse(t.trips.errors.saveFailed);
			}
		});
	}

	return { error, setError, run };
}
