import { Map as GlMap, setWorkerUrl, type ErrorEvent, type GeoJSONSource } from "maplibre-gl";
import { BASE_SOURCE, EXTRA_SOURCE, mapStyle, TAKEN_IMAGE, TAKEN_SOURCE, takenData, type MapLook, type Taken } from "@/lib/map-style";
import type { Point } from "@/lib/stops-motion";
import { lngLat, mercator, type Camera } from "@/lib/trip-map";
import type { Eye } from "@/lib/trip-map-depth";

/**
 * Il fondo della mappa: MapLibre, dietro un'interfaccia piccola (#320).
 *
 * ⚠️ Questo file si importa SOLO con `loadMapGl()`: porta con sé 255 KB compressi, più i 142 del
 * worker, che chi non apre una mappa non deve scaricare. Un `import` normale li metterebbe in ogni
 * pagina; `scripts/build-sw.mjs` li tiene anche fuori dal precache.
 *
 * Numeri, strada e movimenti non stanno qui ma in `trip-map-stage.ts`. Qui niente testi, e niente
 * del viaggio esce: ai server delle mappe si chiedono riquadri, quindi vedono la zona e l'indirizzo IP.
 */

// Il worker è un file a sé: l'indirizzo lo scrive la build. Senza, la libreria lo cercherebbe accanto
// al proprio chunk, dove non c'è.
setWorkerUrl(new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).href);

/** Quanto si aspetta il primo riquadro prima di dire che la mappa non risponde. */
const PATIENCE_MS = 12_000;
/** Sotto zero, come la scena: un viaggio largo mezzo mondo, in una card bassa, ci arriva. */
const MIN_ZOOM = -2;
const MAX_ZOOM = 17;
/** Due tocchi entro questo tempo sono un doppio tocco, per la libreria e per i browser. */
const DOUBLE_MS = 500;

export interface MapGlEvents {
	/** Si è disegnato un fotogramma, e la camera era questa: un `Eye` finché la mappa è inclinata. */
	drawn: (camera: Camera | Eye) => void;
	/** È arrivato il primo riquadro: c'è qualcosa da guardare. */
	ready: () => void;
	/** Il dispositivo ha tolto la scheda grafica alla pagina: non c'è più niente disegnato. Se torna, `ready`. */
	lost: () => void;
	/** Un dito, la rotella o la tastiera muovono la mappa. */
	grabbed: () => void;
	/** La mappa si è fermata dopo un gesto. */
	settled: () => void;
	/**
	 * `base`: non c'è mappa. `extra`: mancano le foto o il rilievo del tipo scelto, il resto sì.
	 * `relief`: la mappa è inclinata, ma senza montagne.
	 */
	failed: (what: "base" | "extra" | "relief", error: unknown) => void;
}

export interface MapGl {
	/** Porta la camera lì. Un `Eye` vuole la mappa inclinata (`tilt`). */
	jump: (camera: Camera | Eye) => void;
	/**
	 * Accende il 3D: il globo, il rilievo alzato di `relief` volte, il cielo, e i gesti che girano e
	 * inclinano. `null` rimette la mappa piatta col nord in alto, com'era. Il rilievo si scarica solo da qui.
	 */
	tilt: (relief: number | null) => void;
	/** Dove cade a schermo un punto a terra, sul rilievo: inclinata lo sa solo la libreria. */
	project: (p: Point) => Point;
	look: (look: MapLook) => void;
	/** Dove stanno i numeri e i loro nomi: la mappa non scrive i suoi lì sotto. */
	keepClear: (taken: readonly Taken[]) => void;
	/** Dopo che il contenitore ha cambiato misura; `zoom` è quello dell'app sugli schermi grandi. */
	resize: (zoom: number) => void;
	/** Disegna adesso, senza aspettare il prossimo fotogramma. */
	redraw: () => void;
	/** Con un nome si usa; con `null` è una figura. */
	interactive: (label: string | null) => void;
	/** Si vede, o c'è solo il colore del mare. ⚠️ Riguarda la tela: i numeri le stanno accanto, e restano. */
	seen: (seen: boolean) => void;
	/**
	 * Mette `el` sopra il fondo, dove la libreria ascolta i gesti: chi comincia a trascinare da un
	 * numero trascina la mappa. ⚠️ Va ripreso prima di `remove()`, che butta via tutto il contenuto.
	 */
	hold: (el: HTMLElement) => void;
	remove: () => void;
}

