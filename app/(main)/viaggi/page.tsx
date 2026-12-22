import { redirect } from "next/navigation";
import { Suspense } from "react";
import TripDetailClient from "@/components/features/TripDetailClient";
import TripsPageClient from "@/components/features/TripsPageClient";
import TripsSkeleton from "@/components/features/TripsSkeleton";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import WideOnly from "@/components/UI/WideOnly";
import { getDictionary } from "@/lib/i18n/server";
import { EXPENSE_PARAM, shownTrip } from "@/lib/trips";
import { SPLIT_COLUMN, SPLIT_PAGE, splitView } from "../split-view";
import { loadTrip, loadTrips, tripOfExpense } from "./trips-data";

/**
 * `/viaggi` (#305): l'elenco; da 1280 l'elenco sta nel layout e qui c'è il viaggio che si
 * aprirebbe per primo (`shownTrip`).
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
	const [t, split] = await Promise.all([getDictionary(), splitView()]);

	return (
		<div className={SPLIT_PAGE}>
			<div className={SPLIT_COLUMN}>
				<Suspense
					fallback={
						<div className={split ? "flex flex-col flex-1 xl:hidden" : "flex flex-col flex-1"}>
							<TripsSkeleton title={t.trips.title} loadingLabel={t.common.loading} />
						</div>
					}
				>
					<ViaggiContent split={split} />
				</Suspense>
			</div>
		</div>
	);
}

async function ViaggiContent({ split }: { split: boolean }) {
	const [result, t] = await Promise.all([loadTrips(), getDictionary()]);
	if ("error" in result) {
		return (
			<>
				<PageHeader title={t.trips.title} backHref="/conti" backPhoneOnly />
				<LoadError variant="group" message={t.trips.loadError} className="mt-6" />
			</>
		);
	}

	const first = split ? shownTrip(result.data) : null;
	if (!first) return <TripsPageClient trips={result.data} />;

	const opened = await loadTrip(first.id);
	return (
		<>
			<div className="flex flex-col flex-1 xl:hidden">
				<TripsPageClient trips={result.data} />
			</div>
			<WideOnly>
				<div className="hidden xl:flex flex-col flex-1">
					{"data" in opened && opened.data ? (
						<TripDetailClient key={opened.data.id} trip={opened.data} />
					) : (
						<LoadError variant="group" message={t.trips.tripLoadError} />
					)}
				</div>
			</WideOnly>
		</>
	);
}
