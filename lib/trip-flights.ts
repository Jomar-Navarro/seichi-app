import { addDaysISO, daysBetweenISO, isISODate } from "@/lib/dates";
import { currentStop, isStorablePoint, stopsInBrief, type TripStop } from "@/lib/trip-stops";

/**
 * I voli di un viaggio (#340): in che ordine stanno, fra quali tappe, dove si fa scalo.
 * Funzioni pure, senza testo: le parole le mettono le schermate.
 *
 * ⚠️ Le ore sono quelle del posto, come sul biglietto: stringhe senza fuso, «2026-11-02T10:35».
 * Mai `new Date(stringa)` né confronti con l'orologio del server. I conti le trattano come UTC,
 * e valgono solo fra due ore dello stesso posto.
 */

export interface FlightEnd {
	place: string;
	latitude: number | null;
	longitude: number | null;
	country: string | null;
	/** Il fuso del punto (#394), ricavato dal server. */
	time_zone?: string | null;
}

export interface TripFlight {
	id: string;
	from: FlightEnd;
	to: FlightEnd;
	departs_at: string;
	arrives_at: string;
	flight_number: string | null;
	notes: string | null;
}

/** La colonna `trip_flights.flight_number`. */
export const FLIGHT_NUMBER_MAX = 10;

export const dayOf = (at: string): string => at.slice(0, 10);
export const timeOf = (at: string): string => at.slice(11, 16);

function clockMs(at: string): number {
	const [y, m, d, hour, minute] = at.split(/[-T:]/).map(Number);
	return Date.UTC(y, m - 1, d, hour, minute);
}

/** Minuti di orologio da `a` a `b`, negativi se `b` viene prima. */
export function minutesBetween(a: string, b: string): number {
	return (clockMs(b) - clockMs(a)) / 60_000;
}

/** Haneda e Narita, Heathrow e Gatwick: stessa città e stesso orologio. */
const SAME_PLACE_KM = 100;

function distanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
	const rad = Math.PI / 180;
	const h =
		Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
		Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lon2 - lon1) * rad) / 2) ** 2;
	return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Solo gli accenti latini: togliendo ogni segno, in giapponese «ガ» diventerebbe «カ». */
const plainName = (name: string) =>
	name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/\s+/g, " ");

type Place = Pick<FlightEnd, "place" | "latitude" | "longitude">;

/** Lo stesso posto: per i punti se ci sono tutti e due, altrimenti per il nome. */
export function samePlace(a: Place, b: Place): boolean {
	if (a.latitude !== null && a.longitude !== null && b.latitude !== null && b.longitude !== null) {
		return distanceKm(a.latitude, a.longitude, b.latitude, b.longitude) <= SAME_PLACE_KM;
	}
	return plainName(a.place) === plainName(b.place);
}

/** Oltre le 24 ore non è uno scalo: è una sosta, e si scrive come tappa. */
const LAYOVER_LIMIT = 24 * 60;

/** Di quanto l'orologio di `to` è avanti, stimato dalla longitudine: 15° l'ora, 4 minuti al grado. Senza i due punti, 0. */
const zoneMinutes = (from: FlightEnd, to: FlightEnd) => (from.longitude !== null && to.longitude !== null ? (to.longitude - from.longitude) * 4 : 0);

/**
 * Per ora di partenza, a parità com'erano. Poi il cambio di data: un volo che sull'orologio
 * arriva prima di partire si porta dietro chi riparte da lì dopo il suo arrivo, anche se
 * l'ora di quella partenza viene prima della sua. E infine i ritardi: chi atterra da dove altri
 * sono già partiti, e parte prima che quelli arrivino, non può venire dopo di loro. Sta prima, e la
 * coincidenza persa si vede. Se quelli sono già atterrati resta l'orario: è anche il viaggio che
 * torna da un'altra città. Senza i punti conta l'orologio, e un volo verso ovest sembra già atterrato.
 */
