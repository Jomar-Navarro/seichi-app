import AccountDetailSkeleton from "@/components/features/AccountDetailSkeleton";
import { SPLIT_COLUMN, SPLIT_PAGE } from "../../split-view";

/**
 * Lo scheletro del dettaglio (29d, #282). Sta dentro `[id]`: copre solo la
 * pagina del figlio, e il layout con la lista accanto resta dov'è (un
 * `loading.tsx` in `conti/` coprirebbe anche lui, 30e).
 */
export default function Loading() {
	return (
		<div className={SPLIT_PAGE}>
			<div className={SPLIT_COLUMN}>
				<AccountDetailSkeleton />
			</div>
		</div>
	);
}
