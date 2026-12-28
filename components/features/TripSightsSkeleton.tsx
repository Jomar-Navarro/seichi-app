"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import PageHeader from "@/components/UI/PageHeader";
import { sightsAt } from "@/lib/trip-sights";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import { useTripDates } from "./TripPieces";
import { useSightWords } from "./TripSightPieces";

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
			<div aria-hidden className="mt-6 h-6 flex items-center">
				<span className="w-32 h-4.5 rounded-full bg-track" />
			</div>
			<div aria-hidden className="mt-3 h-72 surface-stone rounded-card" />
		</>
	);
}
