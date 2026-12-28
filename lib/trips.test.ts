import { describe, expect, it } from "vitest";

import {
	cashByCurrency,
	cashLeft,
	currenciesInPlay,
	divideExpense,
	entriesToDate,
	lastEntry,
	likelyTripTwins,
	pickCurrency,
	proposeAmount,
	samePerson,
	settleUp,
	TASK_LISTS,
	taskList,
	unassigned,
	type CashEntry,
	type Participant,
	type RatedExpense,
	type TripExpense,
} from "./trips";

/*
 * I conti di un viaggio (#305). I casi di `divideExpense` sono gli stessi di
 * `supabase/tests/viaggi.test.sql`, con le stesse cifre: è ciò che tiene insieme
 * l'anteprima e la funzione SQL che salva davvero. Se ne cambi uno, cambia l'altro.
 */

const who = (...ids: string[]): Participant[] => ids.map((id) => ({ id }));
const parts = (map: Map<string, number>) => [...map.values()];

describe("divideExpense — parti uguali", () => {
	it.each([
		["il centesimo di resto va a chi ha pagato", 10, ["io", "anna", "marco"], "io", [3.34, 3.33, 3.33]],
		["due di resto: chi ha pagato, poi il primo", 10.01, ["io", "anna", "marco"], "marco", [3.34, 3.33, 3.34]],
		["un centesimo in due: qualcuno resta a zero", 0.01, ["io", "anna"], "marco", [0.01, 0]],
		["chi paga ma non partecipa non riceve il resto", 10, ["anna", "marco", "io"], "carla", [3.34, 3.33, 3.33]],
		["da solo", 10, ["io"], "io", [10]],
	])("%s", (_, amount, ids, payer, expected) => {
		expect(parts(divideExpense(amount, who(...ids), payer, "EUR"))).toEqual(expected);
	});

	it("in yen l'unità è l'intero", () => {
		expect(parts(divideExpense(1000, who("io", "anna", "marco"), "io", "JPY"))).toEqual([334, 333, 333]);
	});

	it("senza partecipanti non c'è niente da dividere", () => {
		expect(divideExpense(10, [], "io", "EUR").size).toBe(0);
	});
});

describe("divideExpense — importi diversi", () => {
	it("in proporzione a ciò che si è scritto", () => {
		const p = [{ id: "io", original: 2550 }, { id: "anna", original: 5100 }, { id: "marco", original: 2550 }];
		expect(parts(divideExpense(60, p, "io", "EUR"))).toEqual([15, 30, 15]);
	});

	it("il resto a chi ha pagato", () => {
		const p = [{ id: "io", original: 333 }, { id: "anna", original: 334 }, { id: "marco", original: 333 }];
		expect(parts(divideExpense(6.13, p, "anna", "EUR"))).toEqual([2.04, 2.05, 2.04]);
	});

	// Il prodotto dei due importi passa 2^53: con i `number` il resto finirebbe altrove.
	it("resta esatta con importi enormi", () => {
		const p = [{ id: "io", original: 333_333_333_333.33 }, { id: "anna", original: 666_666_666_666.67 }];
		const shares = parts(divideExpense(99_999_999.99, p, "io", "EUR"));
		expect(Math.round((shares[0] + shares[1]) * 100)).toBe(9_999_999_999);
		expect(shares).toEqual([33_333_333.33, 66_666_666.66]);
	});
});

it("divideExpense — le parti sommano sempre all'importo", () => {
	for (let cents = 1; cents <= 500; cents++) {
		for (let n = 1; n <= 7; n++) {
			const shares = parts(divideExpense(cents / 100, who(..."abcdefg".slice(0, n)), "b", "EUR"));
			expect(shares.reduce((sum, s) => sum + Math.round(s * 100), 0)).toBe(cents);
		}
	}
});

