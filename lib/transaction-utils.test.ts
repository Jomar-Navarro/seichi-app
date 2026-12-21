import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { TRANSACTION_TYPES } from "@/types";
import { amountSign, categoryTypeFor, formatAmount, formatBalance, formatDate, movementDetail, periodWindow, signOf, TRANSACTION_PERIODS, TYPE_GROUPS } from "./transaction-utils";

const tx = (type: string, account_id = "A", to_account_id: string | null = null) => ({
	type,
	account_id,
	to_account_id,
});

describe("amountSign — il segno dipende da chi guarda (20b)", () => {
	it.each([
		["entrata", "+"],
		["disinvestimento", "+"],
		["spesa", "−"],
		["abbonamento", "−"],
		["investimento", "−"],
		["risparmio", "−"],
	])("senza conto, %s → %s", (type, sign) => {
		expect(amountSign(tx(type))).toBe(sign);
	});

	it("un trasferimento senza conto non ha segno: è il diario di ciò che hai fatto", () => {
		expect(amountSign(tx("trasferimento", "A", "B"))).toBeNull();
		expect(amountSign(tx("trasferimento", "A", "B"), null)).toBeNull();
	});

	it("con un conto davanti è il suo estratto conto", () => {
		expect(amountSign(tx("trasferimento", "A", "B"), "A")).toBe("−");
		expect(amountSign(tx("trasferimento", "A", "B"), "B")).toBe("+");
	});

	it("la destinazione viene PRIMA del tipo: il Libretto non mostra − per denaro appena arrivato", () => {
		expect(amountSign(tx("risparmio", "A", "B"), "B")).toBe("+");
		expect(amountSign(tx("risparmio", "A", "B"), "A")).toBe("−");
		expect(amountSign(tx("investimento", "A", "B"), "B")).toBe("+");
	});

	it("un'entrata guardata dal suo conto resta +", () => {
		expect(amountSign(tx("entrata"), "A")).toBe("+");
	});
});

describe("movementDetail — il sottotitolo di una riga (D9, 20b)", () => {
	const names = new Map([
		["A", "Conto corrente"],
		["B", "Conto titoli"],
	]);
	const detail = (notes: string | null, to: string | null = null, type = "investimento", viewed?: string | null) =>
		movementDetail({ ...tx(type, "A", to), notes }, names, viewed);

	it("la nota; senza nota il conto", () => {
		expect(detail("PAC mensile")).toBe("PAC mensile");
		expect(detail(null)).toBe("Conto corrente");
	});

	it("la destinazione si dice sempre: dopo la nota, o al posto del conto", () => {
		expect(detail("PAC mensile", "B")).toBe("PAC mensile · → Conto titoli");
		expect(detail(null, "B")).toBe("→ Conto titoli");
		expect(detail(null, "B", "investimento", "A")).toBe("→ Conto titoli");
	});

	it("con un conto davanti il conto non si ripete a ogni riga", () => {
		expect(detail(null, null, "investimento", "A")).toBeUndefined();
		expect(detail("PAC mensile", null, "investimento", "A")).toBe("PAC mensile");
	});

	it("un trasferimento ha già i conti nel titolo", () => {
		expect(detail(null, "B", "trasferimento")).toBeUndefined();
		expect(detail("affitto", "B", "trasferimento")).toBe("affitto");
	});

	it("un nome che manca si tace", () => {
		expect(movementDetail({ ...tx("risparmio", "X", "Y"), notes: null }, names)).toBeUndefined();
	});
});

describe("categoryTypeFor (#52)", () => {
	it("una vendita usa le categorie degli investimenti", () => {
		expect(categoryTypeFor("disinvestimento")).toBe("investimento");
	});

	it.each(["entrata", "spesa", "investimento", "risparmio", "abbonamento"])("%s resta %s", (type) => {
		expect(categoryTypeFor(type)).toBe(type);
	});
});

describe("formatAmount", () => {
	it.each([
		[12345.5, "+", "it", "+ € 12.345,50"],
		// ⚠️ In italiano `Intl` non raggruppa sotto le cinque cifre (CLDR,
		// `minimumGroupingDigits: 2`): «€ 1234,50» è ciò che l'app scrive davvero.
		[1234.5, "+", "it", "+ € 1234,50"],
		[1234.5, "−", "en", "− € 1,234.50"],
		[100, null, "it", "€ 100,00"],
		// Il segno lo decide amountSign, non il segno del numero.
		[-12.5, "−", "it", "− € 12,50"],
	] as const)("%d %j %s → %j", (amount, sign, locale, text) => {
		expect(formatAmount(amount, sign, locale, "EUR")).toBe(text);
	});

	it("il meno è tipografico (U+2212), non il trattino", () => {
		expect(formatAmount(1, "−", "it", "EUR").charCodeAt(0)).toBe(0x2212);
	});
});

