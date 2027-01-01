import { describe, expect, it } from "vitest";

import {
	ANALYTICS_PERIODS,
	analyticsReadWindow,
	categorieAConfronto,
	comparisonStart,
	flowSummary,
	heatLevel,
	spesePerCategoria,
	spesePerGiorno,
	TRANSACTION_PERIOD_OF,
	trendLabels,
	type AnalyticsRow,
	type SpendingRow,
} from "./analytics";
import { periodWindow } from "./transaction-utils";

/* Martedì 24 novembre 2026, come nel mockup approvato. */
const NOW = new Date(2026, 10, 24, 18, 0);

const row = (date: string, type: string, amount: number): AnalyticsRow => ({ date: `${date}T00:00:00`, type, amount });

/** I movimenti della scheda: novembre fa +1.343,68, dal 1° al 24 ottobre +1.010. */
const NOVEMBRE = [
	row("2026-11-01", "entrata", 1950),
	row("2026-11-18", "entrata", 200),
	row("2026-11-10", "spesa", 678.85),
	row("2026-11-23", "spesa", 2.2),
	row("2026-11-24", "spesa", 61.3),
	row("2026-11-05", "abbonamento", 51.98),
	row("2026-11-22", "abbonamento", 11.99),
];
const OTTOBRE = [
	row("2026-10-01", "entrata", 1950),
	row("2026-10-24", "spesa", 940),
	// Dopo il 24: nel mese intero ci sono, nel confronto no.
	row("2026-10-25", "spesa", 140),
];

describe("flowSummary — il flusso, le sue parti e il confronto (30j)", () => {
	it("il mese della scheda: le parti, il flusso e la differenza in denaro a parità di giorni", () => {
		const { totals, difference } = flowSummary("mese", [...OTTOBRE, ...NOVEMBRE], NOW);
		expect(totals).toEqual({ entrate: 2150, spese: 742.35, abbonamenti: 63.97, uscite: 806.32, flusso: 1343.68 });
		// Col mese intero sarebbe 473,68; contando un giorno in meno, −606,32.
		expect(difference).toBe(333.68);
	});

	it("risparmi, investimenti e trasferimenti non spostano niente", () => {
		const moved = ["risparmio", "investimento", "trasferimento", "disinvestimento"].map((type) => row("2026-11-12", type, 5000));
		expect(flowSummary("mese", [...NOVEMBRE, ...moved], NOW).totals.flusso).toBe(1343.68);
	});

	it("con un movimento già registrato più avanti, il confronto arriva fin lì (#121)", () => {
		// La spesa del 27 sta nel flusso: il tratto di ottobre arriva al 27 e prende i 140 del 25.
		const rows = [...OTTOBRE, ...NOVEMBRE, row("2026-11-27", "spesa", 100)];
		expect(flowSummary("mese", rows, NOW).difference).toBe(373.68);
	});

	it("un movimento alla mezzanotte del primo del mese sta in un mese solo, il suo", () => {
		// Il database tiene l'ora in UTC: le 23 del 31 ottobre sono la mezzanotte del
		// 1° novembre a Roma. Letta nel fuso del processo finirebbe in ottobre, e
		// con un confine in fondo compreso conterebbe due volte.
		const midnight = { date: "2026-10-31T23:00:00", type: "spesa", amount: 50 };
		const { totals, difference, trend } = flowSummary("mese", [midnight], NOW);
		expect(totals.spese).toBe(50);
		expect(difference).toBe(-50);
		expect(trend.slice(-2).map((p) => p.uscite)).toEqual([0, 50]);
	});

	it("il 31 marzo si confronta con tutto febbraio, e non di più", () => {
		const rows = [
			row("2026-02-28", "spesa", 10),
			row("2026-03-01", "spesa", 100),
			row("2026-03-31", "spesa", 1000),
		];
		expect(flowSummary("mese", rows, new Date(2026, 2, 31)).difference).toBe(-1090);
	});

	it("la settimana: sette giorni contro i sette prima", () => {
		const prima = [
			// L'11 è il primo dei sette prima, il 10 è fuori dalle due finestre.
			row("2026-11-10", "spesa", 5000),
			row("2026-11-11", "spesa", 100),
			row("2026-11-17", "spesa", 41.6),
		];
		const rows = [...prima, ...NOVEMBRE.filter((r) => r.date >= "2026-11-18")];
		const week = flowSummary("settimana", rows, NOW);
		expect(week.totals).toEqual({ entrate: 200, spese: 63.5, abbonamenti: 11.99, uscite: 75.49, flusso: 124.51 });
		expect(week.difference).toBe(266.11);
		expect(week.trend.map((p) => p.entrate)).toEqual([200, 0, 0, 0, 0, 0, 0]);
		expect(week.trend.map((p) => p.uscite)).toEqual([0, 0, 0, 0, 11.99, 2.2, 61.3]);
	});

	it("un movimento della settimana prossima non è negli ultimi sette giorni", () => {
		const rows = [...NOVEMBRE, row("2026-11-25", "entrata", 900)];
		expect(flowSummary("settimana", rows, NOW).totals.entrate).toBe(200);
		expect(flowSummary("mese", rows, NOW).totals.entrate).toBe(3050);
	});

	it("l'anno si confronta fino allo stesso giorno dell'anno prima", () => {
		const rows = [
			row("2025-11-24", "spesa", 30),
			row("2025-11-25", "spesa", 7000),
			row("2026-02-02", "entrata", 500),
		];
		const year = flowSummary("anno", rows, NOW);
		expect(year.totals.flusso).toBe(500);
		expect(year.difference).toBe(530);
		expect(year.trend).toHaveLength(12);
		// Si apre sul mese in corso, non su dicembre, che deve ancora venire.
		expect(year.currentPoint).toBe(10);
	});

	it("con un periodo prima vuoto la differenza è tutto il flusso (tavola 7)", () => {
		expect(flowSummary("mese", [row("2026-11-23", "spesa", 2.2)], NOW).difference).toBe(-2.2);
	});

	it("un flusso in pari è zero, non un residuo col segno", () => {
		const rows = [row("2026-11-01", "entrata", 300.3), row("2026-11-02", "spesa", 100.1), row("2026-11-03", "spesa", 200.2)];
		const { totals, difference } = flowSummary("mese", rows, NOW);
		expect(Object.is(totals.flusso, 0)).toBe(true);
		expect(Object.is(difference, 0)).toBe(true);
	});
});

