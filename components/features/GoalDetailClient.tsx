"use client";

import { useEffect, useRef, useState } from "react";
import GoalSeal from "@/components/UI/GoalSeal";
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
import { advanceSeal, initialSeal } from "@/lib/seal";
import { avanzamentoObiettivo } from "@/lib/totals";
import { DIRECTION_ARROW, amountSign, formatAmount } from "@/lib/transaction-utils";
import { useVisibleRows } from "@/lib/pending-deletion";
import { useUIStore } from "@/store/useUIStore";
import type { Account, GoalWithProgress, Transaction } from "@/types";
import GoalSheet from "./GoalSheet";
import { useI18n } from "./I18nProvider";
import { useOpenMovement } from "./useOpenMovement";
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

	const live = avanzamentoObiettivo(goal);
	// Il blocco del progresso (barra, percentuale, riga, scadenza, sigillo) è quello
	// di prima finché il pannello del movimento o la modifica sono aperti: la
	// risposta dell'action porta già la pagina rivalidata, e il traguardo verrebbe
	// superato DIETRO il foglio. Alla chiusura la barra corre e il sigillo si
	// disegna (29f, #284; scheda del movimento §4.8; movimento.md, regola 15).
	// La cifra grande non si congela qui: lo fa già `useRollingDigits`.
	const covered = useUIStore((s) => s.isTransactionModalOpen) || editing;
	const liveShown = {
		hasTarget: live !== null,
		ratio: live?.ratio ?? 0,
		percent: live?.percent ?? 0,
		raggiunto: live?.raggiunto ?? false,
		manca: live?.manca ?? 0,
		target: goal.target_amount ?? 0,
		reachedAt: goal.reached_at ?? null,
		targetDate: goal.target_date ?? null,
	};
	const [seal, setSeal] = useState(() => initialSeal(goal.id, liveShown.raggiunto, liveShown));
	// «Adjusting state when a prop changes»: si decide durante il render (`advanceSeal`
	// restituisce lo stesso oggetto se niente cambia, e il render non cicla).
	const nextSeal = advanceSeal(seal, { goalId: goal.id, reached: liveShown.raggiunto, covered, shown: liveShown });
	if (nextSeal !== seal) setSeal(nextSeal);
	const shown = nextSeal.shown;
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
				{/* Il sigillo sta a destra della cifra: la colonna di sinistra resta dov'era (il viaggio 29d e lo scheletro contano su di lei). */}
				<div className="flex items-start gap-3">
					<div className="flex-1 min-w-0">
						<ExplainLabel label={t.goals.saved} note={t.goals.savedNote} />
						<HeroAmount amount={goal.saved_amount} journeyId={goal.id} className="mt-1.5" />
					</div>
					{/* Il posto del sigillo c'è sempre, se c'è un traguardo: comparendo, il
					    sigillo non toglie spazio alla cifra, che andrebbe a capo proprio
					    mentre si disegna (trovato dal revisore, 29f). */}
					{shown.hasTarget && (
						<div className="w-14 h-14 shrink-0">
							{shown.raggiunto && (
								<GoalSeal key={goal.id} drawToken={nextSeal.drawToken} settledToken={nextSeal.settledToken} />
							)}
						</div>
					)}
				</div>
				{shown.hasTarget && (
					<>
						<ProgressBar value={shown.ratio} tone="kin" className="mt-4" />
						<p className="mt-2 flex flex-wrap justify-between gap-x-3 text-note text-muted tabular-nums">
							<span>{fill(t.goals.ofTarget, { pct: shown.percent, target: money(shown.target) })}</span>
							<span>
								{shown.raggiunto
									? typeof shown.reachedAt === "string" && reachedOnLabel(shown.reachedAt, t, locale)
									: fill(plural(t.goals.remaining, shown.manca, locale), { amount: money(shown.manca) })}
							</span>
						</p>
					</>
				)}
				{/* Di un obiettivo raggiunto la scadenza non dice più niente. */}
				{typeof shown.targetDate === "string" && !shown.raggiunto && (
					<p className="mt-4 pt-3 shadow-[inset_0_1px_0_var(--line)] text-note text-muted">
						{fill(t.goals.deadline, { date: deadlineMonth(shown.targetDate, locale) })}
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
	const { openTransactionModal } = useUIStore();
	const openMovement = useOpenMovement();
	const today = useClientToday();
	// Il tipo, oltre alla categoria: «Risparmiato» somma solo i `risparmio`, e una
	// categoria che ha cambiato tipo porta con sé anche altri movimenti.
	const list = useTransactionPages({ categoria: goalId, tipo: "risparmio", logLabel: "[obiettivo] versamenti:" });
	const deposits = useVisibleRows(list.transactions);
	const accountName = new Map(accounts.map((a) => [a.id, a.name]));
	// Il versamento appena salvato si posa con la goccia, e la lista fa posto (29c,
	// #281). Prima dei `return`: un gancio non salta un render.
	const sheetRef = useRef<HTMLDivElement>(null);
	useInkDrop(deposits, sheetRef);

	if (list.failed) return <LoadError variant="group" message={t.goals.depositsLoadError} onRetry={list.retry} />;
	if (list.loading) return <GoalDepositsSkeleton label={t.common.loading} />;
	if (deposits.length === 0) {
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
					{deposits.map((tx) => (
						<ListRow
							key={tx.id}
							rowKey={tx.id}
							onClick={() => openMovement(tx)}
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