export function orderFlights(flights: readonly TripFlight[]): TripFlight[] {
	const ordered = [...flights].sort((a, b) => (a.departs_at < b.departs_at ? -1 : a.departs_at > b.departs_at ? 1 : 0));
	const moved = new Set<TripFlight>();
	for (const crossing of ordered.filter((f) => f.arrives_at < f.departs_at)) {
		let anchor = crossing;
		for (;;) {
			const next = ordered
				.slice(0, ordered.indexOf(anchor))
				.find((f) => !moved.has(f) && f.departs_at >= anchor.arrives_at && samePlace(anchor.to, f.from));
			if (!next) break;
			moved.add(next);
			ordered.splice(ordered.indexOf(next), 1);
			ordered.splice(ordered.indexOf(anchor) + 1, 0, next);
			anchor = next;
		}
	}
	for (const late of [...ordered]) {
		const at = ordered.indexOf(late);
		const next = ordered.findLastIndex((f, i) => i < at && missesConnection(late, f) && minutesBetween(f.departs_at, late.arrives_at) < LAYOVER_LIMIT);
		// Chi riparte da dove è atterrato il volo di prima è già al suo posto: un giro torna da dove era partito.
		if (next < 0 || samePlace(ordered[at - 1].to, late.from)) continue;
		// I voli presi di seguito da lì: a contare è quando atterra l'ultimo.
		let end = next;
		while (end + 1 < at && samePlace(ordered[end].to, ordered[end + 1].from)) end++;
		if (minutesBetween(late.departs_at, ordered[end].arrives_at) > zoneMinutes(late.from, ordered[end].to)) {
			ordered.splice(next, 0, ...ordered.splice(at, 1));
		}
	}
	return ordered;
}

/**
 * Da quando a quando un volo è in corso, sull'orologio. Passando il cambio di data l'arrivo viene
 * prima della partenza, e in mezzo non si sa se si deve ancora partire o si è già arrivati: vale
 * come in corso, che è vero in tutti e due i casi.
 */
const begins = (f: TripFlight) => (f.arrives_at < f.departs_at ? f.arrives_at : f.departs_at);
const ends = (f: TripFlight) => (f.arrives_at < f.departs_at ? f.departs_at : f.arrives_at);
const firstDay = (f: TripFlight) => dayOf(begins(f));
const lastDay = (f: TripFlight) => dayOf(ends(f));

/**
 * I voli fra le tappe: `[0]` prima della prima, `[k]` fra la `k-1` e la `k`, l'ultimo dopo
 * l'ultima. Un volo va dopo l'ultima tappa cominciata prima del suo giorno, o cominciata quel
 * giorno nel posto da cui parte; e dopo la gita di quel giorno, se parte dal pomeriggio. Le tappe
 * arrivano già in ordine (`loadTrip`). E mai prima del volo che lo precede: chi il giorno stesso
 * riparte dal posto dove si è appena arrivati resta dopo di lui.
 */
export function flightsByGap(stops: readonly TripStop[], flights: readonly TripFlight[]): TripFlight[][] {
	const gaps = Array.from({ length: stops.length + 1 }, (): TripFlight[] => []);
	let gap = 0;
	for (const flight of orderFlights(flights)) {
		const day = firstDay(flight);
		const outingFirst = timeOf(flight.departs_at) >= "12:00";
		const before = stops.findLastIndex(
			(s) =>
				s.start_date < day ||
				(s.start_date === day && (samePlace(s, flight.from) || (outingFirst && s.end_date === day && !samePlace(s, flight.to)))),
		);
		gap = Math.max(gap, before + 1);
		gaps[gap].push(flight);
	}
	return gaps;
}

/** I minuti di scalo fra `a` e `b`, o `null` se non è uno scalo. */
export function layover(a: TripFlight, b: TripFlight): number | null {
	if (!samePlace(a.to, b.from)) return null;
	const minutes = minutesBetween(a.arrives_at, b.departs_at);
	return minutes >= 0 && minutes < LAYOVER_LIMIT ? minutes : null;
}

/** La coincidenza non si prende: `b` parte da dove `a` non è ancora arrivato. */
export function missesConnection(a: TripFlight, b: TripFlight): boolean {
	return samePlace(a.to, b.from) && minutesBetween(a.arrives_at, b.departs_at) < 0;
}

