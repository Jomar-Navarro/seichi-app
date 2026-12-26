import { describe, expect, it } from "vitest";
import { allowance, budgetComparison, daysToGo, freeKey, hasComparison, lastDayOf, limitTotal, myPart, otherLimit, planFromSources, planMonth, planSummary, shiftMonth, spendingByCategory, spendingByDay, spendingScale, tripLength, withRow, type PlanRow, type PlanType, type TripLimit } from "./plan";

/* Il piano di un mese (#146): i numeri d'esempio della scheda `pianifica.md`, sezione 8. */
const riga = (id: string, type: PlanType, amount: number): PlanRow => ({
	id,
	side: type === "entrata" ? "soldi" : "voci",
	type,
	category_id: null,
	label: id,
	icon: null,
	amount,
	position: 0,
});
const mese = [
	riga("stipendio", "entrata", 1850),
	riga("rimborso", "entrata", 120),
	riga("affitto", "abbonamento", 650),
	riga("alimentari", "spesa", 280),
	riga("trasporti", "spesa", 60),
	riga("streaming", "abbonamento", 45),
	riga("fondo", "risparmio", 200),
	riga("etf", "investimento", 150),
	riga("regalo", "spesa", 40),
];
const percentuali = (rows: PlanRow[]) => planSummary(rows).parts.map((p) => [p.type, p.percent]);

describe("planSummary", () => {
	it("i numeri della scheda: quanto resta e le parti", () => {
		const s = planSummary(mese);
		expect([s.income, s.planned, s.remaining, s.over, s.figurePercent, s.plannedPercent]).toEqual([1970, 1425, 545, false, 28, 72]);
		expect(s.parts.map((p) => [p.type, p.amount, p.percent])).toEqual([
			["spesa", 380, 19],
			["abbonamento", 695, 35],
			["risparmio", 200, 10],
			["investimento", 150, 8],
		]);
	});

	it("le parti e «ti resterebbero» sommano a 100: tre voci uguali fanno 33/33/34", () => {
		const s = planSummary([riga("e", "entrata", 300), riga("a", "spesa", 100), riga("b", "risparmio", 100), riga("c", "investimento", 100)]);
		expect(s.parts.map((p) => p.percent)).toEqual([33, 33, 34]);
		expect(s.figurePercent).toBe(0);
	});

	it("senza entrate non ci sono percentuali", () => {
		const s = planSummary([riga("a", "spesa", 100)]);
		expect([s.hasIncome, s.over, s.figurePercent, s.plannedPercent]).toEqual([false, false, null, null]);
		expect(s.parts).toEqual([{ type: "spesa", amount: 100, percent: null, share: null }]);
		expect(s.rowPercent.get("a")).toBeNull();
	});

	it("oltre le entrate le parti si dicono sul totale delle voci", () => {
		const rows = [riga("e", "entrata", 100), riga("a", "spesa", 150), riga("b", "risparmio", 50)];
		const s = planSummary(rows);
		expect([s.over, s.figure, s.remaining, s.figurePercent, s.plannedPercent]).toEqual([true, 100, -100, null, 100]);
		expect(percentuali(rows)).toEqual([["spesa", 75], ["risparmio", 25]]);
		expect(s.rowPercent.get("a")).toBe(75);
	});

	it("una riga a zero conta zero e ha lo 0%", () => {
		const s = planSummary([riga("e", "entrata", 100), riga("a", "spesa", 0)]);
		expect(s.parts).toEqual([{ type: "spesa", amount: 0, percent: 0, share: 0 }]);
		expect(s.rowPercent.get("a")).toBe(0);
		expect(s.figurePercent).toBe(100);
	});

	it("in centesimi: nessun «-0» e nessuna coda dei float", () => {
		const s = planSummary([riga("e", "entrata", 0.3), riga("a", "spesa", 0.1), riga("b", "spesa", 0.2)]);
		expect(Object.is(s.remaining, 0)).toBe(true);
		expect(Object.is(s.figure, 0)).toBe(true);
		expect(s.over).toBe(false);
		expect(s.planned).toBe(0.3);
	});

	it("la frase viva: il valore scritto al posto di quello salvato, o in più", () => {
		expect(planSummary(withRow(mese, riga("alimentari", "spesa", 250))).remaining).toBe(575);
		expect(planSummary(withRow(mese, riga("nuova", "spesa", 560))).remaining).toBe(-15);
		expect(withRow(mese, riga("alimentari", "spesa", 250))).toHaveLength(mese.length);
	});
});

