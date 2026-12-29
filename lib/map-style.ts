import type { StyleSpecification } from "maplibre-gl";
import type { Locale } from "@/lib/i18n/config";

/**
 * L'aspetto della mappa delle tappe (#320): i riquadri di OpenFreeMap con i colori di Seichi.
 *
 * ⚠️ I colori sono scritti qui e non presi da `globals.css`, perché la mappa si disegna in WebGL e
 * non legge `var()`. Stanno vicini a quelli dei due temi senza coincidere: terra e acqua non sono
 * superfici dell'app. Le tavole approvate usano questi.
 *
 * Il solo `import type` è voluto: questo file è leggero e la libreria no.
 */

/** I tipi di mappa, nell'ordine in cui si scelgono. */
export const MAP_KINDS = ["mappa", "satellite", "rilievo", "trasporti"] as const;
export type MapKind = (typeof MAP_KINDS)[number];

/** Le foto del satellite. */
export const PHOTO_SOURCE = "sat";
/** La sorgente in più che un tipo chiede: se non risponde, si torna alla mappa semplice. */
export const EXTRA_SOURCE: Partial<Record<MapKind, string>> = { satellite: PHOTO_SOURCE, rilievo: "dem" };
/** La sorgente senza la quale non c'è mappa: strade, coste, nomi. */
export const BASE_SOURCE = "ofm";
/** La libreria arrotonda: da qui le foto sono quelle del livello 7. */
const PHOTO_CHANGE = 6.5;
/** Lo zoom a cui il centro della mappa inclinata chiederebbe il livello 7. */
const PHOTO_CENTER = 7.25;
/** Più in là di così c'è la foschia dell'orizzonte: sarebbero tanti riquadri per niente. */
const PHOTO_FAR = 4.5;
/**
 * Fino al livello 6 le foto sono un'altra raccolta, col fondo del mare disegnato di blu; dal 7 il mare è
 * quasi nero. Inclinata, la mappa chiede livelli diversi da vicino e da lontano, e in acqua si vedevano
 * i riquadri: così stanno tutti da una parte, quella del centro. `center` è lo zoom della mappa, `level`
 * il livello che la libreria sceglierebbe per un riquadro.
 */
export function photoLevel(center: number, level: number): number {
	if (center < PHOTO_CENTER) return Math.min(level, PHOTO_CHANGE - 0.01);
	return level > PHOTO_FAR ? Math.max(level, PHOTO_CHANGE) : level;
}

/**
 * Le quote che alzano il terreno, nel 3D. Ne vengono anche le ombre: la libreria consiglia in console
 * una sorgente per ciascuna, ma si scaricherebbe quasi il triplo per vederle appena più fini.
 */
export const RELIEF_SOURCE = "quote";

type Layer = StyleSpecification["layers"][number];
type Expression = unknown[];

const PALETTE = {
	light: { land: "#efe9dc", water: "#c9d4d8", wood: "#e0dfc9", town: "#e6dfd0", road: "#fbf8f1", casing: "#d9cfba", lane: "#f6f2e8", border: "#a89f8c", text: "#33373d", minor: "#6b6558", halo: "#f3eee3", sea: "#5f7680", rail: "#8a8375", shade: "#6d6250", lit: "#fffdf7", sky: "#dfe6e6", horizon: "#f6f1e6" },
	dark: { land: "#2a2823", water: "#15191b", wood: "#2c2e25", town: "#33302a", road: "#4a453b", casing: "#201e1b", lane: "#3b372f", border: "#6f6858", text: "#ece6da", minor: "#b3ab9b", halo: "#1f1d1a", sea: "#7f97a1", rail: "#8f897b", shade: "#0c0b0a", lit: "#5c5548", sky: "#0f1214", horizon: "#2b3032" },
};
/** Treni, metro e tram, con gli inchiostri ao, aka e midori dei due temi. */
const LINES = {
	light: { rail: "#4c6588", metro: "#96543d", tram: "#5c7350" },
	dark: { rail: "#8fa7c9", metro: "#d0907a", tram: "#93ad85" },
};
/** Sopra le foto si scrive in bianco in tutti e due i temi: sotto c'è sempre il mare o un bosco. */
const OVER_PHOTO = { text: "#ffffff", minor: "#f1ede4", halo: "rgba(20,22,20,0.85)", sea: "#d5e2e6", border: "#e9e2d2" };

const TILES = "https://tiles.openfreemap.org";
const PHOTOS = "https://tiles.mapterhorn.com";

const grows = (...stops: number[]): Expression => ["interpolate", ["exponential", 1.4], ["zoom"], ...stops];
const oneOf = (property: string, ...values: string[]): Expression => ["match", ["get", property], values, true, false];
const classIs = (...values: string[]) => oneOf("class", ...values);
const STATION: Expression = ["all", classIs("railway"), oneOf("subclass", "station", "halt", "subway")];

export interface MapLook {
	kind: MapKind;
	dark: boolean;
	locale: Locale;
	/** I nomi delle tappe: li scrive già Seichi accanto ai numeri. */
	hide: string[];
}

