import SectionTitle from "@/components/UI/SectionTitle";
import ShareRow from "@/components/UI/ShareRow";
import { StoneGroup } from "@/components/UI/Surface";
import { getI18n } from "@/lib/i18n/server";
import { fill, formatMoney } from "@/lib/i18n/format";
import { PiggyBankIcon, TrendingUpIcon } from "@/lib/seichi-icons";
import HideableAmount from "./HideableAmount";

interface HomeSavedProps {
	savings: number;
	investments: number;
	/**
	 * La parte dei traguardi già messa da parte (`progressoTraguardi()`); `null`
	 * quando non si mostra: nessun obiettivo con un traguardo, o un conto scelto
	 * (gli obiettivi non appartengono a un conto, vedi la home).
	 */
	goalsProgress: { ratio: number; percent: number } | null;
	/** Il conto guardato: Investimenti lo eredita, come Analisi. */
	accountId: string | null;
}

/**
 * «Messi da parte» (D14): risparmi e investimenti del mese, un gruppo di pietra
 * piatta con due righe che sono porte. Prima erano due delle quattro card della
 * griglia 2×2, l'aspetto di ogni app finanziaria (v2 §14).
 *
 * Le righe sono `ShareRow` (D23): quella dei risparmi porta sotto il titolo la
 * barra dei traguardi, la stessa forma che Obiettivi dà a ogni obiettivo.
 */
export default async function HomeSaved({ savings, investments, goalsProgress, accountId }: HomeSavedProps) {
	const { t, locale, currency } = await getI18n();
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });

	return (
		<section aria-labelledby="home-saved-title">
			<SectionTitle id="home-saved-title">{t.home.savedTitle}</SectionTitle>
			<StoneGroup>
				<ShareRow
					href="/risparmi"
					tone="kin"
					icon={<PiggyBankIcon size={22} strokeWidth={1.5} />}
					title={t.home.savings}
					amount={<HideableAmount value={money(savings)} />}
					share={goalsProgress?.ratio ?? null}
					caption={goalsProgress ? fill(t.goals.progress, { pct: goalsProgress.percent }) : undefined}
				/>
				<ShareRow
					href={accountId ? `/investimenti?conto=${accountId}` : "/investimenti"}
					tone="ao"
					icon={<TrendingUpIcon size={22} strokeWidth={1.5} />}
					title={t.home.investments}
					amount={<HideableAmount value={money(investments)} />}
				/>
			</StoneGroup>
		</section>
	);
}
