import TripDetailSkeleton from "@/components/features/TripDetailSkeleton";
import { TRIP_PAGE } from "../page-frame";

/** Lo scheletro di un viaggio. */
export default function Loading() {
	return (
		<div className={TRIP_PAGE}>
			<TripDetailSkeleton />
		</div>
	);
}
