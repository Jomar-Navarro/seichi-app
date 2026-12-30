/**
 * Ciò che lo script `scripts/e2e.mjs` e la suite `tests/e2e/` devono dire
 * nello STESSO modo (#156): la porta, il marcatore della build, le chiavi del
 * Supabase locale e il controllo che sia davvero locale. Un modulo senza
 * effetti all'import, così entrambi lo importano invece di ricopiarlo.
 */
import { execSync } from "node:child_process";

/** La porta dei test: né 3000 (il dev server) né 3100 (le build di collauda-app). */
export const E2E_PORT = 3200;
export const E2E_BASE_URL = `http://localhost:${E2E_PORT}`;
/** Lo scrive `e2e.mjs build`; `next build` svuota `.next`, quindi un'altra build lo cancella. */
export const E2E_MARKER = ".next/e2e-supabase.json";

/**
 * Il controllo esterno del job (#160) nei test: il segreto del cron e il finto
 * servizio di sorveglianza, che lo scenario `salute-job.spec.ts` ascolta su
 * questa porta. Valori dei soli test, mai della produzione.
 */
export const E2E_CRON_SECRET = "e2e-cron-secret";
/** Gli avvisi sul telefono (#167): chiavi dei soli test. Nessuno scenario chiama un servizio vero. */
export const E2E_PUSH_SECRET = "e2e-push-secret";
export const E2E_VAPID_PUBLIC_KEY = "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8";
export const E2E_VAPID_PRIVATE_KEY = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";
export const E2E_PING_PORT = 3299;
export const E2E_PING_URL = `http://localhost:${E2E_PING_PORT}/ping/e2e`;

/**
 * La raccolta degli errori (#160) nei test: un finto Sentry, acceso dal
 * `globalSetup` per tutta la suite, che scrive ogni envelope ricevuto in
 * `E2E_SENTRY_LOG`, una riga JSON ciascuno. Lo scenario `errori.spec.ts` lo
 * legge cercando il proprio marcatore.
 */
export const E2E_SENTRY_PORT = 3298;
export const E2E_SENTRY_DSN = `http://e2e@localhost:${E2E_SENTRY_PORT}/1`;
export const E2E_SENTRY_LOG = ".next/e2e-sentry.jsonl";

/**
 * Il cambio di oggi (#308) nei test: un finto Frankfurter, acceso dal `globalSetup` come il finto
 * Sentry (`tests/e2e/support/rates.ts`), che scrive in `E2E_RATES_LOG` ogni richiesta ricevuta.
 */
export const E2E_RATES_PORT = 3297;
export const E2E_RATES_URL = `http://localhost:${E2E_RATES_PORT}`;
export const E2E_RATES_LOG = ".next/e2e-rates.jsonl";

/**
 * Le chiavi del database locale, lette dalla CLI e mai scritte nel repo.
 * Solleva con una frase che dice cosa fare se lo stack è spento.
 */
export function readLocalStatus(cwd = process.cwd()) {
	let out;
	try {
		out = execSync("npx supabase status -o json", { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
	} catch (e) {
		const detail = String(e.stderr || e.message || "").trim().split("\n").pop();
		throw new Error(`Il Supabase locale non risponde: avvialo con \`npm run e2e:db\` (serve Docker). ${detail}`);
	}
	// La CLI può stampare avvisi prima del JSON: si prende l'oggetto.
	const s = JSON.parse(out.slice(out.indexOf("{"), out.lastIndexOf("}") + 1));
	if (!s.API_URL || !s.PUBLISHABLE_KEY || !s.SECRET_KEY) {
		throw new Error("`supabase status` non ha restituito API_URL, PUBLISHABLE_KEY e SECRET_KEY");
	}
	assertLocal(s.API_URL);
	return { url: s.API_URL, publishableKey: s.PUBLISHABLE_KEY, secretKey: s.SECRET_KEY };
}

/**
 * ⚠️⚠️ La difesa della produzione, ripetuta ovunque si parli col database: un
 * URL che non è questa macchina non si usa, qualunque variabile l'abbia
 * portato. La chiave segreta del Supabase locale è quella pubblica della CLI;
 * l'URL di produzione arrivato per sbaglio creerebbe account veri.
 */
export function assertLocal(url) {
	let host = "";
	try {
		host = new URL(url).hostname;
	} catch {
		// resta vuoto: non è un URL, quindi non è locale
	}
	if (host !== "127.0.0.1" && host !== "localhost") {
		throw new Error(`I test end-to-end girano solo su un Supabase locale: ${url || "(vuoto)"} non lo è.`);
	}
}