describe("unassigned", () => {
	it.each([
		["ne manca", 10200, [2550, 5100, 1550], 1000],
		["ne avanza", 10200, [2550, 5100, 3000], -450],
		["torna", 10200, [2550, 5100, 2550], 0],
		// 0,1 + 0,2 con i float non fa 0,3.
		["torna anche con i decimali", 0.3, [0.1, 0.2], 0],
	])("%s", (_, original, values, expected) => {
		expect(unassigned(original, values)).toBe(expected);
	});
});

describe("settleUp", () => {
	it("il caso di prova del modello: due pagamenti ad Anna", () => {
		expect(settleUp([{ id: "io", balance: -150 }, { id: "anna", balance: 290 }, { id: "marco", balance: -140 }])).toEqual([
			{ from: "io", to: "anna", amount: 150 },
			{ from: "marco", to: "anna", amount: 140 },
		]);
	});

	it("a parità decide l'ordine dei partecipanti", () => {
		expect(settleUp([{ id: "io", balance: -5 }, { id: "anna", balance: -5 }, { id: "marco", balance: 5 }, { id: "carla", balance: 5 }])).toEqual([
			{ from: "io", to: "marco", amount: 5 },
			{ from: "anna", to: "carla", amount: 5 },
		]);
	});

	it("al più N−1 pagamenti, e dopo sono tutti a zero", () => {
		const balances = [-12.34, 7.77, -0.01, 30.5, -25.92];
		const left = new Map(balances.map((b, i) => [String(i), Math.round(b * 100)]));
		const payments = settleUp(balances.map((balance, i) => ({ id: String(i), balance })));
		for (const p of payments) {
			left.set(p.from, left.get(p.from)! + Math.round(p.amount * 100));
			left.set(p.to, left.get(p.to)! - Math.round(p.amount * 100));
		}
		expect(payments.length).toBeLessThanOrEqual(4);
		expect([...left.values()]).toEqual([0, 0, 0, 0, 0]);
	});

	it("da pari non c'è niente da pagare", () => {
		expect(settleUp([{ id: "io", balance: 0 }, { id: "anna", balance: 0 }])).toEqual([]);
	});
});

describe("proposeAmount", () => {
	const expenses: RatedExpense[] = [
		{ currency: "JPY", original: 8000, amount: 50, accountId: "contanti" },
		{ currency: "JPY", original: 10200, amount: 60, accountId: "carta" },
		{ currency: "JPY", original: 1000, amount: 9, accountId: "carta" },
	];

	it.each([
		["l'ultima dallo stesso conto, non l'ultima in assoluto", 6800, "JPY", "carta", 40],
		["un altro conto, un altro cambio", 6800, "JPY", "contanti", 42.5],
		["arrotonda al centesimo", 100, "JPY", "carta", 0.59],
		["nessuna spesa in quella valuta", 100, "CNY", "carta", null],
		["un conto mai usato", 100, "JPY", "altro", null],
		["già nella valuta del profilo", 12.5, "EUR", "carta", 12.5],
		["meno di un centesimo", 0.5, "JPY", "carta", null],
	])("%s", (_, original, currency, account, expected) => {
		expect(proposeAmount(original, currency, account, expenses, "EUR")).toBe(expected);
	});

	// Il cambio di oggi (#308): un yen vale 0,01 euro, un numero che nessun'altra fonte darebbe.
	const cash = [{ accountId: "contanti", currency: "JPY", original: 5000, amount: 40 }];
	it.each([
		["una valuta mai usata", 1200, "CNY", "carta", 12],
		["un conto mai usato", 1200, "JPY", "altro", 12],
		["ha pagato un altro, e non c'è un conto", 1200, "JPY", null, 12],
		["mai davanti all'ultima spesa", 6800, "JPY", "carta", 40],
		["mai davanti ai contanti rimasti", 1000, "JPY", "contanti", 8],
		["né quando i contanti non bastano: c'è l'ultima voce", 6800, "JPY", "contanti", 42.5],
		["la valuta del profilo non ne ha bisogno", 12.5, "EUR", "carta", 12.5],
		["meno di un centesimo", 0.4, "CNY", "carta", null],
	])("col cambio di oggi: %s", (_, original, currency, account, expected) => {
		expect(proposeAmount(original, currency, account, expenses, "EUR", cash, 0.01)).toBe(expected);
	});

	it("col cambio di oggi arrotonda ai decimali della mia valuta", () => {
		expect(proposeAmount(1200, "JPY", "carta", [], "EUR", [], 0.0057815)).toBe(6.94);
		expect(proposeAmount(6.94, "EUR", "carta", [], "JPY", [], 172.97)).toBe(1200);
	});
});

