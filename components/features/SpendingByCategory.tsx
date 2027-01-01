"use client";

import { useState } from "react";
import CategoryIcon from "@/components/UI/CategoryIcon";
import SectionTitle from "@/components/UI/SectionTitle";
import ShareRow from "@/components/UI/ShareRow";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import type { AnalyticsPeriod, CategorySpending } from "@/lib/analytics";
import { fill, formatMoney, formatNumber } from "@/lib/i18n/format";
import { formatAmount, signOf } from "@/lib/transaction-utils";
import { useI18n } from "./I18nProvider";

/** Quante categorie si vedono prima di «Mostra tutte le categorie» (scheda §2). */
const VISIBLE = 5;

/**
 * Dove sono andate le spese (30j): una riga per categoria con l'importo e la
 * sua parte (D23), la stessa riga di Obiettivi e Investimenti.
 *
 * Fino alla 30j era una ciambella con sei sfumature, che dalla settima categoria
 * si ripetevano, e quanto si era speso in ognuna non era scritto da nessuna
 * parte.
 *
 * ⚠️ Solo le SPESE: la loro somma è la parte «Spese» del vetro accanto. Gli
 * abbonamenti sono uscite, non spese variabili, e hanno la loro riga sotto.
 *
 * A destra, sulla linea della percentuale, quanto in più o in meno di prima
 * (#168): in denaro e neutro come il confronto del flusso (D25), e sullo stesso
 * tratto. Che cos'è quella cifra lo dice la riga sotto il titolo, una volta sola;
 * dove un prima non c'è («Tutto», il primo periodo) non c'è né l'una né l'altra.
 *
 * Le righe non si toccano.
 */
export default function SpendingByCategory({
	categories,
	period,
}: {
	categories: CategorySpending[];
	period: AnalyticsPeriod;
}) {
	const { t, locale, currency } = useI18n();
	const [expanded, setExpanded] = useState(false);
	const shown = expanded ? categories : categories.slice(0, VISIBLE);
	// O tutte o nessuna: il confronto è del periodo, non di una categoria.
	const compared = period !== "tutto" && categories.some((c) => c.difference !== null);
	const change = (difference: number) =>
		difference === 0 ? t.analytics.categorySame : formatAmount(difference, signOf(difference), locale, currency);

	return (
		<section aria-labelledby="analytics-spending-title">
			<SectionTitle
				id="analytics-spending-title"
				note={compared ? fill(t.analytics.categoryCompare, { compare: t.analytics.compareTo[period] }) : undefined}
			>
				{t.analytics.spendingByCategory}
			</SectionTitle>
			{categories.length === 0 ? (
				<p className="surface-stone rounded-card px-6 py-7 text-center text-note text-muted">
					{fill(t.analytics.noSpending, { window: t.analytics.windows[period] })}
				</p>
			) : (
				<StoneGroup>
					{shown.map((c) => (
						<ShareRow
							key={c.category_id ?? "uncategorized"}
							tone="aka"
							icon={<CategoryIcon name={c.icon} />}
							title={c.name ?? t.common.uncategorized}
							amount={formatMoney(c.total, { locale, currency, decimals: 2 })}
							// Con una categoria sola la parte non c'è: niente barra né percentuale.
							share={c.share?.ratio ?? null}
							caption={c.share ? formatNumber(c.share.percent / 100, locale, { style: "percent" }) : undefined}
							captionEnd={c.difference === null ? undefined : change(c.difference)}
						/>
					))}
				</StoneGroup>
			)}
			{!expanded && categories.length > VISIBLE && (
				<TextAction size="body" onClick={() => setExpanded(true)} className="mt-1">
					{t.analytics.showAllCategories}
				</TextAction>
			)}
		</section>
	);
}
