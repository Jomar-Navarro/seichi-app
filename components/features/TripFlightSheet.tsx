"use client";

import { ChevronRight, CircleAlert, Plane, Radar, TextAlignStart } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import CommandRow from "@/components/UI/CommandRow";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { fill, formatDate } from "@/lib/i18n/format";
import { dayOf, flightsAround, layover, missesConnection, timeOf, type TripFlight } from "@/lib/trip-flights";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TripFlightForm from "./TripFlightForm";
import { useFlightWords } from "./TripFlightPieces";
import { TripPanel } from "./TripPieces";

/** ⚠️ Esce solo col tocco, e solo il numero: mai il viaggio, le date o i posti (`mappa.md`, 2). */
const statusHref = (flightNumber: string) => `https://www.google.com/search?q=${encodeURIComponent(flightNumber)}`;

/**
 * Un volo (#340): prima si legge, come una tappa, perché in aeroporto servono l'ora e il numero;
 * «Modifica» lo rende da scrivere. Dallo scalo si passa all'altro volo restando nel pannello.
 *
 * ⚠️ Chi lo usa lo monta e lo smonta: montare è l'azzeramento (`react.md`).
 */
export default function TripFlightSheet({ trip, flight, onClose }: { trip: Trip; flight: TripFlight | null; onClose: () => void }) {
	const { t } = useI18n();
	const words = useFlightWords();
	/** Quello che si legge; `null` = se ne scrive uno nuovo. */
	const [shown, setShown] = useState(flight);
	const [editing, setEditing] = useState(false);
	/** I voli appena salvati da qui, che `trip` può non avere ancora: il prossimo continua dall'ultimo. */
	const [written, setWritten] = useState<TripFlight[]>([]);

	if (shown && !editing) {
		return (
			<TripPanel
				title={words.title(shown)}
				subtitle={shown.flight_number ?? undefined}
				action={
					!trip.closed && (
						<TextAction size="body" onClick={() => setEditing(true)} className="px-1">
							{t.common.edit}
						</TextAction>
					)
				}
				onClose={onClose}
			>
				<FlightReading trip={trip} flight={shown} onShow={setShown} />
			</TripPanel>
		);
	}
	return (
		<TripPanel title={shown ? t.trips.flights.editTitle : t.trips.flights.newTitle} subtitle={trip.name} onClose={onClose}>
			<TripFlightForm
				key={written.length}
				trip={trip}
				flight={shown}
				written={written}
				focusOnMount={editing || written.length > 0}
				onNext={(saved) => setWritten((all) => [...all, saved])}
				onClose={onClose}
			/>
		</TripPanel>
	);
}

function FlightReading({ trip, flight, onShow }: { trip: Trip; flight: TripFlight; onShow: (flight: TripFlight) => void }) {
	const { t } = useI18n();
	const words = useFlightWords();
	const { before, after } = flightsAround(trip.stops, trip.flights, flight.id);
	const waited = before && layover(before, flight);
	const wait = after && layover(flight, after);
	const late = before !== null && missesConnection(before, flight);
	const missesNext = after !== null && missesConnection(flight, after);
	const { flight_number: number, notes } = flight;

	// Passando all'altro volo la riga toccata sparisce, e il fuoco con lei.
	const root = useRef<HTMLDivElement>(null);
	const opened = useRef(flight.id);
	useEffect(() => {
		if (opened.current === flight.id) return;
		opened.current = flight.id;
		root.current?.focus();
	}, [flight.id]);

	return (
		<div ref={root} tabIndex={-1} role="group" aria-label={words.title(flight)} className="mt-3 shrink-0 flex flex-col gap-5 outline-none">
			<div className="surface-stone rounded-card p-5 flex items-start gap-3.5">
				<Terminal at={flight.departs_at} place={flight.from.place} />
				<span aria-hidden className="flex-1 min-w-14 h-8.5 flex items-center gap-2.5 text-muted">
					<span className="flex-1 h-1 stop-path-x" />
					<Plane size={20} strokeWidth={1.5} className="shrink-0" />
					<span className="flex-1 h-1 stop-path-x -scale-x-100" />
				</span>
				<Terminal at={flight.arrives_at} place={flight.to.place} end />
			</div>
			{(waited !== null || late || wait !== null || missesNext || number || notes) && (
				<StoneGroup>
					{before && (waited !== null || late) && (
						<LayoverRow
							missed={late}
							title={waited === null ? t.trips.flights.misses : fill(t.trips.flights.layoverBefore, { time: words.duration(waited) })}
							detail={fill(t.trips.flights.layoverBeforeHint, { place: before.from.place, time: timeOf(before.arrives_at) })}
							onClick={() => onShow(before)}
						/>
					)}
					{after && (wait !== null || missesNext) && (
						<LayoverRow
							missed={missesNext}
							title={wait === null ? t.trips.flights.missesNext : words.layover(wait)}
							detail={fill(after.flight_number ? t.trips.flights.layoverNext : t.trips.flights.layoverNextPlain, {
								number: after.flight_number ?? "",
								place: after.to.place,
								time: timeOf(after.departs_at),
							})}
							onClick={() => onShow(after)}
						/>
					)}
					{number && (
						<CommandRow
							icon={<Radar size={22} strokeWidth={1.5} />}
							label={t.trips.flights.status}
							subtitle={fill(t.trips.flights.statusHint, { number })}
							trailing="external"
							href={statusHref(number)}
						/>
					)}
					{notes && <CommandRow wrap icon={<TextAlignStart size={22} strokeWidth={1.5} />} label={notes} subtitle={t.trips.stops.notes} trailing="none" />}
				</StoneGroup>
			)}
		</div>
	);
}

/** Un capo del volo: l'ora grande, il posto e il giorno. */
function Terminal({ at, place, end = false }: { at: string; place: string; end?: boolean }) {
	const { locale } = useI18n();
	return (
		<div className={`min-w-0 flex flex-col ${end ? "text-right" : ""}`}>
			<span className="text-title tabular-nums">{timeOf(at)}</span>
			<span className="text-body font-medium wrap-break-word">{place}</span>
			<span className="text-note text-muted">{formatDate(dayOf(at), locale, { weekday: "long", day: "numeric", month: "short" })}</span>
		</div>
	);
}

/** Lo scalo, o la coincidenza persa, e il volo che sta dall'altra parte: toccandolo si legge lui. */
function LayoverRow({ missed, title, detail, onClick }: { missed: boolean; title: string; detail: string; onClick: () => void }) {
	return (
		<button
			type="button"
			onClick={onClick}
			className="flex items-center gap-3.5 w-full min-h-14 px-5 py-3 text-left text-foreground cursor-pointer hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
		>
			<span aria-hidden className={`w-5.5 shrink-0 flex justify-center ${missed ? "" : "text-muted"}`}>
				{missed ? <CircleAlert size={22} strokeWidth={1.5} /> : <span className="w-2.5 h-2.5 rounded-full shadow-[inset_0_0_0_1.5px_currentColor]" />}
			</span>
			<span className="flex-1 min-w-0 flex flex-col">
				<span className="text-body font-medium">{title}</span>
				<span className="text-note text-muted wrap-break-word">{detail}</span>
			</span>
			<ChevronRight aria-hidden size={20} strokeWidth={1.5} className="shrink-0 text-muted" />
		</button>
	);
}
