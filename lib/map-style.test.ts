import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";
import { BASE_SOURCE, EXTRA_SOURCE, MAP_KINDS, mapStyle, photoLevel, RELIEF_SOURCE, TAKEN_SOURCE, takenData } from "./map-style";

/*
 * `@maplibre/maplibre-gl-style-spec` arriva con `maplibre-gl`, che lo usa per lo stesso controllo:
 * un livello sbagliato non fa cadere la mappa, sparisce e basta.
 */
const LOOKS = MAP_KINDS.flatMap((kind) => [true, false].flatMap((dark) => (["it", "en"] as const).map((locale) => ({ kind, dark, locale, hide: ["Kyoto", "L'Aquila"] }))));

describe("lo stile della mappa", () => {
	it.each(LOOKS)("$kind, scuro $dark, $locale: valido per la libreria, piatta e col rilievo", (look) => {
		expect(validateStyleMin(mapStyle(look))).toEqual([]);
		expect(validateStyleMin(mapStyle(look, [], 3))).toEqual([]);
	});

	it("ogni tipo chiede solo le sorgenti che usa", () => {
		for (const kind of MAP_KINDS) {
			const extra = EXTRA_SOURCE[kind];
			const style = mapStyle({ kind, dark: true, locale: "it", hide: [] });
			expect(Object.keys(style.sources).sort(), kind).toEqual([BASE_SOURCE, TAKEN_SOURCE, ...(extra ? [extra] : [])].sort());
			const used = new Set(style.layers.flatMap((layer) => ("source" in layer ? [layer.source] : [])));
			expect([...used].sort(), kind).toEqual(Object.keys(style.sources).sort());
		}
	});

	it("senza rilievo niente globo, cielo, terreno né quote da scaricare", () => {
		for (const look of LOOKS) {
			const style = mapStyle(look);
			expect(style).toEqual(mapStyle(look, [], null));
			expect(Object.keys(style).sort()).toEqual(["glyphs", "layers", "sources", "version"]);
			expect(style.sources).not.toHaveProperty(RELIEF_SOURCE);
			expect(style.layers.some((layer) => layer.type === "hillshade"), look.kind).toBe(look.kind === "rilievo");
		}
	});

	it("col rilievo: globo, cielo, e le ombre dalle stesse quote; chi guardava il rilievo tiene le sue, le foto non ne hanno", () => {
		for (const look of LOOKS) {
			const style = mapStyle(look, [], 3);
			const extra = EXTRA_SOURCE[look.kind];
			expect(style.projection).toEqual({ type: "globe" });
			expect(style.sky).toBeDefined();
			expect(style.terrain).toEqual({ source: RELIEF_SOURCE, exaggeration: 3 });
			// Con la dissolvenza, al cambio di tema il terreno tiene i colori di prima.
			expect(style.transition).toEqual({ duration: 0 });
			expect(Object.keys(style.sources).sort(), look.kind).toEqual([BASE_SOURCE, TAKEN_SOURCE, RELIEF_SOURCE, ...(extra ? [extra] : [])].sort());
			const shades = style.layers.flatMap((layer) => (layer.type === "hillshade" ? [layer.source] : []));
			expect(shades, look.kind).toEqual(look.kind === "satellite" ? [] : [extra ?? RELIEF_SOURCE]);
		}
	});

	it("in una vista inclinata le foto sono di una raccolta sola: fino al livello 6, o dal 7", () => {
		for (let center = 4; center < 13; center += 0.05) {
			// A 50 gradi la libreria va da 2,7 livelli sotto lo zoom, in alto, a 0,2 sopra, in basso.
			const levels = [-2.7, -2, -0.8, 0, 0.2].map((off) => Math.round(photoLevel(center, center + off)));
			expect(new Set(levels.map((level) => level > 6)).size, `zoom ${center.toFixed(2)}: ${levels.join()}`).toBe(1);
		}
		// Dove non c'entra il confine, e all'orizzonte, decide la libreria.
		expect([photoLevel(5, 4.2), photoLevel(11, 10.4), photoLevel(8, 3)]).toEqual([4.2, 10.4, 3]);
	});

	it("il cielo segue il tema, e sopra le foto è quello scuro", () => {
		const sky = (kind: (typeof MAP_KINDS)[number], dark: boolean) => JSON.stringify(mapStyle({ kind, dark, locale: "it", hide: [] }, [], 3).sky);
		expect(sky("mappa", true)).not.toBe(sky("mappa", false));
		expect(sky("satellite", false)).toBe(sky("mappa", true));
	});

	it("lo spazio dei numeri è in cima, dove la libreria comincia ad assegnare i posti", () => {
		const taken = [{ at: [135.75, 35.02] as [number, number], reach: [17, 90, 17, 17] as [number, number, number, number] }];
		const style = mapStyle({ kind: "mappa", dark: true, locale: "it", hide: [] }, taken);
		expect(validateStyleMin(style)).toEqual([]);
		expect(style.layers.at(-1)).toMatchObject({ source: TAKEN_SOURCE });
		expect(style.sources[TAKEN_SOURCE]).toMatchObject({ data: takenData(taken) });
		// Della tappa parte verso la mappa solo il punto, e resta nel browser: né nome né date.
		expect(JSON.stringify(takenData(taken))).toBe('{"type":"FeatureCollection","features":[{"type":"Feature","properties":{"reach":[17,90,17,17]},"geometry":{"type":"Point","coordinates":[135.75,35.02]}}]}');
	});

	it("chiaro e scuro hanno colori diversi, sopra le foto no", () => {
		const paint = (kind: (typeof MAP_KINDS)[number], dark: boolean) => JSON.stringify(mapStyle({ kind, dark, locale: "it", hide: [] }).layers);
		expect(paint("mappa", true)).not.toBe(paint("mappa", false));
		expect(paint("satellite", true)).toBe(paint("satellite", false));
	});
});
