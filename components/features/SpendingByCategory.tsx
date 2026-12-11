"use client";

import { useState } from "react";
import CategoryIcon from "@/components/UI/CategoryIcon";
import SectionTitle from "@/components/UI/SectionTitle";
import ShareRow from "@/components/UI/ShareRow";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import type { AnalyticsPeriod, CategorySpending } from "@/lib/analytics";
import { fill, formatMoney, formatNumber } from "@/lib/i18n/format";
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
 * Le righe non si toccano: aprire i movimenti di una categoria arriva con la
 * #168.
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

	return (
		<section aria-labelledby="analytics-spending-title">
			<SectionTitle id="analytics-spending-title">{t.analytics.spendingByCategory}</SectionTitle>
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
