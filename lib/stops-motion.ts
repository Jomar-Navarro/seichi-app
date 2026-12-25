import { addDaysISO } from "@/lib/dates";
import { dayOf, flightsByGap, layover, roadOf, whereNow, type TripFlight } from "@/lib/trip-flights";
import { currentStop, type StopMode, type TripStop } from "@/lib/trip-stops";

/**
 * Le tappe in movimento (#326; scheda `docs/design/schede/viaggi-movimento.md` § 3): che cosa è
 * cambiato, quando si cambia città, la rotta del mezzo. Senza DOM: chi muove è
 * `components/UI/stops-motion.ts`.
 */

/** Ciò che di una riga si vede cambiare, oltre al suo posto: una tappa, o un volo (#340). */
export interface StopMark {
	id: string;
	/** Il numero della tappa. Un volo non ne ha. */
	n: number | null;
	dates: string;
	/** Da dove si arriva e come, o quanto dura lo scalo; vuota per la prima, che non ha strada. */
	road: string;
}

export function markStops(stops: readonly TripStop[], flights: readonly TripFlight[] = []): StopMark[] {
	const road = roadOf(stops, flights);
	const idOf = (i: number) => {
		const item = road[i];
		return item.kind === "stop" ? stops[item.index].id : item.flight.id;
	};
	return road.map((item, i) => {
		const before = road[i - 1];
		if (item.kind === "stop") {
			const { id, start_date, end_date, arrival_mode, arrival } = stops[item.index];
			return { id, n: item.index + 1, dates: `${start_date}/${end_date}`, road: before ? JSON.stringify([idOf(i - 1), arrival_mode, arrival]) : "" };
		}
		const { id, departs_at, arrives_at, flight_number } = item.flight;
		const wait = before?.kind === "flight" ? layover(before.flight, item.flight) : null;
		return { id, n: null, dates: `${departs_at}/${arrives_at}/${flight_number}`, road: before ? JSON.stringify([idOf(i - 1), wait]) : "" };
	});
}

export interface StopsChange {
	added: ReadonlySet<string>;
	renumbered: ReadonlyMap<string, { from: number; to: number }>;
	/** Le tappe la cui strada si ridisegna. */
	rerouted: ReadonlySet<string>;
	redated: ReadonlySet<string>;
}

/**
 * Che cosa si muove fra l'elenco visto e quello di adesso; `null` se niente. Una tappa tolta non
 * muove niente, come una riga eliminata nelle altre liste (`useInkDrop`).
 */
export function stopsChange(before: readonly StopMark[], after: readonly StopMark[]): StopsChange | null {
	const was = new Map(before.map((mark) => [mark.id, mark]));
	if (before.some((mark) => !after.some((m) => m.id === mark.id))) return null;

	const added = new Set<string>();
	const renumbered = new Map<string, { from: number; to: number }>();
	const rerouted = new Set<string>();
	const redated = new Set<string>();
	for (const mark of after) {
		const old = was.get(mark.id);
		if (!old) {
			added.add(mark.id);
			continue;
		}
		if (old.n !== null && mark.n !== null && old.n !== mark.n) renumbered.set(mark.id, { from: old.n, to: mark.n });
		if (old.dates !== mark.dates) redated.add(mark.id);
		if (old.road !== mark.road && mark.road !== "") rerouted.add(mark.id);
	}
	// Dopo una tappa nuova la strada della seguente è quella di prima, solo più in basso: si
	// disegna soltanto se la seguente era la prima, e non ne aveva una.
	if (added.size > 0) for (const id of rerouted) if (was.get(id)?.road !== "") rerouted.delete(id);

	return added.size + renumbered.size + rerouted.size + redated.size > 0 ? { added, renumbered, rerouted, redated } : null;
}

export interface CityChange {
	from: string;
	to: string;
	mode: StopMode | null;
}

/**
 * Oggi si arriva in una tappa da un'altra? Solo il primo giorno, e mai per la prima tappa. Si parte
 * da dove si era ieri, che dopo una gita non è la tappa scritta sopra; se ieri non si era da nessuna
 * parte, da quella. Se in mezzo c'è un volo no: la strada la racconta la sua riga.
 */
export function cityChange(stops: readonly TripStop[], flights: readonly TripFlight[], clock: string): CityChange | null {
	const today = dayOf(clock);
	const here = whereNow(stops, flights, clock);
	const now = here?.kind === "stop" ? here.index : -1;
	if (now < 1 || stops[now].start_date !== today || flightsByGap(stops, flights)[now].length > 0) return null;
	const yesterday = currentStop(stops, addDaysISO(today, -1));
	return { from: stops[yesterday >= 0 ? yesterday : now - 1].id, to: stops[now].id, mode: stops[now].arrival_mode };
}

/** Dove il telefono ricorda i cambi di città già visti: id di tappe, e solo quelli di oggi. */
export const CITY_SEEN_KEY = "seichi-tappe-viste";

function seenOn(raw: string | null, day: string): string[] {
	try {
		const memory: unknown = JSON.parse(raw ?? "null");
		if (typeof memory !== "object" || memory === null || !("day" in memory) || !("stops" in memory)) return [];
		return memory.day === day && Array.isArray(memory.stops) ? memory.stops.filter((id) => typeof id === "string") : [];
	} catch {
		return [];
	}
}

export function citySeen(raw: string | null, day: string, stopId: string): boolean {
	return seenOn(raw, day).includes(stopId);
}

/** Il ricordo con questa tappa in più. Quelle degli altri giorni si perdono: non torneranno. */
export function rememberCity(raw: string | null, day: string, stopId: string): string {
	return JSON.stringify({ day, stops: [...new Set([...seenOn(raw, day), stopId])] });
}

export interface Point {
	x: number;
	y: number;
}

/** La strada da un punto all'altro in `steps` passi; `bow` la incurva di lato, al massimo a metà. */
export function routePoints(from: Point, to: Point, bow: number, steps: number): Point[] {
	const length = Math.hypot(to.x - from.x, to.y - from.y) || 1;
	const side = { x: (to.y - from.y) / length, y: -(to.x - from.x) / length };
	return Array.from({ length: steps + 1 }, (_, i) => {
		const t = i / steps;
		const out = bow * Math.sin(Math.PI * t);
		return { x: from.x + (to.x - from.x) * t + side.x * out, y: from.y + (to.y - from.y) * t + side.y * out };
	});
}

/** Il verso della rotta in ogni punto, in gradi e senza salti di giro: 0 è verso destra. */
export function headings(points: readonly Point[]): number[] {
	let last: number | null = null;
	return points.map((_, i) => {
		const a = points[Math.max(0, i - 1)];
		const b = points[Math.min(points.length - 1, i + 1)];
		let degrees = (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
		if (last !== null) degrees += 360 * Math.round((last - degrees) / 360);
		last = degrees;
		return degrees;
	});
}
