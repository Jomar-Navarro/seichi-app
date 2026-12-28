import { addDaysISO } from "@/lib/dates";
import { moveItem } from "@/lib/reorder";
import { nightsOf, type TripStop } from "@/lib/trip-stops";

/**
 * I posti da vedere in una tappa (#378), giorno per giorno. Funzioni pure, senza testo.
 *
 * ⚠️ Il giorno di un posto si chiede a `sightDay()`, mai alla colonna: in una gita è sempre il suo.
 */

export interface TripSight {
	id: string;
	stop_id: string;
	name: string;
	/** `YYYY-MM-DD`, un giorno della tappa; `null` = da decidere. */
	day: string | null;
	/** `HH:MM:SS`, l'ora del posto; `null` = non detta. Si mostra soltanto: l'ordine lo sceglie chi scrive. */
	visit_time: string | null;
	notes: string | null;
	seen: boolean;
}

/** Quanto ci sta, contato come Postgres (`notesLength`): le colonne di `trip_sights`. */
export const SIGHT_NAME_MAX = 120;
export const SIGHT_NOTES_MAX = 1000;

type Dated = Pick<TripStop, "start_date" | "end_date">;
type Stop = Dated & Pick<TripStop, "id" | "place">;

/** I giorni di una tappa, l'arrivo e la partenza compresi: quello in cui si cambia città è di tutte e due. */
export function stopDays(stop: Dated): string[] {
	return Array.from({ length: nightsOf(stop) + 1 }, (_, i) => addDaysISO(stop.start_date, i));
}

/** Il giorno di un posto. In una gita non c'è niente da decidere: è quello, anche se la tappa era più lunga. */
export function sightDay(stop: Dated, sight: Pick<TripSight, "day">): string | null {
	return nightsOf(stop) === 0 ? stop.start_date : sight.day;
}

/** «9:30», come si dice, dall'ora del database; vuoto se non è detta. */
export const sightTime = ({ visit_time }: Pick<TripSight, "visit_time">): string => visit_time?.slice(0, 5).replace(/^0/, "") ?? "";

/** I posti di una tappa, nell'ordine in cui si leggono. */
export const sightsAt = (sights: readonly TripSight[], stop: Pick<TripStop, "id">): TripSight[] => sights.filter((sight) => sight.stop_id === stop.id);

/** I posti di un giorno, o quelli da decidere (`null`). `sights` sono quelli della tappa. */
export const sightsOn = (stop: Dated, sights: readonly TripSight[], day: string | null): TripSight[] => sights.filter((sight) => sightDay(stop, sight) === day);

/**
 * Se la casella «visto» serve: in viaggio, fino a oggi compreso. Prima non c'è niente da spuntare, e
 * a viaggio chiuso si legge soltanto.
 */
export const canTick = (day: string | null, today: string, closed: boolean): boolean => !closed && day !== null && day <= today;

/** La tappa dopo, quella in cui si dorme lasciando questa. Una gita non ne ha: si torna in città. */
export function stopAfter<T extends Dated>(stops: readonly T[], index: number): T | null {
	const stop = stops[index];
	return nightsOf(stop) === 0 ? null : (stops.find((other, i) => i > index && other.start_date >= stop.end_date) ?? null);
}

/** Ciò che succede in un giorno oltre ai posti: si ricava dalle tappe, e non si scrive. */
export type DayEvent = { kind: "today" | "arrive" | "leave" | "home" } | { kind: "outing"; place: string };

/** `today` è `null` a viaggio chiuso: non si è più da nessuna parte. Di un giorno passato non c'è più niente da dire. */
export function dayEvent(stops: readonly Stop[], index: number, day: string, today: string | null): DayEvent | null {
	const stop = stops[index];
	if (day === today) return { kind: "today" };
	if (today === null || day < today || nightsOf(stop) === 0) return null;
	if (day === stop.start_date) return { kind: "arrive" };
	if (day === stop.end_date) return { kind: stopAfter(stops, index) ? "leave" : "home" };
	const outing = stops.find((other) => other.id !== stop.id && nightsOf(other) === 0 && other.start_date === day);
	return outing ? { kind: "outing", place: outing.place } : null;
}

/** I posti di oggi, tappa per tappa: il giorno in cui si cambia città sono di due, quello di una gita anche. */
export function sightsToday<T extends Stop>(stops: readonly T[], sights: readonly TripSight[], today: string): { stop: T; sights: TripSight[] }[] {
	return stops.flatMap((stop) => {
		const here = today >= stop.start_date && today <= stop.end_date ? sightsOn(stop, sightsAt(sights, stop), today) : [];
		return here.length > 0 ? [{ stop, sights: here }] : [];
	});
}

/** Una riga di «Riordina»: un giorno, che resta dov'è, o un posto. */
export type OrderRow = { day: string | null } | { sight: TripSight };

/** Tutti i posti di una tappa sotto il loro giorno, quelli da decidere per primi. */
export function orderRows(stop: Dated, sights: readonly TripSight[]): OrderRow[] {
	const days = nightsOf(stop) === 0 ? [stop.start_date] : [null, ...stopDays(stop)];
	return days.flatMap((day) => [{ day }, ...sightsOn(stop, sights, day).map((sight) => ({ sight }))]);
}

/** Un posto che cambia giorno o posto: l'ordine di tutta la tappa, e il giorno solo suo (`arrange_trip_sights()`). */
export interface SightMove {
	ids: string[];
	moved: string;
	day: string | null;
}

/** La riga del giorno sotto cui cade il posto in `at`. */
export const dayRowAbove = (rows: readonly OrderRow[], at: number): number => rows.findLastIndex((row, i) => i < at && "day" in row);

/** La riga `from`, che è un posto, lasciata in `to`: prende il giorno che ha sopra. */
export function dropSight(rows: readonly OrderRow[], from: number, to: number): SightMove | null {
	const row = rows[from];
	const next = moveItem(rows, from, to);
	const above = next[dayRowAbove(next, to)];
	if (!("sight" in row) || !above || !("day" in above)) return null;
	return { ids: next.flatMap((other) => ("sight" in other ? [other.sight.id] : [])), moved: row.sight.id, day: above.day };
}

/** Un posto in un altro giorno: va in fondo, dopo quelli che ci sono già. */
export function sendSight(sights: readonly TripSight[], id: string, day: string | null): SightMove {
	return { ids: [...sights.filter((sight) => sight.id !== id).map((sight) => sight.id), id], moved: id, day };
}

/** Ciò che si vede subito, prima che il server risponda. */
export type SightChange = { kind: "add"; sight: TripSight } | { kind: "seen"; id: string; seen: boolean } | ({ kind: "move" } & SightMove);

export function applySightChange(sights: TripSight[], change: SightChange): TripSight[] {
	switch (change.kind) {
		case "add":
			return sights.some((sight) => sight.id === change.sight.id) ? sights : [...sights, change.sight];
		case "seen":
			return sights.map((sight) => (sight.id === change.id ? { ...sight, seen: change.seen } : sight));
		case "move": {
			const { ids, moved, day } = change;
			const placed = ids.flatMap((id) => sights.filter((sight) => sight.id === id));
			return [...placed.map((sight) => (sight.id === moved ? { ...sight, day } : sight)), ...sights.filter((sight) => !ids.includes(sight.id))];
		}
	}
}