/** Ciò che Seichi scrive sopra una tappa: quanto prende sopra, a destra, sotto e a sinistra del punto. */
export interface Taken {
	at: [longitude: number, latitude: number];
	reach: [top: number, right: number, bottom: number, left: number];
}
export const TAKEN_SOURCE = "tappe";
export const takenData = (taken: readonly Taken[]) => ({
	type: "FeatureCollection" as const,
	features: taken.map(({ at, reach }) => ({ type: "Feature" as const, properties: { reach }, geometry: { type: "Point" as const, coordinates: at } })),
});
/** Un'immagine di un pixel trasparente: la fornisce `map-gl.ts` quando la libreria la chiede. */
export const TAKEN_IMAGE = "niente";

/** `relief` è di quante volte il 3D alza le montagne; `null` è la mappa piatta. */
export function mapStyle({ kind, dark, locale, hide }: MapLook, taken: readonly Taken[] = [], relief: number | null = null): StyleSpecification {
	const photo = kind === "satellite";
	const transit = kind === "trasporti";
	const theme = dark || photo ? "dark" : "light";
	const c = photo ? { ...PALETTE.dark, ...OVER_PHOTO } : PALETTE[theme];
	const lines = LINES[theme];
	const names = locale === "it" ? ["name:it", "name:latin", "name_en", "name"] : ["name_en", "name:en", "name:latin", "name"];
	const name: Expression = ["coalesce", ...names.map((key) => ["get", key])];

	const line = (id: string, filter: Expression, color: string, width: Expression, paint = {}, layout = {}) => ({
		id,
		type: "line",
		source: BASE_SOURCE,
		"source-layer": "transportation",
		filter,
		layout: { "line-cap": "round", "line-join": "round", ...layout },
		paint: { "line-color": color, "line-width": width, ...paint },
	});
	const label = (id: string, from: string, filter: Expression, size: number | Expression, color: string, paint = {}, layout = {}) => ({
		id,
		type: "symbol",
		source: BASE_SOURCE,
		"source-layer": from,
		filter,
		layout: { "text-field": name, "text-font": ["Noto Sans Regular"], "text-size": size, "text-max-width": 7, "text-padding": 8, ...layout },
		paint: { "text-color": color, "text-halo-color": c.halo, "text-halo-width": 1.4, ...paint },
	});
	const area = (id: string, from: string, color: string, opacity: number, filter?: Expression) => ({
		id,
		type: "fill",
		source: BASE_SOURCE,
		"source-layer": from,
		...(filter ? { filter } : {}),
		paint: { "fill-color": color, "fill-opacity": opacity },
	});

	// Le foto le ombre le hanno già. Nel 3D servono anche agli altri tipi: un monte di un colore solo non si
	// vede. Chi guarda il rilievo tiene le sue, o accendendo il 3D sparirebbero finché arrivano le quote.
	const shades = kind === "rilievo" ? EXTRA_SOURCE.rilievo : !photo && relief !== null ? RELIEF_SOURCE : undefined;
	const heights = { type: "raster-dem", url: `${PHOTOS}/tilejson.json`, tileSize: 512, encoding: "terrarium", maxzoom: 12 };
	const shadows = {
		id: "rilievo",
		type: "hillshade",
		source: shades,
		paint: { "hillshade-exaggeration": dark ? 0.75 : 0.55, "hillshade-shadow-color": c.shade, "hillshade-highlight-color": c.lit, "hillshade-accent-color": c.shade },
	};
	const ground = photo
		? [{ id: "foto", type: "raster", source: "sat", paint: { "raster-saturation": -0.12, "raster-brightness-max": 0.94 } }]
		: [
				{ id: "terra", type: "background", paint: { "background-color": c.land } },
				area("bosco", "landcover", c.wood, transit ? 0.4 : 0.9, classIs("wood", "forest")),
				area("abitato", "landuse", c.town, 0.8, classIs("residential", "suburb", "neighbourhood", "commercial", "industrial")),
				area("parco", "park", c.wood, 0.5),
				...(shades ? [shadows] : []),
				area("acqua", "water", c.water, 1, ["!=", ["get", "brunnel"], "tunnel"]),
				{ id: "fiumi", type: "line", source: BASE_SOURCE, "source-layer": "waterway", minzoom: 9, paint: { "line-color": c.water, "line-width": grows(9, 0.6, 16, 5) } },
			];

	// Con i trasporti le strade si fanno da parte.
	const quiet = transit ? { "line-opacity": 0.55 } : {};
	const fades = (low: number, high: number): Expression => ["interpolate", ["linear"], ["zoom"], 5, low, 8, transit ? 0.55 : high];
	const roads = photo
		? [line("autostrade", classIs("motorway", "trunk"), "rgba(255,250,235,0.6)", grows(6, 0.4, 14, 3.4), { "line-opacity": ["interpolate", ["linear"], ["zoom"], 5, 0.12, 7, 0.35, 10, 0.8] })]
		: [
				line("minori", classIs("minor", "service", "tertiary"), c.lane, grows(12, 0.5, 14, 2, 17, 10), quiet),
				line("secondarie-bordo", classIs("primary", "secondary"), c.casing, grows(9, 0.6, 14, 6, 17, 18), quiet),
				line("secondarie", classIs("primary", "secondary"), c.road, grows(9, 0.3, 14, 4.4, 17, 15), quiet),
				line("autostrade-bordo", classIs("motorway", "trunk"), c.casing, grows(5, 0.6, 10, 3.2, 14, 8), { "line-opacity": fades(0.3, 1) }),
				line("autostrade", classIs("motorway", "trunk"), c.road, grows(5, 0.4, 10, 1.8, 14, 6), { "line-opacity": fades(0.45, 1) }),
			];

	const mainRail: Expression = ["all", classIs("rail"), ["!", ["has", "service"]]];
	const urban = (...values: string[]): Expression => ["all", classIs("transit"), oneOf("subclass", ...values)];
	const rails = transit
		? [
				line("tram", urban("tram", "light_rail", "monorail", "funicular"), lines.tram, grows(9, 1, 14, 2.6)),
				line("treni", mainRail, lines.rail, grows(5, 1, 10, 2, 14, 3)),
				line("metro", urban("subway"), lines.metro, grows(9, 1.6, 14, 4)),
			]
		: photo
			? []
			: [line("treni", mainRail, c.rail, grows(8, 0.4, 14, 1.4), { "line-opacity": 0.7, "line-dasharray": [4, 2] }, { "line-cap": "butt" })];
	const stations = transit
		? [
				{
					id: "stazioni-punto",
					type: "circle",
					source: BASE_SOURCE,
					"source-layer": "poi",
					minzoom: 12,
					filter: STATION,
					paint: { "circle-radius": 3.5, "circle-color": c.halo, "circle-stroke-color": c.text, "circle-stroke-width": 1.4 },
				},
				label("stazioni", "poi", STATION, 12, c.text, {}, { "text-anchor": "top", "text-offset": [0, 0.6], "text-optional": true }),
			]
		: [];
	const borders = {
		id: "confini",
		type: "line",
		source: BASE_SOURCE,
		"source-layer": "boundary",
		filter: ["all", ["<=", ["get", "admin_level"], 2], ["!=", ["get", "maritime"], 1]],
		paint: { "line-color": c.border, "line-width": 0.8, "line-dasharray": [3, 3], "line-opacity": 0.6 },
	};
	const notOurs: Expression = ["!", ["any", ...names.map((key) => ["in", ["coalesce", ["get", key], ""], ["literal", hide]])]];

	return {
		version: 8,
		...(relief === null
			? {}
			: {
					// Il terreno ridisegna i suoi riquadri al cambio di stile, non durante la dissolvenza della
					// libreria: con quella, cambiando tema restavano i colori di prima.
					transition: { duration: 0 },
					projection: { type: "globe" },
					sky: {
						"sky-color": c.sky,
						"horizon-color": c.horizon,
						"fog-color": c.horizon,
						"sky-horizon-blend": 0.7,
						"horizon-fog-blend": 0.6,
						"fog-ground-blend": 0.75,
						// L'alone del globo, che da vicino sparisce.
						"atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 0.55, 4, 0.25, 6, 0],
					},
					terrain: { source: RELIEF_SOURCE, exaggeration: relief },
				}),
		glyphs: `${TILES}/fonts/{fontstack}/{range}.pbf`,
		sources: {
			[BASE_SOURCE]: { type: "vector", url: `${TILES}/planet` },
			[TAKEN_SOURCE]: { type: "geojson", data: takenData(taken) },
			...(photo ? { [PHOTO_SOURCE]: { type: "raster", url: `${PHOTOS}/imagery/tilejson.json`, tileSize: 512, maxzoom: 13 } } : {}),
			...(kind === "rilievo" ? { dem: heights } : {}),
			...(relief === null ? {} : { [RELIEF_SOURCE]: heights }),
		},
		// I costruttori qui sopra danno oggetti larghi; che lo stile sia valido lo prova `map-style.test.ts`
		// con il validatore della libreria, che guarda anche dentro le espressioni.
		layers: [
			...ground,
			...roads,
			...rails,
			borders,
			label("mare", "water_name", ["==", ["geometry-type"], "Point"], 12, c.sea, { "text-halo-width": 0 }, { "text-font": ["Noto Sans Italic"] }),
			...stations,
			label("paesi", "place", classIs("town", "village"), grows(9, 11, 14, 14), c.minor),
			label("quartieri", "place", ["all", classIs("suburb", "neighbourhood", "quarter"), notOurs], 12, c.minor),
			label("citta", "place", ["all", classIs("city"), notOurs], grows(5, 12, 12, 17), c.text, {}, { "symbol-sort-key": ["get", "rank"] }),
			// In cima, perché i posti si assegnano da qui in giù: un nome della mappa che finirebbe sotto un
			// numero, e spunterebbe a metà, si sposta o non si scrive.
			{
				id: "occupato",
				type: "symbol",
				source: TAKEN_SOURCE,
				layout: { "icon-image": TAKEN_IMAGE, "icon-allow-overlap": true, "icon-padding": ["get", "reach"] },
			},
		] as Layer[],
	} as StyleSpecification;
}
