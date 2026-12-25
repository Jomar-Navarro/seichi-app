import { redirect } from "next/navigation";
import { Suspense } from "react";
import TripsPageClient from "@/components/features/TripsPageClient";
import TripsSkeleton from "@/components/features/TripsSkeleton";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { EXPENSE_PARAM } from "@/lib/trips";
import OpenTripsBookmark from "./OpenTripsBookmark";
import { TRIP_COLUMN, TRIP_PAGE } from "./page-frame";
import { loadTrips, tripOfExpense } from "./trips-data";

/**
 * `/viaggi` (#305): l'elenco.
 *
 * ⚠️ `?spesa=<id>` arriva da un movimento, che sa la sua spesa e non il viaggio: si va al
 * viaggio, con la spesa aperta. Una spesa che non c'è più lascia l'elenco.
 *
 * ⚠️ Non un `loading.tsx`: varrebbe anche per `/viaggi/[id]`.
 */
export default async function ViaggiPage({ searchParams }: { searchParams: Promise<{ spesa?: string | string[] }> }) {
	const { spesa } = await searchParams;
	if (typeof spesa === "string") {
		const tripId = await tripOfExpense(spesa);
		if (tripId) redirect(`/viaggi/${tripId}?${EXPENSE_PARAM}=${encodeURIComponent(spesa)}`);
	}
	const t = await getDictionary();

	return (
		<div className={TRIP_PAGE}>
			<div className={TRIP_COLUMN}>
				<Suspense fallback={<TripsSkeleton title={t.trips.title} loadingLabel={t.common.loading} />}>
					<ViaggiContent />
				</Suspense>
			</div>
			<OpenTripsBookmark />
		</div>
	);
}

async function ViaggiContent() {
	const [result, t] = await Promise.all([loadTrips(), getDictionary()]);
	if ("error" in result) {
		return (
			<>
				<PageHeader title={t.trips.title} backHref="/conti" backPhoneOnly />
				<LoadError variant="group" message={t.trips.loadError} className="mt-6" />
			</>
		);
	}
	return <TripsPageClient trips={result.data} />;
}
