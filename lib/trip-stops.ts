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

/**
 * Il posto in Google Maps, con il link documentato che non chiede chiavi né un account
 * (developers.google.com/maps/documentation/urls). Esce solo il nome del posto, e solo quando
 * si tocca il comando.
 */
export function mapsHref(place: string): string {
	return `https://www.google.com/maps/search/?${new URLSearchParams({ api: "1", query: place })}`;
}
