"use client";

import { MapPin } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import CommandRow from "@/components/UI/CommandRow";
import { ListRow } from "@/components/UI/List";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import { returnToTrip, tapToStops } from "@/components/UI/stops-motion";
import TextAction from "@/components/UI/TextAction";
import { countLabel } from "@/lib/flight-words";
import { fill } from "@/lib/i18n/format";
import { dayOf, flightsAround, inFlight, layover, missesConnection, timeOf, tripBrief, tripCount, whereNow, type TripFlight } from "@/lib/trip-flights";
import { lodgingMissing } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import { FlightMark, useFlightWords } from "./TripFlightPieces";
import { StopNumber, useStopWords } from "./TripStopPieces";

/**
 * Le tappe nella pagina del viaggio (#319): dove si è e dove si va dopo, con l'alloggio, e i voli
 * da prendere (#340). È ciò che si cerca appena scesi dal treno; il resto sta nella loro pagina.
 */
export default function TripStopsSection({ trip, clock }: { trip: Trip; clock: string }) {
	const { t, locale } = useI18n();
	const words = useStopWords();
	const flightWords = useFlightWords();
	const href = `/viaggi/${trip.id}/tappe`;
	const { stops, flights } = trip;
	const root = useRef<HTMLElement>(null);
	useLayoutEffect(() => (root.current ? returnToTrip(root.current, trip.id) : undefined), [trip.id]);
	const empty = stops.length === 0 && flights.length === 0;
	if (empty && trip.closed) return null;

	const day = dayOf(clock);
	const here = trip.closed ? null : whereNow(stops, flights, clock);
	const brief = tripBrief(stops, flights, clock);
	/** «Poi» ha senso solo dopo qualcosa che è adesso. */
	const next = here ? t.trips.stops.next : null;

	const stopRow = (index: number) => {
		const stop = stops[index];
		const current = here?.kind === "stop" && here.index === index;
		const lodging = stop.lodging ?? (!trip.closed && lodgingMissing(stop, day) ? t.trips.stops.noLodging : null);
		return (
			<ListRow
				key={stop.id}
				rowKey={stop.id}
				tone="neutral"
				icon={<StopNumber n={index + 1} today={current} />}
				title={stop.place}
				subtitle={[current ? t.trips.stops.today : next, lodging].filter(Boolean).join(" · ") || undefined}
				amount={<span className="font-normal">{words.short(stop)}</span>}
				href={href}
			/>
		);
	};

	const flightRow = (flight: TripFlight, last: TripFlight | null) => {
		const current = here?.kind === "flight" && here.flight.id === flight.id;
		const flying = current && inFlight(flight, clock);
		const wait = last && layover(last, flight);
		// Fra tutti i voli, non fra quelli mostrati: atterrato il primo, la coincidenza è ancora persa.
		const { before } = flightsAround(stops, flights, flight.id);
		const missed = before !== null && missesConnection(before, flight);
		const today = dayOf(flight.departs_at) === day;
		const when = missed
			? t.trips.flights.missed
			: flying
				? t.trips.flights.flying
				: wait !== null
					? flightWords.layover(wait)
					: current
						? today && t.trips.stops.today
						: next;
		// L'ora sta a destra solo se è di oggi: negli altri giorni lì c'è la data. Lo scalo la dice già.
		const at = !today && !flying && wait === null && fill(t.trips.flights.at, { time: timeOf(flight.departs_at) });
		const right = flying
			? fill(t.trips.flights.landing, { time: timeOf(flight.arrives_at) })
			: today
				? timeOf(flight.departs_at)
				: flightWords.day(dayOf(flight.departs_at));
		return (
			<ListRow
				key={flight.id}
				rowKey={flight.id}
				tone="neutral"
				icon={<FlightMark current={current} />}
				title={flightWords.title(flight)}
				subtitle={[when, at, flight.flight_number].filter(Boolean).join(" · ") || undefined}
				amount={<span className="font-normal">{right}</span>}
				href={href}
			/>
		);
	};

	return (
		// Ogni tocco qui dentro porta alle tappe: numeri e nomi partono da dove sono (#326).
		<section
			ref={root}
			aria-labelledby="trip-stops-title"
			onClickCapture={(event) => {
				if (!empty && tapToStops(event, event.currentTarget, trip.id)) useUIStore.getState().setTripPreview(trip);
			}}
		>
			<SectionTitle
				id="trip-stops-title"
				note={flights.length > 0 ? countLabel(tripCount(stops, flights), t, locale) : undefined}
				action={
					!empty && (
						<TextAction href={href} className="-my-3">
							{flights.length > 0
								? t.trips.flights.seeAll
								: stops.length > brief.length
									? fill(t.trips.stops.seeAll, { n: stops.length })
									: t.trips.stops.seeFew}
						</TextAction>
					)
				}
			>
				{t.trips.stops.title}
			</SectionTitle>
			{empty ? (
				<StoneGroup>
					<CommandRow
						icon={<MapPin size={22} strokeWidth={1.5} />}
						label={t.trips.stops.start}
						subtitle={t.trips.stops.startHint}
						trailing="page"
						href={href}
					/>
				</StoneGroup>
			) : (
				<StoneGroup divider="number">
					{brief.map((item, i) => {
						const last = brief[i - 1];
						return item.kind === "stop" ? stopRow(item.index) : flightRow(item.flight, last?.kind === "flight" ? last.flight : null);
					})}
				</StoneGroup>
			)}
		</section>
	);
}