describe("flowSummary — il grafico", () => {
	it("sei mesi, l'ultimo è quello in corso e fa il numero in cima", () => {
		const { trend, currentPoint, totals } = flowSummary("mese", [...OTTOBRE, ...NOVEMBRE], NOW);
		expect(trend.map((p) => p.start.getMonth())).toEqual([5, 6, 7, 8, 9, 10]);
		expect(trend[4]).toMatchObject({ entrate: 1950, uscite: 1080 });
		expect(currentPoint).toBe(5);
		expect(trend[5]).toMatchObject({ entrate: totals.entrate, uscite: totals.uscite });
	});

	it("i sei mesi a cavallo dell'anno", () => {
		const { trend } = flowSummary("mese", [], new Date(2027, 1, 10));
		expect(trend.map((p) => `${p.start.getFullYear()}-${p.start.getMonth() + 1}`)).toEqual([
			"2026-9", "2026-10", "2026-11", "2026-12", "2027-1", "2027-2",
		]);
	});

	it("«tutto» va dal primo all'ultimo anno con un movimento", () => {
		const rows = [row("2024-03-01", "spesa", 10), row("2026-05-01", "entrata", 40)];
		const all = flowSummary("tutto", rows, NOW);
		expect(all.trend.map((p) => p.start.getFullYear())).toEqual([2024, 2025, 2026]);
		expect(all.difference).toBeNull();
		expect(all.currentPoint).toBe(2);
	});

	it("«tutto» conta anche un movimento dell'anno prossimo, e si apre su quest'anno", () => {
		// Movimenti, senza confini, lo elenca: la cifra che lo apre deve contarlo.
		const all = flowSummary("tutto", [...NOVEMBRE, row("2027-01-05", "spesa", 600)], NOW);
		expect(all.totals.flusso).toBe(743.68);
		expect(all.trend.map((p) => p.start.getFullYear())).toEqual([2026, 2027]);
		expect(all.currentPoint).toBe(0);
	});

	it("«tutto» senza movimenti è quest'anno, a zero", () => {
		const all = flowSummary("tutto", [], NOW);
		expect(all.trend).toEqual([{ start: new Date(2026, 0, 1), entrate: 0, uscite: 0 }]);
		expect(all.currentPoint).toBe(0);
	});

	it.each(ANALYTICS_PERIODS)("%s: le colonne del periodo sommano il flusso in cima", (periodo) => {
		const rows = [...OTTOBRE, ...NOVEMBRE];
		const { trend, totals } = flowSummary(periodo, rows, NOW);
		const { from } = periodWindow(TRANSACTION_PERIOD_OF[periodo], NOW);
		const inside = trend.filter((p) => !from || p.start >= from);
		const sum = (k: "entrate" | "uscite") => inside.reduce((acc, p) => acc + p[k], 0);
		expect(sum("entrate")).toBeCloseTo(totals.entrate, 6);
		expect(sum("uscite")).toBeCloseTo(totals.uscite, 6);
	});
});

