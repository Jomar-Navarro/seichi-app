import TripDetailClient from "@/components/features/TripDetailClient";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { getProfileName } from "@/lib/account";
import { getDictionary } from "@/lib/i18n/server";
import { TRIP_PAGE } from "../page-frame";
import { loadTrip } from "../trips-data";

/** Un viaggio (#305). `?spesa=` apre il pannello di una sua voce, o di una spesa nuova. */
export default async function ViaggioPage({
	params,
	searchParams,
}: {
	params: Promise<{ id: string }>;
	searchParams: Promise<{ spesa?: string | string[] }>;
}) {
	const [{ id }, { spesa }, t] = await Promise.all([params, searchParams, getDictionary()]);
	const [result, myName] = await Promise.all([loadTrip(id), getProfileName()]);

	return (
		<div className={TRIP_PAGE}>
			{"data" in result && result.data ? (
				// `key`: un pannello aperto non passa da un viaggio all'altro.
				<TripDetailClient
					key={result.data.id}
					trip={result.data}
					myName={myName}
					openExpense={typeof spesa === "string" ? spesa : undefined}
					serverToday={new Date().toISOString().slice(0, 10)}
				/>
			) : (
				<>
					<PageHeader title={t.trips.title} backHref="/viaggi" />
					{"error" in result ? (
						<LoadError variant="group" message={t.trips.tripLoadError} className="mt-6" />
					) : (
						<p className="mt-6 text-body text-muted">{t.trips.notFound}</p>
					)}
				</>
			)}
		</div>
	);
}
