import { addDaysISO, daysBetweenISO } from "@/lib/dates";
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
			from: addDaysISO(start, i * size),
			to: addDaysISO(start, Math.min((i + 1) * size, days) - 1),
			spent: u / 100,
		})),
		before: before / 100,
		after: after / 100,
	};
}

/*
 * Il piano di un mese (#146, `docs/design/schede/pianifica.md`): le entrate che si aspettano e
 * le voci in cui si dividono. Non tocca né i movimenti né i budget, e nessun totale si salva.
 */

export type PlanType = "entrata" | "spesa" | "abbonamento" | "risparmio" | "investimento";
export type PlanSide = "soldi" | "voci";

/** I tipi delle voci, nell'ordine in cui si leggono le parti. */
export const PLAN_ITEM_TYPES = ["spesa", "abbonamento", "risparmio", "investimento"] as const;
export type PlanItemType = (typeof PLAN_ITEM_TYPES)[number];

export interface PlanRow {
	id: string;
	side: PlanSide;
	type: PlanType;
	category_id: string | null;
	/** Il nome della riga: della categoria se è collegata, scritto a mano se è libera. */
	label: string;
	/** L'icona della categoria; `null` per una riga libera. */
	icon: string | null;
	amount: number;
	position: number;
}

export interface PlanPart {
	type: PlanItemType;
	amount: number;
	/** `null` senza entrate. */
	percent: number | null;
	/** La parte per la barra, fra 0 e 1. */
	share: number | null;
}

export interface PlanSummary {
	income: number;
	planned: number;
	/** Entrate meno voci, col segno. */
	remaining: number;
	hasIncome: boolean;
	over: boolean;
	/** La cifra della card, sempre positiva: quanto resta, o di quanto si sfora. */
	figure: number;
	/** `null` senza entrate o oltre le entrate. */
	figurePercent: number | null;
	/** La parte di tutte le voci insieme: con `figurePercent` fa 100. `null` senza entrate. */
	plannedPercent: number | null;
	/** Solo i tipi che hanno voci. */
	parts: PlanPart[];
	/** La parte di ogni voce, per id. */
	rowPercent: Map<string, number | null>;
}

/** Percentuali intere che sommano a 100 (resto maggiore); a parità di resto, l'ultima. */
function percentages(values: number[]): number[] {
	const total = values.reduce((sum, v) => sum + v, 0);
	if (total <= 0) return values.map(() => 0);
	const floors = values.map((v) => Math.floor((v * 100) / total));
	const order = values.map((v, i) => ({ i, rest: (v * 100) % total })).sort((a, b) => b.rest - a.rest || b.i - a.i);
	let missing = 100 - floors.reduce((sum, v) => sum + v, 0);
	for (const { i } of order) {
		if (missing <= 0) break;
		floors[i] += 1;
		missing -= 1;
	}
	return floors;
}

export function planSummary(rows: readonly PlanRow[]): PlanSummary {
	const total = (list: readonly PlanRow[]) => list.reduce((sum, r) => sum + cents(r.amount), 0);
	const items = rows.filter((r) => r.side === "voci");
	const income = total(rows.filter((r) => r.side === "soldi"));
	const planned = total(items);
	const remaining = income - planned;
	const hasIncome = income > 0;
	const over = hasIncome && remaining < 0;
	const base = over ? planned : income;

	/* Ciò che resta chiude il 100, tranne quando si sfora. */
	const percentOf = (values: number[]) => {
		if (!hasIncome) return values.map(() => null);
		return percentages(over ? values : [...values, remaining]).slice(0, values.length);
	};

	const types = PLAN_ITEM_TYPES.filter((type) => items.some((r) => r.type === type));
	const amounts = types.map((type) => total(items.filter((r) => r.type === type)));
	const all = !hasIncome || over ? null : percentages([...amounts, remaining]);
	const partPercent = all ? all.slice(0, amounts.length) : percentOf(amounts);
	const rowValues = percentOf(items.map((r) => cents(r.amount)));

	return {
		income: income / 100,
		planned: planned / 100,
		remaining: remaining / 100,
		hasIncome,
		over,
		figure: Math.abs(remaining) / 100,
		figurePercent: all ? all[amounts.length] : null,
		plannedPercent: all ? 100 - all[amounts.length] : over ? 100 : null,
		parts: types.map((type, i) => ({
			type,
			amount: amounts[i] / 100,
			percent: partPercent[i],
			share: hasIncome ? amounts[i] / base : null,
		})),
		rowPercent: new Map(items.map((r, i) => [r.id, rowValues[i]])),
	};
}

/** Le righe con `draft` al posto di quella con lo stesso id, o in più: la frase viva. */
export function withRow(rows: readonly PlanRow[], draft: PlanRow): PlanRow[] {
	return rows.some((r) => r.id === draft.id) ? rows.map((r) => (r.id === draft.id ? draft : r)) : [...rows, draft];
}

/** Una ricorrente con le volte che cade nel mese del piano (`occurrencesInMonth()`). */
export interface PlanRule {
	id: string;
	category_id: string | null;
	type: PlanType;
	amount: number;
	notes: string | null;
	times: number;
}

/** Un budget di categoria in vigore nel mese del piano. */
export interface PlanBudget {
	category_id: string;
	period: "settimanale" | "mensile" | "annuale";
	amount: number;
}

export interface PlanAddition {
	/** La categoria, o la regola per una riga libera: da qui viene l'id della riga. */
	origin: string;
	side: PlanSide;
	type: PlanType;
	category_id: string | null;
	label: string;
	amount: number;
}