/** Quante tappe, voli e scali. Una tappa fra due voli (si esce a vedere la città) toglie lo scalo. */
export function tripCount(
	stops: readonly TripStop[],
	flights: readonly TripFlight[],
): { stops: number; flights: number; layovers: number } {
	let layovers = 0;
	for (const gap of flightsByGap(stops, flights)) {
		for (let i = 1; i < gap.length; i++) if (layover(gap[i - 1], gap[i]) !== null) layovers++;
	}
	return { stops: stops.length, flights: flights.length, layovers };
}

export type RoadItem = { kind: "stop"; index: number } | { kind: "flight"; flight: TripFlight };

const stopItem = (index: number): RoadItem => ({ kind: "stop", index });
const flightItem = (flight: TripFlight): RoadItem => ({ kind: "flight", flight });

/** Tutta la strada, nell'ordine in cui la si fa: le tappe, e i voli fra l'una e l'altra. */
export function roadOf(stops: readonly TripStop[], flights: readonly TripFlight[]): RoadItem[] {
	return flightsByGap(stops, flights).flatMap((gap, i) => [...gap.map(flightItem), ...(i < stops.length ? [stopItem(i)] : [])]);
}

/** Il volo appena prima di questo e quello appena dopo, senza una tappa in mezzo. */
export function flightsAround(stops: readonly TripStop[], flights: readonly TripFlight[], id: string): { before: TripFlight | null; after: TripFlight | null } {
	const gap = flightsByGap(stops, flights).find((others) => others.some((f) => f.id === id)) ?? [];
	const at = gap.findIndex((f) => f.id === id);
	return { before: gap[at - 1] ?? null, after: gap[at + 1] ?? null };
}

/** È in volo, con l'orologio di chi guarda. */
export function inFlight(flight: TripFlight, clock: string): boolean {
	return flight.departs_at <= clock && clock < flight.arrives_at;
}

/** Di voli di seguito, quelli che si prendono: non chi parte prima che arrivi l'altro, né chi dopo uno scalo ne continua uno perso. */
function boarded(gap: readonly TripFlight[]): TripFlight[] {
	const missed = new Set<TripFlight>();
	for (let i = 1; i < gap.length; i++) {
		const [last, flight] = [gap[i - 1], gap[i]];
		if (missesConnection(last, flight) || (missed.has(last) && layover(last, flight) !== null)) missed.add(flight);
	}
	return gap.filter((flight) => !missed.has(flight));
}

/** Tutti i voli che si prendono, in ordine, ognuno con le tappe fra cui sta. */
const taken = (stops: readonly TripStop[], flights: readonly TripFlight[]) =>
	flightsByGap(stops, flights).flatMap((gap, i) => boarded(gap).map((flight) => ({ flight, gap: i })));

/**
 * Dove si è adesso, con l'orologio del telefono («2026-11-02T10:35»): il volo in corso; durante uno
 * scalo quello che riparte; la tappa, finché non parte il volo dopo. Da casa, il giorno della
 * partenza, è il primo volo. Un volo perso non conta: non ci si è saliti. `null` quando non si sa:
 * prima, dopo, o fra due tappe.
 */
export function whereNow(stops: readonly TripStop[], flights: readonly TripFlight[], clock: string | null): RoadItem | null {
	if (clock === null) return null;
	const today = dayOf(clock);
	const road = taken(stops, flights);
	const now = road.findLast(({ flight }) => begins(flight) <= clock && clock < ends(flight));
	if (now) return flightItem(now.flight);

	const last = road.findLast(({ flight }) => ends(flight) <= clock);
	const next = road.find(({ flight }) => clock < begins(flight));
	if (last && next && last.gap === next.gap && layover(last.flight, next.flight) !== null) return flightItem(next.flight);

	// Fra l'ultimo volo atterrato e il prossimo: non si è ancora in una tappa a cui si deve volare.
	const from = last?.gap ?? 0;
	const here = currentStop(stops.slice(from, next?.gap), today);
	if (here >= 0) return stopItem(from + here);
	// O si è tornati dove si era: andata e ritorno in giornata, senza scriverci una tappa.
	const back = last ? stops.findLastIndex((s) => s.start_date <= today && today <= s.end_date && samePlace(s, last.flight.to)) : -1;
	if (back >= 0) return stopItem(back);
	return next && firstDay(next.flight) === today ? flightItem(next.flight) : null;
}

