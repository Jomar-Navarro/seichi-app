import TripSightsSkeleton from "@/components/features/TripSightsSkeleton";
import { TRIP_PAGE, TRIP_STOPS_COLUMN } from "../../../page-frame";

export default function Loading() {
	return (
		<div className={TRIP_PAGE}>
			<div className={TRIP_STOPS_COLUMN}>
				<TripSightsSkeleton />
			</div>
		</div>
	);
}
