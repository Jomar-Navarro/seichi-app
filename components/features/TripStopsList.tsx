"use client";

import { CircleAlert, Plus } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { ROW_KEY_ATTR, ROW_NAME_ATTR } from "@/components/UI/ink-motion";
import { part } from "@/components/UI/stops-motion";
import { plural } from "@/lib/i18n/format";
import { dayOf, flightOutsideTrip, layover, missesConnection, roadOf, whereNow, type RoadItem, type TripFlight } from "@/lib/trip-flights";
import { hasPoint } from "@/lib/trip-map";
import { sightsAt } from "@/lib/trip-sights";
import { lodgingMissing, outsideTrip, type StopMode, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { FlightMark, useFlightWords } from "./TripFlightPieces";
import { useSightWords } from "./TripSightPieces";
import { ModeIcon, StopNumber, useStopWords } from "./TripStopPieces";

const FOCUS = "cursor-pointer hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground";

/**
 * L'elenco delle tappe (#319): i posti in ordine di data, e fra l'uno e l'altro come ci si arriva.
 * Il numero di una tappa è la sua posizione: cambiando le date cambia da sé. I voli (#340) stanno
 * nella stessa strada, senza numero, e fra due voli c'è lo scalo.
 *
 * Lo mostrano la pagina e il suo scheletro, che arrivando dal viaggio ha già le tappe (#326):
 * senza `onOpen` le righe non sono bottoni. I segni `data-stop-part` li legge `stops-motion.ts`.
 *
 * `picks` c'è solo accanto a una mappa che si usa (#320): le tappe e i voli che sa disegnare, e quello
 * che si guarda. Quelle righe scelgono sulla mappa.
 */
export default function TripStopsList({
	trip,
	clock,
	picks,
	onOpen,
	onOpenFlight,
	onAdd,
	onAddFlight,
	ref,
}: {
	trip: Trip;
	/** L'ora di chi guarda: dice in quale riga si è. */
	clock: string;
	picks?: { chosen: string | null; ids: ReadonlySet<string> };
	onOpen?: (stop: TripStop) => void;
	onOpenFlight?: (flight: TripFlight) => void;
	onAdd?: () => void;
	onAddFlight?: () => void;
	ref?: Ref<HTMLDivElement>;
}) {
	const { t, locale } = useI18n();
	const words = useStopWords();
	const flightWords = useFlightWords();
	const sightWords = useSightWords();
	const { stops, flights } = trip;
	const day = dayOf(clock);
	// Un viaggio chiuso è finito: non si è più da nessuna parte.
	const here = trip.closed ? null : whereNow(stops, flights, clock);
	const road = roadOf(stops, flights);

	const chosen = (id: string) => (picks?.ids.has(id) ? id === picks.chosen : undefined);

	// Un avviso solo se è un'eccezione: senza nessuna tappa sulla mappa lo dice la pagina, una volta.
	const onMap = stops.some(hasPoint);

	const stopWarnings = (stop: TripStop) => {
		const { before, after } = outsideTrip(stop, trip);
		return [
			...(before > 0 ? [plural(t.trips.stops.before, before, locale)] : []),
			...(after > 0 ? [plural(t.trips.stops.after, after, locale)] : []),
			...(onMap && !hasPoint(stop) ? [t.trips.stops.offMap] : []),
		];
	};
	const flightWarnings = (flight: TripFlight, last: TripFlight | null) => {
		const { before, after } = flightOutsideTrip(flight, trip);
		return [
			...(last && missesConnection(last, flight) ? [t.trips.flights.misses] : []),
			...(before > 0 ? [plural(t.trips.flights.before, before, locale)] : []),
			...(after > 0 ? [plural(t.trips.flights.after, after, locale)] : []),
		];
	};

	const stopRow = (index: number, before: RoadItem | undefined) => {
		const stop = stops[index];
		const current = here?.kind === "stop" && here.index === index;
		// Il volo che la precede ha già detto «in aereo»: resta ciò che si è scritto.
		const flown = before?.kind === "flight" && stop.arrival_mode === "aereo";
		const lodging = stop.lodging ?? (!trip.closed && lodgingMissing(stop, day) ? t.trips.stops.noLodging : null);
		const sights = sightWords.toSee(sightsAt(trip.sights, stop), trip.closed);
		return (
			<li key={stop.id} {...{ [ROW_KEY_ATTR]: stop.id }}>
				{before && (
					<Road from={before.kind} to="stop" mode={flown ? null : stop.arrival_mode} text={flown ? (stop.arrival ?? "") : words.arrival(stop)} />
				)}
				<Row current={current} chosen={chosen(stop.id)} onClick={onOpen && (() => onOpen(stop))}>
					<span className="mt-1.75">
						<StopNumber n={index + 1} today={current} />
					</span>
					<RowText
						id={stop.id}
						current={current}
						name={stop.place}
						when={words.short(stop)}
						// Una gita non ha dove dormire: i suoi posti salgono, o la riga avrebbe un vuoto in mezzo.
						detail={lodging ?? sights ?? ""}
						aside={current ? words.tonight(stop, day) : words.nights(stop)}
						sights={lodging ? sights : null}
						warnings={stopWarnings(stop)}
					/>
				</Row>
			</li>
		);
	};

	const flightRow = (flight: TripFlight, before: RoadItem | undefined) => {
		const last = before?.kind === "flight" ? before.flight : null;
		const wait = last && layover(last, flight);
		const current = here?.kind === "flight" && here.flight.id === flight.id;
		return (
			<li key={flight.id} {...{ [ROW_KEY_ATTR]: flight.id }}>
				{before && <Road from={before.kind} to="flight" layover={wait !== null} text={wait === null ? "" : flightWords.layover(wait)} />}
				<Row current={current} chosen={chosen(flight.id)} onClick={onOpenFlight && (() => onOpenFlight(flight))}>
					<span className="mt-1.75">
						<FlightMark current={current} />
					</span>
					<RowText
						id={flight.id}
						current={current}
						name={flightWords.title(flight)}
						when={flightWords.day(dayOf(flight.departs_at))}
						detail={flightWords.times(flight)}
						aside={flight.flight_number ?? ""}
						warnings={flightWarnings(flight, last)}
					/>
				</Row>
			</li>
		);
	};

	return (
		<div ref={ref} className="relative surface-stone rounded-card overflow-hidden">
			<ol className="py-3">
				{road.map((item, i) => (item.kind === "stop" ? stopRow(item.index, road[i - 1]) : flightRow(item.flight, road[i - 1])))}
			</ol>
			{!trip.closed && (
				<div {...part("add")}>
					<AddRow label={t.trips.stops.add} onClick={onAdd} />
					<AddRow label={t.trips.flights.add} onClick={onAddFlight} />
				</div>
			)}
		</div>
	);
}

/**
 * La strada fra due righe: col mezzo, con lo scalo, o vuota. Il segno in mezzo e gli aerei, più
 * piccoli del cerchio di un numero, lascerebbero pochi punti: lì la strada entra nelle righe.
 */
function Road({ from, to, mode = null, layover = false, text }: { from: RoadItem["kind"]; to: RoadItem["kind"]; mode?: StopMode | null; layover?: boolean; text: string }) {
	const top = from === "flight" ? "-top-1.25" : mode ? "-top-1.75" : "top-0";
	const bottom = to === "flight" ? "-bottom-1.25" : mode ? "-bottom-1.75" : "bottom-0";
	const gap = mode ? "stop-path-gap" : layover ? "stop-path-dot" : "";
	const short = !mode && !text && (from === "flight" || to === "flight");
	return (
		<div className={`flex items-stretch gap-3.5 px-5 ${short ? "min-h-6" : "min-h-10"}`}>
			<span aria-hidden className="relative w-7 shrink-0 flex justify-center">
				<span {...part("road")} className={`absolute inset-x-0 ${top} ${bottom} stop-path ${gap}`} />
				{(mode || layover) && (
					<span {...part("mode")} className="self-center text-muted">
						{mode ? <ModeIcon mode={mode} size={18} /> : <span className="block w-2.25 h-2.25 rounded-full shadow-[inset_0_0_0_1.5px_currentColor]" />}
					</span>
				)}
			</span>
			{text && (
				<p {...part("said")} className="min-w-0 self-center py-1 text-note text-muted tabular-nums wrap-break-word">
					{text}
				</p>
			)}
		</div>
	);
}

/** Le due linee di una riga: il nome e quando, sotto il dettaglio e il resto. Poi, se ci sono, i posti da vedere e gli avvisi. */
function RowText({
	id,
	current,
	name,
	when,
	detail,
	aside,
	sights = null,
	warnings,
}: {
	id: string;
	current: boolean;
	name: string;
	when: string;
	detail: string;
	aside: string;
	sights?: string | null;
	warnings: string[];
}) {
	return (
		<span {...part("text")} className="flex-1 min-w-0 flex flex-col">
			<span className="flex items-baseline justify-between gap-3 text-body">
				<span {...{ [ROW_NAME_ATTR]: id }} className={`min-w-0 wrap-break-word ${current ? "font-semibold" : "font-medium"}`}>
					{name}
				</span>
				<span {...part("when")} className="shrink-0 tabular-nums">
					{when}
				</span>
			</span>
			<span {...part("detail")} className="flex items-baseline justify-between gap-3 text-note text-muted">
				<span className="min-w-0 line-clamp-2 wrap-break-word tabular-nums">{detail}</span>
				<span className="shrink-0 tabular-nums">{aside}</span>
			</span>
			{sights && (
				<span {...part("detail")} className="text-note text-muted tabular-nums">
					{sights}
				</span>
			)}
			{warnings.map((warning) => (
				<span key={warning} {...part("detail")} className="mt-1 flex items-center gap-1.5 text-note">
					<CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
					{warning}
				</span>
			))}
		</span>
	);
}

function AddRow({ label, onClick }: { label: string; onClick?: () => void }) {
	return (
		<button
			type="button"
			disabled={!onClick}
			onClick={onClick}
			className={`flex items-center gap-3.5 w-full min-h-14 px-5 py-3 border-t border-line text-left text-body font-medium text-foreground ${FOCUS}`}
		>
			<span aria-hidden className="w-7 shrink-0 flex justify-center">
				<Plus size={22} strokeWidth={1.75} />
			</span>
			{label}
		</button>
	);
}

/** `chosen` c'è solo se la riga sceglie sulla mappa, invece di aprire il suo pannello. */
function Row({ current, chosen, onClick, children }: { current: boolean; chosen?: boolean; onClick?: () => void; children: ReactNode }) {
	const classes = "flex items-start gap-3.5 w-full px-5 py-1 text-left text-foreground";
	if (!onClick)
		return (
			<div {...part("row")} className={classes}>
				{children}
			</div>
		);
	return (
		<button
			type="button"
			{...part("row")}
			aria-current={current ? "step" : undefined}
			aria-pressed={chosen}
			onClick={onClick}
			className={`relative isolate ${classes} ${chosen === undefined ? FOCUS : "cursor-pointer outline-none group aria-pressed:[--text-muted:var(--text-secondary)]"}`}
		>
			{chosen !== undefined && (
				<span
					aria-hidden
					className={`absolute -z-1 inset-x-2 -inset-y-1 rounded-inner group-hover:bg-selected group-focus-visible:outline-2 group-focus-visible:-outline-offset-2 group-focus-visible:outline-foreground ${chosen ? "bg-selected" : ""}`}
				/>
			)}
			{children}
		</button>
	);
}
