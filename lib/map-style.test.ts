import { validateStyleMin } from "@maplibre/maplibre-gl-style-spec";
import { describe, expect, it } from "vitest";
import { BASE_SOURCE, EXTRA_SOURCE, MAP_KINDS, mapStyle, TAKEN_SOURCE, takenData } from "./map-style";

/*
 * `@maplibre/maplibre-gl-style-spec` arriva con `maplibre-gl`, che lo usa per lo stesso controllo:
 * un livello sbagliato non fa cadere la mappa, sparisce e basta.
 */
const LOOKS = MAP_KINDS.flatMap((kind) => [true, false].flatMap((dark) => (["it", "en"] as const).map((locale) => ({ kind, dark, locale, hide: ["Kyoto", "L'Aquila"] }))));

describe("lo stile della mappa", () => {
	it.each(LOOKS)("$kind, scuro $dark, $locale: valido per la libreria", (look) => {
		expect(validateStyleMin(mapStyle(look))).toEqual([]);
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
