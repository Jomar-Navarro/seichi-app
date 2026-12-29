import type { Locale } from "@/lib/i18n/config";

/**
 * La ricerca di un posto da vedere (#378), con Nominatim: i dati sono di OpenStreetMap, senza chiavi né
 * account. Parte dal browser, e trova musei, quartieri e templi vicino a una tappa.
 *
 * ⚠️ Escono solo il nome cercato, la zona intorno alla città e la lingua: mai il viaggio, i giorni, le
 * persone, un importo.
 *
 * ⚠️ Le condizioni d'uso (operations.osmfoundation.org/policies/nominatim) valgono per tutta l'app
 * insieme: al massimo una richiesta al secondo, mai mentre si scrive, le risposte si tengono, si dice
 * di chi sono i dati, e chi chiede si presenta. Per questo qui il referrer c'è, e porta la sola origine:
 * gli altri servizi della mappa non lo ricevono. Dal browser e non dal server, perché l'indirizzo di
 * Vercel è di tutti, e chi ne abusa farebbe rifiutare anche Seichi.
 */

const SEARCH = "https://nominatim.openstreetmap.org/search";
/** Ne chiede tanti: la stessa stazione torna cinque volte, e una via un tratto alla volta. */
const ASKED = 20;
export const SIGHTS_FOUND_MAX = 5;
/** Un po' più di un secondo fra una richiesta e l'altra. */
const EVERY_MS = 1_100;
/** Quanto si aspetta la risposta prima di dire che la ricerca non risponde. */
const PATIENCE_MS = 8_000;
/** Quanto lontano dalla città si cerca, in gradi di latitudine: da Kyoto si arriva a Nara e a Osaka. */
const REACH = 0.5;
/** Se ce n'è uno in città, quelli fuori sono omonimi. */
const CITY_M = 25_000;
/** Lo stesso nome e la stessa specie, a questa distanza, sono la stessa cosa. */
const TWIN_M = 2_000;

/** Che cos'è un posto trovato, quando si sa dirlo: la parola la mette il dizionario. */
export type SightKind =
	| "artwork"
	| "attraction"
	| "beach"
	| "bridge"
	| "cafe"
	| "castle"
	| "church"
	| "crossing"
	| "district"
	| "fountain"
	| "island"
	| "mall"
	| "market"
	| "monument"
	| "mosque"
	| "mountain"
	| "museum"
	| "park"
	| "restaurant"
	| "shop"
	| "shops"
	| "shrine"
	| "square"
	| "stadium"
	| "station"
	| "stop"
	| "street"
	| "synagogue"
	| "temple"
	| "theatre"
	| "themePark"
	| "tower"
	| "town"
	| "viewpoint"
	| "worship"
	| "zoo";

export interface FoundSight {
	name: string;
	kind: SightKind | null;
	/** La città o la zona, se dice qualcosa in più del nome. */
	area: string | null;
	latitude: number;
	longitude: number;
}

interface Spot {
	latitude: number;
	longitude: number;
}

const KINDS: Record<string, SightKind> = {
	"tourism/museum": "museum",
	"tourism/gallery": "museum",
	"tourism/attraction": "attraction",
	"tourism/viewpoint": "viewpoint",
	"tourism/theme_park": "themePark",
	"tourism/artwork": "artwork",
	"tourism/zoo": "zoo",
	"leisure/park": "park",
	"leisure/garden": "park",
	"leisure/nature_reserve": "park",
	"leisure/stadium": "stadium",
	"natural/peak": "mountain",
	"natural/volcano": "mountain",
	"natural/beach": "beach",
	"boundary/national_park": "park",
	"boundary/protected_area": "park",
	"place/square": "square",
	"place/islet": "island",
	"place/island": "island",
	"man_made/tower": "tower",
	"man_made/bridge": "bridge",
	"historic/castle": "castle",
	"historic/monument": "monument",
	"historic/memorial": "monument",
	"amenity/marketplace": "market",
	"amenity/fountain": "fountain",
	"amenity/theatre": "theatre",
	"amenity/restaurant": "restaurant",
	"amenity/food_court": "restaurant",
	"amenity/cafe": "cafe",
	"shop/mall": "mall",
	"shop/department_store": "mall",
	"landuse/retail": "shops",
	"junction/yes": "crossing",
	"building/train_station": "station",
	"railway/station": "station",
	"railway/halt": "station",
	"public_transport/station": "station",
};
const FAITHS: Record<string, SightKind> = { shinto: "shrine", buddhist: "temple", hindu: "temple", christian: "church", muslim: "mosque", jewish: "synagogue" };
/** Le strade in cui si va a passeggio: per OpenStreetMap una via famosa può essere di ogni grandezza. */
const STREET = /^highway\/(pedestrian|living_street|residential|unclassified|tertiary|secondary|primary|trunk)$/;
/** Quelle in cui si va solo a piedi: ci si va apposta, ma una parola sola per una scalinata e un sentiero non c'è. */
const WALK = /^highway\/(footway|path|steps|track|cycleway|bridleway|corridor)$/;
/**
 * Ciò che ha il nome di un posto e non è il posto: la sua fermata, il suo parcheggio, il condominio
 * accanto. Si mostra solo se non c'è altro: «nessun posto trovato» sarebbe falso.
 */
