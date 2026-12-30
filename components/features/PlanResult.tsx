"use client";

import { useI18n } from "./I18nProvider";
import Button from "@/components/UI/Button";
import { HeroAmount } from "@/components/UI/HeroFigure";
import ProgressBar, { type ProgressTone } from "@/components/UI/ProgressBar";
import { GlassCard } from "@/components/UI/Surface";
import { fill, formatMoney, formatNumber } from "@/lib/i18n/format";
import type { PlanItemType, PlanSummary } from "@/lib/plan";

export const PLAN_TONE: Record<PlanItemType | "entrata", ProgressTone> = {
	entrata: "midori",
	spesa: "aka",
	abbonamento: "murasaki",
	risparmio: "kin",
	investimento: "ao",
};

interface PlanResultProps {
	summary: PlanSummary;
	month: string;
	/** Quanto è rimasto davvero, a mese finito: sotto zero se le entrate non sono bastate. */
	kept: number | null;
	onUseAsBudget?: () => void;
}

/** La card del risultato: quanto resta e in che parti si divide. L'unico vetro della pagina. */
export default function PlanResult({ summary, month, kept, onUseAsBudget }: PlanResultProps) {
	const { t, locale, currency } = useI18n();
	const percent = (value: number) => formatNumber(value / 100, locale, { style: "percent" });

	return (
		// Il contenitore è la pagina, non l'interno della card: da 560 cambiano insieme.
		<div className="@container">
			<GlassCard aria-label={!summary.hasIncome ? t.plan.title : summary.over ? t.plan.over : t.plan.left}>
				{/* Una griglia: il bottone è uno solo, sotto le parti in stretto e sotto la cifra da 560. */}
				<div
					className={`grid gap-5 @min-[560px]:grid-cols-[12.5rem_minmax(0,1fr)] @min-[560px]:gap-x-8 ${onUseAsBudget ? "@min-[560px]:grid-rows-[auto_1fr]" : ""}`}
				>
					<div className="min-w-0 @min-[560px]:col-start-1 @min-[560px]:row-start-1">
						{!summary.hasIncome ? (
							<p className="text-body text-foreground">{t.plan.noIncome}</p>
						) : (
							<>
								<p className="text-note font-medium text-muted">{summary.over ? t.plan.over : t.plan.left}</p>
								<HeroAmount amount={summary.figure} scope={month} className={`mt-1 ${summary.over ? "text-aka-ink!" : ""}`} />
								{summary.figurePercent !== null && (
									<p className="mt-1 text-note text-muted">{fill(t.plan.ofIncome, { pct: percent(summary.figurePercent) })}</p>
								)}
								{summary.over && <p className="mt-1 text-note text-muted">{t.plan.overNote}</p>}
							</>
						)}
						{kept !== null && (
							<p className={`mt-4 text-body font-medium tabular-nums ${kept < 0 ? "text-aka-ink" : "text-foreground"}`}>
								{fill(kept < 0 ? t.plan.exceeded : t.plan.kept, {
									amount: formatMoney(Math.abs(kept), { locale, currency, decimals: 2 }).replace(" ", "\u00a0"),
								})}
							</p>
						)}
					</div>
					{summary.parts.length > 0 && (
						<ul
							className={`grid min-w-0 @min-[560px]:col-start-2 @min-[560px]:row-start-1 @min-[560px]:grid-cols-2 @min-[560px]:gap-x-6 @min-[560px]:content-start ${onUseAsBudget ? "@min-[560px]:row-span-2" : ""}`}
						>
							{summary.parts.map((part) => (
								// In due colonne la prima riga sta all'altezza della cifra, senza linea sopra.
								<li
									key={part.type}
									className="flex flex-col gap-1.5 py-3 border-t border-line @min-[560px]:nth-[-n+2]:border-t-0 @min-[560px]:nth-[-n+2]:pt-0"
								>
									<span className="flex items-baseline justify-between gap-2 text-body font-medium">
										<span className="min-w-0 truncate">{t.plan.groups[part.type]}</span>
										<span className="shrink-0 tabular-nums whitespace-nowrap">{formatMoney(part.amount, { locale, currency, decimals: 2 })}</span>
									</span>
									{part.share !== null && <ProgressBar value={part.share} tone={PLAN_TONE[part.type]} />}
									{part.percent !== null && <span className="text-caption text-muted tabular-nums">{percent(part.percent)}</span>}
								</li>
							))}
						</ul>
					)}
					{onUseAsBudget && (
						<Button variant="secondary" size="compact" onClick={onUseAsBudget} className="@min-[560px]:col-start-1 @min-[560px]:row-start-2 @min-[560px]:self-start">
							{t.plan.useAsBudget}
						</Button>
					)}
				</div>
			</GlassCard>
		</div>
	);
}