/** Dove si è atterrati l'ultima volta, se da allora non è cominciata una tappa: finché `whereNow()` non sa altro, si è lì. */
export function landedAt(stops: readonly TripStop[], flights: readonly TripFlight[], clock: string): FlightEnd | null {
	const last = taken(stops, flights).findLast(({ flight }) => ends(flight) <= clock);
	return last && !stops.slice(last.gap).some((s) => s.start_date <= dayOf(clock)) ? last.flight.to : null;
}

/** L'id della tappa dove si è, o del volo che si prende. Un viaggio chiuso è finito: non si è da nessuna parte. */
export function hereNow({ closed, stops, flights }: { closed: boolean; stops: readonly TripStop[]; flights: readonly TripFlight[] }, clock: string): string | null {
	const here = closed ? null : whereNow(stops, flights, clock);
	return here && (here.kind === "stop" ? stops[here.index].id : here.flight.id);
}

/**
 * Cosa mostrare nella pagina del viaggio: dove si è, i voli da prendere fino alla prossima tappa, e
 * lei. Un volo atterrato non c'è più. Senza voli è `stopsInBrief()`.
 */
export function tripBrief(stops: readonly TripStop[], flights: readonly TripFlight[], clock: string | null): RoadItem[] {
	// Finché il browser non dice la sua ora non si sa quali voli restano.
	if (clock === null || flights.length === 0) return stopsInBrief(stops, clock && dayOf(clock)).map(stopItem);
	const today = dayOf(clock);
	const all = flightsByGap(stops, flights);
	const left = all.map((gap) => gap.filter((f) => clock < ends(f)));
	/** Dal posto `i`: i voli che restano, e la prima tappa non finita. */
	const onwards = (i: number): RoadItem[] => {
		const stop = stops.findIndex((s, j) => j >= i && s.end_date >= today);
		const taken = left.slice(i, stop < 0 ? undefined : stop + 1).flat().map(flightItem);
		return stop < 0 ? taken : [...taken, stopItem(stop)];
	};

	const here = whereNow(stops, flights, clock);
	if (here?.kind === "stop") {
		const { start_date, end_date } = stops[here.index];
		// In gita, dopo viene la città in cui si dorme: i voli dei giorni dopo partono da lei.
		const tonight = start_date === end_date ? stops.findLastIndex((s) => s.start_date <= today && today < s.end_date) : -1;
		if (tonight < 0) return [here, ...onwards(here.index + 1)];
		return [here, ...left[here.index + 1].filter((f) => firstDay(f) === today).map(flightItem), stopItem(tonight)];
	}
	if (here) return onwards(all.findIndex((gap) => gap.includes(here.flight)));

	const ahead = onwards(Math.max(0, all.findLastIndex((gap) => gap.some((f) => ends(f) <= clock))));
	// Tutto finito: le ultime due tappe, o gli ultimi due voli se di tappe non ce ne sono.
	if (ahead.length === 0) return (stops.length > 0 ? stops.map((_, i) => stopItem(i)) : all.flat().map(flightItem)).slice(-2);
	// Una tappa sola, senza voli prima: anche la successiva, come quando voli non ce ne sono.
	return ahead[0].kind === "stop" ? [ahead[0], ...onwards(ahead[0].index + 1)] : ahead;
}

/** Oggi si vola: è il giorno in cui voli e tappe si cercano per primi. */
export function isFlightDay(flights: readonly TripFlight[], day: string): boolean {
	return flights.some((f) => firstDay(f) <= day && day <= lastDay(f));
}

/** Il giorno in cui si parte da casa: quello del primo volo, se viene prima del viaggio. */
export function leavingDay(startDate: string, flights: readonly TripFlight[]): string {
	return flights.reduce((day, f) => (firstDay(f) < day ? firstDay(f) : day), startDate);
}

/** Oggi si parte da casa, finché di quel giorno resta un volo da prendere o da finire. */
export function leavesToday(startDate: string, flights: readonly TripFlight[], clock: string): boolean {
	const today = dayOf(clock);
	return today === leavingDay(startDate, flights) && flights.some((f) => firstDay(f) === today && clock < ends(f));
}

