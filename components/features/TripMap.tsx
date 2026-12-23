"use client";

import { ChevronLeft, ChevronRight, Layers, Maximize2, Route as RouteIcon } from "lucide-react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { announce } from "@/components/UI/Announcer";
import { InSheetLayer, useHydrated } from "@/components/UI/SheetLayer";
import { MAP_CHROME_ATTR, MAP_OVER_ATTR, TripMapStage } from "@/components/UI/trip-map-stage";
import { useDialog, useDismissLayer } from "@/components/UI/useDialog";
import { useWide } from "@/components/UI/WideOnly";
import { layoutRect } from "@/lib/app-zoom";
import { fill, plural } from "@/lib/i18n/format";
import { INK_DROP_TTL_MS } from "@/lib/ink-drop";
import { loadMapGl } from "@/lib/map-gl-loader";
import { MAP_KINDS, type MapKind, type MapLook } from "@/lib/map-style";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";
import { hasPoint, tripRoute, type Inset } from "@/lib/trip-map";
import { currentStop, directionsFrom, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import { useTheme } from "./ThemeProvider";
import TripDirections from "./TripDirections";
import { MapCredits, MapKindPicker, MapNote, MapRound, TripMapPins } from "./TripMapPieces";
import { useTripDates } from "./TripPieces";
import { StopNumber } from "./TripStopPieces";
import { useMapGround, type MapStatus } from "./useMapGround";

/** Segna la mappa, com'è adesso: la larghezza della pagina e l'ingresso la cercano per nome. */
export const TRIP_MAP_ATTR = "data-trip-map";

/** Lo stato che l'elenco accanto deve sapere: che tappa si guarda, e se c'è una mappa su cui guardarla. */
export function useTripMap() {
	const wide = useWide(false);
	const [status, setStatus] = useState<MapStatus>("waiting");
	const [chosen, choose] = useState<string | null>(null);
	const [full, setFull] = useState(false);
	const alive = status === "waiting" || status === "ready";
	const open = full && !wide;
	return {
		status,
		setStatus,
		choose,
		setFull,
		/** Sul computer la mappa si usa dov'è, sul telefono a tutto schermo. */
		wide,
		full: open,
		/** Una tappa si guarda solo dove la mappa si usa. */
		chosen: open || (wide && alive) ? chosen : null,
		/** L'elenco sceglie sulla mappa invece di aprire il pannello. */
		picks: wide && alive,
	};
}
export type TripMapState = ReturnType<typeof useTripMap>;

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

const PANEL_ATTR = "data-map-panel";
const CARD_INSET: Inset = { top: 48, right: 46, bottom: 52, left: 40 };

function insetOf(frame: HTMLElement, wide: boolean): Inset {
	const panel = frame.querySelector<HTMLElement>(`[${PANEL_ATTR}]`)?.offsetHeight ?? 0;
	if (wide) return { top: 64, right: 80, bottom: panel > 0 ? panel + 40 : 64, left: 48 };
	const back = frame.querySelector<HTMLElement>(`[${MAP_CHROME_ATTR}]`);
	return { top: back ? back.offsetTop + back.offsetHeight + 24 : 96, right: 48, bottom: panel + 48, left: 40 };
}

/**
 * Le tappe sulla mappa (#320; schede `viaggi.md` § 3 e `viaggi-movimento.md` § 4). Sul telefono è una
 * card che si apre a tutto schermo; sul computer sta accanto all'elenco e si usa lì. È sempre la
 * stessa mappa (`TripMapStage`), che cambia posto.
 *
 * `covered`: un pannello copre la pagina, e i cambiamenti aspettano che si chiuda. `still`: nello
 * scheletro i numeri ci sono già e la libreria comincia a scaricarsi, il fondo no.
 */
export default function TripMap({
	trip,
	day,
	map,
	covered = false,
	still = false,
	onOpenStop,
}: {
	trip: Trip;
	day: string;
	map: TripMapState;
	covered?: boolean;
	still?: boolean;
	onOpenStop?: (stop: TripStop) => void;
}) {
	const { t, locale } = useI18n();
	const words = t.trips.stops.map;
	const dates = useTripDates();
	const dark = useTheme().resolved === "dark";
	const { wide, full, status, setStatus, choose } = map;

	// Il pannello che salva copre la mappa: la tappa nuova compare quando si torna a vederla.
	const [stops, setStops] = useState(trip.stops);
	if (!covered && stops !== trip.stops) setStops(trip.stops);
	const route = useMemo(() => tripRoute(stops), [stops]);
	const now = trip.closed ? -1 : currentStop(stops, day);
	const today = now < 0 ? null : stops[now].id;
	const chosen = stops.findIndex((stop) => stop.id === map.chosen && hasPoint(stop));
	const picked = chosen < 0 ? null : stops[chosen].id;

	const wanted = useSyncExternalStore(subscribeKind, savedKind, () => "mappa" as const);
	const [mute, setMute] = useState<MapKind | null>(null);
	const kind = mute === wanted ? "mappa" : wanted;
	const look = useMemo<MapLook>(() => ({ kind, dark, locale, hide: route.stops.map((stop) => stop.place) }), [kind, dark, locale, route]);

	// Sul server non c'è un documento in cui crearla: i numeri compaiono con la pagina viva.
	const [made] = useState(() => (typeof document === "undefined" ? null : new TripMapStage()));
	const stage = useHydrated() ? made : null;
	const missing = status === "failed" || status === "unsupported";
	useMapGround(still || missing ? null : stage, look, { status: setStatus, extraFailed: () => setMute(wanted) });
	useEffect(() => {
		// Se non arriva lo dirà la pagina vera, che la chiede di nuovo.
		if (still) loadMapGl().catch(() => {});
	}, [still]);

	const [kinds, setKinds] = useState(false);
	/** Cresce a ogni «Mostra tutte le tappe». */
	const [shows, setShows] = useState(0);
	const pick = (id: string) => {
		setKinds(false);
		choose(id);
		const stop = stops.find((s) => s.id === id);
		if (stop && id !== picked) announce(`${stop.place}, ${dates(stop)}`);
	};
	const showAll = () => {
		setKinds(false);
		choose(null);
		setShows((n) => n + 1);
	};
	useDismissLayer(kinds && (wide || full), () => setKinds(false));

	const card = useRef<HTMLElement>(null);
	const cardHost = useRef<HTMLDivElement>(null);
	const shell = useRef<HTMLDivElement>(null);
	const usable = !still && (wide || full);

	useLayoutEffect(() => stage?.watch(), [stage]);
	useLayoutEffect(() => {
		if (!stage || full || !card.current || !cardHost.current) return;
		stage.dock(cardHost.current, wide ? insetOf(card.current, true) : CARD_INSET);
	}, [stage, wide, full, missing]);
	useLayoutEffect(() => {
		const saved = Date.now() - useUIStore.getState().transactionSavedAt <= INK_DROP_TTL_MS;
		stage?.setRoute(route, today, saved);
		// `missing`: i numeri che se ne vanno con la mappa tornano nuovi, e la scena deve ritrovarli.
	}, [stage, route, today, missing]);
	useLayoutEffect(() => void stage?.root.classList.toggle("map-over-photo", kind === "satellite"), [stage, kind]);
	useLayoutEffect(() => stage?.setHands(usable ? words.title : null), [stage, usable, words.title]);
	// L'ordine conta: prima quanto spazio c'è, poi dove si va.
	useLayoutEffect(() => {
		const frame = full ? shell.current : card.current;
		if (stage && frame && (wide || full)) stage.setInset(insetOf(frame, wide));
	});
	useLayoutEffect(() => stage?.choose(picked), [stage, picked]);
	useLayoutEffect(() => {
		if (shows > 0) stage?.playAll();
	}, [stage, shows]);

	const controls = (
		<>
			<MapRound label={words.kind} icon={<Layers size={22} strokeWidth={1.75} aria-hidden />} active={kinds} expanded={kinds} onClick={() => setKinds(!kinds)} />
			<MapRound label={words.all} icon={<RouteIcon size={22} strokeWidth={1.75} aria-hidden />} onClick={showAll} />
		</>
	);
	const from = chosen < 0 ? null : directionsFrom(stops, chosen);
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
			onClose={() => setKinds(false)}
		/>
	) : chosen >= 0 ? (
		<>
			<button
				type="button"
				onClick={() => onOpenStop?.(stops[chosen])}
				className="w-full min-h-11 flex items-center gap-3.5 text-left cursor-pointer active:opacity-70 rounded-inner focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
			>
				<StopNumber n={chosen + 1} today={chosen === now} />
				<span className="flex-1 min-w-0">
					<span className="block text-section break-words">{stops[chosen].place}</span>
					<span className="block text-note text-muted truncate">{[dates(stops[chosen]), stops[chosen].lodging].filter(Boolean).join(" · ")}</span>
				</span>
				<ChevronRight size={20} strokeWidth={1.5} aria-hidden className="shrink-0 text-muted" />
			</button>
			{from && (
				<div className="mt-5">
					<TripDirections key={stops[chosen].id} from={from} to={stops[chosen]} />
				</div>
			)}
		</>
	) : null;

	if (missing && !full) {
		return (
			<div {...{ [TRIP_MAP_ATTR]: status }}>
				{status === "failed" ? (
					<MapNote
						title={words.failed}
						hint={words.listStays}
						onRetry={() => setStatus("waiting")}
					/>
				) : (
					<MapNote title={words.unsupported} hint={words.unsupportedHint} />
				)}
			</div>
		);
	}

	return (
		<section
			ref={card}
			{...{ [TRIP_MAP_ATTR]: status }}
			aria-label={words.title}
			className="relative isolate w-full aspect-[374/236] rounded-glass overflow-hidden bg-map-sea shadow-[var(--shadow-map)] xl:aspect-auto xl:h-[min(776px,calc(100dvh/var(--app-zoom,1)-10rem))] xl:min-h-120 xl:sticky xl:top-9"
		>
			<div ref={cardHost} className="absolute inset-0" />
			{stage && createPortal(<TripMapPins route={route} today={today} chosen={picked} onPick={pick} onReach={(id) => stage.reveal(id)} />, stage.overlay)}

			<div className="hidden xl:flex absolute right-4 top-4 flex-col gap-3">{wide && controls}</div>
			{wide && panel && (
				<div {...{ [PANEL_ATTR]: "", [MAP_OVER_ATTR]: "" }} className="absolute left-4 bottom-4 w-[414px] max-w-[calc(100%-11.5rem)] p-5 rounded-card surface-sheet">
					{panel}
				</div>
			)}
			<MapCredits kind={kind} links stacked className="hidden xl:block absolute right-3.5 bottom-4" />

			<MapCredits kind={kind} links={false} className="xl:hidden absolute left-2.5 bottom-2.5 max-w-[calc(100%-3.75rem)]" />
			<button
				type="button"
				disabled={still}
				aria-label={words.open}
				onClick={() => map.setFull(true)}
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
					card={card}
					cardHost={cardHost}
					label={words.title}
					back={words.back}
					controls={controls}
					credits={<MapCredits kind={kind} links className="mx-3 mb-2.5 pointer-events-auto" />}
					onClosed={() => {
						setKinds(false);
						choose(null);
						map.setFull(false);
					}}
				>
					{panel ?? (
						<div role="status">
							<h2 className="text-section">{missing ? words.failed : plural(words.count, route.stops.length, locale)}</h2>
							<p className="text-note text-muted">
								{missing ? words.listStays : mute === wanted ? fill(words.kindFailed, { kind: words.kinds[wanted] }) : words.hint}
							</p>
						</div>
					)}
				</FullMap>
			)}
		</section>
	);
}

