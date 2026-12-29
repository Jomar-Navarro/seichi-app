"use client";

import { useParams } from "next/navigation";
import { useRef, useState } from "react";
import PageHeader from "@/components/UI/PageHeader";
import { countLabel } from "@/lib/flight-words";
import { toLocalClock } from "@/lib/dates";
import { dayOf, hereNow, tripCount } from "@/lib/trip-flights";
import { hasPoint } from "@/lib/trip-map";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import { useTripDates } from "./TripPieces";
import TripMap from "./TripMap";
import { TripStopsFrame } from "./TripStopPieces";
import TripStopsList from "./TripStopsList";
import { useStopsEntry } from "./useStopsMotion";
import { useTripMap } from "./useTripMap";

/**
 * Lo scheletro delle tappe (#319). Dalla pagina del viaggio ha già l'elenco (#326): lo stesso che
 * si aveva davanti, che si muove al tocco e si potrà toccare quando arriva la pagina vera.
 *
 * L'anteprima si usa solo se è quella di QUESTO viaggio (`id` dell'URL), come in `GoalDetailSkeleton`.
 */
export default function TripStopsSkeleton() {
	const { t, locale } = useI18n();
	const dates = useTripDates();
	const { id } = useParams<{ id: string }>();
	// Letta al montaggio e tenuta: scade da sé, e una navigazione lenta non deve perderla.
	const [preview] = useState(() => useUIStore.getState().tripPreview);
	const known = preview?.id === id ? preview : null;

	return (
		<>
			<p role="status" data-skeleton="tappe" className="sr-only">
				{t.common.loading}
			</p>
			<PageHeader title={t.trips.stops.title} backHref={known ? `/viaggi/${id}` : "/viaggi"} />
			{known ? (
				<>
					<p className="mt-1 text-note text-muted">{`${known.name} · ${dates(known)}`}</p>
					{known.flights.length > 0 && <p className="text-note text-muted tabular-nums">{countLabel(tripCount(known.stops, known.flights), t, locale)}</p>}
					<KnownStops trip={known} />
				</>
			) : (
				<>
					<div aria-hidden className="mt-1 h-5 flex items-center">
						<span className="w-44 h-3.5 rounded-full bg-track" />
					</div>
					<div aria-hidden className="mt-6 h-72 surface-stone rounded-card" />
				</>
			)}
		</>
	);
}

function KnownStops({ trip }: { trip: Trip }) {
	const root = useRef<HTMLDivElement>(null);
	useStopsEntry(root, trip);
	const onMap = trip.stops.some(hasPoint);
	const map = useTripMap(onMap);
	const clock = toLocalClock(new Date());
	return (
		<TripStopsFrame>
			<TripStopsList ref={root} trip={trip} clock={clock} />
			{onMap && <TripMap still trip={trip} today={hereNow(trip, clock)} map={map} sights={{ all: trip.sights, date: dayOf(clock) }} />}
		</TripStopsFrame>
	);
}
