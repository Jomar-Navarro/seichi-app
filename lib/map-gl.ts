import { LngLat, Map as GlMap, setWorkerUrl, type ErrorEvent, type GeoJSONSource, type Source } from "maplibre-gl";
import { BASE_SOURCE, EXTRA_SOURCE, mapStyle, PHOTO_SOURCE, photoLevel, RELIEF_SOURCE, TAKEN_IMAGE, TAKEN_SOURCE, takenData, type MapLook, type Taken } from "@/lib/map-style";
import { prefersReducedMotion } from "@/lib/motion";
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
/** Quanto si inclina col 3D: oltre, il cielo si mangia la mappa. */
const MAX_PITCH = 72;
/**
 * Quanto si perde dettaglio verso l'orizzonte, col 3D: livelli di zoom sullo schermo, e quante volte i
 * riquadri di una mappa piatta. La libreria usa 9,3 e 3: laggiù c'è la foschia, e si scaricava per niente.
 */
const FAR_DETAIL = [14, 2] as const;
/** Di passaggio non si chiedono riquadri più fini di questi: arriverebbero a movimento finito. */
const PASSING_ZOOM = 1;
/** In quanto il centro raggiunge la quota del terreno sotto di sé (costante di tempo). */
const GROUND_MS = 250;
/** Sotto il metro non si vede più: ci si ferma. */
const GROUND_NEAR_M = 1;
/** Partendo da fermi l'ultimo passo è di chissà quando: più di un fotogramma lento alla volta sarebbe uno scatto. */
const GROUND_STEP_MS = 32;
/** L'equatore, in metri: serve a dire quanto sta in alto la camera. */
const EQUATOR_M = 40_075_017;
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
	/** Un tocco sulla mappa, dove non c'è un numero. */
	tapped: () => void;
	/**
	 * `base`: non c'è mappa. `extra`: mancano le foto o il rilievo del tipo scelto, il resto sì.
	 * `relief`: la mappa è inclinata, ma senza montagne.
	 */
	failed: (what: "base" | "extra" | "relief", error: unknown) => void;
	/** Il rilievo dato per muto è arrivato lo stesso. */
	reliefCame: () => void;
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
	/** Di quanti metri il terreno in un punto sta sopra la quota media di `over`, coi monti alzati: 0 finché non si sa. */
	rise: (p: Point, over: readonly Point[]) => number;
	/** Si attraversano molti livelli di zoom di corsa: bastano riquadri larghi, finché non si rallenta. */
	passing: (on: boolean) => void;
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
		boxZoom: false,
		// L'attribuzione la scrive Seichi, con parole sue e sempre visibile.
		attributionControl: false,
		// La misura la segue la scena, che deve cambiare camera nello stesso istante.
		trackResize: false,
		fadeDuration: 0,
		refreshExpiredTiles: false,
		// Oltre il tetto di una sorgente i riquadri si allargano, non si ritagliano. Un ritaglio prende il nome del
		// riquadro vero e resta in memoria al suo posto: dopo `passing()` la costa era quella vista dal mondo.
		zoomLevelsToOverscale: undefined,
		transformRequest: (url) => ({ url, referrerPolicy: "no-referrer" }),
	});
	const gestures = [map.dragPan, map.scrollZoom, map.touchZoomRotate, map.doubleClickZoom, map.keyboard];
	/** Di quante volte sono alzate le montagne; `null` è la mappa piatta. */
	let relief: number | null = null;
	/** La mappa si usa col dito, o è una figura. */
	let usable = false;
	const applyGestures = () => {
		const turns = usable && relief !== null;
		for (const gesture of gestures) {
			if (usable) gesture.enable();
			else gesture.disable();
		}
		for (const gesture of [map.dragRotate, map.touchPitch]) {
			if (turns) gesture.enable();
			else gesture.disable();
		}
		if (turns) {
			map.touchZoomRotate.enableRotation();
			map.keyboard.enableRotation();
		} else {
			map.touchZoomRotate.disableRotation();
			map.keyboard.disableRotation();
		}
	};

	const canvas = map.getCanvas();
	// Il foglio di stile della libreria sono 71 KB di comandi che qui non ci sono: bastano queste righe.
	Object.assign(canvas.style, { position: "absolute", left: "0", top: "0", opacity: "0" });
	Object.assign(map.getCanvasContainer().style, { position: "absolute", inset: "0" });

	const now = (): Camera | Eye => {
		const { lng, lat } = map.getCenter();
		const camera = { ...mercator(lat, lng), zoom: map.getZoom() };
		if (relief === null) return camera;
		const { left = 0, right = 0, top = 0, bottom = 0 } = map.getPadding();
		return { ...camera, pitch: map.getPitch(), bearing: map.getBearing(), dx: (left - right) / 2, dy: (top - bottom) / 2 };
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
	/** L'ultima cosa detta del rilievo è che non risponde. */
	let bare = false;
	const tellFailed = (source: string, error: unknown) => {
		if (source === RELIEF_SOURCE) bare = true;
		events.failed(source === BASE_SOURCE ? "base" : source === RELIEF_SOURCE ? "relief" : "extra", error);
	};
	/** Da adesso, anche se la si aspettava già. */
	const expect = (source: string) => {
		const expired = () => {
			waiting.delete(source);
			// Con lo schermo spento la libreria non disegna e non chiede niente: non è colpa del server.
			if (document.hidden) return expect(source);
			tellFailed(source, new Error(`mappa: nessun riquadro da «${source}» in tempo`));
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
		if (arrived(source)) tellFailed(source, error);
	};
	let current = look;
	let extra = EXTRA_SOURCE[look.kind];
	const expectAll = () => {
		expect(BASE_SOURCE);
		if (extra) expect(extra);
		if (relief !== null) expect(RELIEF_SOURCE);
	};
	expectAll();

	let taken: readonly Taken[] = [];
	// ⚠️ Non con l'evento `styleimagemissing`: arriva quando il riquadro è già composto senza immagine,
	// e alla prima apertura i nomi della mappa finivano sotto i numeri.
	map.setMissingStyleImageResolver((id) => {
		if (id === TAKEN_IMAGE && !map.hasImage(id)) map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
	});
	// ⚠️ Nel frattempo lo stile non si tocca: costruirne uno chiede la scheda che non c'è.
	let lost = false;
	/** La libreria confronta due stili solo se il primo ha finito di leggerlo, o lo scrive in console. */
	let styled = false;
	/** Vale per le sorgenti che ci sono: si ridice a ogni stile. */
	const saveFar = () => {
		if (lost || !styled || relief === null) return;
		map.setSourceTileLodParams(...FAR_DETAIL);
		const photos = map.getSource(PHOTO_SOURCE);
		const usual = photos?.calculateTileZoom;
		if (photos && usual) photos.calculateTileZoom = (center, ...rest) => photoLevel(center, usual(center, ...rest));
	};
	map.on("style.load", () => {
		styled = true;
		saveFar();
	});
	const restyle = (diff = styled) => {
		if (lost) return;
		if (!diff) styled = false;
		map.setStyle(mapStyle(current, taken, relief), { diff });
		saveFar();
	};

	/*
	 * La quota del centro, col 3D. Incollato al terreno (il default della libreria) il centro sobbalza
	 * su ogni monte mentre si segue un treno; fermo al livello del mare, con le montagne alzate, una
	 * città alta esce dall'inquadratura. Nei movimenti nostri lo insegue piano; nei gesti torna alla libreria.
	 * Inquadrando più tappe conta la quota delle tappe: in mezzo c'è spesso una cresta, e loro, a valle,
	 * finivano sotto il pannello.
	 */
	let climbed = -Infinity;
	let climbing = 0;
	/** Quanto è alta la mappa. ⚠️ Mai letta dentro un movimento: a ogni fotogramma la pagina rifarebbe i conti. */
	let tall = container.clientHeight;
	/** Le sorgenti tenute larghe mentre si passa, e fin dove vanno di solito. */
	const held: { source: Source; maxzoom: number }[] = [];
	/** La quota del terreno in un punto, o `null` finché non è arrivata. */
	const groundAt = (center: LngLat): number | null => {
		if (lost) return null;
		const found = map.terrain?.getElevationAndDEMStateForLngLat(center, Math.floor(map.getZoom()));
		return found?.demState === "loaded" ? found.elevation : null;
	};
	/** Le tappe che si inquadrano: nessuna, se si guarda un punto. */
	let framed: readonly Point[] = [];
	/** La quota media di alcuni punti, contando quelli di cui si sa. */
	const levelOf = (points: readonly Point[]): number | null => {
		const known = points.flatMap((p) => groundAt(LngLat.convert(lngLat(p))) ?? []);
		return known.length > 0 ? known.reduce((sum, metres) => sum + metres, 0) / known.length : null;
	};
	const levelAt = (center: LngLat) => (framed.length > 0 ? levelOf(framed) : groundAt(center));
	/** Quanti metri la camera sta sopra il punto che guarda. */
	const height = (center: LngLat, zoom: number, pitch: number) => {
		const radians = Math.PI / 180;
		const metres = (EQUATOR_M * Math.cos(center.lat * radians)) / (512 * 2 ** zoom);
		const away = (0.5 * tall) / Math.tan((map.getVerticalFieldOfView() * radians) / 2);
		return away * metres * Math.cos(pitch * radians);
	};
	/** Dove sta il centro a questo passo, andando verso la sua quota. */
	const climb = (center: LngLat, zoom: number, pitch: number) => {
		const time = performance.now();
		const elapsed = Math.min(time - climbed, GROUND_STEP_MS);
		climbed = time;
		const from = map.getCameraTargetElevation();
		const to = levelAt(center);
		if (to === null) return from;
		// ⚠️ Con la camera sotto terra la libreria cambia zoom e inclinazione, e non li rimette: da molto
		// vicino a una città alta la quota si prende di colpo.
		if (prefersReducedMotion() || to - from > height(center, zoom, pitch) / 2) return to;
		return from + (to - from) * (1 - Math.exp(-elapsed / GROUND_MS));
	};
	const rest = () => {
		cancelAnimationFrame(climbing);
		climbing = 0;
	};
	// Il rilievo arriva anche a camera ferma, quando nessuno chiama più `jump`.
	const follow = () => {
		if (climbing || relief === null) return;
		climbed = performance.now();
		const step = () => {
			climbing = 0;
			// Incollato vuol dire che la mappa l'ha presa un dito, e ci pensa la libreria.
			if (map.getCenterClampedToGround()) return;
			const center = map.getCenter();
			const to = levelAt(center);
			if (to === null || Math.abs(to - map.getCameraTargetElevation()) < GROUND_NEAR_M) return;
			map.jumpTo({ elevation: climb(center, map.getZoom(), map.getPitch()) });
			climbing = requestAnimationFrame(step);
		};
		climbing = requestAnimationFrame(step);
	};

	map.on("render", () => events.drawn(now()));
	// Un’alzata diversa sposta il terreno senza far arrivare niente di nuovo.
	map.on("idle", follow);
	map.on("sourcedata", (event) => {
		if (!("tile" in event) || !event.tile || !event.sourceId) return;
		if (arrived(event.sourceId) && event.sourceId === BASE_SOURCE) events.ready();
		if (event.sourceId !== RELIEF_SOURCE) return;
		// Con la rete lenta arriva dopo che lo si è dato per muto: la frase non è più vera.
		if (bare) {
			bare = false;
			events.reliefCame();
		}
		follow();
	});
	// Senza un ascoltatore la libreria li scriverebbe in console. Un riquadro che manca non è un
	// guasto (in mare aperto non ce ne sono); la descrizione della sorgente che manca sì.
	map.on("error", (event: ErrorEvent & { sourceId?: string; tile?: unknown }) => {
		if (event.sourceId && !event.tile) fail(event.sourceId, event.error);
	});
	// iOS toglie il contesto grafico a un'app in secondo piano, e di solito lo ridà: la libreria rifà la
	// mappa com'era, e qui le si ridà com'è adesso. Se non torna è una mappa che non risponde.
	map.on("webglcontextlost", () => {
		lost = true;
		rest();
		expectAll();
		events.lost();
	});
	map.on("webglcontextrestored", () => {
		lost = false;
		expectAll();
		restyle(false);
	});
	/** Un gesto la tiene, finché non si ferma. */
	let inHand = false;
	const byHand = (event: object) => "originalEvent" in event && Boolean(event.originalEvent);
	const grab = () => {
		inHand = true;
		if (relief !== null) {
			rest();
			map.setCenterClampedToGround(true);
		}
		events.grabbed();
	};
	map.on("movestart", (event) => {
		if (byHand(event)) grab();
	});
	// ⚠️ Il primo scatto della rotella la libreria lo annuncia senza l'evento che lo ha causato, come se la mappa
	// si muovesse da sola: chi la guarda non saprebbe che è in mano a qualcuno.
	map.on("wheel", grab);
	map.on("moveend", (event) => {
		if (!inHand && !byHand(event)) return;
		inHand = false;
		events.settled();
	});
	// Un numero sta nello stesso contenitore, e il suo tocco arriva anche qui.
	map.on("click", ({ originalEvent }) => {
		if (originalEvent.target === canvas) events.tapped();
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
		jump(to) {
			const center = lngLat(to);
			if (relief === null) return void map.jumpTo({ center, zoom: to.zoom });
			map.setCenterClampedToGround(false);
			const eye = "pitch" in to ? to : null;
			framed = eye?.over ?? [];
			map.jumpTo({
				center,
				zoom: to.zoom,
				elevation: climb(LngLat.convert(center), to.zoom, eye?.pitch ?? map.getPitch()),
				...(eye && {
					pitch: eye.pitch,
					bearing: eye.bearing,
					// Il punto guardato cade al centro di ciò che il padding lascia libero.
					padding: { left: Math.max(0, 2 * eye.dx), right: Math.max(0, -2 * eye.dx), top: Math.max(0, 2 * eye.dy), bottom: Math.max(0, -2 * eye.dy) },
				}),
			});
			follow();
		},
		tilt(next) {
			if (next === relief) return;
			const was = relief;
			relief = next;
			// Già inclinata cambia solo l'alzata: camera, gesti e attese restano.
			if (was !== null && next !== null) return restyle();
			rest();
			map.stop();
			if (next === null) {
				arrived(RELIEF_SOURCE);
				map.jumpTo({ pitch: 0, bearing: 0, elevation: 0, padding: { left: 0, right: 0, top: 0, bottom: 0 } });
				map.setMaxPitch(0);
				map.setCenterClampedToGround(true);
			} else {
				map.setMaxPitch(MAX_PITCH);
				map.setCenterClampedToGround(false);
				expect(RELIEF_SOURCE);
			}
			applyGestures();
			restyle();
		},
		project: (p) => {
			const { x, y } = map.project(lngLat(p));
			return { x, y };
		},
		rise(p, over) {
			const [ground, level] = [levelOf([p]), levelOf(over)];
			return ground === null || level === null ? 0 : ground - level;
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
			restyle();
		},
		keepClear(next) {
			taken = next;
			map.getSource<GeoJSONSource>(TAKEN_SOURCE)?.setData(takenData(next));
		},
		resize(zoom) {
			map.setPixelRatio(window.devicePixelRatio * zoom);
			map.resize();
			tall = container.clientHeight;
		},
		passing(on) {
			if (on === held.length > 0) return;
			for (const { source, maxzoom } of held.splice(0)) source.maxzoom = maxzoom;
			// Non le foto: pesano un decimo delle strade, e larghe si vedrebbero sfocate.
			const heavy = [BASE_SOURCE, RELIEF_SOURCE, ...(extra && current.kind !== "satellite" ? [extra] : [])];
			for (const id of on && !lost ? heavy : []) {
				const source = map.getSource(id);
				// Prima che arrivi la sua descrizione non si sa ancora fin dove va.
				if (!source?.loaded()) continue;
				held.push({ source, maxzoom: source.maxzoom });
				source.maxzoom = PASSING_ZOOM;
			}
			// Se la camera è già ferma, i riquadri giusti si chiedono da qui.
			saveFar();
		},
		redraw: () => void map.redraw(),
		interactive(label) {
			usable = label !== null;
			applyGestures();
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
			rest();
			for (const timer of waiting.values()) clearTimeout(timer);
			waiting.clear();
			map.remove();
		},
	};
	gl.interactive(null);
	return gl;
}
