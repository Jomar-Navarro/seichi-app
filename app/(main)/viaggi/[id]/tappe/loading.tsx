import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { TRIP_COLUMN, TRIP_PAGE } from "../../page-frame";

/** ⚠️ Suo, o varrebbe quello del viaggio, con il vetro e il grafico. */
export default async function Loading() {
	const t = await getDictionary();
	return (
		<div className={TRIP_PAGE}>
			<div className={TRIP_COLUMN}>
				<p role="status" data-skeleton="tappe" className="sr-only">
					{t.common.loading}
				</p>
				<PageHeader title={t.trips.stops.title} backHref="/viaggi" />
				<div aria-hidden className="mt-1 h-5 flex items-center">
					<span className="w-44 h-3.5 rounded-full bg-track" />
				</div>
				<div aria-hidden className="mt-6 h-72 surface-stone rounded-card" />
			</div>
		</div>
	);
}
