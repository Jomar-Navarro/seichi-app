import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSights, searchSights, SIGHTS_FOUND_MAX } from "./sight-search";

const TOKYO = { latitude: 35.6895, longitude: 139.69171 };
const KYOTO = { latitude: 35.02107, longitude: 135.75385 };
const ROMA = { latitude: 41.89193, longitude: 12.51133 };

/* Le risposte sono quelle vere di Nominatim del 2026-12-28 e del 2026-12-29, accorciate. */
const row = (name: string, type: string, lat: string, lon: string, address: object = {}, rest: object = {}) => ({
	place_id: 1,
	category: type.split("/")[0],
	type: type.split("/")[1],
	addresstype: type.split("/")[0],
	name,
	lat,
	lon,
	address,
	extratags: null,
	...rest,
});
const said = (rows: object[], near = TOKYO) => readSights(rows, near).map(({ name, kind, area }) => [name, kind, area].filter(Boolean).join(" · "));

describe("i posti trovati", () => {
	it("il nome, che cos'è e in che città, col punto al metro", () => {
		const [museum] = readSights([row("Museo Ghibli della foresta Mitaka", "tourism/museum", "35.6962518", "139.5704510", { quarter: "Shimo Renjaku", city: "Mitaka" })], TOKYO);
		expect(museum).toEqual({ name: "Museo Ghibli della foresta Mitaka", kind: "museum", area: "Mitaka", latitude: 35.69625, longitude: 139.57045 });
	});

	it("la stessa stazione cinque volte è una riga, dopo il quartiere", () => {
		const rows = [
			row("Shibuya", "boundary/administrative", "35.6637109", "139.6976941", { city: "Shibuya", province: "Tokyo" }, { addresstype: "city" }),
			row("Shibuya", "building/train_station", "35.6585428", "139.7015098", { city: "Shibuya" }),
			row("Shibuya", "railway/stop", "35.6595562", "139.7020805", { city: "Shibuya" }),
			row("Shibuya", "railway/station", "35.6595010", "139.7019720", { city: "Shibuya" }),
			row("Shibuya", "railway/station", "35.6584501", "139.7028426", { city: "Shibuya" }),
			row("Shibuya", "boundary/administrative", "35.6598417", "139.7073412", { city: "Shibuya" }, { addresstype: "quarter" }),
			row("Shibuya Sky", "tourism/viewpoint", "35.6584", "139.7022", { city: "Shibuya" }),
		];
		expect(said(rows)).toEqual(["Shibuya · district · Tokyo", "Shibuya Sky · viewpoint · Shibuya", "Shibuya · station"]);
	});

	it("una fermata si mostra solo se non c'è altro", () => {
		const stop = row("Fushimi-Inari", "railway/stop", "34.9688920", "135.7692760", { city: "Kyoto" });
		expect(said([row("Fushimi-Inari", "railway/station", "34.9688922", "135.7692574", { city: "Kyoto" }), stop], KYOTO)).toEqual(["Fushimi-Inari · station · Kyoto"]);
		expect(said([stop], KYOTO)).toEqual(["Fushimi-Inari · stop · Kyoto"]);
	});

	it("una via è una riga, non un tratto alla volta, e quella di un altro paese è un omonimo", () => {
		const rows = [
			row("Via del Corso", "highway/unclassified", "41.9021739", "12.4799324", { city: "Roma" }),
			row("Via del Corso", "highway/pedestrian", "41.9081510", "12.4774309", { city: "Roma" }),
			row("Via del Corso", "highway/tertiary", "41.8368511", "13.0482533", { village: "Olevano Romano" }),
		];
		expect(said(rows, ROMA)).toEqual(["Via del Corso · street · Roma"]);
	});

	it("una piazza, un parco nazionale e un sentiero non sono un quartiere né una fermata", () => {
		const rows = [
			row("Piazza Navona", "place/square", "41.8990", "12.4731", { city: "Roma" }),
			row("Parco nazionale di Nikkō", "boundary/national_park", "36.8", "139.5"),
			row("Philosopher's Path", "highway/footway", "35.0270", "135.7950", { city: "Kyoto" }),
			row("Kappabashi", "highway/traffic_signals", "35.7110", "139.7880", { city: "Taitō" }),
			row("Harajuku", "place/locality", "35.6702", "139.7027", { city: "Shibuya" }),
			row("Gion", "boundary/historic", "35.0037", "135.7751", { city: "Kyoto" }),
		];
		// Uno alla volta: insieme sarebbero di città diverse.
		expect(rows.map((one) => said([one])[0])).toEqual([
			"Piazza Navona · square · Roma",
			"Parco nazionale di Nikkō · park",
			"Philosopher's Path · Kyoto",
			"Kappabashi · Taitō",
			"Harajuku · district · Shibuya",
			"Gion · district · Kyoto",
		]);
	});

	it("un sentiero famoso non sparisce dietro il caffè che ne porta il nome", () => {
		const rows = [
			row("Philosopher's Path", "highway/footway", "35.0270", "135.7950", { city: "Kyoto" }),
			row("Philosopher's Path Cafe", "amenity/cafe", "35.0240", "135.7946", { city: "Kyoto" }),
		];
		expect(said(rows, KYOTO)).toEqual(["Philosopher's Path · Kyoto", "Philosopher's Path Cafe · cafe · Kyoto"]);
	});

	it("un semaforo col nome di una via non le prende il posto, in qualunque ordine arrivino", () => {
		const lights = row("Kappabashi", "highway/traffic_signals", "35.7110", "139.7880", { city: "Taitō" });
		const way = row("Kappabashi", "highway/footway", "35.7146", "139.7886", { city: "Taitō" });
		for (const rows of [[lights, way], [way, lights]]) {
			expect(readSights(rows, TOKYO)).toEqual([{ name: "Kappabashi", kind: null, area: "Taitō", latitude: 35.7146, longitude: 139.7886 }]);
		}
	});

	it("due musei vicini restano due", () => {
		const rows = [
			row("Museo Nazionale di Tokyo", "tourism/museum", "35.7190448", "139.7759676", { city: "Taitō" }),
			row("Museo nazionale d'arte occidentale", "tourism/museum", "35.7155512", "139.7759424", { city: "Taitō" }),
		];
		expect(said(rows)).toHaveLength(2);
	});

	it("chi ci si prega lo dice OpenStreetMap, non il nome", () => {
		const worship = (name: string, religion?: string) => row(name, "amenity/place_of_worship", "35.0", "135.77", {}, { extratags: religion ? { religion } : null });
		expect(said([worship("Kiyomizu-dera", "buddhist"), worship("Yasaka Shrine", "shinto"), worship("Pantheon", "christian"), worship("Senza dirlo")], KYOTO)).toEqual([
			"Kiyomizu-dera · temple",
			"Yasaka Shrine · shrine",
			"Pantheon · church",
			"Senza dirlo · worship",
		]);
	});

	it("un nome che non si sa leggere resta solo se è l'unico", () => {
		const park = row("王子駅前公園", "leisure/park", "35.7543105", "139.7384746", { city: "北区" });
		expect(said([row("PARCO", "shop/mall", "35.6620", "139.6990", { city: "Shibuya" }), park])).toEqual(["PARCO · mall · Shibuya"]);
		expect(said([park])).toEqual(["王子駅前公園 · park · 北区"]);
	});

	it("se in città non c'è, va bene anche fuori: Nara da Kyoto", () => {
		const nara = row("Nara", "boundary/administrative", "34.6845445", "135.8048359", { city: "Nara", province: "Prefettura di Nara" }, { addresstype: "city" });
		expect(said([nara], KYOTO)).toEqual(["Nara · town · Prefettura di Nara"]);
	});

	it("non più di quanti ne stanno nel pannello", () => {
		expect(readSights(Array.from({ length: 9 }, (_, i) => row(`Museo ${i}`, "tourism/museum", "35.7", "139.7")), TOKYO)).toHaveLength(SIGHTS_FOUND_MAX);
	});

	it("una risposta storta non lancia e non inventa", () => {
		for (const body of [null, "<html>", { error: "x" }, [null, {}, 3]]) expect(readSights(body, TOKYO)).toEqual([]);
		const rows = [row("", "leisure/park", "35.7", "139.7"), row("Fuori", "leisure/park", "91", "139.7"), row("Vuoto", "leisure/park", "", "139.7"), row("Strano", "leisure/park", "boh", "139.7")];
		expect(readSights(rows, TOKYO)).toEqual([]);
		expect(said([{ name: "Nudo", lat: "35.7", lon: "139.7" }])).toEqual(["Nudo"]);
	});
});

