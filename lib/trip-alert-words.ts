import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { isISODate, daysBetweenISO } from "@/lib/dates";
import { capitalize, fill, formatDate, plural, relativeDayLabel } from "@/lib/i18n/format";

/**
 * Le frasi di un promemoria che avvisa (#394), dai fatti di `due_trip_alerts()`: sul telefono, dove si
 * leggono quando arrivano, e nella campanella, dove si leggono anche settimane dopo.
 *
 * I fatti arrivano da un `jsonb`: uno che manca accorcia la frase, non la rompe.
 */

type Facts = Record<string, unknown>;
type Words = { t: Dictionary; locale: Locale };
const text = (value: unknown): string => (typeof value === "string" ? value : "");
const joined = (...parts: string[]) => parts.filter(Boolean).join(" · ");

/** «Tè verde per Marco». */
function taskTitle(p: Facts, t: Dictionary): string {
	return p.person ? fill(t.push.messages.giftFor, { title: text(p.title), person: text(p.person) }) : text(p.title);
}

/** «Tè verde, Bacchette e altri 2». Il database manda i primi tre. */
function giftNames(p: Facts, t: Dictionary): string {
	const titles = Array.isArray(p.titles) ? p.titles.map(text) : [];
	const count = Number(p.count);
	if (count <= titles.length) return titles.join(", ");
	return fill(t.push.messages.giftsMore, { titles: titles.slice(0, 2).join(", "), n: count - Math.min(2, titles.length) });
}

const isReturn = (p: Facts) => p.leg === "ritorno";

/** Sullo schermo bloccato: «Domani alle 18:30 · Giappone». «Domani» si conta dal giorno in cui l'avviso arriva, là. */
export function taskPush(p: Facts, { t, locale }: Words): { title: string; body: string } {
	let day = "";
	if (isISODate(p.date)) {
		const away = isISODate(p.day) ? daysBetweenISO(p.day, p.date) : null;
		day = capitalize(away === 0 || away === 1 ? relativeDayLabel(away, locale) : formatDate(p.date, locale, { weekday: "long", day: "numeric", month: "long" }));
	}
	const when = day && p.time ? fill(t.push.messages.dayAt, { day, time: text(p.time) }) : day;
	return { title: taskTitle(p, t), body: joined(when, text(p.trip)) };
}

export function giftsPush(p: Facts, { t, locale }: Words): { title: string; body: string } {
	const m = t.push.messages;
	return { title: plural(isReturn(p) ? m.giftsToBringBack : m.giftsToTake, Number(p.count), locale), body: giftNames(p, t) };
}

/** Nella campanella il giorno è scritto: «8 gennaio, 18:30 · Giappone». */
export function taskNotice(p: Facts, { t, locale }: Words): { title: string; body: string } {
	const when = isISODate(p.date) ? [formatDate(p.date, locale), text(p.time)].filter(Boolean).join(", ") : "";
	return { title: taskTitle(p, t), body: joined(when, text(p.trip)) };
}

/** Senza «ti mancano»: letta dopo, sarebbe falsa. */
export function giftsNotice(p: Facts, { t, locale }: Words): { title: string; body: string } {
	const m = t.notifications.messages;
	return { title: plural(isReturn(p) ? m.giftsToBringBack : m.giftsToTake, Number(p.count), locale), body: joined(giftNames(p, t), text(p.trip)) };
}
