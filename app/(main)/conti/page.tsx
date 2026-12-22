import { Suspense } from "react";
import AccountsPageClient from "@/components/features/AccountsPageClient";
import AccountDetailClient from "@/components/features/AccountDetailClient";
import AccountsSkeleton from "@/components/features/AccountsSkeleton";
import ViewedAccount from "@/components/features/ViewedAccount";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import WideOnly from "@/components/UI/WideOnly";
import { getDictionary } from "@/lib/i18n/server";
import { getSelectedAccount } from "@/lib/accounts-server";
import { logServerError } from "@/lib/errors";
import { SPLIT_COLUMN, SPLIT_PAGE, splitView } from "../split-view";
import { loadTrips } from "../viaggi/trips-data";
import { defaultAccount, loadAccounts } from "./accounts-data";

/**
 * `/conti` (30e). La lettura dei conti sta dentro un Suspense, così la pagina
 * risponde subito con lo scheletro (scheda §5) invece di tenere fermo il tocco
 * sulla barra finché il database risponde.
 *
 * Da 1280 la lista sta nel layout, accanto (#261): qui la lista della pagina
 * si nasconde e al suo posto c'è il conto guardato, montato solo a quella
 * larghezza (`WideOnly`), così fra 1024 e 1279 non legge i movimenti e non
 * propone il suo conto al + (tranne un istante al caricamento completo: vedi
 * `WideOnly`).
 *
 * ⚠️ Non un `loading.tsx`: varrebbe anche per `/conti/[id]`, che è un segmento
 * figlio, e il dettaglio di un conto si aprirebbe sullo scheletro della lista.
 */
export default async function ContiPage() {
	const [t, split, { id: rememberedId }] = await Promise.all([getDictionary(), splitView(), getSelectedAccount()]);

	return (
		<div className={SPLIT_PAGE}>
			<div className={SPLIT_COLUMN}>
				{/*
					Il conto che si apre a destra, dichiarato fuori dal Suspense (#217):
					durante lo scheletro il + propone già il conto guardato. Se il cookie
					non vale più, il form lo scarta e ripiega sul primo attivo, che è il
					conto che la pagina apre.
				*/}
				{split && (
					<WideOnly>
						<ViewedAccount id={rememberedId} />
					</WideOnly>
				)}
				<Suspense
					fallback={
						<div className={split ? "flex flex-col flex-1 xl:hidden" : "flex flex-col flex-1"}>
							<AccountsSkeleton title={t.accounts.title} loadingLabel={t.common.loading} />
						</div>
					}
				>
					<ContiContent split={split} />
				</Suspense>
			</div>
		</div>
	);
}

async function ContiContent({ split }: { split: boolean }) {
	const [result, trips, t] = await Promise.all([loadAccounts(), loadTrips(), getDictionary()]);

	if ("error" in result) {
		logServerError("[conti] getAccounts:", result.error);
		/*
		 * Una lettura fallita, detta come tale (#124): il titolo resta, e sotto la
		 * frase con «Riprova». Fino alla 30e era una riga di testo grigio senza via
		 * d'uscita, e spariva anche il titolo. Da 1280 la dice da sola: la lista
		 * accanto, che legge la stessa cosa, non si mostra.
		 */
		return (
			<>
				<PageHeader title={t.accounts.title} />
				<LoadError variant="group" message={t.accounts.loadError} className="mt-6" />
			</>
		);
	}

	const opened = split ? await defaultAccount(result.data) : null;

	return (
		<>
			<div className={split ? "flex flex-col flex-1 xl:hidden" : "flex flex-col flex-1"}>
				<AccountsPageClient accounts={result.data} trips={"data" in trips ? trips.data : null} />
			</div>
			{opened && (
				<WideOnly>
					<div className="hidden xl:flex flex-col flex-1">
						<AccountDetailClient key={opened.id} account={opened} />
					</div>
				</WideOnly>
			)}
		</>
	);
}
