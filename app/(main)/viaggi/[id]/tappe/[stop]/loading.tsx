import TripSightsSkeleton from "@/components/features/TripSightsSkeleton";
import { TRIP_COLUMN, TRIP_PAGE } from "../../../page-frame";

export default function Loading() {
	return (
		<div className={TRIP_PAGE}>
			<div className={TRIP_COLUMN}>
				<TripSightsSkeleton />
			</div>
		</div>
	);
}