describe("planFromSources — «Compila» aggiunge solo ciò che manca (#146)", () => {
	const typeNames = { entrata: "Entrata", spesa: "Spesa", abbonamento: "Abbonamento", risparmio: "Risparmio", investimento: "Investimento" };
	const categories = new Map([["cibo", "Alimentari"], ["bar", "Bar"], ["paga", "Stipendio"]]);
	const rule = (id: string, category_id: string | null, type: PlanType, amount: number, times: number, notes: string | null = null) => ({ id, category_id, type, amount, times, notes });
	const base = { budgets: [], present: new Set<string>(), presentFree: new Set<string>(), categories, typeNames, rules: [] };

	it("somma le ricorrenti per categoria, per le volte che cadono", () => {
		const r = planFromSources({ ...base, rules: [rule("a", "cibo", "spesa", 0.1, 5), rule("b", "cibo", "spesa", 0.2, 1), rule("c", "paga", "entrata", 1500, 1)] });
		expect(r.additions.map((a) => [a.origin, a.side, a.amount])).toEqual([["cibo", "voci", 0.7], ["paga", "soldi", 1500]]);
	});
	it("il budget mensile vince sulle ricorrenti; una categoria già nel piano non si tocca", () => {
		const budgets = [{ category_id: "cibo", period: "mensile" as const, amount: 300 }];
		const rules = [rule("a", "cibo", "spesa", 20, 4)];
		expect(planFromSources({ ...base, budgets, rules }).additions.map((a) => a.amount)).toEqual([300]);
		expect(planFromSources({ ...base, budgets, rules, present: new Set(["cibo"]) })).toEqual({ additions: [], skipped: [], sources: 2 });
	});
	it("un budget non mensile si nomina, e da solo non è una fonte", () => {
		const r = planFromSources({ ...base, budgets: [{ category_id: "bar", period: "settimanale", amount: 20 }] });
		expect(r).toEqual({ additions: [], skipped: ["Bar"], sources: 0 });
	});
	it("senza categoria: una riga libera per regola; fuori dal mese niente", () => {
		const r = planFromSources({ ...base, rules: [rule("a", null, "abbonamento", 10, 1, "x".repeat(60)), rule("b", null, "spesa", 5, 1), rule("c", null, "spesa", 5, 0)] });
		expect(r.additions.map((a) => [a.origin, a.label])).toEqual([["a", "x".repeat(50)], ["b", "Spesa"]]);
	});
	it("una riga libera già nel piano, copiata dal mese prima, non raddoppia; con un altro tipo sì", () => {
		const rules = [rule("a", null, "abbonamento", 10, 1, "Palestra"), rule("b", null, "spesa", 5, 1, "Palestra")];
		const r = planFromSources({ ...base, rules, presentFree: new Set([freeKey("abbonamento", " palestra ")]) });
		expect([r.additions.map((a) => a.origin), r.sources]).toEqual([["b"], 2]);
	});
});

describe("budgetComparison e otherLimit — «Usa come budget» (#146)", () => {
	const linked = (id: string, amount: number, type: PlanType = "spesa"): PlanRow => ({ ...riga(id, type, amount), category_id: id });
	const limits = [
		{ category_id: "a", period: "mensile" as const, amount: 250 },
		{ category_id: "c", period: "mensile" as const, amount: 150 },
		{ category_id: "d", period: "settimanale" as const, amount: 20 },
	];

	it("cambiato, nuovo, invariato, periodo diverso; il resto resta fuori", () => {
		const rows = [linked("a", 300), linked("b", 100), linked("c", 150), linked("d", 20), linked("e", 0), linked("f", 9, "abbonamento"), riga("regalo", "spesa", 40), linked("g", 1, "entrata")];
		const { changes, left } = budgetComparison(rows, limits);
		expect(changes.map((c) => [c.categoryId, c.kind])).toEqual([["a", "changed"], ["b", "new"], ["c", "same"], ["d", "changed"]]);
		expect(left).toEqual([{ name: "f", type: "abbonamento" }, { name: "regalo", type: null }]);
	});
	it("il limite si dice solo se differisce o non è mensile", () => {
		expect(otherLimit(linked("a", 300), limits)?.amount).toBe(250);
		expect(otherLimit(linked("c", 150), limits)).toBeNull();
		expect(otherLimit(linked("d", 20), limits)?.period).toBe("settimanale");
		expect(otherLimit(linked("b", 100), limits)).toBeNull();
	});
});

