"use client";

import { useEffect, useRef, useState } from "react";
import Button from "@/components/UI/Button";
import EmptyGroup from "@/components/UI/EmptyGroup";
import { ExplainLabel, HeroAmount } from "@/components/UI/HeroFigure";
import { ListRow, ListRows, ListSheet } from "@/components/UI/List";
import LoadError from "@/components/UI/LoadError";
import PageHeader from "@/components/UI/PageHeader";
import ProgressBar from "@/components/UI/ProgressBar";
import SectionTitle from "@/components/UI/SectionTitle";
import { GlassCard } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { useInkDrop } from "@/components/UI/useInkDrop";
import { deadlineMonth, goalMoney, reachedOnLabel } from "@/lib/goals";
import { fill, formatDate, plural } from "@/lib/i18n/format";
import { avanzamentoObiettivo } from "@/lib/totals";
import { DIRECTION_ARROW, amountSign, formatAmount } from "@/lib/transaction-utils";
import { useUIStore } from "@/store/useUIStore";
import type { Account, GoalWithProgress, Transaction } from "@/types";
import GoalSheet from "./GoalSheet";
import { useI18n } from "./I18nProvider";
import { useClientToday } from "./useClientNow";
import { useTransactionPages } from "./useTransactionPages";

interface GoalDetailClientProps {
	goal: GoalWithProgress;
	/** Per nominare la strada del denaro: «Conto corrente → Conto risparmio». */
	accounts: Pick<Account, "id" | "name">[];
}

/**
 * L'interno di `/risparmi/[id]` (30h): l'intestazione con «Modifica», il vetro
 * con quanto è stato messo via e i versamenti.
 *
 * Fino alla 30h toccare un obiettivo apriva la modifica, e i suoi versamenti
 * non si vedevano da nessuna parte della pagina (D24).
 */
export default function GoalDetailClient({ goal, accounts }: GoalDetailClientProps) {
	const { locale, t, currency } = useI18n();
	const [editing, setEditing] = useState(false);
	// L'anteprima della riga toccata è servita allo scheletro: arrivata la pagina, scade (29d).
	useEffect(() => useUIStore.getState().consumeJourneyPreview(goal.id), [goal.id]);

	const progress = avanzamentoObiettivo(goal);
	const money = (amount: number) => goalMoney(amount, locale, currency);

	return (
		<>
			<PageHeader
				title={goal.name}
				journeyId={goal.id}
				wrap
				backHref="/risparmi"
				// Da 1280 l'obiettivo sta accanto alla lista: la freccia non serve.
				backHiddenOnSplit
				action={
					<TextAction size="body" onClick={() => setEditing(true)} className="ml-2 -mr-1 px-1">
						{t.common.edit}
					</TextAction>
				}
			/>

			{/* Il vetro della pagina (D12). La cifra è neutra: dice quanto, non di che tipo. */}
			<GlassCard aria-label={t.goals.saved} className="mt-6">
				<ExplainLabel label={t.goals.saved} note={t.goals.savedNote} />
				<HeroAmount amount={goal.saved_amount} journeyId={goal.id} className="mt-1.5" />
				{progress && (
					<>
						<ProgressBar value={progress.ratio} tone="kin" className="mt-4" />
						<p className="mt-2 flex flex-wrap justify-between gap-x-3 text-note text-muted tabular-nums">
							<span>{fill(t.goals.ofTarget, { pct: progress.percent, target: money(goal.target_amount ?? 0) })}</span>
							<span>
								{progress.raggiunto
									? goal.reached_at && reachedOnLabel(goal.reached_at, t, locale)
									: fill(plural(t.goals.remaining, progress.manca, locale), { amount: money(progress.manca) })}
							</span>
						</p>
					</>
				)}
				{/* Di un obiettivo raggiunto la scadenza non dice più niente. */}
				{goal.target_date && !progress?.raggiunto && (
					<p className="mt-4 pt-3 shadow-[inset_0_1px_0_var(--line)] text-note text-muted">
						{fill(t.goals.deadline, { date: deadlineMonth(goal.target_date, locale) })}
					</p>
				)}
			</GlassCard>

			<section aria-labelledby="goal-deposits-title" className="mt-8">
				<SectionTitle id="goal-deposits-title">{t.goals.deposits}</SectionTitle>
				<GoalDeposits goalId={goal.id} accounts={accounts} />
			</section>

			{editing && <GoalSheet key={goal.id} goal={goal} onClose={() => setEditing(false)} />}
		</>
	);
}