describe("currenciesInPlay — le valute a portata di tocco (#307)", () => {
	const today = "2026-11-05";
	const entry = (kind: TripExpense["kind"], currency: string, date = `${today}T10:00:00`) => ({ kind, currency, date });
	const later = "2026-11-09T12:00:00";

	it.each([
		["la prima spesa: quella del viaggio, e la mia", [], ["JPY", "EUR"]],
		["quella dell'ultima spesa davanti", [entry("spesa", "CNY"), entry("spesa", "JPY")], ["CNY", "JPY", "EUR"]],
		["un cambio appena fatto la propone", [entry("cambio", "CNY"), entry("spesa", "JPY")], ["CNY", "JPY", "EUR"]],
		["un rimborso no", [entry("rimborso", "EUR"), entry("spesa", "JPY")], ["JPY", "EUR"]],
		["il volo pagato nella mia", [entry("spesa", "EUR")], ["EUR", "JPY"]],
		["un albergo col giorno del check-in non è l'ultima", [entry("spesa", "EUR", later), entry("spesa", "CNY"), entry("spesa", "JPY")], ["CNY", "JPY", "EUR"]],
		["più tardi oggi conta, per giorno e non per istante", [entry("spesa", "CNY", `${today}T23:59:00`), entry("spesa", "JPY")], ["CNY", "JPY", "EUR"]],
		["tutte future, come prenotando prima di partire: la prima", [entry("spesa", "EUR", later), entry("spesa", "CNY", later)], ["EUR", "JPY", "CNY"]],
		["ognuna una volta sola", [entry("spesa", "JPY"), entry("spesa", "THB"), entry("cambio", "THB"), entry("spesa", "JPY")], ["JPY", "THB", "EUR"]],
	])("%s", (_, entries, expected) => {
		expect(currenciesInPlay(entries, "JPY", "EUR", today)).toEqual(expected);
	});

	it("un viaggio nella mia valuta non ne ha altre", () => {
		expect(currenciesInPlay([], "EUR", "EUR", today)).toEqual(["EUR"]);
	});

	it("«l'ultima» è la stessa per chi e la categoria", () => {
		const entries = [entry("spesa", "EUR", later), entry("spesa", "CNY", "2026-11-04T12:00:00")];
		expect(lastEntry(entries, today)).toBe(entries[1]);
		expect(lastEntry([], today)).toBeUndefined();
	});

	it("il conto proposto guarda le stesse voci: fino a oggi, se no tutte", () => {
		const [hotel, dinner] = [entry("spesa", "EUR", later), entry("spesa", "JPY")];
		expect(entriesToDate([hotel, dinner], today)).toEqual([dinner]);
		expect(entriesToDate([hotel], today)).toEqual([hotel]);
	});
});

describe("pickCurrency", () => {
	it("la valuta lasciata prende il posto di quella scelta, e lo stesso tocco torna indietro", () => {
		const there = pickCurrency(["JPY", "CNY", "EUR"], "EUR");
		expect(there).toEqual(["EUR", "CNY", "JPY"]);
		expect(pickCurrency(there, there[2])).toEqual(["JPY", "CNY", "EUR"]);
	});

	it("una mai usata si aggiunge, e non fa sparire le altre", () => {
		expect(pickCurrency(["JPY", "EUR"], "THB")).toEqual(["THB", "JPY", "EUR"]);
	});

	it("scegliere quella in cui si scrive non cambia niente", () => {
		expect(pickCurrency(["JPY", "EUR"], "JPY")).toEqual(["JPY", "EUR"]);
	});
});

