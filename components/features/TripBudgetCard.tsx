"use client";

import { ExplainLabel, HeroAmount } from "@/components/UI/HeroFigure";
import ProgressBar from "@/components/UI/ProgressBar";
import { GlassCard } from "@/components/UI/Surface";
import Button from "@/components/UI/Button";
import { budgetStatus, budgetTone } from "@/lib/budget";
import { fill, formatDate, formatMoney, plural } from "@/lib/i18n/format";
import { allowance, daysToGo } from "@/lib/plan";
import { currencyHere, lastRate, perDayHere } from "@/lib/trip-here";
import { formatOriginal, formatRate } from "@/lib/trip-money";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { useClientToday } from "./useClientNow";
import { useTodayRate } from "./useTodayRate";

/**
 * La stessa cifra nella valuta del posto dove si è (#374), e il cambio con cui è fatta. Senza un cambio
 * vero si chiede quello di oggi: finché può arrivare la riga tiene il suo posto, e se non arriva non c'è.
 */
function PerDayHere({ trip, left, days, clock }: { trip: Trip; left: number; days: number | null; clock: string }) {
	const { t, locale, currency: home } = useI18n();
	const here = currencyHere(trip, home, clock);
	const last = here === null ? null : lastRate(trip.expenses, here, home, clock.slice(0, 10));
	const todayRate = useTodayRate(here ?? home, home, here !== null && last === null && days !== null, clock);
	const rate = last ?? (todayRate ? { original: 1, amount: todayRate } : null);
	if (here === null || (rate === null && todayRate === null)) return null;

	const words = t.trips.expense;
	return (
		<div aria-hidden={rate === null || undefined} className={`mt-2 flex items-baseline justify-between gap-3 tabular-nums ${rate === null ? "invisible" : ""}`}>
			{/* Sempre su due righe: su una andrebbe a capo solo su certi telefoni, e il vetro crescerebbe all'arrivo. */}
			<span className="text-caption text-muted">
				<span className="block">{rate === null ? here : formatRate(rate.amount, rate.original, here, home, locale)}</span>
				<span className="block">{last === null ? words.likeToday : last.kind === "cambio" ? words.likeExchange : words.likeLast}</span>
			</span>
			<span className="shrink-0 text-section">
				<span className="text-note font-normal text-muted">{t.trips.budget.about}</span>{" "}
				{formatOriginal(rate === null || days === null ? 0 : perDayHere(left, days, rate, here), here, locale)}
			</span>
		</div>
	);
}

/**
 * Il vetro di un viaggio (#312): **quanto posso ancora spendere**, e quanto al giorno. È la
 * domanda che ci si fa davanti a una vetrina; quanto si è speso sta sotto, più piccolo.
 *
 * Senza un budget dice quanto si è speso, e offre di deciderlo. Chiuso, il viaggio non ha più
 * niente da spendere: resta lo speso.
 */
export default function TripBudgetCard({ trip, clock, onSetBudget }: { trip: Trip; clock: string; onSetBudget: () => void }) {
	const { t, locale, currency } = useI18n();
	const today = useClientToday();
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });

	if (trip.budget === null || trip.closed) {
		return (
			<GlassCard aria-label={t.trips.budget.spent}>
				<ExplainLabel label={t.trips.budget.spent} note={t.trips.budget.spentNote} />
				<HeroAmount amount={trip.spent} className="mt-1.5" />
				{trip.budget !== null && <p className="mt-1 text-note text-muted tabular-nums">{fill(t.trips.budget.of, { amount: money(trip.budget) })}</p>}
				{!trip.closed && (
					<Button variant="secondary" size="compact" onClick={onSetBudget} className="mt-4">
						{t.trips.budget.set}
					</Button>
				)}
			</GlassCard>
		);
	}

	const days = daysToGo(trip.start_date, trip.end_date, today);
	const { left, perDay } = allowance(trip.budget, trip.spent, days, currency);
	const label = left < 0 ? t.trips.budget.over : t.trips.budget.left;
	// Il server non sa che giorno è: la riga tiene il suo posto, o il vetro crescerebbe all'arrivo.
	const waiting = today === null && trip.end_date !== null && left > 0;
	const perDayLabel =
		days === null || today === null
			? ""
			: today < trip.start_date
				? plural(t.trips.budget.perDayBefore, days, locale)
				: days === 1
					? t.trips.budget.perDayLast
					: fill(t.trips.budget.perDayUntil, { date: formatDate(trip.end_date ?? "", locale) });

	return (
		<GlassCard aria-label={label}>
			<ExplainLabel label={label} note={t.trips.budget.note} />
			<HeroAmount amount={Math.abs(left)} className="mt-1.5" />
			<ProgressBar value={trip.spent / trip.budget} tone={budgetTone(budgetStatus(trip.spent, trip.budget))} className="mt-4" />
			<div className="mt-2 flex items-baseline justify-between gap-3 text-note text-muted tabular-nums">
				<span>{fill(t.trips.budget.spentAmount, { amount: money(trip.spent) })}</span>
				<span>{fill(t.trips.budget.of, { amount: money(trip.budget) })}</span>
			</div>
			{(perDay !== null || waiting) && (
				<div aria-hidden={waiting || undefined} className={`mt-4 pt-4 shadow-[inset_0_1px_0_var(--line)] ${waiting ? "invisible" : ""}`}>
					<div className="flex items-baseline justify-between gap-3">
						<span className="text-note text-muted">{perDayLabel}</span>
						<span className="shrink-0 text-section tabular-nums">{money(perDay ?? 0)}</span>
					</div>
					{/* La chiave: con l'app rimasta aperta, domani il cambio di oggi si richiede. */}
					<PerDayHere key={today} trip={trip} left={left} days={days} clock={clock} />
				</div>
			)}
		</GlassCard>
	);
}
