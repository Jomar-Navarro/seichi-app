"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import PageHeader from "@/components/UI/PageHeader";
import { toLocalClock } from "@/lib/dates";
import { dayOf, hereNow } from "@/lib/trip-flights";
import { sightsAt } from "@/lib/trip-sights";
import { placedSights } from "@/lib/trip-sights-map";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import TripMap from "./TripMap";
import { useTripDates } from "./TripPieces";
import { useSightWords } from "./TripSightPieces";
import { TripStopsFrame } from "./TripStopPieces";
import { useTripMap } from "./useTripMap";

/** Lo scheletro di una città (#378): il nome, le date e quanti posti li sapeva già la riga da cui si arriva. */
export default function TripSightsSkeleton() {
	const { t } = useI18n();
	const dates = useTripDates();
	const words = useSightWords();
	const { id, stop: stopId } = useParams<{ id: string; stop: string }>();
	// Letta al montaggio e tenuta, come in `TripStopsSkeleton`; e vale solo per questo viaggio.
	const [preview] = useState(() => useUIStore.getState().tripPreview);
	const trip = preview?.id === id ? preview : null;
	const stop = trip?.stops.find((other) => other.id === stopId);
	return (
		<>
			<p role="status" data-skeleton="citta" className="sr-only">
				{t.common.loading}
			</p>
			<PageHeader title={stop?.place ?? t.trips.sights.title} wrap backHref={`/viaggi/${id}/tappe`} />
			{trip && stop ? (
				<p className="mt-1 text-note text-muted tabular-nums">{[dates(stop), words.count(sightsAt(trip.sights, stop))].filter(Boolean).join(" · ")}</p>
			) : (
				<div aria-hidden className="mt-1 h-5 flex items-center">
					<span className="w-44 h-3.5 rounded-full bg-track" />
				</div>
			)}
			<TripStopsFrame gap="gap-8">
				<div aria-hidden>
					<div className="h-6 flex items-center">
						<span className="w-32 h-4.5 rounded-full bg-track" />
					</div>
					<div className="mt-3 h-72 surface-stone rounded-card" />
				</div>
				{trip && stop && placedSights(sightsAt(trip.sights, stop)).length > 0 && <KnownMap trip={trip} stopId={stop.id} />}
			</TripStopsFrame>
		</>
	);
}

/** La mappa della città, com'era nell'elenco da cui si arriva: i posti ci sono già. */
function KnownMap({ trip, stopId }: { trip: Trip; stopId: string }) {
	const map = useTripMap(true, stopId);
	const clock = toLocalClock(new Date());
	return <TripMap still trip={trip} today={hereNow(trip, clock)} map={map} city={stopId} sights={{ all: trip.sights, date: dayOf(clock) }} />;
}
