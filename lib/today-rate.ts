/**
 * Il cambio di oggi (#308): quanto vale un'unità di una valuta in un'altra, dai cambi di
 * riferimento che le banche centrali pubblicano ogni giorno. Lo dà Frankfurter, gratuito e senza
 * chiave. Qui l'indirizzo e la lettura della risposta; la chiamata la fa `app/api/cambio/route.ts`.
 */
export const RATE_SERVICE = "https://api.frankfurter.dev";

/** Nei giorni di festa le banche centrali non pubblicano: un cambio di una settimana fa è l'ultimo, uno di un mese fa è fermo. */
const MAX_AGE_DAYS = 7;
const DAY_MS = 86_400_000;

/**
 * ⚠️ `from` e `to` finiscono nel percorso: chi chiama li ha già presi dagli elenchi delle valute.
 *
 * Il giorno serve alla cache di Next, che di una risposta scaduta dà prima quella vecchia e la
 * rinfresca dopo: senza, la prima spesa di un viaggio avrebbe il cambio dell'ultima volta che
 * qualcuno ha chiesto quella valuta, anche mesi prima.
 */
export function todayRateUrl(service: string, from: string, to: string, day: string): string {
	return `${service}/v2/rate/${from}/${to}?date=${day}`;
}

/**
 * Il cambio letto dalla risposta, o `null` se non è quello chiesto: un'altra forma, un'altra
 * coppia, zero, o un cambio vecchio, che «di oggi» non sarebbe.
 */
export function readTodayRate(body: unknown, from: string, to: string, day: string): number | null {
	if (typeof body !== "object" || body === null) return null;
	const { base, quote, rate, date } = body as Record<string, unknown>;
	if (base !== from || quote !== to || typeof rate !== "number" || !Number.isFinite(rate) || rate <= 0) return null;
	const age = typeof date === "string" ? (Date.parse(day) - Date.parse(date)) / DAY_MS : Number.NaN;
	return age <= MAX_AGE_DAYS ? rate : null;
}
