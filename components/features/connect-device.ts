import { savePushDevice } from "@/app/(main)/impostazioni/notifiche/actions";
import { describe, subscribeDevice, writeNote } from "@/lib/push-client";

/**
 * Collega questo dispositivo agli avvisi dell'account, o ne aggiorna ciò che è cambiato (#167).
 *
 * ⚠️ Un'iscrizione che il servizio non riconosce più il browser la ridà uguale, e gli avvisi
 * continuerebbero a non arrivare con l'interruttore acceso: se il server la sa morta (`gone`), se ne
 * fa una nuova.
 */
export async function connectDevice(
	{ userId, sessionId }: { userId: string; sessionId: string },
	renewals: boolean,
): Promise<{ success: true } | { error: string }> {
	let subscription = await subscribeDevice();
	let device = { ...describe(subscription), renewals };
	let res = await savePushDevice(device);
	if ("gone" in res) {
		await subscription.unsubscribe();
		subscription = await subscribeDevice();
		device = { ...describe(subscription), renewals };
		res = await savePushDevice(device);
	}
	if ("error" in res) return res;
	const { endpoint, timeZone } = device;
	writeNote(userId, { endpoint, timeZone, renewals, sessionId, checked: Date.now() });
	return { success: true };
}
