import PageHeader from "@/components/UI/PageHeader";
import { getDictionary } from "@/lib/i18n/server";
import { TRIP_COLUMN, TRIP_PAGE } from "../../page-frame";

/** ⚠️ Suo, o varrebbe quello del viaggio, con il vetro e il grafico. */
export default async function Loading() {
	const t = await getDictionary();
	return (
		<div className={TRIP_PAGE}>
			<div className={TRIP_COLUMN}>
				<p role="status" data-skeleton="promemoria" className="sr-only">
					{t.common.loading}
				</p>
				<PageHeader title={t.trips.tasks.titleAll} backHref="/viaggi" />
				<div aria-hidden className="mt-15 h-56 surface-stone rounded-card" />
			</div>
		</div>
	);
}