const MINOR =
	/^(railway\/(?!station|halt)|public_transport\/(?!station)|highway\/|information\/|amenity\/(bicycle_|parking|police|clock|toilets|atm|bank|brothel|vending|taxi|fuel|post_)|building\/(apartments|residential)|shop\/ticket|historic\/wayside_)/;

const text = (value: unknown) => (typeof value === "string" && value.trim() !== "" ? value.trim() : null);
/** Le coordinate arrivano come testo. */
const degrees = (value: unknown, max: number) => {
	const number = typeof value === "string" && value.trim() !== "" ? Number(value) : value;
	// Cinque decimali, quelli della colonna: circa un metro.
	return typeof number === "number" && Math.abs(number) <= max ? Math.round(number * 1e5) / 1e5 : null;
};
const record = (value: unknown) => (typeof value === "object" && value !== null ? (value as Record<string, unknown>) : {});
const plain = (value: string) =>
	value
		.normalize("NFD")
		.replace(/[^\p{L}\p{N}]/gu, "")
		.toLowerCase();
/** Scritto con lettere latine: dove un nome tradotto non c'è, OpenStreetMap dà quello del posto. */
const readable = (value: string) => !/[^\P{L}\p{Script=Latin}]/u.test(value);

/** In metri, su un pezzo di Terra piccolo come una città. */
function apart(a: Spot, b: Spot): number {
	const across = ((a.longitude - b.longitude + 540) % 360) - 180;
	return Math.hypot(a.latitude - b.latitude, across * Math.cos((a.latitude * Math.PI) / 180)) * 111_195;
}

function kindOf(type: string, addresstype: string | null, religion: string | null): SightKind | null {
	if (type === "amenity/place_of_worship" || type === "landuse/religious" || type === "building/temple") return FAITHS[religion ?? ""] ?? "worship";
	if (KINDS[type]) return KINDS[type];
	if (STREET.test(type)) return "street";
	if (/^(railway|public_transport)\/|^highway\/(bus_stop|platform)$/.test(type)) return "stop";
	if (type.startsWith("shop/")) return "shop";
	if (/^(boundary\/administrative|place\/)/.test(type) && /^(city|town|village|municipality|hamlet)$/.test(addresstype ?? "")) return "town";
	// Harajuku e Dōtonbori sono `place/locality`, Gion `boundary/historic`: si toglie solo ciò che una zona non è.
	return /^(boundary\/(administrative|historic|place)|place\/(?!farm|house|isolated_dwelling|plot|sea|ocean))/.test(type) ? "district" : null;
}
const isZone = (kind: SightKind | null) => kind === "town" || kind === "district";

