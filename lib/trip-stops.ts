import { addDaysISO, daysBetweenISO } from "@/lib/dates";

/**
 * Le tappe di un viaggio (#319): dove si è oggi, dove si va dopo, quante notti. Funzioni
 * pure, senza testo: le parole le mettono le schermate.
 *
 * ⚠️ Le tappe arrivano già in ordine di data (`loadTrip`), e il numero di una tappa è la sua
 * posizione. Non c'è una colonna che lo dica: sarebbe una seconda verità accanto alle date.
 */

/** Con cosa si arriva in una tappa (#326): i valori di `trip_stops_arrival_mode_check`, nell'ordine in cui si scelgono. */
export const STOP_MODES = ["treno", "aereo", "autobus", "auto", "traghetto", "piedi"] as const;
export type StopMode = (typeof STOP_MODES)[number];

export interface TripStop {
	id: string;
	place: string;
	/** `YYYY-MM-DD`, comprese tutte e due: il giorno in cui si parte è quello in cui si arriva altrove. */
	start_date: string;
	end_date: string;
	lodging: string | null;
	/** Con cosa ci si arriva; `null` = non detto, e non si indovina. */
	arrival_mode: StopMode | null;
	/** Il resto, a parole: «la mattina, dal binario 14». */
	arrival: string | null;
	notes: string | null;
	/** Il punto sulla mappa (#320), scelto da chi scrive: insieme o nessuno. `null` = resta solo nell'elenco. */
	latitude: number | null;
	longitude: number | null;
	/** La sigla del paese del punto, «JP»: il nome lo dice la lingua di chi legge. */
	country: string | null;
	/** Il fuso del punto (#394): lo ricava il server, e chi scrive una tappa non lo manda. */
	time_zone?: string | null;
}

/** Quanto ci sta, contato come Postgres (`notesLength`): le colonne di `trip_stops`. */
export const STOP_PLACE_MAX = 80;
export const STOP_TEXT_MAX = 120;
export const STOP_NOTES_MAX = 1000;

type Dated = Pick<TripStop, "start_date" | "end_date">;

/** Le notti passate lì: zero per una gita in giornata. */
export function nightsOf(stop: Dated): number {
	return daysBetweenISO(stop.start_date, stop.end_date);
}

/**
 * La posizione della tappa in cui si è oggi, o −1. Una gita in giornata vince sulla città in
 * cui si torna a dormire, anche il giorno in cui ci si arriva. Per il resto è l'ultima
 * cominciata fra quelle non finite: il giorno in cui si parte vale già la tappa d'arrivo.
 */
export function currentStop(stops: readonly Dated[], today: string | null): number {
	if (today === null) return -1;
	const outing = stops.findLastIndex((s) => s.start_date === today && s.end_date === today);
	return outing >= 0 ? outing : stops.findLastIndex((s) => s.start_date <= today && today <= s.end_date);
}

/** Quale notte è questa, da 1; `null` l'ultimo giorno, quando non si dorme più lì. */
export function nightNumber(stop: Dated, today: string): number | null {
	return today >= stop.start_date && today < stop.end_date ? daysBetweenISO(stop.start_date, today) + 1 : null;
}

/**
 * L'alloggio è ancora da trovare: c'è almeno una notte e non è già passata. Una gita in
 * giornata non ne vuole uno, e di una tappa finita non c'è più niente da decidere.
 */
export function lodgingMissing(stop: Dated & Pick<TripStop, "lodging">, today: string): boolean {
	return stop.lodging === null && nightsOf(stop) > 0 && stop.end_date > today;
}

/**
 * Il giorno da scrivere sulla spesa dell'alloggio: quello dell'arrivo, o oggi se la tappa deve
 * ancora cominciare. I soldi escono quando si prenota, e una spesa nel futuro starebbe nel mese
 * sbagliato fino ad allora.
 */
export function lodgingDate(stop: Dated, today: string): string {
	return stop.start_date < today ? stop.start_date : today;
}

/**
 * Le due tappe da mostrare nella pagina del viaggio: quella di oggi e la prossima. In gita la
 * prossima è la città in cui si dorme stasera, che è ciò che si cerca. Prima di partire (o fra
 * una tappa e l'altra) le prossime due; a viaggio finito le ultime due.
 * Restituisce le posizioni nell'elenco intero.
 */
export function stopsInBrief(stops: readonly Dated[], today: string | null): number[] {
	const all = stops.map((_, i) => i);
	const now = currentStop(stops, today);
	const next = today === null ? all : all.filter((i) => stops[i].start_date > today);
	const tonight = today === null ? -1 : stops.findLastIndex((s) => s.start_date <= today && today < s.end_date);
	const brief = [...new Set([now, tonight, ...next])].filter((i) => i >= 0);
	return brief.length > 0 ? brief.slice(0, 2) : all.slice(-2);
}

