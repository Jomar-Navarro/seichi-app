import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { fill, formatDate, plural } from "@/lib/i18n/format";
import { DIRECTION_ARROW } from "@/lib/transaction-utils";
import { dayOf, layover, timeOf, type flightsAround, type TripFlight } from "@/lib/trip-flights";

/** Le parole di un volo (#340), uguali nell'elenco, nella pagina del viaggio e nel suo pannello. */

/** «Roma → Helsinki». */
export const flightTitle = ({ from, to }: Pick<TripFlight, "from" | "to">) => `${from.place} ${DIRECTION_ARROW} ${to.place}`;

/** «2 nov»: l'anno lo dice già la testata. */
export const shortDay = (iso: string, locale: Locale) => formatDate(iso, locale, { day: "numeric", month: "short" });

/** «10:35–14:55»; se atterra un altro giorno, «17:30–13:40 del 3 nov». */
export function flightTimes({ departs_at, arrives_at }: Pick<TripFlight, "departs_at" | "arrives_at">, t: Dictionary, locale: Locale): string {
	const times = `${timeOf(departs_at)}–${timeOf(arrives_at)}`;
	const day = dayOf(arrives_at);
	if (day === dayOf(departs_at)) return times;
	// L'articolo si accorda col numero: «dell'8», «dell'11».
	const words = ["08", "11"].includes(day.slice(8)) ? t.trips.flights.otherDayElided : t.trips.flights.otherDay;
	return fill(words, { times, date: shortDay(day, locale) });
}

/** «2 novembre, 10:35–14:55». */
export const flightWhen = (flight: Pick<TripFlight, "departs_at" | "arrives_at">, t: Dictionary, locale: Locale) =>
	`${formatDate(dayOf(flight.departs_at), locale, { day: "numeric", month: "long" })}, ${flightTimes(flight, t, locale)}`;

/** «2 h 35 min», «3 h», «45 min». */
export function durationLabel(minutes: number, t: Dictionary): string {
	const { hours, minutes: only, both } = t.trips.flights.duration;
	const h = Math.floor(minutes / 60);
	const m = minutes % 60;
	return fill(h === 0 ? only : m === 0 ? hours : both, { h, m });
}

/** «Scalo di 2 h 35 min». */
export const layoverLabel = (minutes: number, t: Dictionary) => fill(t.trips.flights.layover, { time: durationLabel(minutes, t) });

/** Lo scalo di un volo in una riga: quello dopo, e con cosa si riparte, o quello prima. `null` se non ne ha. */
export function layoverNote(flight: TripFlight, { before, after }: ReturnType<typeof flightsAround>, t: Dictionary): string | null {
	const words = t.trips.flights;
	const next = after && layover(flight, after);
	if (after && next !== null) {
		return fill(after.flight_number ? words.layoverThen : words.layoverThenPlain, { time: durationLabel(next, t), number: after.flight_number ?? "", place: after.to.place });
	}
	const last = before && layover(before, flight);
	return last === null ? null : `${fill(words.layoverBefore, { time: durationLabel(last, t) })}.`;
}

/** «3 tappe · 4 voli · 2 scali»: ciò che non c'è non si conta. */
export function countLabel(count: { stops: number; flights: number; layovers: number }, t: Dictionary, locale: Locale): string {
	return (["stops", "flights", "layovers"] as const)
		.filter((kind) => count[kind] > 0)
		.map((kind) => plural(t.trips.flights.count[kind], count[kind], locale))
		.join(" · ");
}
