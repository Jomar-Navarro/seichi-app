"use client";

import { ChevronLeft, ChevronRight, Layers, Maximize2, Route as RouteIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { announce } from "@/components/UI/Announcer";
import TextAction from "@/components/UI/TextAction";
import { InSheetLayer, useHydrated } from "@/components/UI/SheetLayer";
import { MAP_CHROME_ATTR, MAP_OVER_ATTR, TripMapStage } from "@/components/UI/trip-map-stage";
import { whenTopEntryGone } from "@/components/UI/useCloseOnBack";
import { useDialog, useDismissLayer } from "@/components/UI/useDialog";
import { layoutPlace, layoutRect } from "@/lib/app-zoom";
import { countLabel } from "@/lib/flight-words";
import { capitalize, fill, plural } from "@/lib/i18n/format";
import { INK_DROP_TTL_MS } from "@/lib/ink-drop";
import { canDrawMap, loadMapGl } from "@/lib/map-gl-loader";
import { MAP_KINDS, type MapKind, type MapLook } from "@/lib/map-style";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";
import { flightsAround, tripCount, type TripFlight } from "@/lib/trip-flights";
import { hasPoint, tripRoute, type Inset } from "@/lib/trip-map";
import { sightsAt, sightTime, type TripSight } from "@/lib/trip-sights";
import { cityAt, citiesOn, CITY_ZOOM, dayRoad, firstDay, placedSights, SIGHT_ZOOM, spotNear, type Frame } from "@/lib/trip-sights-map";
import { directionsFrom, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import { useTheme } from "./ThemeProvider";
import TripDirections from "./TripDirections";
import { FlightMark, useFlightWords } from "./TripFlightPieces";
import { MapCredits, MapKindPicker, MapNote, MapRound, SightCredits, TripMapPins } from "./TripMapPieces";
import { CityPanel, MapStep, SightMark, StopSights, TripMapSightPins, type SightPin } from "./TripMapSights";
import { useTripDates } from "./TripPieces";
import { HuntField, HuntPanel, useSightSearch } from "./TripSightHunt";
import { useSightWords, type SightActions } from "./TripSightPieces";
import { StopNumber } from "./TripStopPieces";
import { useMapGround } from "./useMapGround";
import type { TripMapState } from "./useTripMap";

/** Segna la mappa, com'è adesso: la larghezza della pagina e l'ingresso la cercano per nome. */
export const TRIP_MAP_ATTR = "data-trip-map";

// ── il tipo di mappa, che resta su questo dispositivo ──────────────────────

const KIND_KEY = "seichi-mappa";
const kindListeners = new Set<() => void>();
/** Quando la memoria del dispositivo non si può scrivere, vale almeno finché la pagina è aperta. */
let kindHere: MapKind | null = null;
const isKind = (value: string | null): value is MapKind => MAP_KINDS.some((kind) => kind === value);

function savedKind(): MapKind {
	if (kindHere) return kindHere;
	try {
		const saved = localStorage.getItem(KIND_KEY);
		return isKind(saved) ? saved : "mappa";
	} catch {
		return "mappa";
	}
}

function saveKind(kind: MapKind) {
	kindHere = kind;
	try {
		localStorage.setItem(KIND_KEY, kind);
	} catch {
		// Ignorabile: la prossima volta si riapre la mappa semplice.
	}
	for (const listener of kindListeners) listener();
}

const subscribeKind = (listener: () => void) => {
	kindListeners.add(listener);
	return () => void kindListeners.delete(listener);
};

// ── quanto spazio resta per le tappe ───────────────────────────────────────

/** Sul pannello: `city` se si guardano i posti da vedere. */
const PANEL_ATTR = "data-map-panel";
const COLUMN_ATTR = "data-map-column";
const CARD_INSET: Inset = { top: 48, right: 46, bottom: 64, left: 40 };

/**
 * Quanto spazio coprono i comandi e il pannello. Le tappe stanno sopra il pannello, o di fianco dove
 * lì ce n'è di più: su un telefono steso, sopra non ne resta. Lì i bottoni tondi arrivano a metà
 * schermo, e ci si ferma prima di loro: un numero gli finiva sotto.
 */
function insetOf(frame: HTMLElement, wide: boolean): Inset {
	const base = layoutPlace(frame);
	const edges = (attr: string) => {
		const el = frame.querySelector<HTMLElement>(`[${attr}]`);
		if (!el) return null;
		const { x, y } = layoutPlace(el);
		return { top: y - base.y, bottom: y - base.y + el.offsetHeight, left: x - base.x, right: x - base.x + el.offsetWidth };
	};
	const column = frame.clientWidth > frame.clientHeight ? edges(COLUMN_ATTR) : null;
	// I posti di una città riempiono lo schermo, e a destra finirebbero sotto i comandi: le tappe no, sono poche e lontane.
	const right = column ? frame.clientWidth - column.left + 24 : edges(COLUMN_ATTR) && frame.querySelector(`[${PANEL_ATTR}="city"]`) ? 88 : 48;
	const free = wide ? { top: 64, right: 88, bottom: 64, left: 48 } : { top: (edges(MAP_CHROME_ATTR)?.bottom ?? 72) + 24, right, bottom: 48, left: 40 };
	const panel = edges(PANEL_ATTR);
	if (!panel) return free;
	const above = { ...free, bottom: frame.clientHeight - panel.top + 48 };
	const beside = { ...free, left: panel.right + 40 };
	const room = ({ top, right, bottom, left }: Inset) => Math.max(0, frame.clientWidth - left - right) * Math.max(0, frame.clientHeight - top - bottom);
	return room(beside) > room(above) ? beside : above;
}

/**
 * Le tappe sulla mappa (#320; schede `viaggi.md` § 3 e `viaggi-movimento.md` § 4), e i posti da vedere di
 * ognuna (#378). Sul telefono è una card che si apre a tutto schermo; sul computer sta accanto all'elenco e
 * si usa lì. È sempre la stessa mappa (`TripMapStage`), che cambia posto. Un volo (#340) si sceglie
 * dall'elenco accanto.
 *
 * `covered`: un pannello copre la pagina, e i cambiamenti aspettano che si chiuda. `still`: nello
 * scheletro i numeri ci sono già e la libreria comincia a scaricarsi, il fondo no.
 */
export default function TripMap({
	trip,
	today,
	map,
	sights,
	city = null,
	covered = false,
	still = false,
	onOpenStop,
	onOpenFlight,
}: {
	trip: Trip;
	/** L'id della tappa dove si è, o del volo che si prende (`hereNow()`): lo stesso dell'elenco. */
	today: string | null;
	map: TripMapState;
	sights: {
		/** Tutti quelli del viaggio, con le modifiche che il server non ha ancora confermato. */
		all: readonly TripSight[];
		/** Il giorno di chi guarda. */
		date: string;
		actions?: SightActions;
		onOpen?: (sight: TripSight) => void;
	};
	/** L'id della tappa, se è la mappa della pagina di una città: si parte dai suoi posti. */
	city?: string | null;
	covered?: boolean;
	still?: boolean;
	onOpenStop?: (stop: TripStop) => void;
	onOpenFlight?: (flight: TripFlight) => void;
}) {
	const { t, locale } = useI18n();
	const words = t.trips.stops.map;
	const sightWords = t.trips.sights.map;
	const flightWords = useFlightWords();
	const dayWords = useSightWords();
	const dates = useTripDates();
	const dark = useTheme().resolved === "dark";
	const { wide, full, status, setStatus, choose, asked, kinds, setKinds, place } = map;
	/** La mappa si usa dov'è, o a tutto schermo; nella card è una figura. */
	const usable = !still && (wide || full);
	const tilted = map.tilted && usable && status === "ready";

	// Il pannello che salva copre la mappa: la tappa nuova compare quando si torna a vederla.
	const [{ stops, flights }, setShown] = useState({ stops: trip.stops, flights: trip.flights });
	if (!covered && (stops !== trip.stops || flights !== trip.flights)) setShown({ stops: trip.stops, flights: trip.flights });
	const route = useMemo(() => tripRoute(stops, city ? [] : flights), [stops, flights, city]);
	const chosen = stops.findIndex((stop) => stop.id === map.chosen && hasPoint(stop));
	const flight = flights.find(({ id }) => id === map.chosen && route.legs.some((leg) => leg.flight === id));

	// I posti da vedere: dove stanno, e che cosa se ne guarda.
	const { all, date, actions } = sights;
	const cities = useMemo(() => citiesOn(route, all), [route, all]);
	const target = map.hunt ? all.find(({ id }) => id === map.hunt?.ids[map.hunt.i]) : undefined;
	const hunt = target ? map.hunt : null;
	const around = target && stops.find(({ id }) => id === target.stop_id);
	const search = useSightSearch(hunt, target, around && hasPoint(around) ? around : null);
	useEffect(() => {
		// Tolto intanto da un altro dispositivo: non c'è più niente da cercare.
		if (map.hunt && !target) map.seekEnd();
	});
	const placed = useMemo(() => placedSights(all), [all]);
	const sight = hunt ? undefined : placed.find(({ id }) => id === map.chosen);
	const inside = stops.find(({ id }) => id === place.stop);
	const day = place.day !== null && placed.some((other) => other.stop_id === place.stop && other.day === place.day) ? place.day : null;
	const picked = hunt ? null : chosen < 0 ? (flight?.id ?? null) : stops[chosen].id;
	const [seeking, seeked, aimed] = [hunt !== null, target?.id, hunt ? null : map.chosen];
	const { rows, pick: row } = search;
	const spots = useMemo(() => {
		const cityOf = (id: string | undefined) => cities.find((other) => other.id === id);
		// Nella pagina di una città ci sono i suoi; entrando in un'altra dal viaggio, quelli di tutte.
		const shown = place.above || place.stop === null ? placed : placed.filter((other) => other.stop_id === place.stop);
		const pins = shown.flatMap((other): SightPin[] => {
			const home = cityOf(other.stop_id);
			if (!home || other.id === seeked) return [];
			const { id, stop_id, name, day: when, seen } = other;
			const mine = id === aimed;
			return [{ id, stop: stop_id, name, day: when, seen, at: spotNear(other, home.at), chosen: mine, faint: seeking || (day !== null && !mine && (when !== day || stop_id !== place.stop)) }];
		});
		const near = cityOf(place.stop ?? undefined);
		const found = seeking && near ? rows.map((other, i): SightPin => ({ id: `trovato-${i}`, stop: null, name: other.name, day: null, seen: false, at: spotNear(other, near.at), chosen: i === row, faint: false })) : [];
		const road = day === null || seeking ? [] : pins.filter((pin) => pin.stop === place.stop && pin.day === day).map(({ at }) => at);
		return { pins: [...pins, ...found], road: dayRoad(road), hunting: seeking };
	}, [cities, placed, place.above, place.stop, day, seeking, seeked, aimed, rows, row]);

	/** I posti di una città, anche di un giorno solo; o la città, se non ne ha ancora sulla mappa. */
	const cityFrame = (id: string | null, only: string | null = null, empty = false): Frame | null => {
		const home = cities.find((other) => other.id === id);
		if (!home) return null;
		const own = empty ? [] : placed.filter((other) => other.stop_id === id && (only === null || other.day === only)).map((other) => spotNear(other, home.at));
		return own.length > 0 ? { points: own, closest: SIGHT_ZOOM } : { points: [home.at], closest: CITY_ZOOM };
	};
	const focus = spots.pins.find((pin) => pin.chosen);
	let frame: Frame | null = null;
	if (focus) frame = { points: [focus.at], closest: SIGHT_ZOOM };
	// Mentre si aspetta la risposta la mappa resta dov'è, a meno che non si sia aperta adesso.
	else if (hunt) frame = search.state === "searching" && (hunt.inside || !search.fresh) ? null : cityFrame(place.stop, null, true);
	else if (picked === null && !place.loose) frame = cityFrame(place.stop, day);

	const wanted = useSyncExternalStore(subscribeKind, savedKind, () => "mappa" as const);
	const [mute, setMute] = useState<MapKind | null>(null);
	/** Il rilievo non risponde: la mappa si inclina lo stesso. */
	const [bare, setBare] = useState(false);
	const kind = mute === wanted ? "mappa" : wanted;
	// Una stringa: spuntare un posto rifà l'elenco, non i nomi, e un aspetto nuovo ridisegna tutta la mappa.
	const named = [...route.stops.map((stop) => stop.place), ...placed.map(({ name }) => name)].join("\n");
	const look = useMemo<MapLook>(() => ({ kind, dark, locale, hide: named.split("\n") }), [kind, dark, locale, named]);

	// Sul server non c'è un documento in cui crearla: i numeri compaiono con la pagina viva.
	const [made] = useState(() => (typeof document === "undefined" ? null : new TripMapStage()));
	const stage = useHydrated() ? made : null;
	const missing = status === "failed" || status === "unsupported";
	const kindFailed = fill(words.kindFailed, { kind: words.kinds[wanted] });
	/** Il fuoco della tastiera è qui: sulla mappa, a tutto schermo, o sull'avviso che ne prende il posto. */
	const held = useRef(false);
	useMapGround(still || missing ? null : stage, look, {
		status: (next) => {
			setStatus(next);
			// L'avviso nasce già scritto, e chi non vede non lo sentirebbe.
			if (next === "failed" && held.current) announce(words.failed);
		},
		extraFailed: () => {
			setMute(wanted);
			// Col pannello dei tipi aperto lo dice lui.
			if (!kinds) announce(kindFailed);
		},
		reliefFailed: () => {
			setBare(true);
			announce(words.reliefFailed);
		},
		reliefCame: () => setBare(false),
	});
	useEffect(() => {
		// Se non arriva lo dirà la pagina vera, che la chiede di nuovo.
		if (still && canDrawMap()) loadMapGl().catch(() => {});
	}, [still]);

	/** Cresce a ogni «Mostra tutte le tappe». */
	const [shows, setShows] = useState(0);
	const pick = (id: string) => {
		// Da lontano, nella pagina di una città: il suo numero riporta ai suoi posti.
		if (id === city) return map.enter(id, null);
		choose(id);
		const stop = stops.find((s) => s.id === id);
		if (stop && id !== picked) announce(`${stop.place}, ${dates(stop)}`);
	};
	/** Un posto da vedere: toccato di nuovo si torna a guardarli tutti. */
	const pickSight = (id: string) => {
		if (hunt) return search.setPick(spots.pins.filter((pin) => pin.stop === null).findIndex((pin) => pin.id === id));
		choose(id === sight?.id ? null : id);
		const next = placed.find((other) => other.id === id);
		if (next && next !== sight) announce([next.name, next.day && dayWords.date(next.day)].filter(Boolean).join(", "));
	};
	const enter = (stop: TripStop) => map.enter(stop.id, firstDay(all, stop.id, date));
	const showAll = () => {
		map.showTrip();
		setShows((n) => n + 1);
	};
	const kindsButton = useRef<HTMLButtonElement>(null);
	const closeKinds = () => {
		setKinds(false);
		kindsButton.current?.focus({ preventScroll: true });
	};
	useDismissLayer(kinds && (wide || full), closeKinds);
	// A tutto schermo lo fa `MapStep`, che risponde anche a Indietro.
	useDismissLayer(wide && hunt !== null, map.seekEnd);

	const card = useRef<HTMLElement>(null);
	const notice = useRef<HTMLDivElement>(null);
	const cardHost = useRef<HTMLDivElement>(null);
	const shell = useRef<HTMLDivElement>(null);
	const field = useRef<HTMLInputElement>(null);

	const face = kinds ? "kinds" : hunt ? "hunt" : chosen >= 0 ? "stop" : flight ? "flight" : sight ? "sight" : inside ? "city" : "trip";
	// La mappa e il suo avviso si danno il cambio, e così i pannelli: chi se ne va porta via il fuoco, che passa a chi resta.
	// ⚠️ Non in `useLayoutEffect`: chiudendo lo schermo intero la pagina è inerte finché non ha finito `useDialog`.
	useEffect(() => {
		if (!held.current || document.activeElement !== document.body) return;
		const next = full ? shell.current?.querySelector<HTMLElement>("[role=dialog]") : missing ? notice.current?.querySelector("button") : card.current;
		next?.focus({ preventScroll: true });
		// La ricerca cambia ciò che mostra a ogni passo, e il bottone appena premuto se ne va.
	}, [missing, full, face, search.key, search.state]);
	const holding = { onFocus: () => void (held.current = true), onBlur: () => void (held.current = false) };

	useLayoutEffect(() => stage?.watch(), [stage]);
	// Prima di `dock()`: stringendo la finestra non c'è più una tappa scelta, e la card mostra tutto il viaggio.
	useLayoutEffect(() => stage?.choose(picked), [stage, picked, asked]);
	useLayoutEffect(() => stage?.look(frame, asked));
	useLayoutEffect(() => {
		const frame = card.current;
		if (!stage || full || !frame || !cardHost.current) return;
		stage.dock(cardHost.current, () => (wide ? insetOf(frame, true) : CARD_INSET));
	}, [stage, wide, full, missing]);
	useLayoutEffect(() => {
		const saved = Date.now() - useUIStore.getState().transactionSavedAt <= INK_DROP_TTL_MS;
		stage?.setRoute(route, today, saved);
		// `missing`: i numeri che se ne vanno con la mappa tornano nuovi, e la scena deve ritrovarli.
	}, [stage, route, today, missing]);
	useLayoutEffect(() => stage?.setSights(spots), [stage, spots, missing]);
	useEffect(() =>
		stage?.listen({
			moved(zoom, at) {
				// ⚠️ Ciò che è scelto davvero, non `map.chosen`: può essere un posto che non c'è più.
				if (!usable || hunt || chosen >= 0 || flight || sight) return;
				const next = cityAt(zoom, at, cities.filter(({ id }) => placed.some((other) => other.stop_id === id)), place.stop);
				if (next !== undefined) map.wander(next);
			},
			tapped() {
				if (sight) choose(null);
			},
		}),
	);
	useLayoutEffect(() => void stage?.root.classList.toggle("map-over-photo", kind === "satellite"), [stage, kind]);
	const hands = tilted ? words.handsTilted : words.hands;
	useLayoutEffect(() => stage?.setHands(usable ? hands : null), [stage, usable, hands]);
	useLayoutEffect(() => stage?.tilt(tilted), [stage, tilted]);
	useLayoutEffect(() => {
		if (shows > 0) stage?.playAll();
	}, [stage, shows]);
	const { backs } = map;
	useLayoutEffect(() => {
		if (backs > 0) stage?.showAll();
	}, [stage, backs]);

	const controls = (
		<>
			<MapRound ref={kindsButton} label={words.kind} icon={<Layers size={22} strokeWidth={1.75} aria-hidden />} expanded={kinds} onClick={() => setKinds(!kinds)} />
			<MapRound label={words.all} icon={<RouteIcon size={22} strokeWidth={1.75} aria-hidden />} onClick={showAll} />
			{status === "ready" && (
				<MapRound
					label={words.tiltName}
					icon={<span className="text-note font-semibold">{words.tilt}</span>}
					pressed={tilted}
					onClick={() => {
						// Riaccendendolo il rilievo che non rispondeva si richiede.
						setBare(false);
						map.setTilted(!tilted);
					}}
				/>
			)}
		</>
	);
	const from = chosen < 0 ? null : directionsFrom(stops, chosen);
	const layover = flight && flightWords.layoverNote(flight, flightsAround(stops, flights, flight.id));
	const seek = trip.closed || !actions ? undefined : (ids: readonly string[], stop: TripStop) => map.seek(ids, stop.id);
	const mineOf = (stop: TripStop) => sightsAt(all, stop);
	const huntPanel = hunt && target && (
		<>
			{wide && <HuntField search={search} hunt={hunt} name={target.name} field={field} onClose={map.seekEnd} className="mb-4" />}
			<HuntPanel
				search={search}
				hunt={hunt}
				field={field}
				onPut={(found) => {
					// Cercato l'ultimo, il passo della ricerca se ne va dalla cronologia (`MapStep`).
					const leaves = full && hunt.inside && hunt.i + 1 === hunt.ids.length;
					actions?.place(target, found, leaves ? whenTopEntryGone() : undefined);
					map.seekNext(true);
				}}
				onSkip={() => map.seekNext(false)}
			/>
		</>
	);
	const panel = kinds ? (
		<MapKindPicker
			value={wanted}
			failed={mute === wanted}
			dark={dark}
			onChange={(next) => {
				// Riscegliere quella che non rispondeva la richiede.
				setMute(null);
				saveKind(next);
			}}
			onClose={closeKinds}
		/>
	) : huntPanel ? (
		huntPanel
	) : chosen >= 0 ? (
		<>
			<PanelRow
				mark={<StopNumber n={chosen + 1} today={picked === today} />}
				title={stops[chosen].place}
				note={[dates(stops[chosen]), stops[chosen].lodging]}
				onClick={() => onOpenStop?.(stops[chosen])}
			/>
			<StopSights sights={mineOf(stops[chosen])} onOpen={() => enter(stops[chosen])} />
			{from && (
				<div className="mt-5">
					<TripDirections key={stops[chosen].id} from={from} to={stops[chosen]} />
				</div>
			)}
		</>
	) : flight ? (
		<>
			<PanelRow
				mark={<FlightMark current={picked === today} />}
				title={flightWords.title(flight)}
				note={[flightWords.when(flight), flight.flight_number]}
				onClick={() => onOpenFlight?.(flight)}
			/>
			{layover && <p className="mt-3 pt-3 border-t border-line text-note text-muted tabular-nums">{layover}</p>}
		</>
	) : sight ? (
		<>
			<PanelRow
				mark={<SightMark />}
				title={sight.name}
				note={sight.day === null ? [trip.closed ? t.trips.sights.noDay : t.trips.sights.dayMissing] : [capitalize(dayWords.date(sight.day)), sightTime(sight)]}
				onClick={() => sights.onOpen?.(sight)}
			/>
			{seek && stops.some((stop) => stop.id === sight.stop_id && hasPoint(stop)) && (
				<TextAction onClick={() => map.seek([sight.id], sight.stop_id)} className="mt-1 -mb-2">
					{sightWords.change}
				</TextAction>
			)}
		</>
	) : inside ? (
		<CityPanel
			key={inside.id}
			stop={inside}
			sights={mineOf(inside)}
			day={day}
			today={date}
			closed={trip.closed}
			onDay={map.pickDay}
			onSeek={seek && hasPoint(inside) ? (ids) => seek(ids, inside) : undefined}
		/>
	) : null;
	/** Un posto messo sulla mappa e rifiutato è tornato com'era: a tutto schermo la pagina, che lo dice, sta sotto. */
	const problem = full && actions?.error;

	/** Ciò che manca alla mappa. Con i tipi aperti, il loro lo dice già il pannello. */
	const lacks = [mute === wanted && !kinds && kindFailed, bare && tilted && words.reliefFailed].filter(Boolean).join(" ");
	/** Le quote sono di Mapterhorn, come le foto: col 3D acceso si nomina su ogni tipo di mappa. */
	const credited = tilted && kind !== "satellite" ? "rilievo" : kind;

	const title = city ? sightWords.title : words.title;
	const scene = hunt || sight || (face === "city") ? "city" : "";
	/** Un passo indietro senza lasciare la mappa. */
	const step = hunt ? (hunt.inside ? map.seekEnd : null) : place.above ? map.leaveCity : null;

	const note = !missing ? null : status === "failed" ? (
		<MapNote title={words.failed} hint={(city ? sightWords : words).listStays} onRetry={() => setStatus("waiting")} />
	) : (
		<MapNote title={words.unsupported} hint={(city ? sightWords : words).unsupportedHint} />
	);
	if (note && !full) {
		return (
			<div ref={notice} {...holding} {...{ [TRIP_MAP_ATTR]: status }}>
				{note}
				{/* Un punto si sceglie anche senza vederlo: sul telefono la mappa c'è. */}
				{huntPanel && (
					<div className="mt-4 p-5 rounded-card surface-stone">
						{huntPanel}
						<SightCredits className="mt-3" />
					</div>
				)}
			</div>
		);
	}

	return (
		<section
			ref={card}
			tabIndex={-1}
			{...holding}
			{...{ [TRIP_MAP_ATTR]: status }}
			aria-label={title}
			className={`${city && !placed.some((other) => other.stop_id === city) ? "max-xl:hidden " : ""}relative isolate w-full aspect-[374/236] rounded-glass overflow-hidden outline-none bg-map-sea shadow-[var(--shadow-map)] xl:aspect-auto xl:h-[min(776px,calc(100dvh/var(--app-zoom,1)-10rem))] xl:min-h-120 xl:sticky xl:top-9`}
		>
			<div ref={cardHost} className="absolute inset-0" />
			{stage &&
				createPortal(
					<TripMapPins route={route} today={today} chosen={picked} onPick={pick} onReach={(id) => stage.reveal(id)}>
						<TripMapSightPins pins={spots.pins} idle={seeking} onPick={pickSight} onReach={(id) => stage.reveal(id)} />
					</TripMapPins>,
					stage.overlay,
				)}

			<div className="hidden xl:flex absolute right-4 top-4 flex-col gap-3">{wide && controls}</div>
			{wide && (panel || lacks) && (
				<div {...{ [PANEL_ATTR]: scene, [MAP_OVER_ATTR]: "" }} className="absolute left-4 bottom-4 w-[414px] max-w-[calc(100%-11.5rem)] p-5 rounded-card surface-sheet">
					{panel}
					{lacks && <p className={`text-note text-muted ${panel ? "mt-4" : ""}`}>{lacks}</p>}
				</div>
			)}
			<MapCredits kind={credited} links stacked className="hidden xl:block absolute right-3.5 bottom-4" />

			<MapCredits kind={kind} links={false} className="xl:hidden absolute left-2.5 bottom-2.5 max-w-[calc(100%-3.75rem)]" />
			<button
				type="button"
				disabled={still}
				aria-label={words.open}
				onClick={() => map.open(firstDay(all, city, date))}
				className="xl:hidden absolute inset-0 rounded-glass cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-4 focus-visible:outline-foreground"
			>
				<span
					{...{ [MAP_OVER_ATTR]: "" }}
					className="absolute right-2.5 bottom-2.5 w-9 h-9 flex items-center justify-center rounded-full bg-map-note text-map-ink shadow-[inset_0_0_0_1px_var(--ring)]"
				>
					<Maximize2 size={18} strokeWidth={1.75} aria-hidden />
				</span>
			</button>
			<span aria-hidden className="absolute inset-0 rounded-glass pointer-events-none shadow-[inset_0_0_0_1px_var(--ring)]" />

			{full && stage && (
				<FullMap
					stage={stage}
					shell={shell}
					cardHost={cardHost}
					frame={frame}
					home={cityFrame(city)}
					scene={scene}
					label={title}
					back={step ? (hunt ? sightWords.backMap : sightWords.backTrip) : city ? sightWords.back : words.back}
					onStep={step}
					top={hunt && target && <HuntField search={search} hunt={hunt} name={target.name} field={field} className={FIELD_PLACE} />}
					controls={controls}
					credits={<MapCredits kind={credited} links className="mx-3 mb-2.5 sm:mr-0 sm:mb-0 pointer-events-auto" />}
					onClosed={map.close}
				>
					{note && <div className={panel ? "mb-5" : ""}>{note}</div>}
					{panel}
					{panel && lacks && <p className="mt-4 text-note text-muted">{lacks}</p>}
					{!panel && !note && (
						<div role="status">
							<h2 className="text-section">{flights.length > 0 ? countLabel(tripCount(stops, flights), t, locale) : plural(words.count, route.stops.length, locale)}</h2>
							<p className="text-note text-muted">{lacks || (tilted ? words.tiltHint : words.hint)}</p>
						</div>
					)}
					{problem && (
						<p role="alert" className="mt-4 text-note text-aka-ink">
							{problem}
						</p>
					)}
					{place.above && <MapStep key="citta" onBack={map.leaveCity} />}
					{hunt?.inside && <MapStep key="ricerca" onBack={map.seekEnd} />}
				</FullMap>
			)}
		</section>
	);
}

/** Il campo della ricerca prende il posto dei comandi, accanto a Indietro. */
const FIELD_PLACE =
	"absolute z-1 left-[calc(max(1rem,env(safe-area-inset-left))+3.75rem)] right-[max(1rem,env(safe-area-inset-right))] top-[calc(env(safe-area-inset-top)+1rem)] sm:right-auto sm:w-[414px]";

/** La tappa, il volo o il posto che si guarda, nel pannello della mappa: toccandolo si apre il suo. */
function PanelRow({ mark, title, note, onClick }: { mark: ReactNode; title: string; note: (string | null)[]; onClick: () => void }) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="w-full min-h-11 flex items-center gap-3.5 text-left cursor-pointer active:opacity-70 rounded-inner focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
		>
			{mark}
			<span className="flex-1 min-w-0">
				<span className="block text-section break-words">{title}</span>
				<span className="block text-note text-muted truncate">{note.filter(Boolean).join(" · ")}</span>
			</span>
			<ChevronRight size={20} strokeWidth={1.5} aria-hidden className="shrink-0 text-muted" />
		</button>
	);
}