const FREE_NAME_MAX = 50;
const cut = (text: string) => [...text.trim()].slice(0, FREE_NAME_MAX).join("");

/** Una riga libera si riconosce da tipo e nome: copiata dal mese prima, ha un altro id. */
export const freeKey = (type: PlanType, label: string) => `${type} ${label.trim().toLowerCase()}`;

/**
 * «Compila da ricorrenti e budget»: le righe che mancano. Mai una categoria già nel piano.
 * `sources` conta ciò da cui si poteva partire, e distingue «non manca niente» da «non c'è niente».
 */
export function planFromSources({
	rules,
	budgets,
	present,
	presentFree,
	categories,
	typeNames,
}: {
	rules: readonly PlanRule[];
	budgets: readonly PlanBudget[];
	/** Le categorie che nel piano ci sono già. */
	present: ReadonlySet<string>;
	/** Le righe libere che ci sono già, come `freeKey()`. */
	presentFree: ReadonlySet<string>;
	categories: ReadonlyMap<string, string>;
	typeNames: Record<PlanType, string>;
}): { additions: PlanAddition[]; skipped: string[]; sources: number } {
	const due = rules.filter((r) => r.times > 0);
	const monthly = budgets.filter((b) => b.period === "mensile" && categories.has(b.category_id));
	const byCategory = new Map<string, PlanAddition & { units: number }>();
	const free: PlanAddition[] = [];

	const push = (category: string, type: PlanType, units: number) => {
		const found = byCategory.get(category);
		if (found) found.units += units;
		else
			byCategory.set(category, {
				origin: category,
				side: type === "entrata" ? "soldi" : "voci",
				type,
				category_id: category,
				label: cut(categories.get(category) ?? typeNames[type]),
				amount: 0,
				units,
			});
	};

	for (const b of monthly) if (!present.has(b.category_id)) push(b.category_id, "spesa", cents(b.amount));
	const budgeted = new Set(monthly.map((b) => b.category_id));
	for (const r of due) {
		const units = cents(r.amount) * r.times;
		if (r.category_id === null) {
			const label = cut(r.notes ?? "") || typeNames[r.type];
			if (presentFree.has(freeKey(r.type, label))) continue;
			free.push({
				origin: r.id,
				side: r.type === "entrata" ? "soldi" : "voci",
				type: r.type,
				category_id: null,
				label,
				amount: units / 100,
			});
		} else if (!present.has(r.category_id) && !budgeted.has(r.category_id)) push(r.category_id, r.type, units);
	}

	const skipped = budgets
		.filter((b) => b.period !== "mensile" && !present.has(b.category_id) && !byCategory.has(b.category_id))
		.flatMap((b) => categories.get(b.category_id) ?? [])
		.sort((a, b) => a.localeCompare(b));

	const linked = [...byCategory.values()].map(({ units, ...row }) => ({ ...row, amount: units / 100 }));
	return { additions: [...linked, ...free], skipped, sources: due.length + monthly.length };
}

export interface BudgetChange {
	categoryId: string;
	name: string;
	amount: number;
	/** `null`: la categoria non ha un budget. */
	before: PlanBudget | null;
	kind: "new" | "changed" | "same";
}

/**
 * «Usa come budget»: il confronto fra le righe di spesa collegate e i budget in vigore. Ciò che
 * non diventa budget torna a parte, con il suo tipo (`null` = riga libera di spesa).
 */
export function budgetComparison(
	rows: readonly PlanRow[],
	limits: readonly PlanBudget[],
): { changes: BudgetChange[]; left: { name: string; type: PlanItemType | null }[] } {
	const changes: BudgetChange[] = [];
	const left: { name: string; type: PlanItemType | null }[] = [];
	for (const row of rows) {
		if (row.type === "entrata") continue;
		if (row.type !== "spesa") left.push({ name: row.label, type: row.type });
		else if (row.category_id === null) left.push({ name: row.label, type: null });
		else if (cents(row.amount) > 0) {
			const before = limits.find((l) => l.category_id === row.category_id) ?? null;
			const same = before?.period === "mensile" && cents(before.amount) === cents(row.amount);
			changes.push({
				categoryId: row.category_id,
				name: row.label,
				amount: row.amount,
				before,
				kind: before === null ? "new" : same ? "same" : "changed",
			});
		}
	}
	return { changes, left };
}

/** Il limite da dire sotto una riga: solo se è di una spesa collegata e differisce dal piano. */
export function otherLimit(row: PlanRow, limits: readonly PlanBudget[]): PlanBudget | null {
	if (row.type !== "spesa" || row.category_id === null) return null;
	const limit = limits.find((l) => l.category_id === row.category_id);
	if (!limit || (limit.period === "mensile" && cents(limit.amount) === cents(row.amount))) return null;
	return limit;
}

/** Il mese dell'indirizzo, `YYYY-MM`; `null` se non lo è. */
export function planMonth(value: unknown): string | null {
	return typeof value === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(value) ? value : null;
}

/**
 * L'ultimo giorno del mese, `YYYY-MM-DD`. Non solleva nemmeno con un anno assurdo: `planMonth()` lo
 * accetta, e a rifiutarlo è la lettura.
 */
export function lastDayOf(month: string): string {
	const [year, m] = month.split("-").map(Number);
	return `${month}-${String(new Date(year, m, 0).getDate()).padStart(2, "0")}`;
}

export function shiftMonth(month: string, delta: number): string {
	const [year, m] = month.split("-").map(Number);
	const index = year * 12 + (m - 1) + delta;
	return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;
}
