import { describe, expect, it } from "vitest";

import { riepilogoInvestimenti, type InvestmentRow } from "./investments";

/*
 * Il capitale versato e le sue due divisioni (30i). I numeri sono quelli della
 * scheda di Investimenti: quattro posizioni, di cui due della stessa tipologia.
 */

/** Il 24 novembre 2026 a mezzogiorno, il giorno della scheda. */
const NOW = new Date(2026, 10, 24, 12);

const CATEGORIES: Record<string, { name: string; icon: string }> = {
	etf: { name: "ETF", icon: "TrendingUp" },
	btp: { name: "BTP Italia", icon: "Landmark" },
	emergenti: { name: "ETF emergenti", icon: "Globe" },
	bitcoin: { name: "Bitcoin", icon: "Bitcoin" },
	azioni: { name: "Azioni", icon: "BarChart2" },
};

const row = (category_id: string | null, amount: number, more: Partial<InvestmentRow> = {}): InvestmentRow => ({
	category_id,
	amount,
	type: "investimento",
	investment_type: null,
	date: "2026-02-10T12:00:00",
	categories: category_id ? CATEGORIES[category_id] : null,
	...more,
});
const sale = (category_id: string | null, amount: number, more: Partial<InvestmentRow> = {}) =>
	row(category_id, amount, { type: "disinvestimento", ...more });

const QUATTRO: InvestmentRow[] = [
	row("etf", 1800, { investment_type: "etf" }),
	row("btp", 900, { investment_type: "obbligazioni" }),
	row("emergenti", 600, { investment_type: "etf" }),
	row("bitcoin", 300, { investment_type: "crypto" }),
];

const riepilogo = (rows: InvestmentRow[]) => riepilogoInvestimenti(rows, NOW);
const posizioni = (rows: InvestmentRow[]) =>
	riepilogo(rows).positions.map((p) => [p.name, p.total, p.share?.percent ?? null, p.investment_type]);
const tipologie = (rows: InvestmentRow[]) => riepilogo(rows).byType.map((s) => [s.type, s.total, s.share?.percent ?? null]);

