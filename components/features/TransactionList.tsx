"use client";

import Button from "@/components/UI/Button";
import LoadError from "@/components/UI/LoadError";
import TextAction from "@/components/UI/TextAction";
import { useVisibleRows } from "@/lib/pending-deletion";
import { useUIStore } from "@/store/useUIStore";
import type { Transaction } from "@/types";
import { useI18n } from "./I18nProvider";
import TransactionSheet from "./TransactionSheet";

interface TransactionListProps {
	transactions: Transaction[];
	/** La prima pagina non è ancora arrivata: lo scheletro al posto della lista. */
	loading: boolean;
	/**
	 * La prima pagina non è arrivata (#124): al posto della lista `LoadError`,
	 * mai lo stato vuoto, il cui invito porterebbe a duplicare dati che esistono.
	 */
	failed?: boolean;
	onRetry?: () => void;
	/**
	 * Se è attivo almeno un filtro. Cambia il messaggio di lista vuota, e NON è
	 * un dettaglio di stile: senza, la pagina dichiara "non hai ancora
	 * registrato nulla" a chi ha centinaia di movimenti e ha semplicemente
	 * scelto un conto senza spese nel periodo. Un'affermazione falsa fa dubitare
	 * che i dati ci siano ancora.
	 */
	filtered?: boolean;
	/** «Azzera filtri» dentro la lista vuota per i filtri; senza, la frase sola. */
	onResetFilters?: () => void;
	/**
	 * ⚠️ `hasMore` arriva dal SERVER, che lo sa avendo chiesto una riga in più:
	 * dedurlo dal client sarebbe falso proprio quando il totale è un multiplo
	 * esatto della pagina. Il chiamante lo spegne dove non c'è paginazione (la
	 * ricerca di Movimenti).
	 */
	hasMore?: boolean;
	onLoadMore?: () => void;
	/** «Carica altri» sta leggendo: il bottone dice «Caricamento…». */
	loadingMore?: boolean;
	/** Spento senza dire «Caricamento…»: in Movimenti, mentre la copia ricordata si aggiorna (#148). */
	loadMoreDisabled?: boolean;
	/** «Carica altri» non è arrivato: le righe restano, e il bottone è il «riprova». */
	loadMoreFailed?: boolean;
	/** Quante ricevute ha ciascun movimento (Fase 22), per id: vedi `TransactionSheet`. */
	attachmentCounts?: Record<string, number>;
	/** Per nominare i conti: vedi `TransactionSheet`. */
	accounts?: { id: string; name: string }[];
	/** Il conto guardato, se uno solo: decide il segno (`amountSign()`) e il sottotitolo. */
	viewedAccountId?: string | null;
	/**
	 * Il titolo della lista vuota senza filtri, quando non è quello di
	 * Movimenti: nel dettaglio di un conto (30e) «Ancora nessun movimento su
	 * questo conto», con il solo «Nuovo movimento», che parte da quel conto.
	 */
	emptyTitle?: string;
	/**
	 * `false` toglie «Nuovo movimento» dalla lista vuota: un conto archiviato
	 * non riceve movimenti, e il comando partirebbe da un altro conto.
	 */
	canAdd?: boolean;
}

/**
 * La lista di Movimenti e del dettaglio di un conto (Fase 30c, D3): il foglio
 * della home (`TransactionSheet`), con attorno ciò che una lista lunga ha in
 * più — lo scheletro, i due vuoti, l'errore di lettura e «Carica altri». Fino
 * alla 30c ogni movimento era una card con la sua ombra, e `/conti/[id]`
 * scriveva il suo «Carica altri» (#170): una lista, una forma.
 */
