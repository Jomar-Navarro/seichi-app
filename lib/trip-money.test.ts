import { describe, expect, it } from "vitest";
import { currencyDecimals } from "./i18n/format";
import { currencyPlural, formatOriginal, formatRate, isTripCurrency, tripCurrencyOptions, tripDates } from "./trip-money";

describe("formatOriginal", () => {
	it("col codice davanti e i decimali della valuta", () => {
		expect(formatOriginal(10200, "JPY", "it")).toBe("JPY 10.200");
		expect(formatOriginal(120, "CNY", "it")).toBe("CNY 120,00");
		expect(formatOriginal(120, "CNY", "en")).toBe("CNY 120.00");
	});
});

describe("formatRate", () => {
	it("dai due importi, nel verso che si legge", () => {
		expect(formatRate(200, 32000, "JPY", "EUR", "it")).toBe("1 € = 160 JPY");
		expect(formatRate(200, 12610, "PHP", "EUR", "it")).toBe("1 € = 63,05 PHP");
		expect(formatRate(118, 100, "GBP", "EUR", "it")).toBe("1 GBP = 1,18 €");
	});
});

describe("tripDates", () => {
	const today = "2026-11-05";

	it("lo stesso mese si scrive una volta sola", () => {
		expect(tripDates("2026-11-03", "2026-11-16", "it", today)).toBe("3–16 novembre");
		expect(tripDates("2026-11-03", "2026-11-16", "en", today)).toBe("3–16 November");
	});

	it("due mesi, uno per data", () => {
		expect(tripDates("2026-10-28", "2026-11-04", "it", today)).toBe("28 ottobre – 4 novembre");
	});

	it("l'anno una volta sola, se non cambia lungo il viaggio", () => {
		expect(tripDates("2027-10-28", "2027-11-04", "it", today)).toBe("28 ottobre – 4 novembre 2027");
		expect(tripDates("2026-12-28", "2027-01-04", "it", today)).toBe("28 dicembre 2026 – 4 gennaio 2027");
	});

	it("senza ritorno, o in giornata, una data sola", () => {
		expect(tripDates("2026-11-03", null, "it", today)).toBe("3 novembre");
		expect(tripDates("2026-11-03", "2026-11-03", "it", today)).toBe("3 novembre");
	});

	it("l'anno solo se non è questo, e mai prima di sapere che giorno è", () => {
		expect(tripDates("2025-05-02", "2025-05-05", "it", today)).toContain("2025");
		expect(tripDates("2025-05-02", "2025-05-05", "it", null)).not.toContain("2025");
	});
});

describe("le valute del viaggio", () => {
	it("lo yuan è nell'elenco col suo nome, ha i centesimi e lo yen no (#307)", () => {
		const label = (locale: "it" | "en") => tripCurrencyOptions(locale).find((o) => o.value === "CNY")?.label;
		expect(label("it")).toBe("Yuan cinese · CNY");
		expect(label("en")).toBe("Chinese Yuan · CNY");
		expect(currencyDecimals("CNY")).toBe(2);
		expect(currencyDecimals("JPY")).toBe(0);
	});

	it("ognuna ha un nome in entrambe le lingue, e nessuna si ripete", () => {
		for (const locale of ["it", "en"] as const) {
			const options = tripCurrencyOptions(locale);
			expect(new Set(options.map((o) => o.value)).size).toBe(options.length);
			for (const o of options) expect(o.label, o.value).not.toBe(`${o.value} · ${o.value}`);
		}
	});

	it("riconosce le sue e basta", () => {
		expect(isTripCurrency("CNY")).toBe(true);
		expect(isTripCurrency("jpy")).toBe(false);
		expect(isTripCurrency(null)).toBe(false);
	});

	it("il nome dentro una frase", () => {
		expect(currencyPlural("EUR", "it")).toBe("euro");
		expect(currencyPlural("JPY", "it")).toBe("yen giapponesi");
	});
});
