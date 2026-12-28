import TripStopsClient from "@/components/features/TripStopsClient";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { TRIP_STOPS_COLUMN, TRIP_PAGE } from "../../../page-frame";
import { loadTrip } from "../../../trips-data";

/** Le tappe di un viaggio (#319). */
export default async function TappePage({ params }: { params: Promise<{ id: string }> }) {
	const [{ id }, t] = await Promise.all([params, getDictionary()]);
	const result = await loadTrip(id);
	return (
		<div className={TRIP_PAGE}>
			<div className={TRIP_STOPS_COLUMN}>
				{"data" in result && result.data ? (
					<TripStopsClient key={result.data.id} trip={result.data} serverToday={new Date().toISOString().slice(0, 10)} />
				) : (
					<>
						<PageHeader title={t.trips.stops.title} backHref="/viaggi" />
						{"error" in result ? (
							<LoadError variant="group" message={t.trips.tripLoadError} className="mt-6" />
						) : (
							<p className="mt-6 text-body text-muted">{t.trips.notFound}</p>
						)}
					</>
				)}
			</div>
		</div>
	);
}
