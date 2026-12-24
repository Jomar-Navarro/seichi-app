import { describe, expect, it } from "vitest";

import { RATE_SERVICE, readTodayRate, todayRateUrl } from "./today-rate";

const DAY = "2026-11-05";

it("verso il servizio vanno due valute e il giorno, nient'altro", () => {
	expect(todayRateUrl(RATE_SERVICE, "JPY", "EUR", DAY)).toBe("https://api.frankfurter.dev/v2/rate/JPY/EUR?date=2026-11-05");
});

describe("readTodayRate", () => {
	/** Una risposta vera di Frankfurter. */
	const answer = { date: DAY, base: "JPY", quote: "EUR", rate: 0.0057815 };
	const read = (body: unknown) => readTodayRate(body, "JPY", "EUR", DAY);

	it.each([
		["quella di oggi", answer],
		["quella di sei giorni fa, dopo una festa lunga", { ...answer, date: "2026-10-30" }],
		["con un campo in più", { ...answer, source: "ecb" }],
	])("si legge: %s", (_, body) => {
		expect(read(body)).toBe(0.0057815);
	});

	it.each([
		["niente", null],
		["un testo", "0.0057815"],
		["un elenco", [answer]],
		["la forma della versione prima", { amount: 1, base: "JPY", date: DAY, rates: { EUR: 0.0057815 } }],
		["una valuta che non conosce", { status: 422, message: "invalid currency: XXX" }],
		["senza il cambio", { date: DAY, base: "JPY", quote: "EUR" }],
		["il cambio come testo", { ...answer, rate: "0.0057815" }],
		["zero", { ...answer, rate: 0 }],
		["sotto zero", { ...answer, rate: -0.0057815 }],
		["non un numero", { ...answer, rate: Number.NaN }],
		["infinito", { ...answer, rate: Number.POSITIVE_INFINITY }],
		["un'altra valuta di partenza", { ...answer, base: "CNY" }],
		["la coppia al contrario", { ...answer, base: "EUR", quote: "JPY" }],
		["fermo da un mese", { ...answer, date: "2026-10-05" }],
		["senza una data", { ...answer, date: undefined }],
		["con una data che non si legge", { ...answer, date: "ieri" }],
	])("non è un cambio: %s", (_, body) => {
		expect(read(body)).toBeNull();
	});
});
