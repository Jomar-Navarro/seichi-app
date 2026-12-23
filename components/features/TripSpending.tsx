"use client";

import CategoryIcon from "@/components/UI/CategoryIcon";
import { ListRows } from "@/components/UI/List";
import SectionTitle from "@/components/UI/SectionTitle";
import ShareRow from "@/components/UI/ShareRow";
import TextAction from "@/components/UI/TextAction";
import { budgetStatus, budgetTone } from "@/lib/budget";
import { fill, formatMoney } from "@/lib/i18n/format";
import { allowance, daysToGo, hasComparison, limitTotal, spendingByCategory, spendingScale, spendingByDay, tripLength, type CategorySpending } from "@/lib/plan";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TripDaysChart from "./TripDaysChart";
import { useClientToday } from "./useClientNow";

/**
 * «Le tue spese» (#312): un gruppo solo, con il grafico per giorno e sotto le categorie.
 * Sempre la mia parte, quindi le righe sommano a «Spesi» del vetro.
 *
 * Prima di partire non c'è niente da disegnare, ma i limiti si mettono allora: la sezione resta.
 *
 * Una riga toccata apre il suo limite. Le barre stanno tutte sulla stessa scala in euro, e il
 * limite è una tacca; vicino al limite la barra prende l'ambra o il rosso di ogni budget.
 */
export default function TripSpending({ trip, onLimit }: { trip: Trip; onLimit: (categoryId: string | null) => void }) {
	const { t, locale, currency } = useI18n();
	const today = useClientToday();
	const me = trip.people.find((p) => p.is_me)?.person_id ?? "";
	const rows = spendingByCategory(trip.expenses, me, trip.limits);

	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });
	const days = trip.closed ? null : daysToGo(trip.start_date, trip.end_date, today);
	const length = tripLength(trip.start_date, trip.end_date);
	const category = new Map<string | null, { name: string; icon: string | null } | null>(trip.expenses.map((e) => [e.category_id, e.categories]));
	for (const l of trip.limits) category.set(l.category_id, l.categories);

	// Il giorno lo sa solo il browser: fino ad allora il grafico tiene il suo posto vuoto. Un viaggio
	// chiuso senza ritorno finisce con l'ultima spesa, o crescerebbe di una colonna al giorno.
	const timeline = spendingByDay(trip.expenses, me, trip.start_date, trip.end_date, trip.closed ? trip.start_date : (today ?? trip.start_date));
	const charted = timeline.columns.length > 1 && timeline.columns.some((c) => c.spent > 0);
	const daily = timeline.columns.every((c) => c.from === c.to);
	const line = trip.budget !== null && daily && days !== null ? allowance(trip.budget, trip.spent, days, currency).perDay : null;
	const outside = [
		{ label: t.trips.spending.before, amount: timeline.before },
		{ label: t.trips.spending.after, amount: timeline.after },
	].filter((o) => o.amount > 0);
	const scale = spendingScale(rows, length);

	function describe({ spent, limit }: CategorySpending) {
		const share = scale > 0 ? spent / scale : 0;
		// Senza un tetto suo, la barra dice qualcosa solo accanto a un'altra.
		const compared = hasComparison(rows, length) ? share : null;
		if (!limit) return { share: compared, tone: "kiri" as const };
		const total = limitTotal(limit, length);
		if (total === null) return { share: compared, tone: "kiri" as const, caption: fill(t.trips.limit.each, { amount: money(limit.amount) }) };
		const { left, perDay } = allowance(total, spent, days, currency);
		return {
			share,
			mark: total / scale,
			tone: budgetTone(budgetStatus(spent, total)),
			caption:
				left < 0
					? fill(t.trips.limit.over, { total: money(total), amount: money(-left) })
					: left === 0
						? fill(t.trips.limit.reached, { total: money(total) })
						: fill(t.trips.limit.left, { left: money(left), total: money(total) }),
			captionEnd: limit.per_day && perDay !== null ? fill(t.trips.limit.each, { amount: money(perDay) }) : undefined,
		};
	}

	return (
		<section aria-labelledby="trip-spending-title">
			<SectionTitle
				id="trip-spending-title"
				action={
					!trip.closed && (
						<TextAction onClick={() => onLimit(null)} className="-my-3">
							{t.trips.limit.command}
						</TextAction>
					)
				}
			>
				{t.trips.spending.title}
			</SectionTitle>
			{rows.length === 0 && (
				<p className="surface-stone rounded-card px-6 py-8 text-center text-body text-muted">{t.trips.noExpenses}</p>
			)}
			<div className={`surface-stone rounded-card overflow-hidden ${rows.length === 0 ? "hidden" : ""}`}>
				{(charted || outside.length > 0) && (
					<div className="p-5 pb-4 flex flex-col gap-3 shadow-[inset_0_-1px_0_var(--line)]">
						{charted &&
							(today === null ? (
								<div className="h-45 lg:h-53" />
							) : (
								<TripDaysChart columns={timeline.columns} limit={line} today={today} />
							))}
						{outside.map((o) => (
							<p key={o.label} className="flex items-baseline justify-between gap-3 text-note text-muted">
								{o.label}
								<span className="font-medium text-foreground tabular-nums">{money(o.amount)}</span>
							</p>
						))}
					</div>
				)}
				<ListRows>
					{rows.map((row) => {
						const id = row.categoryId;
						return (
							<ShareRow
								key={id ?? "none"}
								icon={<CategoryIcon name={category.get(id)?.icon} />}
								title={category.get(id)?.name ?? t.common.uncategorized}
								amount={money(row.spent)}
								onClick={trip.closed || id === null ? undefined : () => onLimit(id)}
								{...describe(row)}
							/>
						);
					})}
				</ListRows>
			</div>
		</section>
	);
}
