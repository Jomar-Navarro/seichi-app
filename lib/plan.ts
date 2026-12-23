import { daysBetweenISO } from "@/lib/dates";
import { currencyDecimals } from "@/lib/i18n/format";
import type { TripExpense } from "@/lib/trips";

/**
 * Quanto si può ancora spendere in un viaggio (#312). Funzioni pure, senza testo.
 *
 * ⚠️ Conta solo **la mia parte** delle spese, la stessa di `trip_positions.owed`: i soldi
 * anticipati per gli altri tornano, e i contanti cambiati non sono spesi. Nessun totale si
 * salva: il piano dice le cifre decise, lo speso si calcola ogni volta.
 */

/** Il limite di una categoria, in tutto il viaggio o al giorno. */
export interface TripLimit {
	id: string;
	category_id: string;
	amount: number;
	per_day: boolean;
	/** Il nome e l'icona della categoria: prima della prima spesa, solo il limite li sa. */
	categories: { name: string; icon: string | null } | null;
}

const cents = (value: number) => Math.round(value * 100);

/** La mia parte di una spesa; zero se non partecipo, o se la voce non è una spesa. */
export function myPart(entry: Pick<TripExpense, "kind" | "trip_shares">, me: string): number {
	if (entry.kind !== "spesa") return 0;
	return entry.trip_shares.find((s) => s.person_id === me)?.amount ?? 0;
}

/** Quanti giorni dura il viaggio, partenza e ritorno compresi; `null` se il ritorno non si sa. */
export function tripLength(start: string, end: string | null): number | null {
	return end === null ? null : daysBetweenISO(start, end) + 1;
}

/**
 * I giorni su cui si divide ciò che resta: da oggi compreso al ritorno, e prima di partire
 * tutti quelli del viaggio. `null` quando dividere non vuol dire niente: tornati, senza una
 * data di ritorno, o finché il giorno del browser non si sa.
 */
export function daysToGo(start: string, end: string | null, today: string | null): number | null {
	if (end === null || today === null || today > end) return null;
	return daysBetweenISO(today < start ? start : today, end) + 1;
}

/** ⚠️ Per difetto: arrotondati al più vicino, i giorni sommati supererebbero ciò che resta. */
function perDay(left: number, days: number | null, currency: string): number | null {
	if (days === null || left <= 0) return null;
	const scale = 10 ** currencyDecimals(currency);
	return Math.floor((cents(left) * scale) / 100 / days) / scale;
}

export interface Allowance {
	/** Il tetto: il budget, o il limite di una categoria per tutto il viaggio. */
	total: number;
	/** Sotto zero se si è speso di più. */
	left: number;
	/** Quanto al giorno da oggi; `null` se non c'è un giorno su cui dividere, o non resta niente. */
	perDay: number | null;
}

export function allowance(total: number, spent: number, days: number | null, currency: string): Allowance {
	const left = (cents(total) - cents(spent)) / 100;
	return { total, left, perDay: perDay(left, days, currency) };
}

export interface CategorySpending {
	/** `null` = spese senza categoria. */
	categoryId: string | null;
	spent: number;
	limit: TripLimit | null;
}

/**
 * La mia parte per categoria, dalla più grande, con il suo limite. Un limite su cui non si è
 * ancora speso niente compare lo stesso, in fondo: è una decisione presa.
 */
export function spendingByCategory(
	expenses: readonly Pick<TripExpense, "kind" | "trip_shares" | "category_id">[],
	me: string,
	limits: readonly TripLimit[],
): CategorySpending[] {
	const totals = new Map<string | null, number>(limits.map((l) => [l.category_id, 0]));
	for (const e of expenses) {
		const part = cents(myPart(e, me));
		if (part > 0) totals.set(e.category_id, (totals.get(e.category_id) ?? 0) + part);
	}
	return [...totals]
		.map(([categoryId, units]) => ({
			categoryId,
			spent: units / 100,
			limit: limits.find((l) => l.category_id === categoryId) ?? null,
		}))
		.sort((a, b) => b.spent - a.spent);
}

/** Il limite per tutto il viaggio; `null` per uno «al giorno» di un viaggio senza ritorno. */
export function limitTotal(limit: TripLimit, length: number | null): number | null {
	if (!limit.per_day) return limit.amount;
	return length === null ? null : (cents(limit.amount) * length) / 100;
}

/**
 * Quanto vale una barra piena, in euro: la cifra più grande fra spese e limiti. Una scala
 * sola per tutte le righe, o due categorie con la stessa spesa avrebbero barre diverse perché
 * una ha un limite.
 */
export function spendingScale(rows: readonly CategorySpending[], length: number | null): number {
	return Math.max(0, ...rows.flatMap((r) => [r.spent, (r.limit && limitTotal(r.limit, length)) ?? 0]));
}

/**
 * Se c'è qualcosa da confrontare: almeno due righe che contano nella scala. Una sola la riempie
 * sempre, e sembrerebbe un limite raggiunto. Un limite senza un totale e senza spese non conta.
 */
export function hasComparison(rows: readonly CategorySpending[], length: number | null): boolean {
	return rows.filter((r) => r.spent > 0 || (r.limit !== null && limitTotal(r.limit, length) !== null)).length > 1;
}

export interface SpendingColumn {
	/** Il primo giorno della colonna, e l'ultimo: lo stesso, se è un giorno solo. */
	from: string;
	to: string;
	spent: number;
}

export interface SpendingTimeline {
	columns: SpendingColumn[];
	/** Ciò che cade fuori dai giorni del viaggio: il volo pagato prima, un addebito dopo. */
	before: number;
	after: number;
}

/** Oltre un mese le colonne di un giorno non si leggono più: si va a settimane, poi a mesi. */
const MAX_DAYS = 31;
const MAX_WEEKS = 52;

function addDays(iso: string, days: number): string {
	// A mezzogiorno UTC: nessun cambio dell'ora sposta il giorno.
	const date = new Date(`${iso}T12:00:00Z`);
	date.setUTCDate(date.getUTCDate() + days);
	return date.toISOString().slice(0, 10);
}

/**
 * La mia parte giorno per giorno, dalla partenza al ritorno. Senza una data di ritorno si
 * arriva all'ultima spesa, o a oggi se è dopo.
 */
export function spendingByDay(
	expenses: readonly Pick<TripExpense, "kind" | "trip_shares" | "date">[],
	me: string,
	start: string,
	end: string | null,
	today: string,
): SpendingTimeline {
	const parts = expenses.map((e) => ({ day: e.date.slice(0, 10), units: cents(myPart(e, me)) })).filter((p) => p.units > 0);
	const last = end ?? parts.reduce((max, p) => (p.day > max ? p.day : max), today > start ? today : start);
	const days = daysBetweenISO(start, last) + 1;
	const size = days <= MAX_DAYS ? 1 : days <= MAX_WEEKS * 7 ? 7 : 28;

	const units = new Array<number>(Math.ceil(days / size)).fill(0);
	let before = 0;
	let after = 0;
	for (const p of parts) {
		if (p.day < start) before += p.units;
		else if (p.day > last) after += p.units;
		else units[Math.floor(daysBetweenISO(start, p.day) / size)] += p.units;
	}
	return {
		columns: units.map((u, i) => ({
			from: addDays(start, i * size),
			to: addDays(start, Math.min((i + 1) * size, days) - 1),
			spent: u / 100,
		})),
		before: before / 100,
		after: after / 100,
	};
}
