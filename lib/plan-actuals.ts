import type { PlanRow, PlanSide, PlanType } from "@/lib/plan";
import { alCentesimo } from "@/lib/totals";
import { categoryTypeFor } from "@/lib/transaction-utils";

/*
 * Ciò che è entrato e uscito davvero nel mese di un piano (#146), accanto al previsto. Funzioni
 * pure, senza testo. Niente si salva: si somma a ogni lettura, dai movimenti di tutti i conti.
 */

/** Quanto si è mosso in una categoria. Mai due voci con lo stesso tipo e la stessa categoria. */
export interface PlanActual {
	type: PlanType;
	/** `null`: movimenti senza categoria. */
	category_id: string | null;
	/** Gli investimenti sono al netto dei disinvestimenti: può essere negativo. */
	amount: number;
	/** La parte che viene dalle spese di un viaggio. */
	trip: number;
}

export interface ActualSource {
	type: string;
	amount: number;
	category_id: string | null;
	trip_expense_id: string | null;
}

/** I tipi di movimento che un piano conosce: un trasferimento sposta denaro, e non c'è. */
export const PLAN_MOVEMENT_TYPES = ["entrata", "spesa", "abbonamento", "risparmio", "investimento", "disinvestimento"] as const;

/**
 * ⚠️ La chiave è il tipo del movimento con la categoria, non la categoria sola: Analisi somma per
 * tipo, e le due pagine devono dire lo stesso numero.
 */
export function planActuals(rows: readonly ActualSource[]): PlanActual[] {
	const found = new Map<string, PlanActual>();
	for (const row of rows) {
		const type = categoryTypeFor(row.type) as PlanType;
		const key = `${type} ${row.category_id}`;
		const entry = found.get(key) ?? { type, category_id: row.category_id, amount: 0, trip: 0 };
		const amount = row.type === "disinvestimento" ? -row.amount : row.amount;
		entry.amount += amount;
		if (row.trip_expense_id !== null) entry.trip += amount;
		found.set(key, entry);
	}
	return [...found.values()].map((e) => ({ ...e, amount: alCentesimo(e.amount), trip: alCentesimo(e.trip) }));
}

/** L'effettivo di un lato del piano. */
export interface SideActual {
	entries: PlanActual[];
	/** Il mese è finito: ciò che manca non arriverà più. */
	finished: boolean;
	/** Tutto ciò che si è mosso, anche fuori dal piano. */
	total: number;
	/**
	 * Ciò che si è mosso in categorie che nel piano non ci sono. Ciò che è rientrato da una vendita
	 * sta in una voce sua: tolto dalle spese non previste, le nasconderebbe.
	 */
	outside: { amount: number; categories: (string | null)[] }[];
}

export function sideActual(actuals: readonly PlanActual[], side: PlanSide, rows: readonly PlanRow[], finished: boolean): SideActual {
	const entries = actuals.filter((a) => (a.type === "entrata") === (side === "soldi") && a.amount !== 0);
	// Il più grande per primo: le righe arrivano in ordine di id, che è casuale.
	const unplanned = entries.filter((a) => !rows.some((r) => isOf(a, r))).sort((a, b) => Math.abs(b.amount) - Math.abs(a.amount));
	const outside = [unplanned.filter((a) => a.amount > 0), unplanned.filter((a) => a.amount < 0)].filter((list) => list.length > 0);
	const sum = (list: readonly PlanActual[]) => alCentesimo(list.reduce((total, a) => total + a.amount, 0));
	return {
		entries,
		finished,
		total: sum(entries),
		outside: outside.map((list) => ({ amount: sum(list), categories: [...new Set(list.map((a) => a.category_id))] })),
	};
}

const isOf = (actual: PlanActual, row: PlanRow) =>
	row.category_id !== null && actual.category_id === row.category_id && actual.type === row.type;

export interface RowActual {
	amount: number;
	trip: number;
	/** La parte del previsto, per la barra: oltre 1 se l'ha superato. */
	share: number;
	/**
	 * Quanto dista dal previsto, e come si dice: `more` in più, `less` in meno a mese finito,
	 * `left` ciò che si può ancora spendere, `missing` ciò che deve ancora arrivare. `null` se
	 * coincide, o se nel mese in corso non si è ancora mosso niente: ripeterebbe il previsto.
	 */
	gap: { kind: "more" | "less" | "left" | "missing"; amount: number; warn: boolean } | null;
}

/** L'effettivo di una riga; `null` per una riga libera, di cui non si sa quali movimenti siano. */
export function rowActual(row: PlanRow, side: SideActual): RowActual | null {
	if (row.category_id === null) return null;
	const found = side.entries.find((a) => isOf(a, row));
	const amount = found?.amount ?? 0;
	return {
		amount,
		trip: found?.trip ?? 0,
		share: row.amount > 0 ? amount / row.amount : amount > 0 ? 1 : 0,
		gap: gapOf(row, amount, side.finished),
	};
}

function gapOf(row: PlanRow, amount: number, finished: boolean): RowActual["gap"] {
	const missing = alCentesimo(row.amount - amount);
	const spending = row.type === "spesa" || row.type === "abbonamento";
	if (missing === 0) return null;
	// Mettere da parte o incassare più del previsto non è un avviso.
	if (missing < 0) return { kind: "more", amount: -missing, warn: spending };
	if (finished) return { kind: "less", amount: missing, warn: row.type === "entrata" };
	if (amount === 0) return null;
	return { kind: spending ? "left" : "missing", amount: missing, warn: false };
}

/** Le entrate meno tutto il resto, a mese finito; `null` prima, o se nel mese non c'è un movimento. */
export function keptOf(income: SideActual, items: SideActual): number | null {
	if (!income.finished || income.entries.length + items.entries.length === 0) return null;
	return alCentesimo(income.total - items.total);
}
