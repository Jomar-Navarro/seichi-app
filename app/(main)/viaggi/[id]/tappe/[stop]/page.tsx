import TripSightsClient from "@/components/features/TripSightsClient";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { TRIP_PAGE, TRIP_STOPS_COLUMN } from "../../../page-frame";
import { loadTrip } from "../../../trips-data";

/** I posti da vedere in una tappa, giorno per giorno (#378). */
export default async function CittaPage({ params, searchParams }: { params: Promise<{ id: string; stop: string }>; searchParams: Promise<{ mappa?: string | string[] }> }) {
	const [{ id, stop }, { mappa }, t] = await Promise.all([params, searchParams, getDictionary()]);
	const result = await loadTrip(id);
	const trip = "data" in result ? result.data : null;
	return (
		<div className={TRIP_PAGE}>
			<div className={TRIP_STOPS_COLUMN}>
				{trip?.stops.some((other) => other.id === stop) ? (
					<TripSightsClient key={stop} trip={trip} stopId={stop} openOnMap={typeof mappa === "string" ? mappa : undefined} serverToday={new Date().toISOString().slice(0, 10)} />
				) : (
					<>
						<PageHeader title={t.trips.sights.title} backHref={trip ? `/viaggi/${trip.id}/tappe` : "/viaggi"} />
						{"error" in result ? (
							<LoadError variant="group" message={t.trips.tripLoadError} className="mt-6" />
						) : (
							<p className="mt-6 text-body text-muted">{trip ? t.trips.sights.stopGone : t.trips.notFound}</p>
						)}
					</>
				)}
			</div>
		</div>
	);
}
