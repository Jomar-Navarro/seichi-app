import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import type { Locale } from "@/lib/i18n/config";
import { fill, formatDate, formatMoney } from "@/lib/i18n/format";

/**
 * Le parole di un obiettivo che la lista e la sua pagina scrivono uguali (30h).
 * I numeri stanno in `lib/totals.ts` (`avanzamentoObiettivo()`).
 */

/**
 * Un importo di Obiettivi: tondo se è tondo («€ 3.000»), con i centesimi se li
 * ha («€ 320,50»). Traguardi e versamenti sono quasi sempre cifre tonde, e due
 * zeri su ogni riga sarebbero rumore; arrotondare invece direbbe «€ 321» nella
 * lista e «€ 320,50» nella pagina, cioè due numeri per la stessa cosa.
 */
export function goalMoney(amount: number, locale: Locale, currency: string): string {
	return formatMoney(amount, { locale, currency, decimals: Number.isInteger(amount) ? 0 : 2 });
}

/**
 * «Raggiunto il 14 ottobre 2026». L'articolo si accorda col numero: «l'8», «l'11».
 * Il giorno si legge dalla stringa, come lo legge `getGoals()`.
 */
export function reachedOnLabel(reachedAt: string, t: Dictionary, locale: Locale): string {
	const day = Number(reachedAt.slice(8, 10));
	const template = day === 8 || day === 11 ? t.goals.reachedOnElided : t.goals.reachedOn;
	return fill(template, { date: formatDate(reachedAt, locale, { day: "numeric", month: "long", year: "numeric" }) });
}

/** «agosto 2027»: una scadenza si pensa in mesi, e il giorno sta nel pannello. */
export function deadlineMonth(targetDate: string, locale: Locale): string {
	return formatDate(targetDate, locale, { month: "long", year: "numeric" });
}
