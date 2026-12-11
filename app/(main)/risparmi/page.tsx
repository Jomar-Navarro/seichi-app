import { Suspense } from "react";
import GoalsPageClient from "@/components/features/GoalsPageClient";
import GoalsSkeleton from "@/components/features/GoalsSkeleton";
import RecentMovements from "@/components/features/RecentMovements";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import { logServerError } from "@/lib/errors";
import { getDictionary } from "@/lib/i18n/server";
import type { Transaction } from "@/types";
import { getTransactions } from "../action";
import { getAccountOptions } from "../conti/actions";
import { SPLIT_COLUMN, SPLIT_PAGE, splitView } from "../split-view";
import { loadGoals } from "./goals-data";

/** Quanti versamenti accanto alla lista: cinque, come la tavola 11 della scheda. */
const RECENT_DEPOSITS = 5;

/**
 * `/risparmi` (30h): la lista degli obiettivi; da 1280 la lista sta nel layout
 * e qui, a destra, ci sono i versamenti recenti (#261), finché non se ne apre
 * uno. La lettura sta dentro un Suspense, così la pagina risponde subito con lo
 * scheletro.
 *
 * ⚠️ Non un `loading.tsx`: varrebbe anche per `/risparmi/[id]`, che è un
 * segmento figlio, e un obiettivo si aprirebbe sullo scheletro della lista.
 */
export default async function ObiettiviPage() {
	const [t, split] = await Promise.all([getDictionary(), splitView()]);

	return (
		<div className={SPLIT_PAGE}>
			<div className={SPLIT_COLUMN}>
				<Suspense
					fallback={
						<div className={split ? "flex flex-col flex-1 xl:hidden" : "flex flex-col flex-1"}>
							<GoalsSkeleton title={t.goals.title} loadingLabel={t.common.loading} />
						</div>
					}
				>
					<ObiettiviContent split={split} />
				</Suspense>
			</div>
		</div>
	);
}

async function ObiettiviContent({ split }: { split: boolean }) {
	// I versamenti si leggono solo dove si vedono: sul telefono la pagina legge
	// ciò che leggeva prima.
	const [result, t, deposits, accounts] = await Promise.all([
		loadGoals(),
		getDictionary(),
		split ? getTransactions({ tipo: "risparmio", limit: RECENT_DEPOSITS }) : null,
		split ? getAccountOptions() : null,
	]);

	if ("error" in result) {
		// Il motivo è già nel registro (`genericError`). Il titolo resta, e sotto
		// la frase con «Riprova» (#124).
		return (
			<>
				<PageHeader title={t.goals.title} />
				<LoadError variant="group" message={t.goals.loadError} className="mt-6" />
			</>
		);
	}

	// Senza obiettivi non c'è una lista accanto (il layout non la monta): la
	// pagina dice da sola che non ce ne sono, a ogni larghezza.
	if (!deposits || !accounts || result.data.length === 0) return <GoalsPageClient goals={result.data} />;

	if ("error" in deposits) logServerError("[obiettivi] versamenti:", deposits.error);
	// Senza i nomi dei conti le righe direbbero solo il giorno: un aiuto in
	// meno, non un errore della colonna.
	if ("error" in accounts) logServerError("[obiettivi] conti:", accounts.error);

	return (
		<>
			<div className="flex flex-col flex-1 xl:hidden">
				<GoalsPageClient goals={result.data} />
			</div>
			<div className="hidden xl:block">
				<RecentMovements
					kind="deposits"
					transactions={"error" in deposits ? null : ((deposits.data as Transaction[]) ?? [])}
					accounts={"error" in accounts ? [] : accounts.data}
					// 10 sopra: il titolo sta sulla linea di «Obiettivi», al centro dei suoi 44.
					className="pt-2.5"
				/>
			</div>
		</>
	);
}