describe("analyticsReadWindow", () => {
	it.each(ANALYTICS_PERIODS)("%s: si leggono abbastanza righe per il periodo e per il suo confronto", (periodo) => {
		const read = analyticsReadWindow(periodo, NOW);
		const shown = periodWindow(TRANSACTION_PERIOD_OF[periodo], NOW);
		expect(read.to).toEqual(shown.to);
		if (shown.from) expect(read.from!.getTime()).toBeLessThan(shown.from.getTime());
		else expect(read.from).toBeNull();
	});

	it("da dove comincia ognuno", () => {
		expect(analyticsReadWindow("settimana", NOW).from).toEqual(new Date(2026, 10, 11));
		expect(analyticsReadWindow("mese", NOW).from).toEqual(new Date(2026, 5, 1));
		expect(analyticsReadWindow("anno", NOW).from).toEqual(new Date(2025, 0, 1));
	});
});

describe("trendLabels — i nomi delle colonne", () => {
	it("in italiano, con la maiuscola solo dove comincia una riga", () => {
		expect(trendLabels("mese", new Date(2026, 10, 1), "it")).toEqual({ short: "nov", mini: "N", long: "Novembre" });
		expect(trendLabels("settimana", new Date(2026, 10, 24), "it")).toEqual({ short: "mar", mini: "mar", long: "Martedì 24 novembre" });
		expect(trendLabels("tutto", new Date(2026, 0, 1), "it")).toEqual({ short: "2026", mini: "26", long: "2026" });
	});

	it("in inglese", () => {
		expect(trendLabels("anno", new Date(2026, 10, 1), "en")).toEqual({ short: "Nov", mini: "N", long: "November" });
		expect(trendLabels("settimana", new Date(2026, 10, 24), "en").long).toBe("Tuesday 24 November");
	});
});

describe("spesePerGiorno — il calendario del mese (#168)", () => {
	const at = (days: { date: string; total: number }[], date: string) => days.find((d) => d.date === date)?.total;

	it("ogni giorno del mese, zeri compresi, e la somma è la parte Spese del vetro", () => {
		const rows = [...OTTOBRE, ...NOVEMBRE, row("2026-11-24", "spesa", 0.1), row("2026-11-24", "spesa", 0.2)];
		const days = spesePerGiorno(rows, NOW);
		expect(days).toHaveLength(30);
		expect([days[0].date, days[29].date]).toEqual(["2026-11-01", "2026-11-30"]);
		expect(at(days, "2026-11-10")).toBe(678.85);
		expect(at(days, "2026-11-24")).toBe(61.6);
		// Entrate e abbonamenti non sono spese.
		expect([at(days, "2026-11-18"), at(days, "2026-11-05")]).toEqual([0, 0]);
		const sum = Math.round(days.reduce((n, d) => n + d.total, 0) * 100) / 100;
		expect(sum).toBe(flowSummary("mese", rows, NOW).totals.spese);
	});

	it("i movimenti ai due confini del mese stanno nel loro giorno, e in uno solo", () => {
		// A Roma: la mezzanotte del 1° novembre, l'ultimo minuto del 30, la mezzanotte del 1° dicembre.
		const rows = ["2026-10-31T23:00:00", "2026-11-30T22:59:00", "2026-11-30T23:00:00"].map((date, i) => ({
			date,
			type: "spesa",
			amount: 10 ** i,
		}));
		const days = spesePerGiorno(rows, NOW);
		expect(days[0].total).toBe(1);
		expect(days[29].total).toBe(10);
		expect(days.reduce((n, d) => n + d.total, 0)).toBe(11);
	});

	it("il mese del cambio dell'ora ha trentun giorni diversi, e febbraio i suoi", () => {
		const march = spesePerGiorno([], new Date(2026, 2, 10));
		expect(new Set(march.map((d) => d.date)).size).toBe(31);
		expect(spesePerGiorno([], new Date(2028, 1, 10))).toHaveLength(29);
	});
});

