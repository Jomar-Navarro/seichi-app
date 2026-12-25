import { describe, expect, it } from "vitest";
import { CURRENCY_COUNTRIES, THREE_DECIMAL_COUNTRIES } from "./currency-countries";
import { currencyBook, currencyRows, searchCurrencies } from "./currency-search";
import { CURRENCY_WORDS } from "./i18n/dictionaries/currency-words";
import type { Locale } from "./i18n/config";
import { isTripCurrency } from "./trip-money";

const LOCALES = ["it", "en"] as const;
const book = (locale: Locale) => currencyBook(locale, CURRENCY_WORDS[locale]);
const find = (query: string, locale: Locale = "it") => searchCurrencies(book(locale), query);
const codes = (query: string, locale: Locale = "it") => {
	const result = find(query, locale);
	return result.kind === "rows" ? result.rows.map((row) => row.code) : [];
};
const regions = (listed: string) => listed.split(/[ |]+/);

describe("la tabella delle valute", () => {
	/* Copiato a mano: è l'elenco prima della #344. Una valuta che sparisce ferma la correzione di una spesa già scritta. */
	const BEFORE_344 =
		"AED ALL AMD ARS AUD AZN BAM BRL BTN CAD CHF CLP CNY COP CRC CUP CZK DKK DOP EGP EUR GBP GEL GTQ HKD HUF IDR ILS INR ISK JMD JPY KES KGS KHR KRW KZT LAK LKR MAD MDL MKD MMK MNT MOP MUR MVR MXN MYR MZN NAD NGN NOK NPR NZD PEN PHP PKR PLN PYG QAR RON RSD SAR SCR SEK SGD THB TRY TWD TZS UAH UGX USD UYU UZS VND XAF XOF XPF ZAR ZMW";

	it("tiene tutte quelle di prima, e nessuna con tre decimali", () => {
		expect(BEFORE_344.split(" ").filter((code) => !isTripCurrency(code))).toEqual([]);
		expect(Object.keys(THREE_DECIMAL_COUNTRIES).filter(isTripCurrency)).toEqual([]);
	});

	it("ogni paese c'è una volta sola, tranne quelli che usano due monete", () => {
		const uses = new Map<string, string[]>();
		for (const [code, listed] of Object.entries(CURRENCY_COUNTRIES)) {
			for (const region of regions(listed)) uses.set(region, [...(uses.get(region) ?? []), code]);
		}
		expect(Object.fromEntries([...uses].filter(([, used]) => used.length > 1))).toEqual({
			BT: ["BTN", "INR"],
			HT: ["HTG", "USD"],
			LS: ["LSL", "ZAR"],
			NA: ["NAD", "ZAR"],
			PA: ["PAB", "USD"],
			ZW: ["USD", "ZWG"],
		});
	});

	it.each(LOCALES)("in %s ogni valuta e ogni paese hanno un nome, e non la sigla", (locale) => {
		const { all, missing } = book(locale);
		expect(all.length).toBe(Object.keys(CURRENCY_COUNTRIES).length);
		for (const entry of [...all, ...missing]) {
			expect(entry.name, entry.code).not.toBe(entry.code);
			expect(entry.countries, entry.code).not.toBe("");
			for (const place of entry.places) expect(place.name, entry.code).not.toMatch(/^[A-Z]{2}$/);
		}
	});

	it.each(LOCALES)("in %s le parole di tutti i giorni sono di un paese e di una valuta che ci sono", (locale) => {
		const known = [...Object.values(CURRENCY_COUNTRIES), ...Object.values(THREE_DECIMAL_COUNTRIES)].flatMap(regions);
		expect(Object.keys(CURRENCY_WORDS[locale].countries).filter((region) => !known.includes(region))).toEqual([]);
		expect(Object.keys(CURRENCY_WORDS[locale].currencies).filter((code) => !isTripCurrency(code))).toEqual([]);
	});
});