/**
 * I versamenti di un obiettivo, i più recenti in cima. La riga è quella di
 * Movimenti con una differenza: lì il titolo è la categoria, che qui sarebbe lo
 * stesso nome ripetuto a ogni riga, quindi il titolo è il giorno e l'icona non
 * c'è. Il segno e il colore restano quelli di Movimenti: il tocco apre lo
 * stesso movimento, e due segni per la stessa riga si contraddirebbero.
 */
function GoalDeposits({ goalId, accounts }: { goalId: string } & Pick<GoalDetailClientProps, "accounts">) {
	const { locale, t, currency } = useI18n();
	const { openEditModal, openTransactionModal } = useUIStore();
	const today = useClientToday();
	// Il tipo, oltre alla categoria: «Risparmiato» somma solo i `risparmio`, e una
	// categoria che ha cambiato tipo porta con sé anche altri movimenti.
	const list = useTransactionPages({ categoria: goalId, tipo: "risparmio", logLabel: "[obiettivo] versamenti:" });
	const accountName = new Map(accounts.map((a) => [a.id, a.name]));
	// Il versamento appena salvato si posa con la goccia, e la lista fa posto (29c,
	// #281). Prima dei `return`: un gancio non salta un render.
	const sheetRef = useRef<HTMLDivElement>(null);
	useInkDrop(list.transactions, sheetRef);

	if (list.failed) return <LoadError variant="group" message={t.goals.depositsLoadError} onRetry={list.retry} />;
	if (list.loading) return <GoalDepositsSkeleton label={t.common.loading} />;
	if (list.transactions.length === 0) {
		return (
			<EmptyGroup
				title={t.goals.emptyDeposits}
				actionLabel={t.nav.addTransaction}
				onAction={() => openTransactionModal()}
			/>
		);
	}

	/** «20 novembre», con l'anno se non è quello in corso. */
	const dayTitle = (tx: Transaction) => {
		const sameYear = today !== null && tx.date.slice(0, 4) === today.slice(0, 4);
		return formatDate(
			tx.date.slice(0, 10),
			locale,
			sameYear ? { day: "numeric", month: "long" } : { day: "numeric", month: "long", year: "numeric" },
		);
	};
	/** La nota, o la strada del denaro: «Conto corrente → Conto risparmio», o il solo conto di partenza. */
	const path = (tx: Transaction) => {
		if (tx.notes) return tx.notes;
		const from = accountName.get(tx.account_id);
		const to = tx.to_account_id ? accountName.get(tx.to_account_id) : undefined;
		return to ? `${from ? `${from} ` : ""}${DIRECTION_ARROW} ${to}` : from;
	};

	return (
		<div className="flex flex-col gap-4">
			<ListSheet containerRef={sheetRef}>
				<ListRows inset="text">
					{list.transactions.map((tx) => (
						<ListRow
							key={tx.id}
							rowKey={tx.id}
							onClick={() => openEditModal(tx)}
							tone="kin"
							title={dayTitle(tx)}
							subtitle={path(tx)}
							amount={formatAmount(tx.amount, amountSign(tx, null), locale, currency)}
						/>
					))}
				</ListRows>
			</ListSheet>

			{list.loadMoreFailed && (
				<p role="alert" className="text-note text-aka-ink">
					{t.goals.depositsLoadError}
				</p>
			)}
			{list.hasMore && (
				<Button variant="secondary" onClick={list.loadMore} disabled={list.loadingMore} className="w-full">
					{list.loadingMore ? t.common.loading : t.transactions.loadMore}
				</Button>
			)}
		</div>
	);
}

/** Tre righe alle misure di `ListRow` senza icona; respira come la lista di Movimenti (#153). */
function GoalDepositsSkeleton({ label }: { label: string }) {
	return (
		<div className="surface-stone rounded-card overflow-hidden pb-1 zg-pulse">
			<p role="status" className="sr-only">
				{label}
			</p>
			{[0, 1, 2].map((i) => (
				<div key={i} aria-hidden>
					{i > 0 && <div className="h-px ml-5 bg-line" />}
					<div className="flex items-center gap-3.5 px-5 py-3">
						<div className="flex-1 flex flex-col gap-2 py-0.5">
							<div className="h-3.5 w-28 rounded-full bg-track" />
							<div className="h-3 w-44 rounded-full bg-track" />
						</div>
						<div className="h-3.5 w-16 rounded-full bg-track" />
					</div>
				</div>
			))}
		</div>
	);
}