export interface ProposedFlight {
	from: FlightEnd | null;
	day: string | null;
	why: "continues" | "return" | null;
}

const endOf = ({ place, latitude, longitude, country }: FlightEnd): FlightEnd => ({ place, latitude, longitude, country });

/**
 * Da dove e in che giorno proporre un volo nuovo: si continua da un atterraggio che non è né
 * una tappa né casa, o si torna dall'ultima tappa. Altrimenti niente: un giorno indovinato su
 * un volo è un volo perso.
 */
export function proposeFlight(stops: readonly TripStop[], flights: readonly TripFlight[]): ProposedFlight {
	const ordered = orderFlights(flights);
	const last = ordered.at(-1);
	if (last && !stops.some((s) => samePlace(s, last.to)) && !samePlace(ordered[0].from, last.to)) {
		return { from: endOf(last.to), day: dayOf(last.arrives_at), why: "continues" };
	}
	// Si riparte da dove si finisce: la tappa con la fine più tarda, non una gita dentro l'ultima.
	const final = stops.reduce<TripStop | undefined>((a, b) => (!a || b.end_date >= a.end_date ? b : a), undefined);
	if (last && final && flightsByGap(stops, ordered)[stops.length].length === 0) {
		return { from: endOf(final), day: final.end_date, why: "return" };
	}
	return { from: null, day: null, why: null };
}

/** La stessa scelta: stesso nome e stesso posto. Kyoto e Osaka sono vicine, ma sono due scelte. */
export const sameChoice = (a: FlightEnd, b: FlightEnd): boolean => plainName(a.place) === plainName(b.place) && samePlace(a, b);

/**
 * I posti già scritti in questo viaggio, una volta sola, nel suo ordine: le scelte rapide.
 * Di due voci dello stesso posto resta quella col punto, dove stava la prima.
 */
export function flightPlaces(stops: readonly TripStop[], flights: readonly TripFlight[]): FlightEnd[] {
	const places: FlightEnd[] = [];
	const add = (end: FlightEnd) => {
		const i = places.findIndex((p) => sameChoice(p, end));
		if (i < 0) places.push(endOf(end));
		else if (places[i].latitude === null && end.latitude !== null) places[i] = endOf(end);
	};
	flightsByGap(stops, flights).forEach((gap, i) => {
		for (const flight of gap) {
			add(flight.from);
			add(flight.to);
		}
		if (i < stops.length) add(stops[i]);
	});
	return places;
}

/**
 * Dove può andare un volo che parte da qui, per le scelte rapide. Ripartendo da una tappa, dopo dei
 * voli, si torna: prima gli scali e casa, all'indietro. Se no, nell'ordine del viaggio.
 */
export function landingPlaces(stops: readonly TripStop[], flights: readonly TripFlight[], from: FlightEnd): FlightEnd[] {
	const others = flightPlaces(stops, flights).filter((place) => !sameChoice(place, from));
	const isStop = (place: FlightEnd) => stops.some((stop) => samePlace(stop, place));
	if (!isStop(from)) return others;
	return [...others.filter((place) => !isStop(place)).reverse(), ...others.filter(isStop)];
}

/** Sotto questa durata stimata il giorno è sbagliato: copre i fusi che non seguono la longitudine. */
const ARRIVAL_SLACK = 150;

/**
 * Il giorno da PROPORRE per l'arrivo quando si è scritta solo l'ora: chi scrive lo vede e lo
 * cambia. I fusi si stimano dalla longitudine (`zoneMinutes`) e si sceglie il giorno in cui la
 * durata stimata sta nelle 24 ore che partono da −150 minuti. Senza tutti e due i punti le ore si
 * leggono sullo stesso orologio.
 */
export function arrivalDay(from: FlightEnd, to: FlightEnd, departs_at: string, time: string): string {
	const offset = zoneMinutes(from, to);
	const earliest = from.longitude !== null && to.longitude !== null ? -ARRIVAL_SLACK : 0;
	const day = dayOf(departs_at);
	const shift = [-1, 0, 1, 2].find((k) => {
		const minutes = minutesBetween(departs_at, `${addDaysISO(day, k)}T${time}`) - offset;
		return minutes >= earliest && minutes < earliest + 24 * 60;
	});
	// Nessuno dei quattro: solo a cavallo dell'antimeridiano, dove la stima non vale.
	return addDaysISO(day, shift ?? 0);
}

