import { afterEach, describe, expect, it, vi } from "vitest";
import { countryName, PLACES_MAX, readPlaces, searchPlaces, stillFits } from "./places";

/* Le risposte sono quelle vere di Open-Meteo del 2026-12-23, accorciate. */
const row = (name: string, feature_code: string, admin1: string | null, country_code: string, latitude = 35.02107, longitude = 135.75385) => ({
	id: 1,
	name,
	feature_code,
	admin1,
	country_code,
	latitude,
	longitude,
	country: "ignorato",
});

describe("i posti trovati", () => {
	it("la regione si scrive solo se dice qualcosa in più del nome", () => {
		const places = readPlaces({
			results: [
				row("Kyoto", "PPLA", "prefettura di Kyoto", "JP"),
				row("Miyajima", "PPL", "prefettura di Hiroshima", "JP", 34.299, 132.322),
				row("Seul", "PPLC", "Seul", "KR", 37.566, 126.978),
			],
		});
		expect(places.map((p) => [p.name, p.region, p.country])).toEqual([
			["Kyoto", null, "JP"],
			["Miyajima", "prefettura di Hiroshima", "JP"],
			["Seul", null, "KR"],
		]);
		expect(places[0]).toMatchObject({ latitude: 35.02107, longitude: 135.75385 });
	});

	it("un eliporto e un tempio non sono tappe, un'isola e un monte sì", () => {
		const results = [
			row("Kyoto Heliport", "AIRH", "x", "JP"),
			row("Ginkaku-ji", "TMPL", "x", "JP"),
			row("Bali", "ISL", "x", "ID"),
			row("Hakone Yama", "MTS", null, "JP"),
		];
		expect(readPlaces({ results }).map((p) => p.name)).toEqual(["Bali", "Hakone Yama"]);
	});

	it("un codice si legge per intero: la metropolitana non è un monte, e una città distrutta non è una città", () => {
		const kept = (codes: string[]) => codes.filter((code) => readPlaces({ results: [row("x", code, null, "JP")] }).length === 1);
		const stops = ["PPL", "PPLA", "PPLA2", "PPLC", "PPLX", "ADM1", "ADMD", "PCLI", "ISL", "ISLS", "PRK", "RGN", "RESN", "MT", "MTS", "PK", "VLC", "LK", "BCH", "VAL", "PEN", "CAPE", "OAS"];
		expect(kept(stops)).toEqual(stops);
		expect(kept(["MTRO", "ADMF", "ADM1H", "PKLT", "PRKGT", "PRKHQ", "PPLQ", "PPLW", "PPLH", "PCLH", "RSTN", "AIRP", ""])).toEqual([]);
	});

	it("mentre si aspetta restano solo i posti che vanno ancora bene", () => {
		const [osaka] = readPlaces({ results: [row("Ōsaka", "PPLA", null, "JP")] });
		expect(["", "o", "Osa ", "ŌSAKA"].map((query) => stillFits(osaka, query))).toEqual([true, true, true, true]);
		expect(["Os a", "Osakaa", "Nara"].map((query) => stillFits(osaka, query))).toEqual([false, false, false]);
	});

	it("lo stesso posto due volte è una riga sola, due omonimi restano due", () => {
		const results = [row("Burano", "PPL", "Veneto", "IT"), row("Burano", "ISL", "Veneto", "IT"), row("Burano", "PPL", "Lombardia", "IT")];
		expect(readPlaces({ results }).map((p) => p.region)).toEqual(["Veneto", "Lombardia"]);
	});

	it("non più di quanti ne stanno sopra la tastiera", () => {
		expect(readPlaces({ results: Array.from({ length: 9 }, (_, i) => row(`Osaka ${i}`, "PPL", null, "JP")) })).toHaveLength(PLACES_MAX);
	});

	it("i decimali sono quelli della colonna", () => {
		expect(readPlaces({ results: [row("Kyoto", "PPLA", null, "JP", 35.0210749, 135.7538531)] })[0]).toMatchObject({ latitude: 35.02107, longitude: 135.75385 });
	});

	it("una risposta storta non lancia e non inventa", () => {
		expect(readPlaces({ generationtime_ms: 0.07 })).toEqual([]);
		expect(readPlaces(null)).toEqual([]);
		expect(readPlaces("<html>")).toEqual([]);
		const results = [null, {}, row("", "PPL", null, "JP"), row("Fuori", "PPL", null, "JP", 91), { ...row("Testo", "PPL", null, "JP"), latitude: "35" }, row("Strano", "PPL", null, "jpn")];
		expect(readPlaces({ results })).toEqual([{ name: "Strano", region: null, country: null, latitude: 35.02107, longitude: 135.75385 }]);
	});
});

describe("la richiesta", () => {
	afterEach(() => vi.unstubAllGlobals());

	it("porta solo il testo scritto e la lingua, e resta un valore", async () => {
		const ask = vi.fn(async () => Response.json({ results: [] }));
		vi.stubGlobal("fetch", ask);
		await searchPlaces("  Caffè & Té #3 ", "it", new AbortController().signal);
		const [href, init] = ask.mock.calls[0] as unknown as [string, RequestInit];
		const url = new URL(href);
		expect(url.host).toBe("geocoding-api.open-meteo.com");
		expect(Object.fromEntries(url.searchParams)).toEqual({ name: "Caffè & Té #3", count: "12", language: "it", format: "json" });
		expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "no-referrer" });
	});

	it("un servizio che rifiuta lancia: non è «nessun posto»", async () => {
		vi.stubGlobal("fetch", async () => new Response("", { status: 429 }));
		await expect(searchPlaces("Kyoto", "it", new AbortController().signal)).rejects.toThrow("429");
	});

	it("un servizio che non arriva mai lancia anche lui, dopo un po'", async () => {
		vi.useFakeTimers();
		vi.stubGlobal("fetch", () => new Promise(() => {}));
		const asked = expect(searchPlaces("Kyoto", "it", new AbortController().signal)).rejects.toThrow("in tempo");
		await vi.advanceTimersByTimeAsync(8_000);
		await asked;
		vi.useRealTimers();
	});
});

describe("il nome di un paese", () => {
	it("è nella lingua di chi legge, e senza sigla non c'è", () => {
		expect(countryName("JP", "it")).toBe("Giappone");
		expect(countryName("JP", "en")).toBe("Japan");
		expect(countryName("HK", "it")).toBe("Hong Kong");
		expect(countryName(null, "it")).toBeNull();
		expect(countryName("non una sigla", "it")).toBeNull();
	});
});