describe("formatDate delle liste", () => {
	// L'orologio di chi esegue dice un ALTRO giorno: non deve contare niente.
	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(new Date(2026, 8, 1, 22, 30));
	});
	afterEach(() => {
		vi.useRealTimers();
	});

	it("oggi e ieri li dice Intl, con la maiuscola, sul giorno del chiamante", () => {
		expect(formatDate("2026-09-02", "it", "2026-09-02")).toBe("Oggi");
		expect(formatDate("2026-09-01", "it", "2026-09-02")).toBe("Ieri");
		expect(formatDate("2026-09-01", "en", "2026-09-02")).toBe("Yesterday");
	});

	it("oltre, la data: prima di ieri e da domani in poi", () => {
		expect(formatDate("2026-08-31", "it", "2026-09-02")).toBe("31 agosto");
		expect(formatDate("2026-09-03", "it", "2026-09-02")).toBe("3 settembre");
	});

	it("senza un oggi (sul server) la data, mai una parola che il browser smentirebbe", () => {
		expect(formatDate("2026-09-01", "it", null)).toBe("1 settembre");
	});
});

describe("periodWindow — da quando a quando va un periodo (30j)", () => {
	const day = (y: number, m: number, d: number) => new Date(y, m - 1, d);

	it("«7 giorni» sono sette giorni di calendario, oggi compreso, e finiscono oggi", () => {
		// Martedì 24 novembre, di sera: da mercoledì 18 a stanotte. Dal 17 erano otto.
		const now = new Date(2026, 10, 24, 22, 30);
		expect(periodWindow("7d", now)).toEqual({ from: day(2026, 11, 18), to: day(2026, 11, 25) });
		// A cavallo dell'anno, e del cambio dell'ora (25 ottobre 2026).
		expect(periodWindow("7d", new Date(2027, 0, 3))).toEqual({ from: day(2026, 12, 28), to: day(2027, 1, 4) });
		expect(periodWindow("7d", new Date(2026, 9, 27))).toEqual({ from: day(2026, 10, 21), to: day(2026, 10, 28) });
	});

	it("mese e anno sono di calendario, chiusi dai due lati", () => {
		expect(periodWindow("mese", new Date(2026, 11, 31, 23, 59))).toEqual({ from: day(2026, 12, 1), to: day(2027, 1, 1) });
		expect(periodWindow("anno", new Date(2026, 1, 28))).toEqual({ from: day(2026, 1, 1), to: day(2027, 1, 1) });
	});

	it("30 giorni e 3 mesi sono finestre mobili, aperte in avanti", () => {
		const now = new Date(2026, 10, 24);
		expect(periodWindow("30d", now)).toEqual({ from: day(2026, 10, 25), to: null });
		expect(periodWindow("3m", now)).toEqual({ from: day(2026, 8, 24), to: null });
	});

	it("solo «tutto», e ciò che non è un periodo, non filtra", () => {
		const now = new Date(2026, 10, 24);
		const open = TRANSACTION_PERIODS.filter((p) => periodWindow(p, now).from === null);
		expect(open).toEqual(["tutto"]);
		expect(periodWindow(undefined, now)).toEqual({ from: null, to: null });
		expect(periodWindow("ieri", now)).toEqual({ from: null, to: null });
	});
});

describe("signOf — il segno del flusso e di una differenza (30j)", () => {
	it("lo zero non ha segno, nemmeno quello negativo", () => {
		expect([12.5, -0.01, 0, -0].map(signOf)).toEqual(["+", "−", null, null]);
	});
});

describe("TYPE_GROUPS", () => {
	it("mette ogni tipo di movimento in un gruppo, una volta sola", () => {
		const grouped = TYPE_GROUPS.flatMap((g) => [...g.types]);
		expect([...grouped].sort()).toEqual(TRANSACTION_TYPES.map((t) => t.id).sort());
		expect(new Set(grouped).size).toBe(grouped.length);
	});
});

describe("formatBalance — il saldo di un conto (30e)", () => {
	it("negativo: il meno tipografico davanti al simbolo, come gli altri importi", () => {
		expect(formatBalance(-12.4, "it", "EUR")).toBe("− € 12,40");
	});
	it("positivo e zero: nessun segno, il saldo è neutro", () => {
		expect(formatBalance(3214.6, "it", "EUR")).toBe("€ 3214,60");
		expect(formatBalance(0, "it", "EUR")).toBe("€ 0,00");
	});
});