describe("cashLeft — i contanti cambiati, l'esempio del modello (§ 3)", () => {
	const exchange = (amount: number, original: number, to = "contanti", currency = "JPY"): CashEntry => ({
		kind: "cambio", account_id: "carta", to_account_id: to, currency, original_amount: original, amount,
	});
	const spend = (amount: number, original: number, from: string | null = "contanti", currency = "JPY"): CashEntry => ({
		kind: "spesa", account_id: from, to_account_id: null, currency, original_amount: original, amount,
	});
	/** Quanto vale una spesa pagata adesso con quei contanti. */
	const price = (entries: CashEntry[], original: number) =>
		proposeAmount(original, "JPY", "contanti", [], "EUR", cashLeft(entries));

	it("torna al centesimo, fino a zero contanti e zero euro", () => {
		const entries = [exchange(200, 32000)];
		expect(cashLeft(entries)).toEqual([{ accountId: "contanti", currency: "JPY", original: 32000, amount: 200 }]);
		expect(price(entries, 8000)).toBe(50);

		entries.push(spend(50, 8000), exchange(100, 17000));
		expect(cashLeft(entries)[0]).toMatchObject({ original: 41000, amount: 250 });
		expect(price(entries, 4100)).toBe(25);

		entries.push(spend(25, 4100));
		expect(price(entries, 36900)).toBe(225);

		// Le tre spese fanno i 300 euro cambiati, commissioni comprese.
		entries.push(spend(225, 36900));
		expect(cashLeft(entries)[0]).toMatchObject({ original: 0, amount: 0 });
	});

	it("con un cambio che non è tondo, l'ultima spesa porta via il resto", () => {
		const entries = [exchange(100, 16393)];
		let total = 0;
		for (const original of [3331, 7777, 1009, 4276]) {
			const amount = price(entries, original)!;
			total += Math.round(amount * 100);
			entries.push(spend(amount, original));
		}
		expect(total).toBe(10000);
		expect(cashLeft(entries)[0]).toMatchObject({ original: 0, amount: 0 });
	});

	it("conta solo ciò che esce da quei contanti, in quella valuta", () => {
		const entries = [
			exchange(200, 32000),
			spend(60, 10200, "carta"),
			spend(90, 15300, null),
			spend(10, 10, "contanti", "EUR"),
			exchange(20, 150, "contanti", "CNY"),
		];
		expect(cashLeft(entries)).toEqual([
			{ accountId: "contanti", currency: "JPY", original: 32000, amount: 200 },
			{ accountId: "contanti", currency: "CNY", original: 150, amount: 20 },
		]);
	});

	it("a schermo una riga per valuta, e niente quando sono finiti", () => {
		const entries = [exchange(200, 32000), exchange(50, 8000, "busta"), exchange(20, 150, "contanti", "CNY"), spend(20, 150, "contanti", "CNY")];
		expect(cashByCurrency(cashLeft(entries))).toEqual([{ currency: "JPY", original: 40000, amount: 250 }]);
	});

	it("spendere più dei contanti segnati usa l'ultimo cambio, e lo si può sapere", () => {
		const cash = cashLeft([exchange(200, 32000), spend(187.5, 30000)]);
		const rated: RatedExpense[] = [{ currency: "JPY", original: 30000, amount: 187.5, accountId: "contanti" }];
		expect(proposeAmount(3200, "JPY", "contanti", rated, "EUR", cash)).toBe(20);
		expect(cashLeft([exchange(200, 32000), spend(206.25, 33000)])[0]).toMatchObject({ original: -1000, amount: -6.25 });
	});

	it("un cambio nuovo si mescola e non tocca ciò che è già scritto", () => {
		const before = [exchange(200, 32000), spend(50, 8000)];
		const after = [...before, exchange(100, 10000)];
		expect(price(before, 1700)).toBe(10.63);
		expect(cashLeft(after)[0]).toMatchObject({ original: 34000, amount: 250 });
		expect(price(after, 1700)).toBe(12.5);
		expect(after[1].amount).toBe(50);
	});
});