describe("il mese nell'indirizzo", () => {
	it("accetta solo YYYY-MM", () => {
		expect(planMonth("2026-11")).toBe("2026-11");
		for (const no of ["2026-13", "2026-00", "2026-1", "2026-11-01", "novembre", "", undefined, ["2026-11"]]) {
			expect(planMonth(no)).toBeNull();
		}
	});

	it("l'ultimo giorno, anche a febbraio e con un anno assurdo", () => {
		expect(["2026-11", "2026-12", "2027-02", "2028-02", "0000-01"].map(lastDayOf)).toEqual(["2026-11-30", "2026-12-31", "2027-02-28", "2028-02-29", "0000-01-31"]);
	});

	it("mese prima e dopo, a cavallo dell'anno", () => {
		expect(shiftMonth("2026-01", -1)).toBe("2025-12");
		expect(shiftMonth("2026-12", 1)).toBe("2027-01");
		expect(shiftMonth("2026-11", -1)).toBe("2026-10");
	});
});

/*
 * Il «caso di prova» di `docs/progetti/viaggi/modello.md`: la mia parte è 260,00 su un budget
 * di 900,00, dal 3 al 16 novembre. Le stesse cifre delle schermate.
 */
const ME = "io";
const spesa = (day: string, mine: number | null, category: string | null = "cibo", others = 10) => ({
	kind: "spesa" as const,
	date: `${day}T12:00:00`,
	category_id: category,
	trip_shares: [
		...(mine === null ? [] : [{ person_id: ME, amount: mine, original_amount: null }]),
		{ person_id: "anna", amount: others, original_amount: null },
	],
});
const caso = [
	spesa("2026-10-20", 180, "alloggio"),
	spesa("2026-11-03", 20),
	spesa("2026-11-03", 30, "treno"),
	spesa("2026-11-04", 20, "musei"),
	spesa("2026-11-05", 10),
	{ ...spesa("2026-11-05", 999), kind: "rimborso" as const, trip_shares: [] },
];
const [START, END] = ["2026-11-03", "2026-11-16"];
const limite = (id: string, category_id: string, amount: number, per_day = false): TripLimit => ({
	id,
	category_id,
	amount,
	per_day,
	categories: null,
});

describe("la mia parte", () => {
	it("è la mia quota di una spesa, e zero se non partecipo", () => {
		expect(myPart(spesa(START, 20), ME)).toBe(20);
		expect(myPart(spesa(START, null), ME)).toBe(0);
	});
	it("un rimborso o un cambio non sono spese, nemmeno con una quota", () => {
		expect(myPart({ ...spesa(START, 20), kind: "rimborso" }, ME)).toBe(0);
		expect(myPart({ ...spesa(START, 20), kind: "cambio" }, ME)).toBe(0);
	});
});

describe("quanto resta", () => {
	it("al terzo giorno 640 in 12 giorni, oggi compreso", () => {
		expect(tripLength(START, END)).toBe(14);
		expect(daysToGo(START, END, "2026-11-05")).toBe(12);
		expect(allowance(900, 260, 12, "EUR")).toEqual({ total: 900, left: 640, perDay: 53.33 });
	});
	it("prima di partire si divide per tutto il viaggio, l'ultimo giorno per uno", () => {
		expect(daysToGo(START, END, "2026-10-01")).toBe(14);
		expect(daysToGo(START, END, END)).toBe(1);
	});
	it("tornati, senza ritorno o senza sapere che giorno è, niente al giorno", () => {
		expect(daysToGo(START, END, "2026-11-17")).toBeNull();
		expect(daysToGo(START, null, "2026-11-05")).toBeNull();
		expect(daysToGo(START, END, null)).toBeNull();
		expect(allowance(900, 260, null, "EUR").perDay).toBeNull();
	});
	it("per difetto: i giorni sommati non superano ciò che resta", () => {
		// 26,666… : al più vicino farebbe 26,67, e in tre giorni 80,01.
		expect(allowance(80, 0, 3, "EUR").perDay).toBe(26.66);
		expect(allowance(100, 0, 3, "JPY").perDay).toBe(33);
	});
	it("un importo intero non perde un centesimo per la virgola mobile", () => {
		expect(allowance(1.1, 0, 1, "EUR").perDay).toBe(1.1);
		expect(allowance(0.29, 0, 1, "EUR").perDay).toBe(0.29);
		expect(allowance(0.3, 0.1, 1, "EUR").left).toBe(0.2);
	});
	it("superato, dice di quanto e non propone più niente al giorno", () => {
		expect(allowance(250, 260, 12, "EUR")).toEqual({ total: 250, left: -10, perDay: null });
	});
});

