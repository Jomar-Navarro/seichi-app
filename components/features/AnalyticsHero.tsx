import { FlowAmount, FlowParts } from "@/components/features/FlowFigure";
import { GlassCard } from "@/components/UI/Surface";
import { periodLabel, TRANSACTION_PERIOD_OF, type AnalyticsPeriod } from "@/lib/analytics";
import { getI18n } from "@/lib/i18n/server";
import type { FlowTotals } from "@/lib/totals";
import { formatAmount, signOf } from "@/lib/transaction-utils";

/**
 * Il flusso del periodo, l'unico vetro di Analisi (30j, D12): lo stesso numero
 * della home, col suo segno, il suo colore e le sue parti (`FlowFigure.tsx`), e
 * in più quanto è cambiato da prima.
 *
 * ⚠️ Il confronto è in DENARO e sempre neutro (D25). Il flusso passa per lo
 * zero, e lì una percentuale inganna («↑ 188%») o sparisce; la differenza si
 * legge sempre e si controlla a mente. E a parità di giorni è un'indicazione,
 * non un giudizio: all'inizio del mese basta un pagamento spostato di qualche
 * giorno per ribaltarla.
 *
 * ⚠️ Dal computer la cifra e le parti stanno affiancate solo se il VETRO è
 * abbastanza largo (`@container`), non la finestra: da 1280 la pagina è a due
 * colonne, e il vetro a 1280 è più stretto che a 1024. Con `lg:` da solo
 * «+ 2150,00» andava a capo e «Abbonamenti» arrivava sul bordo.
 */
export default async function AnalyticsHero({
	period,
	asOf,
	totals,
	difference,
	isFirstPeriod,
	accountId,
}: {
	period: AnalyticsPeriod;
	/** L'istante in cui si sono presi i numeri: il mese da nominare è il suo. */
	asOf: Date;
	totals: FlowTotals;
	/** `null` su «tutto»: non c'è un prima. */
	difference: number | null;
	/** Prima di questo periodo non c'è nessun movimento: lo si dice, invece di confrontare. */
	isFirstPeriod: boolean;
	accountId: string | null;
}) {
	const { t, locale, currency } = await getI18n();

	return (
		<div className="@container">
			<GlassCard
				aria-label={t.analytics.netFlow}
				className="pb-6 lg:px-8 lg:py-7 lg:@min-[640px]:grid lg:@min-[640px]:grid-cols-[minmax(0,1fr)_1px_minmax(0,1.1fr)] lg:@min-[640px]:gap-8"
			>
				<div className="flex flex-col">
					<p className="text-note text-muted">
						{t.analytics.netFlow} · {periodLabel(period, asOf, locale, t)}
					</p>
					<FlowAmount amount={totals.flusso} className="mt-1" />
					{period !== "tutto" && difference !== null && (
						<p className="mt-2 text-note text-muted text-balance tabular-nums">
							{isFirstPeriod ? (
								t.analytics.firstPeriod[period]
							) : (
								<>
									<span className="font-medium text-foreground whitespace-nowrap">
										{formatAmount(difference, signOf(difference), locale, currency)}
									</span>{" "}
									{t.analytics.compareTo[period]}
								</>
							)}
						</p>
					)}
				</div>
				<div aria-hidden className="hidden lg:@min-[640px]:block bg-line" />
				<FlowParts
					parts={{ income: totals.entrate, expenses: totals.spese, subscriptions: totals.abbonamenti }}
					period={TRANSACTION_PERIOD_OF[period]}
					accountId={accountId}
					className="mt-5 lg:@min-[640px]:mt-0 lg:@min-[640px]:self-center"
				/>
			</GlassCard>
		</div>
	);
}
