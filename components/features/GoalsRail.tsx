"use client";

import { usePathname } from "next/navigation";
import type { GoalWithProgress } from "@/types";
import GoalsPageClient from "./GoalsPageClient";
import { useI18n } from "./I18nProvider";
import { SPLIT_RAIL_ATTR } from "@/components/UI/journey-motion";

/**
 * La lista degli obiettivi accanto alla pagina, da 1280 (30h, D21), come
 * `AccountsRail`: larga 400, con la riga dell'obiettivo aperto sul fondo della
 * voce attiva.
 *
 * L'obiettivo aperto si legge dall'indirizzo, perché il layout non si rende di
 * nuovo passando dall'uno all'altro. In `/risparmi` non ce n'è uno: a destra
 * ci sono i versamenti recenti, e il titolo della pagina è questo.
 */
export default function GoalsRail({ goals }: { goals: GoalWithProgress[] }) {
	const { t } = useI18n();
	const currentId = usePathname().split("/")[2] ?? null;

	return (
		<nav aria-label={t.goals.title} {...{ [SPLIT_RAIL_ATTR]: "" }} className="hidden xl:flex flex-col w-100 shrink-0">
			<GoalsPageClient goals={goals} rail heading={currentId ? "h2" : "h1"} currentId={currentId} />
		</nav>
	);
}
