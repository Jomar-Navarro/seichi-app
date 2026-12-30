import { describe, expect, it } from "vitest";
import type { PlanRow, PlanType } from "./plan";
import { keptOf, planActuals, rowActual, sideActual, type ActualSource } from "./plan-actuals";

const move = (type: string, category_id: string | null, amount: number, trip = false): ActualSource => ({
	type,
	category_id,
	amount,
	trip_expense_id: trip ? "t1" : null,
});
const row = (type: PlanType, category_id: string | null, amount: number): PlanRow => ({
	id: `${type}-${category_id}`,
	side: type === "entrata" ? "soldi" : "voci",
	type,
	category_id,
	label: category_id ?? "libera",
	icon: null,
	amount,
	position: 0,
});
/** L'effettivo di una riga sola, coi movimenti dati. */
const one = (r: PlanRow, moves: ActualSource[], finished = false) => rowActual(r, sideActual(planActuals(moves), r.side, [r], finished));

describe("planActuals", () => {
	it("somma per categoria, al centesimo", () => {
		expect(planActuals([move("spesa", "a", 0.1), move("spesa", "a", 0.2), move("spesa", "b", 5)])).toEqual([
			{ type: "spesa", category_id: "a", amount: 0.3, trip: 0 },
			{ type: "spesa", category_id: "b", amount: 5, trip: 0 },
		]);
	});
	it("un disinvestimento si toglie dal suo investimento, anche sotto zero", () => {
		expect(planActuals([move("investimento", "etf", 150), move("disinvestimento", "etf", 200)])).toEqual([
			{ type: "investimento", category_id: "etf", amount: -50, trip: 0 },
		]);
	});
	it("la parte del viaggio resta dentro il totale", () => {
		expect(planActuals([move("spesa", "a", 100), move("spesa", "a", 64, true)])[0]).toMatchObject({ amount: 164, trip: 64 });
	});
	it("senza categoria, tipi diversi restano distinti", () => {
		expect(planActuals([move("spesa", null, 10), move("entrata", null, 20)])).toHaveLength(2);
	});
});

describe("sideActual", () => {
	const actuals = planActuals([
		move("entrata", "stipendio", 1850),
		move("spesa", "alimentari", 187.4),
		move("spesa", "salute", 38.5),
		move("abbonamento", null, 12),
		move("risparmio", null, 8),
	]);
	const rows = [row("entrata", "stipendio", 1850), row("spesa", "alimentari", 280)];

	it("il totale comprende ciò che è fuori dal piano", () => {
		const side = sideActual(actuals, "voci", rows, false);
		expect(side.total).toBe(245.9);
		expect(side.outside).toEqual([{ amount: 58.5, categories: ["salute", null] }]);
	});
	it("fuori dal piano il più grande viene per primo", () => {
		const some = planActuals([move("spesa", null, 3), move("spesa", "a", 7), move("spesa", "b", 5)]);
		expect(sideActual(some, "voci", [], false).outside[0].categories).toEqual(["a", "b", null]);
	});
	it("una vendita non prevista non nasconde le spese non previste", () => {
		const side = sideActual(planActuals([move("spesa", "salute", 300), move("disinvestimento", "etf", 1000)]), "voci", [], false);
		expect(side.outside).toEqual([
			{ amount: 300, categories: ["salute"] },
			{ amount: -1000, categories: ["etf"] },
		]);
		expect(side.total).toBe(-700);
	});
	it("le entrate non si mescolano con le voci", () => {
		expect(sideActual(actuals, "soldi", rows, false)).toMatchObject({ total: 1850, outside: [] });
	});
	it("un investimento comprato e venduto per intero non è fuori dal piano", () => {
		const flat = planActuals([move("investimento", "etf", 50), move("disinvestimento", "etf", 50)]);
		expect(sideActual(flat, "voci", [], false).outside).toEqual([]);
	});
});

describe("rowActual", () => {
	it("nel mese in corso dice quanto resta, o quanto manca", () => {
		expect(one(row("spesa", "a", 280), [move("spesa", "a", 187.4)])?.gap).toEqual({ kind: "left", amount: 92.6, warn: false });
		expect(one(row("risparmio", "a", 200), [move("risparmio", "a", 100)])?.gap).toEqual({ kind: "missing", amount: 100, warn: false });
		expect(one(row("entrata", "a", 120), [move("entrata", "a", 100)])?.gap).toEqual({ kind: "missing", amount: 20, warn: false });
	});
	it("nel mese in corso, senza movimenti, non ripete il previsto; a mese finito sì", () => {
		expect(one(row("entrata", "a", 120), [])).toEqual({ amount: 0, trip: 0, share: 0, gap: null });
		expect(one(row("entrata", "a", 120), [], true)?.gap).toEqual({ kind: "less", amount: 120, warn: true });
	});
	it("avverte se si spende di più o si incassa di meno, non se si mette via di più", () => {
		expect(one(row("spesa", "a", 60), [move("spesa", "a", 72.3)])?.gap).toEqual({ kind: "more", amount: 12.3, warn: true });
		expect(one(row("abbonamento", "a", 10), [move("abbonamento", "a", 11)])?.gap?.warn).toBe(true);
		expect(one(row("risparmio", "a", 10), [move("risparmio", "a", 11)])?.gap?.warn).toBe(false);
		expect(one(row("entrata", "a", 10), [move("entrata", "a", 11)])?.gap?.warn).toBe(false);
		expect(one(row("spesa", "a", 60), [move("spesa", "a", 41.2)], true)?.gap).toEqual({ kind: "less", amount: 18.8, warn: false });
	});
	it("preciso al centesimo non ha differenza", () => {
		expect(one(row("spesa", "a", 0.3), [move("spesa", "a", 0.1), move("spesa", "a", 0.2)])?.gap).toBeNull();
	});
	it("una riga a zero ha la barra piena appena si spende", () => {
		expect(one(row("spesa", "a", 0), [])?.share).toBe(0);
		expect(one(row("spesa", "a", 0), [move("spesa", "a", 5)])?.share).toBe(1);
	});
	it("una riga libera non prende i movimenti senza categoria", () => {
		expect(one(row("spesa", null, 40), [move("spesa", null, 40)])).toBeNull();
	});
});

describe("keptOf", () => {
	const kept = (moves: ActualSource[], finished: boolean) => {
		const all = planActuals(moves);
		return keptOf(sideActual(all, "soldi", [], finished), sideActual(all, "voci", [], finished));
	};
	it("toglie anche risparmi e investimenti, e può andare sotto zero", () => {
		expect(kept([move("entrata", "s", 1000), move("spesa", "a", 300.1), move("risparmio", "f", 200.2)], true)).toBe(499.7);
		expect(kept([move("spesa", "a", 32)], true)).toBe(-32);
	});
	it("solo a mese finito, e se un movimento c'è", () => {
		expect(kept([move("entrata", "s", 1000)], false)).toBeNull();
		expect(kept([], true)).toBeNull();
	});
});