describe("riepilogoInvestimenti", () => {
	it("due divisioni dello stesso capitale, ognuna con le sue parti", () => {
		expect(riepilogo(QUATTRO).total).toBe(3600);
		expect(posizioni(QUATTRO)).toEqual([
			["ETF", 1800, 50, "etf"],
			["BTP Italia", 900, 25, "obbligazioni"],
			["ETF emergenti", 600, 17, "etf"],
			["Bitcoin", 300, 8, "crypto"],
		]);
		expect(tipologie(QUATTRO)).toEqual([
			["etf", 2400, 67],
			["obbligazioni", 900, 25],
			["crypto", 300, 8],
		]);
	});

	it("una vendita toglie capitale alla sua posizione (#52)", () => {
		const rows = [row("etf", 501), sale("etf", 199)];
		expect(riepilogo(rows).total).toBe(302);
		expect(posizioni(rows)).toEqual([["ETF", 302, null, null]]);
	});

	it("una posizione negativa si mostra in fondo, e non sposta le parti delle altre", () => {
		const rows = [sale("azioni", 620, { investment_type: "azioni" }), row("azioni", 500, { investment_type: "azioni" }), ...QUATTRO];
		expect(riepilogo(rows).total).toBe(3480);
		expect(posizioni(rows).map(([name, , percent]) => [name, percent])).toEqual([
			["ETF", 50],
			["BTP Italia", 25],
			["ETF emergenti", 17],
			["Bitcoin", 8],
			["Azioni", null],
		]);
		expect(tipologie(rows).at(-1)).toEqual(["azioni", -120, null]);
	});

	it("l'unica parte positiva non ha una parte: il 100% non dice niente", () => {
		expect(posizioni([row("etf", 300)])).toEqual([["ETF", 300, null, null]]);
		expect(posizioni([row("etf", 300), sale("azioni", 50)]).map((p) => p[2])).toEqual([null, null]);
	});

	it("mai «0%» accanto a un capitale, mai «100%» accanto a un altro", () => {
		const r = riepilogo([row("etf", 10000), row("bitcoin", 10)]);
		expect(r.positions.map((p) => p.share?.percent)).toEqual([99, 1]);
		// La barra invece disegna il rapporto vero.
		expect(r.positions[1].share?.ratio).toBeCloseTo(10 / 10010, 10);
	});

	it("i residui della virgola mobile non fanno una posizione negativa", () => {
		const r = riepilogo([row("etf", 100.1), row("etf", 200.2), sale("etf", 300.3)]);
		expect(Object.is(r.positions[0].total, 0)).toBe(true);
		expect(Object.is(r.total, 0)).toBe(true);
	});

	it("una tipologia mista non ne dichiara nessuna (#56)", () => {
		const rows = [row("etf", 100, { investment_type: "etf" }), row("etf", 50, { investment_type: "crypto" })];
		expect(posizioni(rows)[0][3]).toBeNull();
		// E la divisione per tipologia le dice tutte e due (#61).
		expect(tipologie(rows)).toEqual([["etf", 100, 67], ["crypto", 50, 33]]);
	});

	it("sconosciuta non è diversa: un acquisto a mano non toglie la tipologia", () => {
		const rows = [row("etf", 100, { investment_type: "etf" }), row("etf", 50)];
		expect(posizioni(rows)[0][3]).toBe("etf");
		expect(tipologie(rows).map(([type]) => type)).toEqual(["etf", "altro"]);
		// Lo stesso per «altro» scritto dall'import, che non ha riconosciuto l'asset.
		const daImport = [row("etf", 100, { investment_type: "etf" }), row("etf", 50, { investment_type: "altro" })];
		expect(posizioni(daImport)[0][3]).toBe("etf");
		expect(posizioni([row("etf", 50, { investment_type: "altro" })])[0][3]).toBeNull();
	});

	it("un valore fuori elenco è «altro», non una tipologia col testo del database", () => {
		// La colonna è un varchar senza vincolo. `constructor` c'è in ogni oggetto:
		// cercato in una mappa di nomi, tornerebbe una funzione.
		const rows = ["ETF", "bond", "constructor"].map((investment_type) => row("etf", 100, { investment_type }));
		expect(tipologie(rows).map(([type]) => type)).toEqual(["altro"]);
		expect(posizioni(rows)[0][3]).toBeNull();
	});

	it("i movimenti senza categoria sono una posizione sola (#121)", () => {
		const r = riepilogo([row(null, 200), row(null, 100), row("etf", 50)]);
		expect(r.positions.map((p) => [p.category_id, p.name, p.icon, p.total])).toEqual([
			[null, null, null, 300],
			["etf", "ETF", "TrendingUp", 50],
		]);
	});

	it("gli acquisti del mese sono quelli della home: senza le vendite, nei confini del mese", () => {
		// Il fuso dei test è Roma e la data del database si legge in UTC: il primo
		// novembre a Roma comincia alle 23:00 UTC del 31 ottobre.
		const rows = [
			row("etf", 1, { date: "2026-10-31T22:59:59" }),
			row("etf", 20, { date: "2026-10-31T23:00:00" }),
			row("etf", 300, { date: "2026-11-21T09:00:00" }),
			sale("etf", 70, { date: "2026-11-22T09:00:00" }),
			row("etf", 4000, { date: "2026-11-30T22:59:59" }),
			row("etf", 50000, { date: "2026-11-30T23:00:00" }),
		];
		expect(riepilogo(rows).acquistiMese).toBe(4320);
		expect(riepilogo([row("etf", 100)]).acquistiMese).toBe(0);
	});

	it("senza movimenti non c'è niente da dividere", () => {
		expect(riepilogo([])).toEqual({ total: 0, acquistiMese: 0, positions: [], byType: [] });
	});
});