/**
 * La mappa a tutto schermo: un dialogo, con la sua voce nella cronologia. Cresce dalla card e ci
 * torna; si smonta quando è tornata. Il pannello in basso non si trascina, quindi non ha maniglia. Su
 * un tablet, e su un telefono steso, è un riquadro in un angolo come sul computer: largo quanto lo
 * schermo coprirebbe la mappa.
 */
function FullMap({
	stage,
	shell,
	cardHost,
	frame,
	home,
	scene,
	label,
	back,
	onStep,
	top,
	controls,
	credits,
	onClosed,
	children,
}: {
	stage: TripMapStage;
	shell: RefObject<HTMLDivElement | null>;
	/**
	 * Il riquadro della card, da cui cresce. ⚠️ Mai la card stessa: quando nascono insieme (il primo posto da
	 * cercare, o la pagina aperta già sulla mappa) il suo `ref` arriva dopo questo effetto, e la mappa restava vuota.
	 */
	cardHost: RefObject<HTMLDivElement | null>;
	/** Ciò che si guarda aprendola, e ciò che guarda la card: `null` è tutto il viaggio. */
	frame: Frame | null;
	home: Frame | null;
	/** Vedi `PANEL_ATTR`. */
	scene: string;
	label: string;
	back: string;
	/** Il passo prima, dentro la mappa: `null` se Indietro la chiude. */
	onStep: (() => void) | null;
	/** Al posto dei comandi. */
	top: ReactNode;
	controls: ReactNode;
	credits: ReactNode;
	onClosed: () => void;
	children: ReactNode;
}) {
	const host = useRef<HTMLDivElement>(null);
	const panel = useRef<HTMLDivElement>(null);
	const leaving = useRef(false);
	const leave = () => {
		if (leaving.current || !shell.current || !cardHost.current) return;
		leaving.current = true;
		stage.leave(shell.current, layoutRect(cardHost.current), CARD_INSET, home, onClosed);
	};
	const { rootRef, dialogProps } = useDialog(leave, { label });

	/** Dopo, ciò che si guarda lo dice `TripMap` alla scena. */
	const [first] = useState(frame);
	useLayoutEffect(() => {
		const dock = cardHost.current;
		if (!shell.current || !host.current || !dock) return;
		leaving.current = false;
		const whole = shell.current;
		stage.enter(whole, host.current, layoutRect(dock), () => insetOf(whole, false), first);
		return () => stage.dock(dock, () => CARD_INSET);
	}, [stage, shell, cardHost, first]);

	// Il pannello cambia contenuto e altezza: il bordo sale o scende invece di saltare. Movimento ridotto: salta.
	const height = useRef(0);
	useLayoutEffect(() => {
		const el = panel.current;
		if (!el) return;
		const before = height.current;
		height.current = el.offsetHeight;
		if (before === 0 || before === el.offsetHeight || prefersReducedMotion()) return;
		el.animate([{ transform: `translateY(${el.offsetHeight - before}px)` }, { transform: "none" }], { duration: 320, easing: EASE_OUT });
	});

	return (
		<InSheetLayer>
			<div ref={rootRef} className="fixed inset-0 z-50">
				<div ref={shell} className="absolute inset-0 isolate overflow-clip bg-map-sea">
					<div {...dialogProps} className="absolute inset-0 outline-none">
						<MapRound
							label={back}
							icon={<ChevronLeft size={22} strokeWidth={1.75} aria-hidden />}
							onClick={onStep ?? leave}
							className="absolute z-1 left-[max(1rem,env(safe-area-inset-left))] top-[calc(env(safe-area-inset-top)+1rem)]"
						/>
						{top || (
							<div {...{ [COLUMN_ATTR]: "" }} className="absolute z-1 right-[max(1rem,env(safe-area-inset-right))] top-[calc(env(safe-area-inset-top)+1rem)] flex flex-col gap-3">
								{controls}
							</div>
						)}
						<div ref={host} className="absolute inset-0" />
						<div
							{...{ [MAP_CHROME_ATTR]: "" }}
							className="absolute inset-x-0 bottom-0 flex flex-col items-start pointer-events-none sm:flex-row-reverse sm:items-end sm:justify-between sm:pl-[max(1rem,env(safe-area-inset-left))] sm:pr-[max(1rem,env(safe-area-inset-right))] sm:pb-[max(1rem,env(safe-area-inset-bottom))]"
						>
							{credits}
							<div
								ref={panel}
								{...{ [PANEL_ATTR]: scene, [MAP_OVER_ATTR]: "" }}
								className="relative w-full rounded-t-glass surface-sheet pointer-events-auto after:absolute after:inset-x-0 after:top-full after:h-dvh after:bg-(--sheet) sm:w-[414px] sm:shrink-0 sm:rounded-card sm:after:hidden"
							>
								<div className="max-h-[calc(100dvh-7rem)] overflow-y-auto overscroll-contain scrollbar-none px-5 pt-5 pb-[max(2rem,env(safe-area-inset-bottom))] sm:pb-5">{children}</div>
							</div>
						</div>
					</div>
				</div>
			</div>
		</InSheetLayer>
	);
}
