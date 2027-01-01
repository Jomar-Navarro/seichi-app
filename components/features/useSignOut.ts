"use client";

import { useRef, useState, type SubmitEvent } from "react";
import { flushSync } from "react-dom";
import { logClientError } from "@/lib/client-errors";
import { isNetworkFailure } from "@/lib/network-failure";
import { setOfflineBookmark } from "@/lib/offline-notes";
import { deletions } from "@/lib/pending-deletion";
import { useI18n } from "./I18nProvider";

const SIGN_OUT_ROUTE = "/auth/signout";
/** Oltre questo l'uscita si dà per non riuscita, e si può ritentare. */
const SIGN_OUT_TIMEOUT_MS = 10_000;

/**
 * L'uscita, da ogni punto dell'app (#301, #341): barra laterale, menu del
 * profilo, Impostazioni, `/start` e il velo del PIN. Una sola, perché due strade
 * divergono (lezione 3).
 *
 * ⚠️ Passa dalla route `/auth/signout`, mai da una server action:
 * - a sessione già finita (chiusa da un'altra scheda, o da un altro dispositivo)
 *   il proxy rimanda a `/welcome` la POST di un'action, e Next lo legge come un
 *   errore: si direbbe che l'uscita non è riuscita a chi è già fuori, a ogni
 *   tocco. La route è un percorso pubblico, e risponde lei;
 * - senza rete un'action non fallisce: Next la ripete quando la rete torna
 *   (`experimental.useOffline`), e si uscirebbe da soli, anche ore dopo il tocco;
 * - dopo un deploy l'action di una scheda aperta da prima non esiste più.
 *
 * Due cause, due frasi (lezione 8): la rete che manca, o il servizio che non
 * risponde (un 503, una risposta inattesa, i dieci secondi). In tutte e due la
 * sessione resta, e chi ha toccato resta dov'è.
 *
 * @param onSignedOut Ciò che si toglie dal dispositivo solo a uscita riuscita: il
 *   PIN, per il velo.
 */
export function useSignOut(onSignedOut?: () => void) {
	const { t } = useI18n();
	const [message, setMessage] = useState<string | null>(null);
	// Uno stato e non una transizione: a uscita riuscita resta acceso fino alla
	// pagina nuova. Un altro render troverebbe il PIN appena tolto, e il velo
	// direbbe «il PIN non c'è più».
	const [pending, setPending] = useState(false);
	// Il secondo tocco di un doppio tocco, prima che `pending` arrivi al render.
	const running = useRef(false);

	async function run(onlyThis: boolean) {
		if (running.current) return;
		running.current = true;
		const command = document.activeElement;
		setPending(true);
		setMessage(null);
		try {
			// Ciò che si può ancora annullare (#164) si elimina con la sessione di chi l'ha chiesto.
			await deletions.settle();
			const res = await fetch(onlyThis ? `${SIGN_OUT_ROUTE}?solo=questo` : SIGN_OUT_ROUTE, {
				method: "POST",
				// L'esito è quello del POST: il redirect a `/sign` non si segue, o una
				// pagina che non si carica direbbe «non uscito» a chi è uscito. I
				// cookie della risposta il browser li applica lo stesso.
				redirect: "manual",
				signal: AbortSignal.timeout(SIGN_OUT_TIMEOUT_MS),
			});
			if (res.type !== "opaqueredirect") throw new Error(`uscita rifiutata: ${res.status}`);
		} catch (e) {
			logClientError("[uscita] signOut:", e);
			running.current = false;
			flushSync(() => {
				setMessage(isNetworkFailure(e) ? t.settings.signOutOffline : t.settings.signOutServiceDown);
				setPending(false);
			});
			// Spento durante l'attesa, il comando ha perso il fuoco, finito su `body`.
			// Chi nel frattempo l'ha portato altrove lo tiene.
			if (document.activeElement === document.body && command instanceof HTMLElement) command.focus();
			return;
		}
		// Lo toglie anche `/welcome`, ma da idratata: chi chiudesse l'app prima
		// lascerebbe alla pagina senza rete l'account di chi è uscito.
		setOfflineBookmark(null);
		// Restano gli altri account: il PIN li copre ancora, e la home manda dove serve quello a cui si
		// è passati, o fuori se nessuno ha risposto (#292).
		if (onlyThis) return window.location.replace("/");
		onSignedOut?.();
		// Una pagina intera: ciò che l'app teneva in memoria era di chi è uscito.
		window.location.replace("/welcome");
	}

	const signOut = () => void run(false);
	return {
		/** Da ogni account di questo dispositivo. */
		signOut,
		/** Da quello in uso, passando al prossimo (#292). */
		signOutOnlyThis: () => void run(true),
		/**
		 * Per il `<form>` di un «Esci» che sta già nell'HTML del server: toccato prima
		 * dell'idratazione, esce il browser da sé. Una tendina e il velo, che senza script non
		 * si aprono, usano `signOut`.
		 */
		form: {
			action: SIGN_OUT_ROUTE,
			method: "post",
			onSubmit: (e: SubmitEvent<HTMLFormElement>) => {
				e.preventDefault();
				signOut();
			},
		},
		/** Acceso finché l'uscita non è finita: chi lo riceve spegne il comando. */
		pending,
		/** La frase da mostrare accanto al comando, o `null`. */
		message,
		/** Toglie la frase, per chi la tiene in una tendina che si chiude e si riapre. */
		dismiss: () => setMessage(null),
	};
}
