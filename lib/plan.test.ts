import { describe, expect, it } from "vitest";
import { allowance, daysToGo, hasComparison, limitTotal, myPart, spendingByCategory, spendingByDay, spendingScale, tripLength, type TripLimit } from "./plan";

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
