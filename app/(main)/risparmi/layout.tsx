import { Suspense } from "react";
import GoalsRail from "@/components/features/GoalsRail";
import GoalsSkeleton from "@/components/features/GoalsSkeleton";
import { getDictionary } from "@/lib/i18n/server";
import { SPLIT_LAYOUT, SPLIT_RAIL, splitView } from "../split-view";
import { loadGoals } from "./goals-data";

/**
 * Obiettivi sul computer: da 1280 la lista a sinistra e, a destra, l'obiettivo
 * aperto o i versamenti recenti (30h, scheda `obiettivi.md` §6), come Conti.
 *
 * ⚠️ La lista si legge solo dove la barra laterale si vede (`splitView`), e
 * dentro un Suspense: il tocco sulla barra non aspetta il database. Il layout
 * non si rende di nuovo fra un obiettivo e l'altro: lo rileggono il caricamento
 * completo e ogni scrittura, che rivalida tutto (`revalidatePath`).
 */
export default async function ObiettiviLayout({ children }: { children: React.ReactNode }) {
	const split = await splitView();

	return (
		<div className={SPLIT_LAYOUT}>
			{split && (
				<Suspense fallback={<RailSkeleton />}>
					<Rail />
				</Suspense>
			)}
			<div className="flex flex-col flex-1 min-w-0">{children}</div>
		</div>
	);
}

async function Rail() {
	const result = await loadGoals();
	// Una lettura fallita e nessun obiettivo li dice la pagina, a destra: la
	// stessa frase due volte, una per lato, non direbbe di più.
	if ("error" in result || result.data.length === 0) return null;
	return <GoalsRail goals={result.data} />;
}

async function RailSkeleton() {
	const t = await getDictionary();
	return (
		<div className={SPLIT_RAIL}>
			<GoalsSkeleton title={t.goals.title} loadingLabel={t.common.loading} />
		</div>
	);
}