/** La risposta non è nostra: si legge campo per campo, e ciò che non torna si salta. `near` è la città. */
export function readSights(body: unknown, near: Spot): FoundSight[] {
	const found: (FoundSight & { minor: boolean })[] = [];
	for (const raw of Array.isArray(body) ? body.map(record) : []) {
		const name = text(raw.name);
		const latitude = degrees(raw.lat, 90);
		const longitude = degrees(raw.lon, 180);
		if (!name || latitude === null || longitude === null) continue;
		const type = `${text(raw.category)}/${text(raw.type)}`;
		const kind = kindOf(type, text(raw.addresstype), text(record(raw.extratags).religion));
		const address = record(raw.address);
		const area =
			[address.city, address.town, address.village, address.municipality, address.suburb, address.county, address.province, address.state]
				.map(text)
				.find((value) => value && plain(value) !== plain(name) && readable(value) === readable(name)) ?? null;
		const minor = MINOR.test(type) && !STREET.test(type) && !WALK.test(type);
		const spot = { name, kind, area, latitude, longitude, minor };
		// Un semaforo e la sua via non sono gemelli: resterebbe quello che arriva prima.
		const alike = (other: (typeof found)[number]) => other.minor === minor && (other.kind === kind || (isZone(other.kind) && isZone(kind)));
		const twin = found.find((other) => plain(other.name) === plain(name) && alike(other) && apart(other, spot) < TWIN_M);
		if (!twin) found.push(spot);
		// Shibuya è un comune di Tokyo e un quartiere dentro di lui: chi viaggia cerca il quartiere.
		else if (kind === "district") twin.kind = kind;
	}
	/** Quelli che vanno bene, o tutti se non ce n'è. */
	const best = (rows: typeof found, good: (row: (typeof found)[number]) => boolean) => (rows.some(good) ? rows.filter(good) : rows);
	let rows = best(found, (row) => !row.minor);
	rows = best(rows, (row) => readable(row.name));
	rows = best(rows, (row) => apart(row, near) < CITY_M);
	// Chi cerca Asakusa va a vedere il quartiere, non la sua stazione.
	return [...rows.filter((row) => row.kind !== "station"), ...rows.filter((row) => row.kind === "station")]
		.slice(0, SIGHTS_FOUND_MAX)
		.map(({ name, kind, area, latitude, longitude }) => ({ name, kind, area, latitude, longitude }));
}

/** I bordi della zona in cui si cerca: ovest, nord, est, sud. Tre decimali bastano, e fanno ritrovare la risposta tenuta. */
function zoneAround({ latitude, longitude }: Spot): string {
	const wide = Math.min(REACH / Math.max(0.1, Math.cos((latitude * Math.PI) / 180)), 5);
	const within = (value: number, max: number) => Math.max(-max, Math.min(max, value)).toFixed(3);
	return [within(longitude - wide, 180), within(latitude + REACH, 90), within(longitude + wide, 180), within(latitude - REACH, 90)].join(",");
}

/**
 * Le risposte tenute, finché la pagina è aperta. Memoria di modulo (`react.md`): si scrive solo dal
 * browser, e dentro ci sono i dati di tutti, non di chi cerca.
 */
const kept = new Map<string, FoundSight[]>();
/** Quando si può mandare la prossima richiesta. */
let free = 0;

async function ask(url: string, near: Spot, signal: AbortSignal): Promise<FoundSight[]> {
	const response = await fetch(url, { signal, credentials: "omit", referrerPolicy: "strict-origin" });
	if (!response.ok) throw new Error(`ricerca di un posto da vedere: ${response.status}`);
	const body: unknown = await response.json();
	// Un errore detto con un 200 non è «nessun posto», e tenuto lo sembrerebbe per sempre.
	if (!Array.isArray(body)) throw new Error("ricerca di un posto da vedere: la risposta non è un elenco");
	return readSights(body, near);
}

/** Lancia se il servizio non risponde: «nessun posto» e «non risponde» sono due messaggi diversi. */
export async function searchSights(query: string, near: Spot, locale: Locale, signal: AbortSignal): Promise<FoundSight[]> {
	const params = new URLSearchParams({
		q: query.trim(),
		format: "jsonv2",
		// Con il solo italiano, dove manca la traduzione arrivano gli ideogrammi.
		"accept-language": locale === "en" ? "en" : `${locale},en`,
		addressdetails: "1",
		extratags: "1",
		limit: String(ASKED),
		viewbox: zoneAround(near),
		bounded: "1",
	});
	const url = `${SEARCH}?${params}`;
	const known = kept.get(url);
	if (known) return known;

	const turn = Math.max(Date.now(), free);
	free = turn + EVERY_MS;
	await new Promise((resolve) => setTimeout(resolve, turn - Date.now()));
	signal.throwIfAborted();
	// Con una rete che non cade ma non arriva, il browser aspetterebbe minuti.
	const late = new Promise<never>((_, reject) => setTimeout(() => reject(new Error("ricerca di un posto da vedere: nessuna risposta in tempo")), PATIENCE_MS));
	const rows = await Promise.race([ask(url, near, signal), late]);
	kept.set(url, rows);
	return rows;
}
