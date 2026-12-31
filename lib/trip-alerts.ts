import { addDaysISO, toLocalClock } from "@/lib/dates";
import { dayOf, leavingDay, type TripFlight } from "@/lib/trip-flights";
import { currentStop, type TripStop } from "@/lib/trip-stops";
import type { TaskList } from "@/lib/trips";

/**
 * Quando avvisa un promemoria di un viaggio (#394). Funzioni pure, senza testo.
 *
 * ⚠️ È una COPIA, per dire mentre si scrive quando arriverà: chi decide è il database
 * (`trip_zone_at()`, `20261207_trip_alerts_push`; `due_trip_alerts()`, `20261208_trip_gift_alert_lead`). Le due restano insieme
 * perché `lib/trip-alerts.test.ts` e `supabase/tests/promemoria-avvisi.test.sql` provano gli stessi
 * casi: chi ne cambia una cambia anche l'altra.
 *
 * Giorni e ore sono quelli del posto in cui si sarà, stringhe senza fuso come quelle dei voli.
 */

/** Quanto prima avvisare: i valori di `trip_tasks_alert_check` e `trip_gift_alerts_alert_check`. */
export const ALERTS = ["0m", "5m", "10m", "15m", "30m", "1h", "2h", "1d", "2d", "7d"] as const;
export type TripAlert = (typeof ALERTS)[number];
/** Senza un'ora si contano solo i giorni, e l'avviso arriva la mattina. */
export const DAY_ALERTS = ["0m", "1d", "2d", "7d"] as const satisfies readonly TripAlert[];
export const MORNING = "09:00";

/** Il giorno e l'ora di una cosa: `YYYY-MM-DD`, e `HH:MM` se è detta. */
export interface Due {
	due_date: string;
	due_time: string | null;
}

/** L'avviso di un elenco di regali: l'anticipo c'è sempre, senza un avviso non c'è la riga. */
export interface TripGiftAlert extends Due {
	leg: "andata" | "ritorno";
	alert: TripAlert;
}

/** Gli anticipi fra cui scegliere. */
export const alertsFor = (time: string | null): readonly TripAlert[] => (time === null ? DAY_ALERTS : ALERTS);

/** L'anticipo che resta quando l'ora va via: mezz'ora prima di un giorno intero non vuol dire niente. */
export function keepAlert(alert: TripAlert | null, time: string | null): TripAlert | null {
	return alert === null || alertsFor(time).includes(alert) ? alert : "0m";
}

const UNIT_MINUTES = { m: 1, h: 60 };

/** Che cosa segna l'orologio di là quando arriva: «2027-01-07T09:00». I giorni si tolgono dal calendario. */
export function alertClock({ due_date, due_time }: Due, alert: TripAlert): string {
	const time = due_time ?? MORNING;
	const n = Number.parseInt(alert);
	const unit = alert.slice(-1);
	if (unit === "d") return `${addDaysISO(due_date, -n)}T${time}`;
	const at = Date.parse(`${due_date}T${time}Z`) - n * UNIT_MINUTES[unit as "m" | "h"] * 60_000;
	return new Date(at).toISOString().slice(0, 16);
}

type Road = { stops: readonly TripStop[]; flights: readonly TripFlight[] };
export interface AlertPlace {
	place: string;
	zone: string | null;
}

/**
 * Dove si è a quel giorno e a quell'ora: prima di un volo da dove parte, atterrati dove atterra, se
 * no la tappa. `null` se il viaggio non lo dice. Il primo che c'è decide, anche senza un fuso.
 */
export function placeAt({ stops, flights }: Road, at: string): AlertPlace | null {
	const day = dayOf(at);
	const leaving = flights.filter((f) => f.departs_at > at && dayOf(f.departs_at) === day).reduce<TripFlight | null>((a, b) => (a && a.departs_at <= b.departs_at ? a : b), null);
	if (leaving) return { place: leaving.from.place, zone: leaving.from.time_zone ?? null };
	const landed = flights.filter((f) => f.arrives_at <= at && dayOf(f.arrives_at) === day).reduce<TripFlight | null>((a, b) => (a && a.arrives_at > b.arrives_at ? a : b), null);
	if (landed) return { place: landed.to.place, zone: landed.to.time_zone ?? null };
	const stop = stops[currentStop(stops, day)];
	return stop ? { place: stop.place, zone: stop.time_zone ?? null } : null;
}

/** Che ora è in un fuso, all'istante dato. */
const clockIn = (timeZone: string, instant: Date) => instant.toLocaleString("sv-SE", { timeZone }).slice(0, 16).replace(" ", "T");

/**
 * L'avviso, per chi guarda adesso: `clock` è l'ora del browser (`useClientClock()`). `place` c'è
 * solo se là l'orologio è un altro: a Roma «ora di Milano» non aggiunge niente.
 */
export function alertMoment(trip: Road, due: Due, alert: TripAlert, clock: string): { at: string; place: string | null; past: boolean } {
	const at = alertClock(due, alert);
	const there = placeAt(trip, at);
	if (!there?.zone) return { at, place: null, past: at <= clock };
	const now = clockIn(there.zone, new Date(clock));
	/** L'orologio di là, il giorno dell'avviso e non oggi: in mezzo può cambiare l'ora legale. */
	const then = new Date(at);
	return { at, place: clockIn(there.zone, then) === toLocalClock(then) ? null : there.place, past: at <= now };
}

export type ReadyDay = "beforeLeaving" | "beforeReturning" | "lastDay";

/** I giorni pronti del viaggio per un elenco, da oggi in poi. */
export function readyDays(
	trip: { start_date: string; end_date: string | null; flights: readonly TripFlight[] },
	list: TaskList,
	today: string,
): { day: ReadyDay; date: string }[] {
	const days: { day: ReadyDay; date: string }[] = [];
	if (list !== "ritorno") days.push({ day: "beforeLeaving", date: addDaysISO(leavingDay(trip.start_date, trip.flights), -1) });
	if (trip.end_date !== null && list === "ritorno") days.push({ day: "beforeReturning", date: addDaysISO(trip.end_date, -1) });
	if (trip.end_date !== null && list !== "andata") days.push({ day: "lastDay", date: trip.end_date });
	return days.filter(({ date }) => date >= today);
}

/** Il giorno da cui si apre il calendario: vicino a quello che si sceglierà. */
export function openDay(trip: { start_date: string; end_date: string | null; flights: readonly TripFlight[] }, list: TaskList, today: string): string {
	const day = list === "ritorno" ? (trip.end_date ?? trip.start_date) : addDaysISO(leavingDay(trip.start_date, trip.flights), -1);
	return day < today ? today : day;
}
