"use client";

import { useId, useState } from "react";
import ProgressBar from "@/components/UI/ProgressBar";
import SectionTitle from "@/components/UI/SectionTitle";
import TextAction from "@/components/UI/TextAction";
import { budgetTone } from "@/lib/budget";
import { fill, formatMoney, lookup } from "@/lib/i18n/format";
import type { BudgetOverview, BudgetPeriod, BudgetWithSpending } from "@/types";
import { useI18n } from "./I18nProvider";

/** Quanti budget si vedono prima di «Mostra tutti i budget» (scheda §2). */
const VISIBLE = 3;

/*
 * La cifra spesa nell'inchiostro del suo stato; a riposo l'inchiostro
 * principale, come nel canvas: in kiri si confonderebbe con la coda neutra
 * che le sta accanto. Classi scritte per intero (`stili.md`).
 */
const SPENT_INK = { kiri: "text-foreground", kin: "text-kin-ink", aka: "text-aka-ink" } as const;

/**
 * Il budget di Movimenti in una forma sola, a ogni larghezza (Fase 30c, v2
 * §2): un gruppo di pietra piatta con una riga per budget, il nome, «€ 265,40
 * di € 300» e la barra della v2 (D10). Fino alla 30c erano tessere in un
 * nastro sul telefono e righe in una card sul computer (`BudgetCards`).
 *
 * Compare solo se esiste almeno un budget: uno stato vuoto qui sarebbe un
 * invito a configurare qualcosa in una pagina che serve a leggere i movimenti.
 */
export default function BudgetGroup({
	overview,
	accountFiltered = false,
	className = "",
}: {
	overview: BudgetOverview;
	/**
	 * Se la lista accanto è filtrata per conto. ⚠️ I budget NON lo sono: sono
	 * limiti su una categoria, e filtrarli inventerebbe budget per conto che
	 * nessuno ha impostato; nasconderli li toglierebbe a chi guarda le sue
	 * uscite. Restano, e la pagina lo dice (CLAUDE.md, «un numero mostrato in
	 * due posti»).
	 */
	accountFiltered?: boolean;
	className?: string;
}) {
	const { locale, t, currency } = useI18n();
	const [expanded, setExpanded] = useState(false);
	// La pagina lo monta due volte, una per larghezza: l'id del titolo non si ripete.
	const titleId = useId();
	const { global, perCategory, fixedOutflowsThisMonth } = overview;
	// Il globale sempre per primo, poi le categorie.
	const budgets = [...(global ? [global] : []), ...perCategory];
	if (budgets.length === 0) return null;

	/*
	 * Il tempo del titolo è quello del primo budget, il globale se c'è; una
	 * riga di periodo diverso («questa settimana») lo scrive su di sé. Con
	 * periodi misti, un «questo mese» solo nel titolo sarebbe una dichiarazione
	 * falsa sulle righe accanto (17a).
	 */
	const titlePeriod = budgets[0].period;
	const shown = expanded ? budgets : budgets.slice(0, VISIBLE);

	return (
		<section aria-labelledby={titleId} className={className}>
			<SectionTitle id={titleId}>
				{/* Lo spazio è vero e non solo un margine, o uno screen reader lega le due parole. */}
				{t.budget.sectionTitle}{" "}
				<span className="ms-1 text-note font-normal text-muted">{windowOf(titlePeriod)}</span>
			</SectionTitle>
			{accountFiltered && <p className="-mt-1 mb-3 text-note text-muted">{t.budget.acrossAllAccounts}</p>}

			<div className="surface-stone rounded-card px-5 py-1">
				{shown.map((b, i) => (
					<BudgetRow
						key={b.budgetId}
						budget={b}
						first={i === 0}
						window={b.period === titlePeriod ? null : windowOf(b.period)}
						/*
							⚠️ Le uscite fisse del mese accanto al globale: affitto e utenze
							sono abbonamenti e il limite delle spese variabili non li vede.
							Un limite che li ignora in silenzio è un numero sbagliato che
							sembra giusto (`BudgetOverview`). Non è nella scheda della 30c,
							che descriveva la pagina e l'ha persa: resta, sotto la barra.
						*/
						note={
							b === global && fixedOutflowsThisMonth > 0
								? fill(t.budget.fixedThisMonth, {
										amount: formatMoney(fixedOutflowsThisMonth, { locale, currency, decimals: 2 }),
									})
								: null
						}
					/>
				))}
			</div>

			{!expanded && budgets.length > VISIBLE && (
				<TextAction onClick={() => setExpanded(true)} className="mt-1">
					{t.budget.showAll}
				</TextAction>
			)}
		</section>
	);

	function windowOf(period: BudgetPeriod) {
		return lookup(t.budgetPeriods, period, (p) => p.window, "");
	}
}

function BudgetRow({
	budget,
	first,
	window,
	note,
}: {
	budget: BudgetWithSpending;
	first: boolean;
	/** Il tempo del budget, solo se diverso da quello del titolo. */
	window: string | null;
	note: string | null;
}) {
	const { locale, t, currency } = useI18n();
	const tone = budgetTone(budget.status);
	/*
	 * ⚠️ «Oltre» e non «sforato»: lo stato è sforato già AL limite (dal 100%,
	 * `budgetStatus`), e lì la coda direbbe «sforato di € 0». Al limite la barra
	 * è piena e rossa, e la coda resta «di € 300».
	 */
	const over = budget.remaining < 0;
	/*
	 * I centesimi dove ci sono: lo speso li ha quasi sempre, un limite di
	 * solito è tondo («€ 300», non «€ 300,00»).
	 */
	const money = (v: number) =>
		formatMoney(v, { locale, currency, decimals: Number.isInteger(v) ? 0 : 2 });
	const name = budget.categoryId === null ? t.budget.variableExpenses : (budget.category?.name ?? "—");

	return (
		<div className={`flex flex-col gap-2 py-4 ${first ? "" : "shadow-[inset_0_1px_0_var(--line)]"}`}>
			<div className="flex items-baseline justify-between gap-3">
				<span className="min-w-0 truncate text-body font-medium">
					{name}{" "}
					{window && <span className="ms-1 text-note font-normal text-muted">{window}</span>}
				</span>
				<span className="shrink-0 text-note tabular-nums whitespace-nowrap">
					<span className={`font-semibold ${SPENT_INK[tone]}`}>{money(budget.spent)}</span>
					<span className="text-muted">
						{/* Oltre il limite, di quanto: il limite si legge già nella barra piena. */}
						{over
							? fill(t.budget.overBy, { amount: money(-budget.remaining) })
							: fill(t.budget.ofLimit, { amount: money(budget.amount) })}
					</span>
				</span>
			</div>
			{/* Il numero è scritto sopra: la barra è un disegno (`ProgressBar`). */}
			<ProgressBar value={budget.amount > 0 ? budget.spent / budget.amount : 0} tone={tone} />
			{note && <p className="text-caption font-normal text-muted">{note}</p>}
		</div>
	);
}
