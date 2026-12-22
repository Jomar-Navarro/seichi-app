import TripDetailSkeleton from "@/components/features/TripDetailSkeleton";
import { SPLIT_COLUMN, SPLIT_PAGE } from "../../split-view";

/** Lo scheletro di un viaggio: copre solo la pagina, e l'elenco accanto resta dov'è. */
export default function Loading() {
	return (
		<div className={SPLIT_PAGE}>
			<div className={SPLIT_COLUMN}>
				<TripDetailSkeleton />
			</div>
		</div>
	);
}