describe("heatLevel", () => {
	it("zero non ha colore, il più caro ha l'ultimo gradino, e una spesa piccola si vede", () => {
		expect([0, 0.01, 100].map((v) => heatLevel(v, 100))).toEqual([0, 1, 4]);
		expect(heatLevel(0, 0)).toBe(0);
	});

	it("i gradini cominciano a 1/16, 1/4 e 9/16 del massimo", () => {
		expect([6.25, 6.3, 25, 25.1, 56.25, 56.3].map((v) => heatLevel(v, 100))).toEqual([1, 2, 2, 3, 3, 4]);
	});
});

describe("spesePerCategoria", () => {
	const spesa = (category_id: string | null, amount: number, name = category_id ?? ""): SpendingRow => ({
		category_id,
		amount,
		categories: category_id ? { name, icon: "Car" } : null,
	});

	it("dalla più grande, con la sua parte del totale", () => {
		const result = spesePerCategoria([spesa("a", 100), spesa("b", 200), spesa("a", 100.5), spesa("c", 99.5)]);
		expect(result.map((c) => [c.category_id, c.total, c.share?.percent])).toEqual([
			["a", 200.5, 40],
			["b", 200, 40],
			["c", 99.5, 20],
		]);
	});

	it("le spese senza categoria hanno la loro riga, anche accanto a una categoria con quel nome (#121)", () => {
		const result = spesePerCategoria([spesa(null, 30), spesa("x", 70, "Senza categoria"), spesa(null, 5)]);
		expect(result).toHaveLength(2);
		expect(result[1]).toMatchObject({ category_id: null, name: null, total: 35 });
	});

	it("la differenza col tratto prima, per categoria e al centesimo (#168)", () => {
		const now = [spesa("a", 100.1), spesa("a", 200.2), spesa("nuova", 84), spesa(null, 10), spesa("pari", 7)];
		const before = [spesa("a", 300.3), spesa(null, 28.5), spesa("sparita", 40), spesa("pari", 7)];
		const result = spesePerCategoria(now, before);
		const of = (id: string | null) => result.find((c) => c.category_id === id)?.difference;
		// 100,10 + 200,20 − 300,30 non fa zero, e «+ € 0,00» direbbe che è cresciuta.
		expect(Object.is(of("a"), 0)).toBe(true);
		expect([of("nuova"), of(null), of("pari")]).toEqual([84, -18.5, 0]);
		expect(result.map((c) => c.category_id), "chi non ha spese adesso non ha una riga").not.toContain("sparita");
	});

	it("senza un prima non c'è una differenza; con un prima vuoto è tutta la spesa", () => {
		expect(spesePerCategoria([spesa("a", 5)])[0].difference).toBeNull();
		expect(spesePerCategoria([spesa("a", 5)], [])[0].difference).toBe(5);
	});

	it("una categoria sola non ha una parte da disegnare", () => {
		expect(spesePerCategoria([spesa("a", 2.2)])[0].share).toBeNull();
		expect(spesePerCategoria([])).toEqual([]);
	});
});

describe("categorieAConfronto — lo stesso tratto del flusso (#168)", () => {
	const spesa = (date: string, amount: number) => ({
		...row(date, "spesa", amount),
		category_id: "a",
		categories: { name: "Alimentari", icon: "Car" },
	});
	const rows = [spesa("2026-10-10", 100), spesa("2026-10-24", 10), spesa("2026-10-25", 1), spesa("2026-11-03", 500)];
	const compare = (flow: AnalyticsRow[]) =>
		categorieAConfronto("mese", rows, flowSummary("mese", flow, NOW).compared, NOW)[0];

	it("a parità di giorni: la spesa del 25 ottobre non c'è ancora", () => {
		expect(compare(rows)).toMatchObject({ total: 500, difference: 390 });
	});

	it("con uno stipendio già registrato al 27, arriva al 27 come il vetro", () => {
		expect(compare([...rows, row("2026-11-27", "entrata", 1500)]).difference).toBe(389);
	});

	it("su «tutto» non c'è un prima, e contano tutte le righe", () => {
		const { compared } = flowSummary("tutto", rows, NOW);
		expect(categorieAConfronto("tutto", rows, compared, NOW)[0]).toMatchObject({ total: 611, difference: null });
	});

	it("la lettura comincia dove comincia il confronto, in ogni periodo", () => {
		for (const period of ANALYTICS_PERIODS) {
			expect(comparisonStart(period, NOW)).toEqual(flowSummary(period, rows, NOW).compared?.from ?? null);
		}
	});
});