describe("per categoria", () => {
	it("somma la mia parte, dalla più grande, e fa il totale", () => {
		const rows = spendingByCategory(caso, ME, []);
		expect(rows.map((r) => [r.categoryId, r.spent])).toEqual([["alloggio", 180], ["cibo", 30], ["treno", 30], ["musei", 20]]);
		expect(rows.reduce((sum, r) => sum + r.spent, 0)).toBe(260);
	});
	it("porta il limite, anche dove non si è speso niente", () => {
		const cibo = limite("1", "cibo", 25, true);
		const regali = limite("2", "regali", 50);
		const rows = spendingByCategory(caso, ME, [regali, cibo]);
		expect(rows.find((r) => r.categoryId === "cibo")).toEqual({ categoryId: "cibo", spent: 30, limit: cibo });
		expect(rows.at(-1)).toEqual({ categoryId: "regali", spent: 0, limit: regali });
	});
	it("una spesa a cui non partecipo non apre una riga, una senza categoria sì", () => {
		expect(spendingByCategory([spesa(START, null, "teatro")], ME, [])).toEqual([]);
		expect(spendingByCategory([spesa(START, 5, null)], ME, [])[0].categoryId).toBeNull();
	});
	it("un limite al giorno vale per tutti i giorni del viaggio", () => {
		expect(limitTotal(limite("1", "cibo", 25, true), 14)).toBe(350);
		expect(limitTotal(limite("1", "cibo", 25), 14)).toBe(25);
		expect(limitTotal(limite("1", "cibo", 25, true), null)).toBeNull();
	});
	it("le barre hanno una scala sola: la cifra più grande fra spese e limiti", () => {
		expect(spendingScale(spendingByCategory(caso, ME, []), 14)).toBe(180);
		expect(spendingScale(spendingByCategory(caso, ME, [limite("1", "cibo", 25, true)]), 14)).toBe(350);
		// Senza ritorno un limite al giorno non ha un totale: non allarga la scala.
		expect(spendingScale(spendingByCategory(caso, ME, [limite("1", "cibo", 25, true)]), null)).toBe(180);
		expect(spendingScale([], 14)).toBe(0);
	});
	it("le barre si confrontano da due righe che contano nella scala", () => {
		const una = [spesa("2026-11-03", 20)];
		const rows = (limits: TripLimit[]) => spendingByCategory(una, ME, limits);
		expect(hasComparison(rows([]), 14)).toBe(false);
		expect(hasComparison(spendingByCategory(caso, ME, []), 14)).toBe(true);
		// Un limite altrove è una cifra da confrontare solo se ha un totale.
		expect(hasComparison(rows([limite("1", "treno", 10, true)]), 14)).toBe(true);
		expect(hasComparison(rows([limite("1", "treno", 10, true)]), null)).toBe(false);
		expect(hasComparison(rows([limite("1", "treno", 10)]), null)).toBe(true);
	});
});

describe("giorno per giorno", () => {
	it("una colonna per giorno, e fuori ciò che è pagato prima", () => {
		const { columns, before, after } = spendingByDay([...caso, spesa("2026-11-18", 4)], ME, START, END, "2026-11-05");
		expect(columns).toHaveLength(14);
		expect(columns.slice(0, 4).map((c) => c.spent)).toEqual([50, 20, 10, 0]);
		expect(columns[0]).toEqual({ from: START, to: START, spent: 50 });
		expect(columns.at(-1)?.to).toBe(END);
		expect([before, after]).toEqual([180, 4]);
	});
	it("senza ritorno arriva all'ultima spesa, o a oggi", () => {
		expect(spendingByDay(caso, ME, START, null, "2026-11-04").columns).toHaveLength(3);
		expect(spendingByDay(caso, ME, START, null, "2026-11-10").columns).toHaveLength(8);
		expect(spendingByDay([], ME, START, null, "2026-10-01").columns).toHaveLength(1);
	});
	it("un viaggio lungo va a settimane, e l'ultima finisce col viaggio", () => {
		const long = [spesa("2026-11-09", 7), spesa("2026-11-10", 9), spesa("2026-12-04", 3)];
		const { columns, before, after } = spendingByDay(long, ME, START, "2026-12-05", "2026-11-05");
		expect(columns).toHaveLength(5);
		expect(columns.map((c) => c.spent)).toEqual([7, 9, 0, 0, 3]);
		expect(columns[4]).toEqual({ from: "2026-12-01", to: "2026-12-05", spent: 3 });
		expect([before, after]).toEqual([0, 0]);
	});
	it("il cambio dell'ora non sposta un giorno", () => {
		// La notte del 25 ottobre 2026 a Roma ha 25 ore.
		const { columns } = spendingByDay([spesa("2026-10-26", 5)], ME, "2026-10-24", "2026-10-27", "2026-10-24");
		expect(columns.map((c) => c.from)).toEqual(["2026-10-24", "2026-10-25", "2026-10-26", "2026-10-27"]);
		expect(columns[2].spent).toBe(5);
	});
});