/**
 * Di quanti giorni una tappa esce dalle date del viaggio. Si segnala e non si vieta: un volo
 * parte il giorno prima, e chi accorcia il viaggio non deve perdere le tappe.
 */
export function outsideTrip(stop: Dated, trip: { start_date: string; end_date: string | null }): { before: number; after: number } {
	return {
		before: Math.max(0, daysBetweenISO(stop.start_date, trip.start_date)),
		after: trip.end_date === null ? 0 : Math.max(0, daysBetweenISO(trip.end_date, stop.end_date)),
	};
}

export interface ProposedStop {
	from: string;
	to: string;
	/** La posizione della tappa che finisce dove questa comincia; `null` se si comincia col viaggio. */
	after: number | null;
	/** Arriva alla fine del viaggio. */
	toEnd: boolean;
}

/**
 * Le date da proporre per una tappa nuova: il primo pezzo di viaggio che non ne ha una.
 * `null` quando il viaggio è già coperto: una data inventata finirebbe sopra un'altra tappa.
 */
export function proposeStop(stops: readonly Dated[], trip: { start_date: string; end_date: string | null }): ProposedStop | null {
	let from = trip.start_date;
	let after: number | null = null;
	for (const [i, stop] of stops.entries()) {
		// Dopo il ritorno non c'è più viaggio da coprire: una tappa di là (il viaggio si è accorciato) non fa un buco.
		if (trip.end_date !== null && stop.start_date > trip.end_date) break;
		if (stop.start_date > from) return { from, to: stop.start_date, after, toEnd: false };
		if (stop.end_date >= from) {
			from = stop.end_date;
			after = i;
		}
	}
	if (trip.end_date === null) return { from, to: addDaysISO(from, 1), after, toEnd: false };
	// Un viaggio di un giorno solo senza tappe non ha notti, e si propone lo stesso.
	return from < trip.end_date || after === null ? { from, to: trip.end_date, after, toEnd: true } : null;
}

/** Cosa può stare in `latitude`, `longitude` e `country`: gli stessi vincoli della `20261130`. */
export function isStorablePoint({ latitude, longitude, country }: Pick<TripStop, "latitude" | "longitude" | "country">): boolean {
	if (latitude === null || longitude === null) return latitude === null && longitude === null && country === null;
	const within = (value: number, max: number) => Number.isFinite(value) && Math.abs(value) <= max;
	return within(latitude, 90) && within(longitude, 180) && (country === null || /^[A-Z]{2}$/.test(country));
}

const MAPS = "https://www.google.com/maps";

/**
 * Il posto in Google Maps, con il link documentato che non chiede chiavi né un account
 * (developers.google.com/maps/documentation/urls). Esce solo il nome del posto, con il paese se si
 * sa, e solo quando si tocca il comando.
 */
export function mapsHref(place: string): string {
	return `${MAPS}/search/?${new URLSearchParams({ api: "1", query: place })}`;
}

/** Come ci si sposta, per chi calcola la strada: i valori di `travelmode` di Google Maps. */
export const TRAVELS = ["transit", "driving", "walking"] as const;
export type Travel = (typeof TRAVELS)[number];

/** Il modo da cui partire, detto dal mezzo della tappa. Un aereo e un traghetto li trova chi cerca i mezzi. */
export function travelBy(mode: StopMode | null): Travel {
	if (mode === "auto") return "driving";
	return mode === "piedi" ? "walking" : "transit";
}

type Located = Pick<TripStop, "place" | "latitude" | "longitude">;

/**
 * Da dove si parte per arrivare in una tappa: quella prima. Se lei ha un punto si torna indietro
 * fino a una che ce l'ha: «In volo» non è un posto da cui farsi portare. `null` per la prima, e
 * quando si resta nello stesso posto.
 */
export function directionsFrom<T extends Located>(stops: readonly T[], index: number): T | null {
	const to = stops[index];
	const before = stops.slice(0, Math.max(0, index));
	const from = (to?.latitude != null ? before.findLast((stop) => stop.latitude !== null) : undefined) ?? before.at(-1);
	if (!to || !from) return null;
	const same = from.latitude === null || to.latitude === null ? from.place === to.place : from.latitude === to.latitude && from.longitude === to.longitude;
	return same ? null : from;
}

/** Il percorso in Google Maps. Con il punto escono le coordinate, che non si confondono; senza, il nome. */
export function directionsHref(from: Located, to: Located, travel: Travel): string {
	const where = ({ place, latitude, longitude }: Located) => (latitude === null || longitude === null ? place : `${latitude},${longitude}`);
	return `${MAPS}/dir/?${new URLSearchParams({ api: "1", origin: where(from), destination: where(to), travelmode: travel })}`;
}
