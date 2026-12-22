"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { getAccountOptions, setAccountArchived } from "@/app/(main)/conti/actions";
import { activeAccounts } from "@/lib/accounts";
import { formatBalance } from "@/lib/transaction-utils";
import AccountSheet from "./AccountSheet";
import TransactionList from "./TransactionList";
import SectionTitle from "@/components/UI/SectionTitle";
import PageHeader from "@/components/UI/PageHeader";
import TextAction from "@/components/UI/TextAction";
import { GlassCard } from "@/components/UI/Surface";
import { ExplainLabel, HeroAmount } from "@/components/UI/HeroFigure";
import { announce } from "@/components/UI/Announcer";
import { useI18n } from "./I18nProvider";
import { useTransactionPages } from "./useTransactionPages";
import { useViewedAccount } from "./ViewedAccount";
import { useUIStore } from "@/store/useUIStore";
import { forgetDeparture } from "@/components/UI/journey-motion";
import { fill } from "@/lib/i18n/format";
import type { Account, AccountWithBalance } from "@/types";
import { logClientError } from "@/lib/client-errors";

/** Quel poco che serve al nome dei conti nei trasferimenti: vedi `getAccountOptions`. */
type AccountOption = Pick<Account, "id" | "name" | "archived" | "trip_id">;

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
	// L'anteprima della riga toccata è servita allo scheletro: arrivata la pagina, scade (29d).
	useEffect(() => useUIStore.getState().consumeJourneyPreview(account.id), [account.id]);
	// Archiviato, non ha più una riga fra gli attivi: il ritorno non ha dove andare.
	useEffect(() => {
		if (account.archived) forgetDeparture(account.id);
	}, [account.archived, account.id]);
	/** Se i conti sono arrivati: prima non si sa se questo è l'ultimo attivo. */
	const [accountsLoaded, setAccountsLoaded] = useState(false);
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

	const list = useTransactionPages({
		conto: account.id,
		// Le ricevute nella stessa query (#148): vedi `getTransactions`.
		withAttachmentCounts: true,
		logLabel: "[conto] movimenti:",
	});

	// Finché i conti non sono arrivati non si sa: `undefined`, e il pannello
	// offre il comando (il server rifiuta l'ultimo conto con la sua frase).
	const canArchive = accountsLoaded ? activeAccounts(accounts).length > 1 : undefined;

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
				journeyId={account.id}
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
				<HeroAmount amount={account.balance} journeyId={account.id} className="mt-1.5" />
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
					transactions={list.transactions}
					loading={list.loading}
					failed={list.failed}
					onRetry={list.retry}
					hasMore={list.hasMore}
					onLoadMore={list.loadMore}
					loadingMore={list.loadingMore}
					loadMoreFailed={list.loadMoreFailed}
					attachmentCounts={list.attachmentCounts}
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