describe("la richiesta", () => {
	// L'attesa fra una richiesta e l'altra vale per tutta la pagina: ogni prova comincia molto dopo la precedente.
	let now = Date.now();
	beforeEach(() => void vi.useFakeTimers({ now: (now += 60_000) }));
	afterEach(() => {
		vi.runAllTimers();
		vi.useRealTimers();
		vi.unstubAllGlobals();
	});
	const signal = () => new AbortController().signal;
	const answering = () => {
		const ask = vi.fn<typeof fetch>(async () => Response.json([row("Museo Ghibli", "tourism/museum", "35.69625", "139.57045")]));
		vi.stubGlobal("fetch", ask);
		return ask;
	};

	it("porta solo il nome, la zona e la lingua, e si presenta con la sola origine", async () => {
		const ask = answering();
		const asked = searchSights("  Caffè & Té #3 ", KYOTO, "it", signal());
		await vi.advanceTimersByTimeAsync(2_000);
		await asked;
		const [href, init] = ask.mock.calls[0];
		const url = new URL(String(href));
		expect(url.host).toBe("nominatim.openstreetmap.org");
		expect(Object.fromEntries(url.searchParams)).toEqual({
			q: "Caffè & Té #3",
			format: "jsonv2",
			"accept-language": "it,en",
			addressdetails: "1",
			extratags: "1",
			limit: "20",
			viewbox: "135.143,35.521,136.364,34.521",
			bounded: "1",
		});
		expect(init).toMatchObject({ credentials: "omit", referrerPolicy: "strict-origin" });
	});

	it("mai due nello stesso secondo, e la stessa domanda non si rifà", async () => {
		const ask = answering();
		const all = Promise.all(["Uno", "Due", "Tre"].map((name) => searchSights(name, TOKYO, "it", signal())));
		const sent: number[] = [];
		for (let ms = 0; ms < 5_000; ms += 50) {
			await vi.advanceTimersByTimeAsync(50);
			while (sent.length < ask.mock.calls.length) sent.push(ms);
		}
		await all;
		expect(sent).toHaveLength(3);
		expect(Math.min(sent[1] - sent[0], sent[2] - sent[1])).toBeGreaterThanOrEqual(1_000);
		expect(await searchSights("Due ", TOKYO, "it", signal())).toHaveLength(1);
		expect(ask).toHaveBeenCalledTimes(3);
	});

	it("chi non aspetta più non chiede niente", async () => {
		const ask = answering();
		const gone = new AbortController();
		const asked = expect(searchSights("Quattro", TOKYO, "it", gone.signal)).rejects.toThrow();
		gone.abort();
		await vi.advanceTimersByTimeAsync(3_000);
		await asked;
		expect(ask).not.toHaveBeenCalled();
	});

	it("un servizio che rifiuta lancia, e la volta dopo si richiede", async () => {
		// Anche quando lo dice con un 200: non è «nessun posto trovato».
		const answers = [new Response("", { status: 429 }), Response.json({ error: "Unable to geocode" }), Response.json([])];
		const ask = vi.fn(async () => answers.shift()!);
		vi.stubGlobal("fetch", ask);
		for (const why of ["429", "elenco"]) {
			const asked = expect(searchSights("Cinque", TOKYO, "it", signal())).rejects.toThrow(why);
			await vi.advanceTimersByTimeAsync(3_000);
			await asked;
		}
		const asked = searchSights("Cinque", TOKYO, "it", signal());
		await vi.advanceTimersByTimeAsync(3_000);
		expect(await asked).toEqual([]);
	});

	it("un servizio che non arriva mai lancia anche lui, dopo un po'", async () => {
		vi.stubGlobal("fetch", () => new Promise(() => {}));
		const asked = expect(searchSights("Sei", TOKYO, "it", signal())).rejects.toThrow("in tempo");
		await vi.advanceTimersByTimeAsync(12_000);
		await asked;
	});

	it("vicino al bordo del mondo la zona non esce dalla mappa", async () => {
		const ask = answering();
		const asked = searchSights("Sette", { latitude: -89.9, longitude: 179.9 }, "en", signal());
		await vi.advanceTimersByTimeAsync(3_000);
		await asked;
		const { searchParams } = new URL(String(ask.mock.calls[0][0]));
		expect(searchParams.get("viewbox")).toBe("174.900,-89.400,180.000,-90.000");
		expect(searchParams.get("accept-language")).toBe("en");
	});
});
