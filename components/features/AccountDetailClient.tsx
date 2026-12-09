"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getTransactions } from "@/app/(main)/action";
import { getAccountOptions, setAccountArchived } from "@/app/(main)/conti/actions";
import { TRANSACTIONS_PAGE_SIZE, formatBalance } from "@/lib/transaction-utils";
import AccountSheet from "./AccountSheet";
import TransactionList from "./TransactionList";
import SectionTitle from "@/components/UI/SectionTitle";
import PageHeader from "@/components/UI/PageHeader";
import TextAction from "@/components/UI/TextAction";
import { GlassCard } from "@/components/UI/Surface";
import { ExplainLabel, HeroAmount } from "@/components/UI/HeroFigure";
import { announce } from "@/components/UI/Announcer";
import { useI18n } from "./I18nProvider";
import { useViewedAccount } from "./ViewedAccount";
import { useUIStore } from "@/store/useUIStore";
import { fill } from "@/lib/i18n/format";
import type { Account, AccountWithBalance, Transaction } from "@/types";
import { logClientError } from "@/lib/client-errors";

/** Quel poco che serve al nome dei conti nei trasferimenti: vedi `getAccountOptions`. */
type AccountOption = Pick<Account, "id" | "name" | "archived">;

interface AccountDetailClientProps {
	account: AccountWithBalance;
}

/**
 * L'interno della pagina `/conti/[id]` (30e): l'intestazione con «Modifica», il
 * vetro col saldo e il saldo iniziale, e l'estratto movimenti.
 *
 * ⚠️ Client, come `AccountsPageClient`: «Modifica» apre `AccountSheet`, la
 * lista si pagina, e un conto archiviato si riattiva da qui — nessuna di
 * queste cose è esprimibile in un server component.
 *
 * ⚠️ «Modifica» sta nell'intestazione, in chiaro (#62, D15): da quando lo
 * swipe è uscito dalla lista, è l'unica porta per rinominare, archiviare o
 * eliminare un conto.
 */
