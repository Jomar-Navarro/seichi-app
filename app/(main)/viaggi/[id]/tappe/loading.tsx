import TripStopsSkeleton from "@/components/features/TripStopsSkeleton";
import { TRIP_STOPS_COLUMN, TRIP_PAGE } from "../../page-frame";

/** ⚠️ Suo, o varrebbe quello del viaggio, con il vetro e il grafico. */
export default function Loading() {
	return (
		<div className={TRIP_PAGE}>
			<div className={TRIP_STOPS_COLUMN}>
				<TripStopsSkeleton />
			</div>
		</div>
	);
}
