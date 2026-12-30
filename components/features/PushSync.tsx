"use client";

import { useEffect } from "react";
import { savePushDevice } from "@/app/(main)/impostazioni/notifiche/actions";
import { logClientError } from "@/lib/client-errors";
import { currentSubscription, describe, pushSupport, readNote, writeNote } from "@/lib/push-client";

/**
 * Tiene vera l'iscrizione agli avvisi (#167), per chi li ha accesi su questo dispositivo.
 *
 * - Una sessione nuova: il database ha tolto l'iscrizione quando è finita quella di prima, e chi
 *   rientra si aspetta di ritrovarli. Una sessione finisce anche da sé, e senza questo gli avvisi
 *   smetterebbero senza che nessuno lo dica.
 * - Il fuso: in viaggio «alle 09:00» sono quelle del posto.
 * - L'indirizzo: ogni tanto il browser lo cambia.
 */
export default function PushSync({ userId, sessionId }: { userId: string; sessionId: string }) {
	useEffect(() => {
		(async () => {
			const note = readNote(userId);
			if (!note || pushSupport() !== "yes" || Notification.permission !== "granted") return;
			const subscription = await currentSubscription();
			if (!subscription) return;
			const device = { ...describe(subscription), renewals: note.renewals };
			if (note.sessionId === sessionId && note.endpoint === device.endpoint && note.timeZone === device.timeZone) return;
			const res = await savePushDevice(device);
			// Un guasto l'ha già registrato il server: si riprova alla prossima apertura.
			if ("error" in res) return;
			writeNote(userId, { endpoint: device.endpoint, timeZone: device.timeZone, renewals: device.renewals, sessionId });
		})().catch((e) => logClientError("[notifiche] riallineamento:", e));
	}, [userId, sessionId]);

	return null;
}