export default function AccountDetailClient({ account }: AccountDetailClientProps) {
	const { locale, t, currency } = useI18n();
	const router = useRouter();
	const pathname = usePathname();
	const [sheetOpen, setSheetOpen] = useState(false);
	const [reactivating, setReactivating] = useState(false);
	const [reactivateError, setReactivateError] = useState<string | null>(null);
	const [accounts, setAccounts] = useState<AccountOption[]>([]);
	/** Se i conti sono arrivati: prima non si sa se questo è l'ultimo attivo. */
	const [accountsLoaded, setAccountsLoaded] = useState(false);
	const [transactions, setTransactions] = useState<Transaction[]>([]);
	const [attachmentCounts, setAttachmentCounts] = useState<Record<string, number>>({});
	const [hasMore, setHasMore] = useState(false);
	const [loading, setLoading] = useState(true);
	/** Come in `/transazioni` (#124): una lettura fallita non è un estratto vuoto. */
	const [loadError, setLoadError] = useState<"page" | "more" | null>(null);
	const transactionSavedAt = useUIStore((s) => s.transactionSavedAt);
	// #112 — un movimento nuovo aperto da qui parte da questo conto (se attivo).
	useViewedAccount(account.id);


	/*
	 * I conti servono a NOMINARE i due lati di un trasferimento (vedi
	 * `TransactionList`) e a sapere se questo è l'ultimo conto ATTIVO, per
	 * `AccountSheet`. Una query sola, non due: `canArchive` si deriva dagli
	 * stessi dati che la lista dei nomi già porta.
	 */
	useEffect(() => {
		let cancelled = false;
		getAccountOptions()
			.then((res) => {
				if (cancelled || !("data" in res)) return;
				setAccounts(res.data);
				setAccountsLoaded(true);
			})
			.catch((e) => logClientError("[conto] conti:", e));
		return () => { cancelled = true; };
	}, [transactionSavedAt]);

	/*
	 * ⚠️ `requestId` è la guardia contro una CORSA fra due caricamenti.
	 *
	 * "Carica altri" parte (`loadPage(N, true)`); prima che risponda, un
	 * movimento viene salvato altrove e `transactionSavedAt` fa scattare
	 * l'effetto sotto, che riparte dalla prima pagina (`loadPage(0, false)`) e
	 * sostituisce `transactions` con la lista fresca. Se la risposta del primo
	 * "carica altri" arriva DOPO, il suo `.then` girerebbe comunque con
	 * `append=true` e appenderebbe righe con un offset ormai sbagliato sopra
	 * la lista appena azzerata — doppioni o buchi, a seconda dell'ordine.
	 *
	 * Ogni chiamata si numera; solo l'ULTIMA numerata può scrivere lo stato.
	 * Una risposta che arriva quando non è più la più recente si scarta.
	 */
	const requestId = useRef(0);

	const loadPage = useCallback(
		async (offset: number, append: boolean) => {
			const myRequest = ++requestId.current;
			setLoading(true);
			setLoadError(null);
			try {
				const result = await getTransactions({
					conto: account.id,
					limit: TRANSACTIONS_PAGE_SIZE,
					offset,
					// Le ricevute nella stessa query (#148): vedi `getTransactions`.
					withAttachmentCounts: true,
				});
				if (myRequest !== requestId.current) return; // superata da una richiesta più recente

				if ("error" in result) {
					// `hasMore` resta solo dopo un "carica altri" fallito: là il bottone
					// è il riprova. Vedi la stessa nota in `/transazioni`.
					if (!append) {
						setTransactions([]);
						setHasMore(false);
					}
					setLoadError(append ? "more" : "page");
					return;
				}
				const rows = (result.data as Transaction[]) ?? [];
				const counts = ("attachmentCounts" in result && result.attachmentCounts) || {};
				setTransactions((prev) => (append ? [...prev, ...rows] : rows));
				setHasMore(result.hasMore);
				setAttachmentCounts((prev) => (append ? { ...prev, ...counts } : counts));
			} catch (e) {
				if (myRequest !== requestId.current) return;
				logClientError("[conto] movimenti:", e);
				if (!append) {
					setTransactions([]);
					setHasMore(false);
				}
				setLoadError(append ? "more" : "page");
			} finally {
				if (myRequest === requestId.current) setLoading(false);
			}
		},
		[account.id],
	);

	const loadMore = useCallback(
		() => loadPage(transactions.length, true),
		[loadPage, transactions.length],
	);

	// Riparte dalla prima pagina all'ingresso e dopo ogni salvataggio — un
	// movimento appena scritto va in cima, non nella pagina che si sta
	// guardando.
	// eslint-disable-next-line react-hooks/set-state-in-effect
	useEffect(() => { loadPage(0, false); }, [loadPage, transactionSavedAt]);

	// Finché i conti non sono arrivati non si sa: `undefined`, e il pannello
	// offre il comando (il server rifiuta l'ultimo conto con la sua frase).
	const canArchive = accountsLoaded ? accounts.filter((a) => !a.archived).length > 1 : undefined;

	/**
	 * Riattivare dal conto stesso (30e, [cambia cosa fa]): è il posto dove si
	 * arriva toccando la riga di un archiviato. La pagina si rilegge dal server,
	 * e la riga «Archiviato» sparisce con il dato vero, non con uno stato locale.
	 */
	async function reactivate() {
		setReactivateError(null);
		setReactivating(true);
		try {
			const result = await setAccountArchived(account.id, false);
			if ("error" in result && result.error) {
				setReactivateError(result.error);
				return;
			}
			announce(t.announce.accountRestored);
			router.refresh();
		} catch (e) {
			logClientError("[conto] riattiva:", e);
			setReactivateError(t.accounts.errors.saveFailed);
		} finally {
			setReactivating(false);
		}
	}

	return (
		<>
			<PageHeader
				title={account.name}
				backHref="/conti"
				// Da 1280 il conto sta accanto alla lista (#261): la freccia non serve.
				backHiddenOnSplit
				action={
					<TextAction size="body" onClick={() => setSheetOpen(true)} className="-mr-1 px-1">
						{t.common.edit}
					</TextAction>
				}
			/>

			{/* Il vetro della pagina (D12): il saldo del conto, neutro, e i suoi fatti. */}
			<GlassCard aria-label={t.accounts.balanceHeading} className="mt-6">
				<ExplainLabel label={t.accounts.balanceHeading} note={t.accounts.balanceNoteOne} />
				<HeroAmount amount={account.balance} className="mt-1.5" />
				{/* Il fatto del conto che la lista dei movimenti non mostra (#62). */}
				<p className="mt-2 text-note text-muted tabular-nums">
					{fill(t.accounts.initialBalanceLine, {
						amount: formatBalance(account.initial_balance, locale, currency),
					})}
				</p>
				{account.archived && (
					<div className="mt-4 pt-3 shadow-[inset_0_1px_0_var(--line)] flex items-center justify-between gap-3">
						<p className="text-note text-muted">{t.accounts.archivedNote}</p>
						<TextAction onClick={() => void reactivate()} disabled={reactivating} className="-my-1.5 -mr-1 px-1">
							{t.accounts.reactivate}
						</TextAction>
					</div>
				)}
				{reactivateError && (
					<p role="alert" className="mt-2 text-note text-aka-ink">
						{reactivateError}
					</p>
				)}
			</GlassCard>

			{/*
				La lista unica di Movimenti (30c, D3). Il conto è quello della pagina,
				quindi i segni sono quelli del suo estratto e il sottotitolo non lo
				ripete.
			*/}
			<section aria-labelledby="account-transactions-title" className="mt-8">
				<SectionTitle id="account-transactions-title">{t.transactions.title}</SectionTitle>
				<TransactionList
					transactions={transactions}
					loading={loading && transactions.length === 0}
					failed={loadError === "page"}
					onRetry={() => loadPage(0, false)}
					hasMore={hasMore && loadError !== "page"}
					onLoadMore={loadMore}
					loadingMore={loading && transactions.length > 0}
					loadMoreFailed={loadError === "more"}
					attachmentCounts={attachmentCounts}
					accounts={accounts}
					viewedAccountId={account.id}
					emptyTitle={t.accounts.emptyMovements}
					canAdd={!account.archived}
				/>
			</section>

			{sheetOpen && (
				<AccountSheet
					account={account}
					canArchive={canArchive}
					onClose={() => setSheetOpen(false)}
					// In `/conti`, da 1280, questo è il conto che la pagina apre da sé:
					// archiviato, non lo sarebbe più (#261). Si va al suo indirizzo, e
					// resta a destra con «Riattiva».
					afterArchiveHref={pathname === "/conti" ? `/conti/${account.id}` : undefined}
				/>
			)}
		</>
	);
}