export default function TransactionList({
	transactions: rows,
	loading,
	failed = false,
	onRetry,
	filtered = false,
	onResetFilters,
	hasMore = false,
	onLoadMore,
	loadingMore = false,
	loadMoreDisabled = false,
	loadMoreFailed = false,
	attachmentCounts,
	accounts,
	viewedAccountId = null,
	emptyTitle,
	canAdd = true,
}: TransactionListProps) {
	const { t } = useI18n();
	// Qui e non in `TransactionSheet`: anche la lista vuota si decide senza la riga eliminata (#164).
	const transactions = useVisibleRows(rows);

	if (failed) return <LoadError variant="group" message={t.transactions.loadError} onRetry={onRetry} />;
	if (loading) return <TransactionListSkeleton />;
	if (transactions.length === 0)
		return <TransactionsEmpty filtered={filtered} onResetFilters={onResetFilters} title={emptyTitle} canAdd={canAdd} />;

	return (
		<div className="flex flex-col gap-4">
			<TransactionSheet
				transactions={transactions}
				attachmentCounts={attachmentCounts}
				accounts={accounts}
				viewedAccountId={viewedAccountId}
			/>

			{loadMoreFailed && (
				<p role="alert" className="text-note text-aka-ink">
					{t.transactions.loadError}
				</p>
			)}

			{hasMore && onLoadMore && (
				<Button
					variant="secondary"
					onClick={onLoadMore}
					disabled={loadingMore || loadMoreDisabled}
					className="w-full"
				>
					{loadingMore ? t.common.loading : t.transactions.loadMore}
				</Button>
			)}
		</div>
	);
}

/**
 * Lo scheletro nelle forme vere (scheda §3): il foglio di pietra, il titolo
 * del giorno e righe con icona, due linee e importo, alle misure di `ListRow`,
 * o all'arrivo dei dati la lista cambierebbe forma sotto gli occhi. Respira
 * con `zg-pulse`, la pulsazione unica che il movimento ridotto ferma (#153).
 */
export function TransactionListSkeleton({ rows = 5 }: { rows?: number }) {
	const { t } = useI18n();
	return (
		<div className="surface-stone rounded-card overflow-hidden pb-1 zg-pulse">
			{/* Le forme sono un disegno; ai lettori di schermo lo stato si dice. */}
			<p role="status" className="sr-only">
				{t.common.loading}
			</p>
			<div aria-hidden className="px-5 pt-4 pb-1">
				<div className="h-4 w-16 rounded-full bg-track" />
			</div>
			{Array.from({ length: rows }).map((_, i) => (
				<div key={i} aria-hidden>
					{i > 0 && <div className="h-px ml-14 bg-line" />}
					<div className="flex items-center gap-3.5 px-5 py-3">
						<div className="w-5.5 h-5.5 rounded-full bg-track shrink-0" />
						<div className="flex-1 flex flex-col gap-2 py-0.5">
							<div className="h-3.5 w-32 rounded-full bg-track" />
							<div className="h-3 w-20 rounded-full bg-track" />
						</div>
						<div className="h-3.5 w-16 rounded-full bg-track" />
					</div>
				</div>
			))}
		</div>
	);
}

function TransactionsEmpty({
	filtered,
	onResetFilters,
	title,
	canAdd,
}: {
	filtered: boolean;
	onResetFilters?: () => void;
	title?: string;
	canAdd: boolean;
}) {
	const { openTransactionModal } = useUIStore();
	const { t } = useI18n();

	return (
		<div className="surface-stone rounded-card flex flex-col items-center gap-4 px-6 py-8 text-center">
			<div className="flex flex-col gap-1">
				<p className="text-body font-semibold">
					{filtered ? t.transactions.emptyFilteredTitle : (title ?? t.transactions.emptyTitle)}
				</p>
				{(filtered || !title) && (
					<p className="text-note text-muted">
						{filtered ? t.transactions.emptyFilteredDescription : t.transactions.emptyDescription}
					</p>
				)}
			</div>
			{/*
				Con i filtri attivi non si offre «Nuovo movimento»: il problema non è
				che manchino i dati, è che questi filtri non li intercettano.
			*/}
			{filtered ? (
				onResetFilters && (
					<Button variant="secondary" size="compact" onClick={onResetFilters}>
						{t.transactions.resetFilters}
					</Button>
				)
			) : (
				canAdd && (
					<div className="flex flex-col items-center">
						<Button variant="secondary" size="compact" onClick={() => openTransactionModal()}>
							{t.nav.addTransaction}
						</Button>
						{/* Un import ha il suo conto nel file: dal dettaglio di un conto non è la via. */}
						{!title && (
							<TextAction href="/impostazioni/importa" className="mt-1">
								{t.transactions.importAction}
							</TextAction>
						)}
					</div>
				)
			)}
		</div>
	);
}
