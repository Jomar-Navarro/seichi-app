import { hasBearer } from "@/lib/bearer";
import { logServerError } from "@/lib/errors";
import { normalizeLocale, DEFAULT_LOCALE } from "@/lib/i18n/config";
import { dictionaryFor } from "@/lib/i18n/server";
import { pushMessage } from "@/lib/push-messages";
import { sendPush, type PushDevice, type PushResult } from "@/lib/web-push";

/**
 * Consegna un avviso sul telefono (#167). La chiama il database (`send_due_pushes()`), una volta per
 * avviso e solo quando ce n'è uno: Postgres sa che cosa è dovuto e non sa firmare un push, l'app il
 * contrario.
 *
 * ⚠️ **Nessuna lettura del database.** La richiesta porta già tutto, quindi la chiave segreta di
 * Supabase resta fuori da Vercel (CLAUDE.md, «Dati» 9).
 *
 * ⚠️ **L'esito sta nel corpo, con un 200.** Su `gone` il database toglie l'iscrizione: detto con un
 * codice HTTP, una route che manca le toglierebbe tutte.
 */
type Body = {
	id: string;
	kind: string;
	payload: Record<string, unknown>;
	language: string | null;
	ttl: number;
	subscription: PushDevice;
};

export async function POST(request: Request) {
	if (!process.env.PUSH_SECRET) {
		logServerError("[avvisi] PUSH_SECRET mancante: la route rifiuta ogni chiamata");
		return Response.json({ error: "non configurata" }, { status: 500 });
	}
	if (!hasBearer(request, process.env.PUSH_SECRET)) return Response.json({ error: "non autorizzato" }, { status: 401 });

	const body = (await request.json()) as Body;
	const answer = (result: PushResult) => Response.json({ result });
	const locale = normalizeLocale(body.language) ?? DEFAULT_LOCALE;
	const message = pushMessage(body.kind, body.payload, body.id, dictionaryFor(locale), locale);
	if (!message) {
		logServerError("[avvisi] tipo sconosciuto:", body.kind);
		return answer("retry");
	}

	const { result, reason } = await sendPush(body.subscription, message, body.ttl);
	if (result === "retry") logServerError("[avvisi] non consegnato:", reason);
	return answer(result);
}
