import { addDaysISO } from "@/lib/dates";
import { moveItem } from "@/lib/reorder";
import { nightsOf, type TripStop } from "@/lib/trip-stops";

/** I posti da vedere in una tappa (#378), giorno per giorno. Funzioni pure, senza testo. */

export interface TripSight {
	id: string;
	stop_id: string;
	name: string;
	/** `YYYY-MM-DD`, un giorno della tappa; `null` = da decidere. In una gita c'è sempre: lo mette il database. */
	day: string | null;
	/** `HH:MM:SS`, l'ora del posto; `null` = non detta. Si mostra soltanto: l'ordine lo sceglie chi scrive. */
	visit_time: string | null;
	notes: string | null;
	seen: boolean;
	/** Dove sta, scelto fra i posti trovati; insieme o `null`, e allora non è sulla mappa. */
	latitude: number | null;
	longitude: number | null;
}

/** Un punto sulla mappa. */
export interface SightPoint {
	latitude: number;
	longitude: number;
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

/** «9:30», come si dice, dall'ora del database; vuoto se non è detta. */
export const sightTime = ({ visit_time }: Pick<TripSight, "visit_time">): string => visit_time?.slice(0, 5).replace(/^0/, "") ?? "";

/** I posti di una tappa, nell'ordine in cui si leggono. */
export const sightsAt = (sights: readonly TripSight[], stop: Pick<TripStop, "id">): TripSight[] => sights.filter((sight) => sight.stop_id === stop.id);

/** I posti di un giorno, o quelli da decidere (`null`). `sights` sono quelli della tappa. */
export const sightsOn = (sights: readonly TripSight[], day: string | null): TripSight[] => sights.filter((sight) => sight.day === day);

/**
 * Se la casella «visto» serve: in viaggio, fino a oggi compreso. Prima non c'è niente da spuntare, e
 * a viaggio chiuso si legge soltanto.
 */
export const canTick = (day: string | null, today: string, closed: boolean): boolean => !closed && day !== null && day <= today;

/**
 * La tappa dopo: dove si dorme la notte in cui si lascia questa, o la prima che viene. Può cominciare
 * prima, se questa le sta dentro. Una gita non ne ha, e non lo è: si torna in città.
 */
export function stopAfter<T extends Dated>(stops: readonly T[], index: number): T | null {
	const stop = stops[index];
	if (nightsOf(stop) === 0) return null;
	const later = stops.filter((other) => nightsOf(other) > 0 && other.end_date > stop.end_date);
	return later.findLast((other) => other.start_date <= stop.end_date) ?? later[0] ?? null;
}

/** Ciò che succede in un giorno oltre ai posti: si ricava dalle tappe, e non si scrive. */
export type DayEvent = { kind: "today" | "arrive" | "leave" | "home" } | { kind: "outing"; place: string };

/**
 * `today` è `null` a viaggio chiuso: non si è più da nessuna parte. Di un giorno passato non c'è più niente da dire.
 * A casa si torna quando finisce il viaggio: prima, manca una tappa che nessuno ha ancora scritto.
 */
export function dayEvent({ stops, end_date }: { stops: readonly Stop[]; end_date: string | null }, index: number, day: string, today: string | null): DayEvent | null {
	const stop = stops[index];
	if (day === today) return { kind: "today" };
	if (today === null || day < today || nightsOf(stop) === 0) return null;
	if (day === stop.start_date) return { kind: "arrive" };
	if (day === stop.end_date) return { kind: stopAfter(stops, index) || end_date === null || day < end_date ? "leave" : "home" };
	const outing = stops.find((other) => other.id !== stop.id && nightsOf(other) === 0 && other.start_date === day);
	return outing ? { kind: "outing", place: outing.place } : null;
}

/** I posti di oggi, tappa per tappa: il giorno in cui si cambia città sono di due, quello di una gita anche. */
export function sightsToday<T extends Stop>(stops: readonly T[], sights: readonly TripSight[], today: string): { stop: T; sights: TripSight[] }[] {
	return stops.flatMap((stop) => {
		const here = sightsOn(sightsAt(sights, stop), today);
		return here.length > 0 ? [{ stop, sights: here }] : [];
	});
}

/** Una riga di «Riordina»: un giorno, che resta dov'è, o un posto. */
export type OrderRow = { day: string | null } | { sight: TripSight };

/** Tutti i posti di una tappa sotto il loro giorno, quelli da decidere per primi. */
export function orderRows(stop: Dated, sights: readonly TripSight[]): OrderRow[] {
	const days = nightsOf(stop) === 0 ? [stop.start_date] : [null, ...stopDays(stop)];
	return days.flatMap((day) => [{ day }, ...sightsOn(sights, day).map((sight) => ({ sight }))]);
}

/**
 * Un posto che cambia giorno o posto: l'ordine di tutta la tappa, e il giorno solo suo
 * (`arrange_trip_sights()`). Mandato a domani, o fra quelli da decidere, non è più visto.
 */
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
export type SightChange =
	| { kind: "add"; sight: TripSight }
	| { kind: "seen"; id: string; seen: boolean }
	| ({ kind: "place"; id: string } & SightPoint)
	| ({ kind: "move"; today: string } & SightMove);

export function applySightChange(sights: TripSight[], change: SightChange): TripSight[] {
	switch (change.kind) {
		case "add":
			return sights.some((sight) => sight.id === change.sight.id) ? sights : [...sights, change.sight];
		case "seen":
			return sights.map((sight) => (sight.id === change.id ? { ...sight, seen: change.seen } : sight));
		case "place":
			return sights.map((sight) => (sight.id === change.id ? { ...sight, latitude: change.latitude, longitude: change.longitude } : sight));
		case "move": {
			const { ids, moved, day, today } = change;
			const placed = ids.flatMap((id) => sights.filter((sight) => sight.id === id));
			return [...placed.map((sight) => (sight.id === moved ? { ...sight, day, seen: sight.seen && canTick(day, today, false) } : sight)), ...sights.filter((sight) => !ids.includes(sight.id))];
		}
	}
}
