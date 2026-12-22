"use client";

import { usePathname } from "next/navigation";
import { SPLIT_RAIL_ATTR } from "@/components/UI/journey-motion";
import { shownTrip, type TripSummary } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TripsPageClient from "./TripsPageClient";

/**
 * L'elenco dei viaggi accanto a quello aperto, da 1280 (#305), come `AccountsRail`. Il
 * viaggio aperto si legge dall'indirizzo; in `/viaggi` è quello che la pagina apre da sé.
 */
export default function TripsRail({ trips }: { trips: TripSummary[] }) {
	const { t } = useI18n();
	const currentId = usePathname().split("/")[2] ?? shownTrip(trips)?.id ?? null;

	return (
		<nav aria-label={t.trips.title} {...{ [SPLIT_RAIL_ATTR]: "" }} className="hidden xl:flex flex-col w-100 shrink-0">
			<TripsPageClient trips={trips} rail currentId={currentId} />
		</nav>
	);
}