/**
 * Di quanti giorni il volo parte prima dell'inizio o arriva dopo la fine. Un giorno non conta:
 * si parte la sera prima e si torna la mattina dopo.
 */
export function flightOutsideTrip(
	flight: Pick<TripFlight, "departs_at" | "arrives_at">,
	trip: { start_date: string; end_date: string | null },
): { before: number; after: number } {
	const over = (days: number) => (days > 1 ? days : 0);
	return {
		before: over(daysBetweenISO(dayOf(flight.departs_at), trip.start_date)),
		after: trip.end_date === null ? 0 : over(daysBetweenISO(trip.end_date, dayOf(flight.arrives_at))),
	};
}

/** La compagnia (due caratteri con almeno una lettera, o tre lettere), il numero, una lettera facoltativa. */
const FLIGHT_NUMBER = /^(?:(?=[A-Z0-9]?[A-Z])[A-Z0-9]{2}|[A-Z]{3})\d{1,4}[A-Z]?$/;

/** «ay 1762» → «AY1762»; ciò che non ha la forma di un numero di volo resta com'è scritto. */
export function cleanFlightNumber(text: string): string | null {
	const trimmed = text.trim();
	const compact = trimmed.replace(/\s+/g, "").toUpperCase();
	if (FLIGHT_NUMBER.test(compact)) return compact;
	return trimmed || null;
}

/** «2026-11-02T10:35», di un giorno e di un'ora che esistono. */
function isClock(at: string): boolean {
	const match = /^(\d{4}-\d{2}-\d{2})T(?:[01]\d|2[0-3]):[0-5]\d$/.exec(at);
	return match !== null && isISODate(match[1]);
}

/** Quanto l'arrivo può stare prima o dopo la partenza, in minuti: `trip_flights_times_check`. */
const EARLIEST_ARRIVAL = -26 * 60;
const LATEST_ARRIVAL = 46 * 60;

/**
 * Perché queste ore non si possono salvare. Un arrivo prima della partenza è normale passando il
 * cambio di data: è sbagliato solo quando nessun fuso lo spiega.
 */
export function flightTimesError({ departs_at, arrives_at }: Pick<TripFlight, "departs_at" | "arrives_at">): "early" | "late" | null {
	const minutes = minutesBetween(departs_at, arrives_at);
	return minutes < EARLIEST_ARRIVAL ? "early" : minutes > LATEST_ARRIVAL ? "late" : null;
}

/** Le ore e i punti che `trip_flights` accetta. Le lunghezze le controlla l'action. */
export function isStorableFlight(flight: Pick<TripFlight, "from" | "to" | "departs_at" | "arrives_at">): boolean {
	const { from, to, departs_at, arrives_at } = flight;
	return isClock(departs_at) && isClock(arrives_at) && flightTimesError(flight) === null && isStorablePoint(from) && isStorablePoint(to);
}

/** Le colonne di `trip_flights` che l'app legge. */
export interface FlightRow {
	id: string;
	from_place: string;
	from_latitude: number | null;
	from_longitude: number | null;
	from_country: string | null;
	to_place: string;
	to_latitude: number | null;
	to_longitude: number | null;
	to_country: string | null;
	departs_at: string;
	arrives_at: string;
	flight_number: string | null;
	notes: string | null;
}

/** PostgREST manda anche i secondi: si tagliano qui. */
const toClock = (at: string) => at.slice(0, 16);

export function flightFromRow(row: FlightRow): TripFlight {
	return {
		id: row.id,
		from: { place: row.from_place, latitude: row.from_latitude, longitude: row.from_longitude, country: row.from_country },
		to: { place: row.to_place, latitude: row.to_latitude, longitude: row.to_longitude, country: row.to_country },
		departs_at: toClock(row.departs_at),
		arrives_at: toClock(row.arrives_at),
		flight_number: row.flight_number,
		notes: row.notes,
	};
}
