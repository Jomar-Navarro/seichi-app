import TripRemindersClient from "@/components/features/TripRemindersClient";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { TRIP_COLUMN, TRIP_PAGE } from "../../page-frame";
import { loadTrip } from "../../trips-data";

/** I promemoria di un viaggio (#312). */
export default async function PromemoriaPage({ params }: { params: Promise<{ id: string }> }) {
	const [{ id }, t] = await Promise.all([params, getDictionary()]);
	const result = await loadTrip(id);
	return (
		<div className={TRIP_PAGE}>
			<div className={TRIP_COLUMN}>
				{"data" in result && result.data ? (
					<TripRemindersClient trip={result.data} />
				) : (
					<>
						<PageHeader title={t.trips.tasks.titleAll} backHref="/viaggi" />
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
