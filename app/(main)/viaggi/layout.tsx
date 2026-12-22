import { Suspense } from "react";
import TripsRail from "@/components/features/TripsRail";
import TripsSkeleton from "@/components/features/TripsSkeleton";
import { getDictionary } from "@/lib/i18n/server";
import { SPLIT_LAYOUT, SPLIT_RAIL, splitView } from "../split-view";
import { loadTrips } from "./trips-data";

/**
 * Viaggi sul computer: da 1280 l'elenco a sinistra e il viaggio a destra (#305), come Conti
 * e Obiettivi. L'elenco si legge solo dove si vede, dentro un Suspense.
 */
export default async function ViaggiLayout({ children }: { children: React.ReactNode }) {
	const split = await splitView();

	return (
		<div className={SPLIT_LAYOUT}>
			{split && (
				<Suspense fallback={<RailSkeleton />}>
					<Rail />
				</Suspense>
			)}
			<div className="flex flex-col flex-1 min-w-0">{children}</div>
		</div>
	);
}

async function Rail() {
	const result = await loadTrips();
	// La lettura fallita e l'elenco vuoto li dice la pagina, a destra.
	if ("error" in result || result.data.length === 0) return null;
	return <TripsRail trips={result.data} />;
}

async function RailSkeleton() {
	const t = await getDictionary();
	return (
		<div className={SPLIT_RAIL}>
			<TripsSkeleton title={t.trips.title} loadingLabel={t.common.loading} />
		</div>
	);
}
