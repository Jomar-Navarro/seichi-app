"use client";

import { useEffect } from "react";
import { logClientError } from "@/lib/client-errors";
import { currentSubscription, describe, pushSupport, readNote, setPushViewer } from "@/lib/push-client";
import { connectDevice } from "./connect-device";

const DAY_MS = 86_400_000;

/**
 * Tiene vera l'iscrizione agli avvisi (#167), per chi li ha accesi su questo dispositivo. Guarda a ogni
 * apertura e a ogni ritorno: un'app installata resta aperta per giorni.
 *
 * - Una sessione nuova: il database ha tolto l'iscrizione quando è finita quella di prima, e chi
 *   rientra si aspetta di ritrovarli. Una sessione finisce anche da sé, e senza questo gli avvisi
 *   smetterebbero senza che nessuno lo dica.
 * - Il fuso: in viaggio «alle 09:00» sono quelle del posto.
 * - L'indirizzo, che ogni tanto cambia o muore. Che sia morto lo sa solo il server, e glielo si chiede
 *   una volta al giorno.
 */
export default function PushSync({ userId, sessionId }: { userId: string; sessionId: string }) {
	useEffect(() => {
		setPushViewer({ userId, sessionId });
		let working = false;
		async function check() {
			const note = readNote(userId);
			if (working || document.visibilityState !== "visible") return;
			if (!note || pushSupport() !== "yes" || Notification.permission !== "granted") return;
			working = true;
			try {
				const subscription = await currentSubscription();
				const now = subscription && describe(subscription);
				const fresh =
					now?.endpoint === note.endpoint &&
					now.timeZone === note.timeZone &&
					note.sessionId === sessionId &&
					Date.now() - note.checked < DAY_MS;
				// Un guasto l'ha già registrato il server: si riprova alla prossima apertura.
				if (!fresh) await connectDevice({ userId, sessionId }, note.renewals);
			} catch (e) {
				logClientError("[notifiche] riallineamento:", e);
			} finally {
				working = false;
			}
		}
		void check();
		document.addEventListener("visibilitychange", check);
		return () => {
			setPushViewer(null);
			document.removeEventListener("visibilitychange", check);
		};
	}, [userId, sessionId]);

	return null;
}