export function createMapGl(container: HTMLElement, camera: Camera, look: MapLook, events: MapGlEvents): MapGl {
	const map = new GlMap({
		container,
		style: mapStyle(look),
		center: lngLat(camera),
		zoom: camera.zoom,
		minZoom: MIN_ZOOM,
		maxZoom: MAX_ZOOM,
		// Il nord sta in alto e la mappa è piatta: girarla per sbaglio con due dita è la prima cosa che succede.
		maxPitch: 0,
		dragRotate: false,
		touchPitch: false,
		pitchWithRotate: false,
		boxZoom: false,
		// L'attribuzione la scrive Seichi, con parole sue e sempre visibile.
		attributionControl: false,
		// La misura la segue la scena, che deve cambiare camera nello stesso istante.
		trackResize: false,
		fadeDuration: 0,
		refreshExpiredTiles: false,
		transformRequest: (url) => ({ url, referrerPolicy: "no-referrer" }),
	});
	map.touchZoomRotate.disableRotation();
	map.keyboard.disableRotation();
	const gestures = [map.dragPan, map.scrollZoom, map.touchZoomRotate, map.doubleClickZoom, map.keyboard];

	const canvas = map.getCanvas();
	// Il foglio di stile della libreria sono 71 KB di comandi che qui non ci sono: bastano queste righe.
	Object.assign(canvas.style, { position: "absolute", left: "0", top: "0", opacity: "0" });
	Object.assign(map.getCanvasContainer().style, { position: "absolute", inset: "0" });

	const now = (): Camera => {
		const { lng, lat } = map.getCenter();
		return { ...mercator(lat, lng), zoom: map.getZoom() };
	};

	/** Le sorgenti che non hanno ancora dato un riquadro, e quando si smette di aspettarle. */
	const waiting = new Map<string, ReturnType<typeof setTimeout>>();
	const arrived = (source: string) => {
		const timer = waiting.get(source);
		if (timer === undefined) return false;
		clearTimeout(timer);
		waiting.delete(source);
		return true;
	};
	/** Da adesso, anche se la si aspettava già. */
	const expect = (source: string) => {
		const expired = () => {
			waiting.delete(source);
			// Con lo schermo spento la libreria non disegna e non chiede niente: non è colpa del server.
			if (document.hidden) return expect(source);
			events.failed(source === BASE_SOURCE ? "base" : "extra", new Error(`mappa: nessun riquadro da «${source}» in tempo`));
		};
		arrived(source);
		waiting.set(source, setTimeout(expired, PATIENCE_MS));
	};
	// Tornando da un'altra app l'attesa può essere già scaduta, e la mappa sta tornando adesso.
	const resumed = () => {
		for (const source of [...waiting.keys()]) expect(source);
	};
	document.addEventListener("visibilitychange", resumed);
	const fail = (source: string, error: unknown) => {
		if (arrived(source)) events.failed(source === BASE_SOURCE ? "base" : "extra", error);
	};
	let current = look;
	let extra = EXTRA_SOURCE[look.kind];
	const expectAll = () => {
		expect(BASE_SOURCE);
		if (extra) expect(extra);
	};
	expectAll();

	let taken: readonly Taken[] = [];
	// ⚠️ Non con l'evento `styleimagemissing`: arriva quando il riquadro è già composto senza immagine,
	// e alla prima apertura i nomi della mappa finivano sotto i numeri.
	map.setMissingStyleImageResolver((id) => {
		if (id === TAKEN_IMAGE && !map.hasImage(id)) map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
	});
	map.on("render", () => events.drawn(now()));
	map.on("sourcedata", (event) => {
		if (!("tile" in event) || !event.tile || !event.sourceId) return;
		if (arrived(event.sourceId) && event.sourceId === BASE_SOURCE) events.ready();
	});
	// Senza un ascoltatore la libreria li scriverebbe in console. Un riquadro che manca non è un
	// guasto (in mare aperto non ce ne sono); la descrizione della sorgente che manca sì.
	map.on("error", (event: ErrorEvent & { sourceId?: string; tile?: unknown }) => {
		if (event.sourceId && !event.tile) fail(event.sourceId, event.error);
	});
	// iOS toglie il contesto grafico a un'app in secondo piano, e di solito lo ridà: la libreria rifà la
	// mappa com'era, e qui le si ridà com'è adesso. Se non torna è una mappa che non risponde.
	// ⚠️ Nel frattempo lo stile non si tocca: costruirne uno chiede la scheda che non c'è.
	let lost = false;
	map.on("webglcontextlost", () => {
		lost = true;
		expectAll();
		events.lost();
	});
	map.on("webglcontextrestored", () => {
		lost = false;
		expectAll();
		map.setStyle(mapStyle(current, taken), { diff: false });
	});
	map.on("movestart", (event) => {
		if ("originalEvent" in event && event.originalEvent) events.grabbed();
	});
	map.on("moveend", (event) => {
		if ("originalEvent" in event && event.originalEvent) events.settled();
	});

	// Due tocchi svelti su un numero lo scelgono e basta: la mappa sta già andando lì, e ingrandirebbe altrove.
	let pinned = -Infinity;
	map.getCanvasContainer().addEventListener(
		"pointerdown",
		({ target, timeStamp }) => {
			if (target !== canvas) pinned = timeStamp;
			if (timeStamp - pinned < DOUBLE_MS) map.doubleClickZoom.disable();
			else map.doubleClickZoom.enable();
		},
		{ capture: true },
	);

	const gl: MapGl = {
		jump: (to) => void map.jumpTo({ center: lngLat(to), zoom: to.zoom }),
		tilt: () => {},
		project: (p) => {
			const { x, y } = map.project(lngLat(p));
			return { x, y };
		},
		look(next) {
			current = next;
			// Solo se cambia: una sorgente già arrivata non manda altri riquadri, e sembrerebbe muta.
			const wanted = EXTRA_SOURCE[next.kind];
			if (wanted !== extra) {
				if (extra) arrived(extra);
				if (wanted) expect(wanted);
				extra = wanted;
			}
			if (!lost) map.setStyle(mapStyle(next, taken));
		},
		keepClear(next) {
			taken = next;
			map.getSource<GeoJSONSource>(TAKEN_SOURCE)?.setData(takenData(next));
		},
		resize(zoom) {
			map.setPixelRatio(window.devicePixelRatio * zoom);
			map.resize();
		},
		redraw: () => void map.redraw(),
		interactive(label) {
			for (const gesture of gestures) {
				if (label === null) gesture.disable();
				else gesture.enable();
			}
			map.touchZoomRotate.disableRotation();
			canvas.tabIndex = label === null ? -1 : 0;
			canvas.style.cursor = label === null ? "" : "grab";
			if (label === null) {
				canvas.removeAttribute("role");
				canvas.removeAttribute("aria-label");
				canvas.setAttribute("aria-hidden", "true");
			} else {
				canvas.removeAttribute("aria-hidden");
				canvas.setAttribute("role", "region");
				canvas.setAttribute("aria-label", label);
			}
		},
		seen(seen) {
			// Solo da qui: nascendo sfumerebbe via. Resta anche col movimento ridotto, perché niente si sposta.
			canvas.style.transition = "opacity 300ms";
			canvas.style.opacity = seen ? "1" : "0";
		},
		hold: (el) => void map.getCanvasContainer().append(el),
		remove() {
			document.removeEventListener("visibilitychange", resumed);
			for (const timer of waiting.values()) clearTimeout(timer);
			waiting.clear();
			map.remove();
		},
	};
	gl.interactive(null);
	return gl;
}
