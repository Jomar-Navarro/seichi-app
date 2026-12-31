import type { Locale } from "@/lib/i18n/config";
import { fill } from "@/lib/i18n/format";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { giftsPush, taskPush } from "@/lib/trip-alert-words";
import type { PushMessage } from "@/lib/web-push";

/**
 * La frase di un avviso sul telefono (#167), dai fatti che manda `send_due_pushes()`. Come nella
 * campanella (`renderNotification()`), la frase non sta nel database, che non sa la lingua.
 *
 * ⚠️ Mai un importo: lo schermo bloccato lo legge chiunque.
 *
 * `null` per un tipo che questa versione dell'app non conosce: il database lo ritenta, e un deploy
 * rimasto indietro non perde l'avviso.
 */
export function pushMessage(kind: unknown, payload: Record<string, unknown>, id: string, t: Dictionary, locale: Locale): PushMessage | null {
	const m = t.push.messages;
	switch (kind) {
		case "renewal": {
			// «Domani» è vero per costruzione: l'avviso parte la vigilia e scade alle 21:00.
			const { name, frequency } = payload;
			return {
				title: typeof name === "string" && name ? fill(m.renewal, { name }) : m.renewalUnnamed,
				body: m.renewalBody[frequency as keyof typeof m.renewalBody],
				url: "/impostazioni/ricorrenti",
				tag: id,
			};
		}
		// I promemoria dei viaggi (#394). `url` lo scrive il database: porta alla riga, o all'elenco.
		case "trip_task":
			return { ...taskPush(payload, { t, locale }), url: String(payload.url), tag: id };
		case "trip_gifts":
			return { ...giftsPush(payload, { t, locale }), url: String(payload.url), tag: id };
		default:
			return null;
	}
}
