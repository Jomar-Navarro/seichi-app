"use client";

import { useRef, useState, useTransition } from "react";
import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { useOffline } from "next/offline";
import { signOut } from "@/app/(main)/impostazioni/actions";
import { logClientError } from "@/lib/client-errors";
import { useI18n } from "./I18nProvider";

/**
 * «Esci», da ogni punto dell'app (#341): barra laterale, menu del profilo,
 * Impostazioni e `/start`. Uno solo, perché tre copie divergono (lezione 3).
 *
 * Gli esiti, ognuno con la sua frase (lezione 8):
 * - riuscito: l'action fa `redirect()`, nel browser la promise si rifiuta con
 *   quell'errore e la navigazione la fa Next. Per questo il `catch` lo
 *   restituisce per primo (`unstable_rethrow`);
 * - il servizio non risponde: l'action restituisce la frase, e si resta qui con
 *   la sessione aperta;
 * - la rete del dispositivo cade: l'action non fallisce. Con
 *   `experimental.useOffline` (next.config.ts) Next aspetta la rete e la
 *   ripete da sé, e intanto `pending` resta acceso: la frase dice che non si è
 *   ancora usciti, e che chiudendo l'app si resta dentro;
 * - dopo un deploy l'action non esiste più (#301): `logClientError()` accende
 *   l'avviso di versione nuova, che dice già cosa fare, e qui non si aggiunge
 *   niente;
 * - qualunque altro errore (una risposta 500): il servizio non ha risposto come
 *   doveva.
 *
 * `pending` resta acceso finché l'uscita non è finita, e chi lo riceve spegne il
 * comando. Un secondo tocco nello stesso fotogramma, prima che `pending` arrivi
 * al render, lo ferma `running`. `message` è la frase da mostrare accanto al
 * comando, o `null`; `dismiss` la toglie, per chi la tiene in una tendina che si
 * chiude e si riapre.
 */
export function useSignOut() {
	const { t } = useI18n();
	const offline = useOffline();
	const [error, setError] = useState<string | null>(null);
	const [pending, startTransition] = useTransition();
	const running = useRef(false);

	function run() {
		if (running.current) return;
		running.current = true;
		setError(null);
		startTransition(async () => {
			try {
				const result = await signOut();
				setError(result.error);
			} catch (e) {
				unstable_rethrow(e);
				logClientError("[uscita] signOut:", e);
				if (unstable_isUnrecognizedActionError(e)) return;
				setError(t.settings.signOutServiceDown);
			} finally {
				running.current = false;
			}
		});
	}

	const message = error ?? (pending && offline ? t.settings.signOutWaiting : null);
	return { signOut: run, pending, message, dismiss: () => setError(null) };
}