describe("trovare una valuta", () => {
	it.each([
		["Vietnam", "VND"],
		["dong", "VND"],
		["vnd", "VND"],
		["finl", "EUR"],
		["perù", "PEN"],
		["PERU", "PEN"],
		["hong kong", "HKD"],
		["curacao", "XCG"],
		["costa d'avorio", "XOF"],
		["olanda", "EUR"],
		["inghilterra", "GBP"],
		["repubblica ceca", "CZK"],
		["usa", "USD"],
		["dollaro americano", "USD"],
		["dubai", "AED"],
		["bali", "IDR"],
		["zanzibar", "TZS"],
		["sud africa", "ZAR"],
		["renminbi", "CNY"],
		["europa", "EUR"],
		["palestina", "ILS"],
		["franchi svizzeri", "CHF"],
		["peso messico", "MXN"],
		["bulgaria", "EUR"],
	])("«%s» → %s", (query, code) => {
		expect(codes(query)[0]).toBe(code);
	});

	it.each([
		["Netherlands", "EUR"],
		["holland", "EUR"],
		["England", "GBP"],
		["turkey", "TRY"],
		["ivory coast", "XOF"],
		["south korea", "KRW"],
		["uk", "GBP"],
		["st lucia", "XCD"],
		["saint lucia", "XCD"],
		["swiss francs", "CHF"],
	])("in inglese «%s» → %s", (query, code) => {
		expect(codes(query, "en")[0]).toBe(code);
	});

	it("cerca nella lingua dell'app", () => {
		expect(codes("giappone", "en")).toEqual([]);
		expect(codes("japan")).toEqual([]);
	});

	it("la riga dice il paese cercato, e senza una ricerca di paese quelli di cui è la moneta", () => {
		expect(find("finl")).toMatchObject({ kind: "rows", rows: [{ code: "EUR", name: "Euro", countries: "Finlandia" }] });
		expect(find("ecuador")).toMatchObject({ kind: "rows", rows: [{ code: "USD", name: "Dollaro statunitense", countries: "Ecuador" }] });
		expect(currencyRows(book("it"), ["USD"])[0].countries).toBe("Stati Uniti");
	});

	it("col nome e il paese insieme, la riga dice quel paese", () => {
		expect(find("dollaro ecuador")).toMatchObject({ kind: "rows", rows: [{ code: "USD", countries: "Ecuador" }] });
		expect(find("euro francia")).toMatchObject({ kind: "rows", rows: [{ code: "EUR", countries: "Francia" }] });
	});

	it("i nomi come si scrivono: la «and» inglese, e quelli che in italiano hanno due forme", () => {
		for (const [query, code] of [["bosnia and herzegovina", "BAM"], ["trinidad and tobago", "TTD"], ["united states of america", "USD"]]) {
			expect(find(query, "en"), query).toMatchObject({ kind: "rows", rows: [{ code }] });
		}
		for (const [query, code] of [["malesia", "MYR"], ["capoverde", "CVE"], ["tailandia", "THB"], ["santa lucia", "XCD"], ["trinidad e tobago", "TTD"]]) {
			expect(find(query), query).toMatchObject({ kind: "rows", rows: [{ code }] });
		}
	});

	it("prima le parole intere, poi chi comincia così", () => {
		expect(codes("niger")).toEqual(["XOF", "NGN"]);
	});

	it("un paese con due monete le dà tutte e due, prima la sua", () => {
		expect(codes("haiti")).toEqual(["HTG", "USD"]);
	});

	it("vuole l'inizio di una parola", () => {
		// «oman» sta dentro «Romania».
		expect(find("oman")).toEqual({ kind: "missing", country: "Oman", currency: "rial omanita" });
	});

	it("una valuta con tre decimali si trova per dirlo, dal paese, dal nome e dalla sigla", () => {
		// Il nome sta dentro una frase: la maiuscola è quella di `Intl`, nessuna aggiunta.
		const tunisia = { kind: "missing", country: "Tunisia", currency: "dinaro tunisino" };
		for (const query of ["tunisia", "Dinaro tunisino", "dinari tunisini", "TND"]) expect(find(query), query).toEqual(tunisia);
		expect(find("tunisia", "en")).toEqual({ kind: "missing", country: "Tunisia", currency: "Tunisian Dinar" });
		expect(find("jordan", "en")).toMatchObject({ kind: "missing", country: "Jordan" });
		// Con altri dinari trovati, quelli si mostrano.
		expect(codes("dinaro")).toEqual(expect.arrayContaining(["DZD", "RSD"]));
	});

	it("le parole intorno a un nome contano solo se con loro si trova", () => {
		expect(codes("isole maldive")).toEqual(["MVR"]);
		expect(codes("isole figi")).toEqual(["FJD"]);
		expect(codes("repubblica di san marino")).toEqual(["EUR"]);
		expect(codes("the uk", "en")).toEqual(codes("uk", "en"));
		expect(codes("the united states", "en")[0]).toBe("USD");
		expect(codes("the netherlands", "en")).toContain("EUR");
		expect(codes("the seychelles", "en")).toEqual(["SCR"]);
		// Qui la parola è nel nome: non si scarta, o ci sarebbero tutte le altre.
		expect(codes("repubblica ceca")).toEqual(["CZK"]);
		expect(codes("isole cook")).toEqual(["NZD"]);
		// Una valuta che non si può scegliere si dice lo stesso.
		expect(find("repubblica di tunisia")).toMatchObject({ kind: "missing", country: "Tunisia" });
	});

	it("vuota, di soli segni o senza risposta, non trova niente", () => {
		for (const query of ["", "  ", "!?", "xyzzy"]) expect(find(query), query).toEqual({ kind: "none" });
	});
});

describe("l'elenco", () => {
	it("è in ordine alfabetico, e le valute del viaggio nell'ordine in cui arrivano", () => {
		const names = book("it").all.map((row) => row.name);
		expect(names).toEqual([...names].sort(new Intl.Collator("it-IT").compare));
		expect(names[0]).toBe("Afghani");
		expect(currencyRows(book("it"), ["JPY", "EUR"]).map((row) => row.name)).toEqual(["Yen giapponese", "Euro"]);
		expect(currencyRows(book("it"), ["JPY", "XXX"]).map((row) => row.code)).toEqual(["JPY"]);
	});

	it("lo yuan è nell'elenco col suo nome, nelle due lingue (#307)", () => {
		expect(currencyRows(book("it"), ["CNY"])[0].name).toBe("Yuan cinese");
		expect(currencyRows(book("en"), ["CNY"])[0].name).toBe("Chinese Yuan");
	});
});