describe("likelyTripTwins — l'estratto conto che riporta una spesa di viaggio", () => {
	const dinner = { account_id: "carta", to_account_id: "viaggio", date: "2026-11-03T11:00:00", amount: 60 };
	const refund = { account_id: "viaggio", to_account_id: "carta", date: "2026-11-16T11:00:00", amount: 60 };
	const out = (date: string, amount = 60) => ({ date, amount, direction: "uscita" as const });
	const twins = (rows: Parameters<typeof likelyTripTwins>[0], movements = [dinner], account = "carta") => [
		...likelyTripTwins(rows, movements, account),
	];

	it.each([
		["lo stesso giorno", out("2026-11-03"), [0]],
		["registrata tre giorni dopo", out("2026-11-06"), [0]],
		["quattro giorni dopo è un'altra", out("2026-11-07"), []],
		["il giorno prima, per il fuso", out("2026-11-02"), [0]],
		["due giorni prima no", out("2026-11-01"), []],
		["un altro importo", out("2026-11-03", 60.01), []],
		["un accredito non è una spesa", { ...out("2026-11-03"), direction: "entrata" as const }, []],
	])("%s", (_, row, expected) => {
		expect(twins([row])).toEqual(expected);
	});

	it("un altro conto non c'entra", () => {
		expect(twins([out("2026-11-03")], [dinner], "revolut")).toEqual([]);
	});

	it("un rimborso ricevuto è un accredito", () => {
		expect(twins([{ date: "2026-11-16", amount: 60, direction: "entrata" }], [dinner, refund])).toEqual([0]);
	});

	it("un movimento vale per una riga sola", () => {
		expect(twins([out("2026-11-03"), out("2026-11-03")])).toEqual([0]);
		expect(twins([out("2026-11-03"), out("2026-11-04")], [dinner, dinner])).toEqual([0, 1]);
	});

	// Le banche mettono in cima la riga più recente: se prendesse la cena del 3, quella del 3 resterebbe sola.
	it("abbina tutte le righe che può, in qualunque ordine arrivino", () => {
		const later = { ...dinner, date: "2026-11-06T11:00:00" };
		expect(twins([out("2026-11-06"), out("2026-11-03")], [dinner, later]).sort()).toEqual([0, 1]);
		expect(twins([out("2026-11-06"), out("2026-11-03")], [later, dinner]).sort()).toEqual([0, 1]);
	});
});

describe("samePerson — un nome scritto in due modi (#372)", () => {
	it("le maiuscole non fanno un'altra persona, gli accenti sì", () => {
		expect(samePerson("Nonna Rosa", "nonna rosa")).toBe(true);
		expect(samePerson("ÈVE", "ève")).toBe(true);
		expect(samePerson("Eve", "Ève")).toBe(false);
	});
});

describe("taskList — in quale elenco si legge un promemoria (#372)", () => {
	it("un regalo segue il suo verso, e senza un verso è da smistare", () => {
		expect(taskList({ kind: "regalo", leg: "andata" })).toBe("andata");
		expect(taskList({ kind: "regalo", leg: "ritorno" })).toBe("ritorno");
		expect(taskList({ kind: "regalo", leg: null })).toBe("smistare");
	});

	it("una cosa da ricordare non è mai da smistare", () => {
		expect(taskList({ kind: "ricordare", leg: null })).toBe("ricordare");
	});

	it("da smistare si legge prima delle due sezioni in cui si smista", () => {
		expect(TASK_LISTS).toEqual(["ricordare", "smistare", "andata", "ritorno"]);
	});
});
