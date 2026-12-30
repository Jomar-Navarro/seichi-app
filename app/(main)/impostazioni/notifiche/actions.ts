"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import { genericError, logServerError } from "@/lib/errors";
import type { SavedDevice } from "@/lib/push-client";
import { consumeRateLimit, rateLimitMessage } from "@/lib/rate-limit";
import { isPushEndpoint, sendPush } from "@/lib/web-push";

const PAGE = "/impostazioni/notifiche";

/**
 * Accende gli avvisi su questo dispositivo, o ne aggiorna ciò che è cambiato (#167). Una sola per
 * l'interruttore, i rinnovi e `PushSync`: la riga si riscrive intera.
 *
 * `gone`: questa iscrizione il servizio non la riconosce più, e va rifatta (`connectDevice()`).
 */
export async function savePushDevice(
	device: SavedDevice,
): Promise<{ success: true } | { gone: true } | { error: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (!isPushEndpoint(device.endpoint)) {
		// Un servizio che non conosciamo: è un browser da aggiungere all'elenco, e lo dice solo il log.
		logServerError("[notifiche] servizio non ammesso:", URL.parse(String(device.endpoint))?.host ?? "?");
		return { error: t.push.saveFailed };
	}

	const { data: dead, error: deadError } = await supabase
		.from("push_subscriptions")
		.delete()
		.eq("user_id", user.id)
		.eq("endpoint", device.endpoint)
		.not("gone_at", "is", null)
		.select("id");
	if (deadError) return { error: genericError("notifiche: iscrizione morta", deadError, t) };
	if (dead.length > 0) return { gone: true };

	const { error } = await supabase.from("push_subscriptions").upsert(
		{
			user_id: user.id,
			session_id: user.sessionId,
			endpoint: device.endpoint,
			p256dh: device.p256dh,
			auth: device.auth,
			time_zone: device.timeZone,
			renewals: device.renewals,
		},
		{ onConflict: "user_id,endpoint" },
	);
	if (error) return { error: genericError("notifiche: salvataggio", error, t) };
	// Un passo indietro mostrerebbe la pagina tenuta in memoria, con l'interruttore di prima.
	revalidatePath(PAGE);
	return { success: true };
}

/** Spegne gli avvisi di QUESTO account: quelli di un altro sullo stesso telefono restano. */
export async function removePushDevice(endpoint: string): Promise<{ success: true } | { error: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", endpoint);
	if (error) return { error: genericError("notifiche: spegnimento", error, t) };
	revalidatePath(PAGE);
	return { success: true };
}

/** «Manda una prova»: la strada di un avviso vero, senza aspettarne uno. `gone`: è da riaccendere. */
export async function sendTestPush(endpoint: string): Promise<{ success: true } | { gone: true } | { error: string }> {
	const { supabase, user, t, locale } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { data: device, error } = await supabase
		.from("push_subscriptions")
		.select("endpoint, p256dh, auth")
		.eq("user_id", user.id)
		.eq("endpoint", endpoint)
		.is("gone_at", null)
		.maybeSingle();
	if (error) return { error: genericError("notifiche: lettura per la prova", error, t) };
	if (!device) return { gone: true };

	const limit = await consumeRateLimit(supabase, "push");
	if ("error" in limit) return { error: genericError("notifiche: tetto della prova", limit.error, t) };
	if (limit.wait > 0) return { error: rateLimitMessage(t, locale, "push", limit.wait) };

	const m = t.push.messages;
	const { result, reason } = await sendPush(
		device,
		{ title: m.test, body: m.testBody, url: PAGE, tag: "prova" },
		60,
	);
	if (result === "sent") return { success: true };
	if (result === "retry") {
		logServerError("[notifiche] prova non consegnata:", reason);
		return { error: t.push.testFailed };
	}
	const { error: markError } = await supabase
		.from("push_subscriptions")
		.update({ gone_at: new Date().toISOString() })
		.eq("user_id", user.id)
		.eq("endpoint", endpoint);
	if (markError) return { error: genericError("notifiche: iscrizione morta", markError, t) };
	revalidatePath(PAGE);
	return { gone: true };
}
