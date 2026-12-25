import { requireUser } from "@/lib/auth";
import { logServerError } from "@/lib/errors";
import { isCurrency } from "@/lib/i18n/config";
import { RATE_SERVICE, readTodayRate, todayRateUrl } from "@/lib/today-rate";
import { isTripCurrency } from "@/lib/trip-money";

/**
 * Il cambio di oggi (#308): `GET /api/cambio?da=JPY&a=EUR` risponde `{ "rate": 0.0057815 }`, o
 * `{ "rate": null }` se adesso non c'è. Che il servizio tardi, cada o risponda altro, per chi
 * scrive la spesa è lo stesso: la proposta non arriva, e gli euro si scrivono a mano.
 *
 * Perché dal server: se no il servizio vedrebbe da dove si collega chi viaggia, accanto alla
 * valuta che sta spendendo. Così riceve due valute e un giorno, e una risposta vale per tutti.
 * Perché una route e non una server action: Next spedisce le action una alla volta, e un servizio
 * lento terrebbe in coda «Salva» (#150).
 *
 * Non consuma un posto dei limiti di frequenza (#161): è una lettura fra poche centinaia di coppie
 * possibili, e di solito risponde la cache.
 */

/** Oltre, si scrive senza proposta: chi è alla cassa non aspetta un cambio. */
const PATIENCE_MS = 3_000;
/**
 * I cambi di riferimento escono una volta al giorno, o poche: il servizio stesso dà sei ore a una
 * risposta. È il massimo, non una promessa: ogni salvataggio fa `revalidatePath("/", "layout")`, che
 * svuota anche questa cache. Costa una richiesta in più, e nient'altro.
 */
const FRESH_SECONDS = 6 * 60 * 60;
/** Un servizio fermo si scoprirebbe a ogni spesa: ogni causa si registra una volta all'ora per istanza. */
const QUIET_MS = 60 * 60 * 1000;

const notedAt = new Map<string, number>();
function noteFailure(cause: string, detail: unknown) {
	const now = Date.now();
	if (now - (notedAt.get(cause) ?? 0) < QUIET_MS) return;
	notedAt.set(cause, now);
	logServerError("[cambio di oggi] il servizio non dà un cambio:", detail);
}

async function askRate(from: string, to: string): Promise<number | null> {
	// Il giorno del server e non di chi scrive: il servizio dà comunque l'ultimo cambio uscito, e
	// una data sola non dice da che parte del mondo si chiede.
	const day = new Date().toISOString().slice(0, 10);
	// La variabile c'è solo nei test, che il servizio vero non lo chiamano mai (`scripts/e2e.mjs`).
	const url = todayRateUrl(process.env.FRANKFURTER_URL ?? RATE_SERVICE, from, to, day);
	try {
		const response = await fetch(url, { next: { revalidate: FRESH_SECONDS }, signal: AbortSignal.timeout(PATIENCE_MS) });
		const rate = response.ok ? readTodayRate(await response.json(), from, to, day) : null;
		if (rate === null) noteFailure(`stato ${response.status}`, { code: response.status, message: `${from}/${to}` });
		return rate;
	} catch (error) {
		noteFailure(error instanceof Error ? error.name : "sconosciuta", error);
		return null;
	}
}

export async function GET(request: Request) {
	let user;
	try {
		({ user } = await requireUser());
	} catch {
		// Auth non raggiungibile: lo registra già `getSessionUser()`.
		return new Response(null, { status: 503 });
	}
	if (!user) return new Response(null, { status: 401 });

	// ⚠️ Finiscono nell'indirizzo del servizio: solo valori dei nostri elenchi, mai un testo qualunque.
	const params = new URL(request.url).searchParams;
	const from = params.get("da");
	const to = params.get("a");
	if (!isTripCurrency(from) || !isCurrency(to) || from === to) return new Response(null, { status: 400 });

	return Response.json({ rate: await askRate(from, to) }, { headers: { "Cache-Control": "private, no-store" } });
}
