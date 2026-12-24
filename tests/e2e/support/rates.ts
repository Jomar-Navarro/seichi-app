import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type IncomingHttpHeaders } from "node:http";
import { E2E_RATES_LOG, E2E_RATES_PORT } from "./env";

/**
 * Il finto servizio dei cambi (#308): il server dei test lo chiama al posto di Frankfurter
 * (`FRANKFURTER_URL`, `e2e.mjs serve`), così nessuna prova dipende dal cambio del giorno né usa il
 * server gratuito di altri. Acceso per tutta la suite, perché una spesa si apre anche altrove.
 *
 * ⚠️ La cache di Next tiene una risposta buona per tutto il giro: due scenari sulla stessa valuta si
 * ruberebbero la richiesta, quindi chi conta le richieste ne ha una sua. Una valuta che qui non c'è
 * trova il servizio fermo: gli scenari degli yen e degli yuan vanno come senza cambio di oggi.
 */
const ANSWERS: Record<string, number | "tace" | "altra forma"> = {
	THB: 0.0257,
	VND: "tace",
	KHR: "altra forma",
};

/** Una richiesta arrivata al servizio: tutto ciò che di noi vede. */
export interface RateRequest {
	method: string;
	url: string;
	headers: IncomingHttpHeaders;
}

/** Le richieste arrivate finora per una valuta, o tutte. */
export function ratesAsked(currency = ""): RateRequest[] {
	return readFileSync(E2E_RATES_LOG, "utf8")
		.split("\n")
		.filter(Boolean)
		.map((line) => JSON.parse(line) as RateRequest)
		.filter((r) => r.url.includes(currency));
}

export async function startFakeRates(): Promise<() => Promise<void>> {
	writeFileSync(E2E_RATES_LOG, "");
	const server = createServer((req, res) => {
		const asked: RateRequest = { method: req.method ?? "", url: req.url ?? "", headers: req.headers };
		appendFileSync(E2E_RATES_LOG, JSON.stringify(asked) + "\n");
		const url = new URL(asked.url, "http://localhost");
		const [, , , base, quote] = url.pathname.split("/");
		const answer = ANSWERS[base];
		if (answer === "tace") return;
		if (answer === undefined) return void res.writeHead(503, { "content-type": "text/plain" }).end("servizio fermo");
		const body =
			answer === "altra forma"
				? { amount: 1, base, rates: { [quote]: 0.0257 } }
				: { date: url.searchParams.get("date"), base, quote, rate: answer };
		res.writeHead(200, { "content-type": "application/json" }).end(JSON.stringify(body));
	});
	await new Promise<void>((resolve, reject) => {
		server.once("error", reject);
		server.listen(E2E_RATES_PORT, "localhost", resolve);
	});
	return async () => {
		// Chi non ha avuto risposta tiene la connessione aperta, e `close()` lo aspetterebbe.
		server.closeAllConnections();
		await new Promise<void>((resolve) => server.close(() => resolve()));
	};
}
