import TripDetailClient from "@/components/features/TripDetailClient";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { SPLIT_COLUMN, SPLIT_PAGE } from "../../split-view";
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
	const result = await loadTrip(id);

	return (
		<div className={SPLIT_PAGE}>
			<div className={SPLIT_COLUMN}>
				{"data" in result && result.data ? (
					// `key`: un pannello aperto non passa da un viaggio all'altro.
					<TripDetailClient key={result.data.id} trip={result.data} openExpense={typeof spesa === "string" ? spesa : undefined} />
				) : (
					<>
						<PageHeader title={t.trips.title} backHref="/viaggi" backHiddenOnSplit />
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
