"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Pencil } from "lucide-react";
import { getTransactions } from "@/app/(main)/action";
import { getAccountOptions } from "@/app/(main)/conti/actions";
import { TRANSACTIONS_PAGE_SIZE } from "@/lib/transaction-utils";
import AccountSheet from "./AccountSheet";
import TransactionList from "./TransactionList";
import SectionTitle from "@/components/UI/SectionTitle";
import { useI18n } from "./I18nProvider";
import { useViewedAccount } from "./ViewedAccount";
import { useUIStore } from "@/store/useUIStore";
import {
	currencySymbol,
	formatMoney,
	splitAmount,
} from "@/lib/i18n/format";
import {
	ACCOUNT_ICON_FALLBACK,
	ACCOUNT_TYPE_ICON,
	accountColor,
	accountTypeLabel,
} from "@/lib/accounts";
import type { Account, AccountWithBalance, Transaction } from "@/types";
import { logClientError } from "@/lib/client-errors";

/** Quel poco che serve al nome dei conti nei trasferimenti: vedi `getAccountOptions`. */
type AccountOption = Pick<Account, "id" | "name" | "archived">;

interface AccountDetailClientProps {
	account: AccountWithBalance;
}

/**
 * L'interno della pagina `/conti/[id]`: il saldo, i fatti del conto, e il suo
 * estratto movimenti.
 *
 * ⚠️ Client, come `AccountsPageClient`: il comando "Modifica" apre lo stesso
 * `AccountSheet` (interattivo), e la lista movimenti si pagina — nessuna
 * delle due cose è esprimibile in un server component.
 */
export default function AccountDetailClient({ account }: AccountDetailClientProps) {
	const { locale, t, currency } = useI18n();
	const [sheetOpen, setSheetOpen] = useState(false);
	const [accounts, setAccounts] = useState<AccountOption[]>([]);
	const [transactions, setTransactions] = useState<Transaction[]>([]);
	const [attachmentCounts, setAttachmentCounts] = useState<Record<string, number>>({});
	const [hasMore, setHasMore] = useState(false);
	const [loading, setLoading] = useState(true);
	/** Come in `/transazioni` (#124): una lettura fallita non è un estratto vuoto. */
	const [loadError, setLoadError] = useState<"page" | "more" | null>(null);
	const transactionSavedAt = useUIStore((s) => s.transactionSavedAt);
	// #112 — un movimento nuovo aperto da qui parte da questo conto (se attivo).
	useViewedAccount(account.id);

	const Icon = (account.type && ACCOUNT_TYPE_ICON[account.type]) || ACCOUNT_ICON_FALLBACK;
	const color = accountColor(account.type, account.color);
	const { sign, integer, decimal } = splitAmount(account.balance, { locale, currency });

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

	const canArchive = accounts.filter((a) => !a.archived).length > 1;

	return (
		<>
			{/*
				⚠️ TRE livelli — issue #81. `overflow-hidden` da solo non basta
				(verificato da Firefox). Guscio → vetro → contenuto.
			*/}
			<div className="relative rounded-3xl card-shadow-ring overflow-hidden">
				<div className="absolute inset-0 bg-surface backdrop-blur-md" />
				<div className="relative p-5">
				<div className="flex items-center gap-3 mb-4">
					<span
						className="w-11 h-11 rounded-2xl flex items-center justify-center shrink-0"
						style={{ background: `color-mix(in srgb, ${color} 16%, transparent)` }}
					>
						<Icon size={19} style={{ color }} />
					</span>
					<div className="min-w-0">
						<p className="text-sm font-medium truncate">{account.name}</p>
						<p className="text-[11.5px] text-muted">
							{account.archived ? t.accounts.archivedNote : accountTypeLabel(account.type, t)}
						</p>
					</div>
				</div>

				<p className="font-semibold tracking-tight flex items-baseline gap-0.5">
					<span className="text-xl font-semibold mr-1">
						{currencySymbol(currency, locale)}
					</span>
					<span className="text-3xl">{sign}{integer}</span>
					<span className="text-xl font-medium text-muted">{decimal}</span>
				</p>
				{/* Stesso testo della card saldo in home: è lo STESSO numero, dalla
				    stessa vista `account_balances` — vedi `HomeHero`. */}
				<p className="text-xs text-muted mt-1">{t.accounts.balanceExplainOne}</p>

				<div className="flex items-center justify-between mt-4 pt-4 border-t border-subtle">
					<div>
						<p className="text-[11px] text-muted">{t.accounts.initialBalance}</p>
						<p className="text-[13px] font-medium mt-0.5">
							{formatMoney(account.initial_balance, {
								locale,
								currency,
								decimals: 2,
							})}
						</p>
					</div>
					<button
						onClick={() => setSheetOpen(true)}
						// issue #69 — py-3.5 invece di py-2.5: ~44px, isolato a fine header.
						className="flex items-center gap-1.5 px-4 py-3.5 rounded-full text-[12.5px] font-semibold card-shadow-ring shrink-0"
						style={{ background: "var(--surface-elevated)" }}
					>
						<Pencil size={13} strokeWidth={2.2} />
						{t.common.edit}
					</button>
				</div>
				</div>
			</div>

			{/*
				⚠️ "Modifica" è QUI, in chiaro — issue #62, punto 3. Da quando il tap
				sulla riga della lista apre questa pagina invece del foglio, lo
				swipe è l'UNICA altra porta: senza questo bottone, chi non conosce
				il gesto non avrebbe più modo di rinominare un conto. È lo stesso
				precedente della Fase 21 sull'annullamento import: progettare la
				reversibilità senza darle una casa stabile è metà del lavoro.
			*/}

			{/*
				La lista unica di Movimenti (30c, D3), col titolo di sezione della v2
				al posto dell'etichetta (#170). Il conto è quello della pagina, quindi
				i segni sono quelli del suo estratto e il sottotitolo non lo ripete.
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
				/>
			</section>

			{sheetOpen && (
				<AccountSheet
					account={account}
					canArchive={canArchive}
					onClose={() => setSheetOpen(false)}
				/>
			)}
		</>
	);
}
