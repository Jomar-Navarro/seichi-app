import type { Locale } from "@/lib/i18n/config";

/**
 * La ricerca di un posto mentre si scrive una tappa (#320), con Open-Meteo: i nomi sono quelli di
 * GeoNames, nella lingua di chi scrive. Parte dal browser, senza chiavi né account.
 *
 * ⚠️ Esce solo il testo scritto nel campo «Dove», e solo mentre lo si scrive: mai il nome del
 * viaggio, le date, le persone o un importo.
 *
 * Non è Photon, che era nel progetto: non parla italiano («Parigi», «Seul») e dopo una quindicina
 * di richieste ha smesso di rispondere. Il confronto è in `docs/storia/fase-viaggi-mappa.md`.
 */

const SEARCH = "https://geocoding-api.open-meteo.com/v1/search";
/** Ne chiede qualcuno in più: aeroporti, templi e doppioni si scartano. */
const ASKED = 12;
export const PLACES_MAX = 4;
export const PLACE_QUERY_MIN = 2;
/** Una mano svelta scrive una lettera ogni 150 ms: si aspetta che si fermi. */
export const PLACE_WAIT_MS = 300;
/** Quanto si aspetta la risposta prima di dire che la ricerca non risponde. */
const PATIENCE_MS = 8_000;

export interface Place {
	name: string;
	/** La regione, se dice qualcosa in più del nome. */
	region: string | null;
	country: string | null;
	latitude: number;
	longitude: number;
}

/**
 * Città, isole, paesi, regioni, parchi, monti, laghi: ciò in cui si fa tappa. I codici sono quelli
 * di GeoNames (`featureCodes_en.txt`), per intero: con il solo inizio `MT` prendeva anche `MTRO`, una
 * fermata, e `PPL` anche `PPLW`, una città distrutta. Fuori restano gli omonimi della città: edifici,
 * fermate, aeroporti.
 */
const STOPPABLE = /^(PPL([AFGLRSX]|A[2-5]|CD?)?|PCL([DFIS]|IX)?|ADM[1-5D]|ISL(S|ET|F|T)?|PRK|RGNL?|RES[NW]|MTS?|PKS?|VLC|LKS?|BCHS?|VALS?|PEN|CAPE|OAS)$/;

const text = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);
const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : null);
/** Cinque decimali, quelli della colonna: circa un metro. */
const round = (value: number) => Math.round(value * 1e5) / 1e5;

/** La risposta non è nostra: si legge campo per campo, e ciò che non torna si salta. */
export function readPlaces(body: unknown): Place[] {
	const results = typeof body === "object" && body !== null && "results" in body && Array.isArray(body.results) ? body.results : [];
	const places: Place[] = [];
	const seen = new Set<string>();
	for (const raw of results as Record<string, unknown>[]) {
		const name = text(raw?.name);
		const latitude = number(raw?.latitude);
		const longitude = number(raw?.longitude);
		if (!name || latitude === null || longitude === null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) continue;
		if (!STOPPABLE.test(text(raw.feature_code) ?? "")) continue;
		const code = text(raw.country_code);
		const country = code && /^[A-Z]{2}$/.test(code) ? code : null;
		const area = text(raw.admin1);
		// «Seul, Seul» e «Kyoto, prefettura di Kyoto» non dicono niente in più.
		const region = area && !area.toLowerCase().includes(name.toLowerCase()) ? area : null;
		// Lo stesso posto come isola e come paese: due righe uguali da cui scegliere.
		const key = [name, area, country].join("|").toLowerCase();
		if (seen.has(key)) continue;
		seen.add(key);
		places.push({ name, region, country, latitude: round(latitude), longitude: round(longitude) });
	}
	return places.slice(0, PLACES_MAX);
}

const plain = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Se un posto trovato prima va ancora bene per le parole di adesso: «Kyoto» per «Kyot», non per «Os». */
export const stillFits = (place: Place, query: string) => plain(place.name).startsWith(plain(query.trim()));

async function askPlaces(query: string, locale: Locale, signal: AbortSignal): Promise<Place[]> {
	const params = new URLSearchParams({ name: query.trim(), count: String(ASKED), language: locale, format: "json" });
	const response = await fetch(`${SEARCH}?${params}`, { signal, credentials: "omit", referrerPolicy: "no-referrer" });
	if (!response.ok) throw new Error(`ricerca dei posti: ${response.status}`);
	return readPlaces(await response.json());
}

/** Lancia se il servizio non risponde: «nessun posto» e «non risponde» sono due messaggi diversi. */
export function searchPlaces(query: string, locale: Locale, signal: AbortSignal): Promise<Place[]> {
	// Con una rete che non cade ma non arriva, il browser aspetterebbe minuti.
	const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("ricerca dei posti: nessuna risposta in tempo")), PATIENCE_MS));
	return Promise.race([askPlaces(query, locale, signal), late]);
}

/** Il nome di un paese dalla sua sigla, nella lingua di chi legge. */
export function countryName(code: string | null, locale: Locale): string | null {
	if (!code) return null;
	try {
		// Solo per loro il nome corto è quello che si usa: «Hong Kong», non «RAS di Hong Kong».
		const style = code === "HK" || code === "MO" ? "short" : "long";
		const name = new Intl.DisplayNames([locale], { type: "region", fallback: "none", style }).of(code);
		return name ?? null;
	} catch {
		return null;
	}
}
