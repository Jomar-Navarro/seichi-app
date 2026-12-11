import CategoryIcon from "@/components/UI/CategoryIcon";
import { ExplainLabel, HeroAmount } from "@/components/UI/HeroFigure";
import SectionTitle from "@/components/UI/SectionTitle";
import ShareRow from "@/components/UI/ShareRow";
import { GlassCard, StoneGroup } from "@/components/UI/Surface";
import { fill, formatMoney, formatNumber, lookup } from "@/lib/i18n/format";
import { getI18n } from "@/lib/i18n/server";
import type { InvestmentSummary } from "@/lib/investments";
import { formatBalance } from "@/lib/transaction-utils";

/**
 * Quanto hai versato e dove (30i, scheda `docs/design/schede/investimenti.md`):
 * il capitale nel vetro, le posizioni e, se sono almeno due, le tipologie.
 *
 * ⚠️ Nessuna parola e nessun colore fanno pensare a un valore di mercato: Seichi
 * non ha quotazioni. Tutto è ao, l'accento degli investimenti: fino alla 30i la
 * ciambella dava a ogni posizione un accento a rotazione, e il verde e il rosso
 * di due posizioni qualunque sembravano un guadagno e una perdita (v2 §9).
 *
 * Le righe sono `ShareRow` (D23), la riga di Obiettivi e della home. Non si
 * toccano: la pagina di una posizione non c'è (scheda §7).
 */
export default async function InvestmentsOverview({ data }: { data: InvestmentSummary }) {
	const { t, locale, currency } = await getI18n();

	const percentLabel = (percent: number) => formatNumber(percent / 100, locale, { style: "percent" });
	// Il nome è un dato del database: una tipologia che non conosciamo si mostra com'è.
	const typeLabel = (type: string) => lookup(t.investments.types, type, (label) => label, type);

	return (
		<>
			{/* L'unico vetro della pagina (D12). La cifra è neutra: versare non è buono né cattivo. */}
			<GlassCard aria-label={t.investments.capital}>
				<ExplainLabel label={t.investments.capital} note={t.investments.capitalNote} />
				<HeroAmount amount={data.total} className="mt-1.5" />
				{data.acquistiMese > 0 && (
					<p className="mt-2 text-note text-muted tabular-nums">
						{fill(t.investments.monthlyPurchases, {
							amount: formatMoney(data.acquistiMese, { locale, currency, decimals: 2 }),
						})}
					</p>
				)}
			</GlassCard>

			<section aria-labelledby="investments-positions-title" className="mt-8">
				<SectionTitle id="investments-positions-title">{t.investments.positions}</SectionTitle>
				<StoneGroup>
					{data.positions.map((p) => {
						const type = p.investment_type ? typeLabel(p.investment_type) : undefined;
						return (
							<ShareRow
								key={p.category_id ?? "uncategorized"}
								tone="ao"
								icon={<CategoryIcon name={p.icon} />}
								title={p.name ?? t.common.uncategorized}
								amount={formatBalance(p.total, locale, currency)}
								share={p.share?.ratio ?? null}
								/*
									⚠️ Un capitale negativo senza la sua frase si legge come un
									errore dell'app: è la frase a dire che il denaro è rientrato
									(21b). Senza una parte non c'è la barra e nemmeno la riga sotto,
									tipologia compresa (tavola 3): con una posizione sola sarebbe
									«ETF» sotto «ETF».
								*/
								caption={p.total < 0 ? t.investments.negativeNote : p.share ? percentLabel(p.share.percent) : undefined}
								captionEnd={p.share ? type : undefined}
							/>
						);
					})}
				</StoneGroup>
			</section>

			{/*
				⚠️ Un'altra divisione dello stesso capitale, non la stessa ripetuta: una
				posizione può mescolare asset diversi (#61). Per questo ha un titolo suo.
			*/}
			{data.byType.length >= 2 && (
				<section aria-labelledby="investments-types-title" className="mt-8">
					<SectionTitle id="investments-types-title">{t.investments.byTypeTitle}</SectionTitle>
					<StoneGroup divider="text">
						{data.byType.map((s) => (
							<ShareRow
								key={s.type}
								tone="ao"
								title={typeLabel(s.type)}
								amount={formatBalance(s.total, locale, currency)}
								share={s.share?.ratio ?? null}
								caption={s.share ? percentLabel(s.share.percent) : undefined}
							/>
						))}
					</StoneGroup>
				</section>
			)}
		</>
	);
}