/**
 * La mappa a tutto schermo: un dialogo, con la sua voce nella cronologia. Cresce dalla card e ci
 * torna; si smonta quando è tornata. Il pannello in basso non si trascina, quindi non ha maniglia.
 */
function FullMap({
	stage,
	shell,
	card,
	cardHost,
	label,
	back,
	controls,
	credits,
	onClosed,
	children,
}: {
	stage: TripMapStage;
	shell: RefObject<HTMLDivElement | null>;
	card: RefObject<HTMLElement | null>;
	cardHost: RefObject<HTMLDivElement | null>;
	label: string;
	back: string;
	controls: ReactNode;
	credits: ReactNode;
	onClosed: () => void;
	children: ReactNode;
}) {
	const host = useRef<HTMLDivElement>(null);
	const panel = useRef<HTMLDivElement>(null);
	const leaving = useRef(false);
	const leave = () => {
		if (leaving.current || !shell.current || !card.current) return;
		leaving.current = true;
		stage.leave(shell.current, layoutRect(card.current), CARD_INSET, onClosed);
	};
	const { rootRef, dialogProps } = useDialog(leave, { label });

	useLayoutEffect(() => {
		const home = cardHost.current;
		if (!shell.current || !host.current || !card.current || !home) return;
		leaving.current = false;
		stage.enter(shell.current, host.current, layoutRect(card.current), insetOf(shell.current, false));
		return () => stage.dock(home, CARD_INSET);
	}, [stage, shell, card, cardHost]);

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
				<div ref={shell} className="absolute inset-0 isolate overflow-hidden bg-map-sea">
					<div {...dialogProps} className="absolute inset-0 outline-none">
						<MapRound
							label={back}
							icon={<ChevronLeft size={22} strokeWidth={1.75} aria-hidden />}
							onClick={leave}
							className="absolute z-1 left-4 top-[calc(env(safe-area-inset-top)+1rem)]"
						/>
						<div className="absolute z-1 right-4 top-[calc(env(safe-area-inset-top)+1rem)] flex flex-col gap-3">{controls}</div>
						<div ref={host} className="absolute inset-0" />
						<div {...{ [MAP_CHROME_ATTR]: "" }} className="absolute inset-x-0 bottom-0 flex flex-col items-start pointer-events-none">
							{credits}
							<div
								ref={panel}
								{...{ [PANEL_ATTR]: "", [MAP_OVER_ATTR]: "" }}
								className="relative w-full px-5 pt-5 rounded-t-glass surface-sheet pointer-events-auto after:absolute after:inset-x-0 after:top-full after:h-dvh after:bg-(--sheet)"
								style={{ paddingBottom: "max(2rem, env(safe-area-inset-bottom))" }}
							>
								{children}
							</div>
						</div>
					</div>
				</div>
			</div>
		</InSheetLayer>
	);
}
