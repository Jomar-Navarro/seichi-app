import Link from "next/link";
import type { ReactNode } from "react";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import ProgressBar from "@/components/UI/ProgressBar";
import { getI18n } from "@/lib/i18n/server";
import { fill, formatMoney } from "@/lib/i18n/format";
import { PiggyBankIcon, TrendingUpIcon } from "@/lib/seichi-icons";
import HideableAmount from "./HideableAmount";

interface HomeSavedProps {
	savings: number;
	investments: number;
	/**
	 * La parte dei traguardi già messa da parte, fra 0 e 1; `null` quando non
	 * si mostra: nessun obiettivo con un traguardo, o un conto scelto (gli
	 * obiettivi non appartengono a un conto, vedi la home).
	 */
	goalsProgress: number | null;
	/** Il conto guardato: Investimenti lo eredita, come Analisi. */
	accountId: string | null;
}

/**
 * «Messi da parte» (D14): risparmi e investimenti del mese, un gruppo di pietra
 * piatta con due righe che sono porte. Prima erano due delle quattro card della
 * griglia 2×2, l'aspetto di ogni app finanziaria (v2 §14).
 *
 * Le righe non sono `ListRow`: la riga dei risparmi porta sotto il titolo la
 * barra dei traguardi (D10), che una riga della lista non ha. Stessa icona al
 * tratto senza pastiglia (D13), stessi margini e lo stesso divisore del gruppo.
 */
export default async function HomeSaved({ savings, investments, goalsProgress, accountId }: HomeSavedProps) {
	const { t, locale, currency } = await getI18n();
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });

	return (
		<section aria-labelledby="home-saved-title">
			<SectionTitle id="home-saved-title">{t.home.savedTitle}</SectionTitle>
			<StoneGroup>
				<SavedRow
					href="/risparmi"
					icon={<PiggyBankIcon size={22} strokeWidth={1.5} className="text-kin" />}
					title={t.home.savings}
					amount={money(savings)}
				>
					{goalsProgress !== null && (
						<>
							<ProgressBar value={goalsProgress} tone="kin" />
							<span className="text-caption text-muted">
								{fill(t.home.goalsProgress, { pct: Math.round(goalsProgress * 100) })}
							</span>
						</>
					)}
				</SavedRow>
				<SavedRow
					href={accountId ? `/investimenti?conto=${accountId}` : "/investimenti"}
					icon={<TrendingUpIcon size={22} strokeWidth={1.5} className="text-ao" />}
					title={t.home.investments}
					amount={money(investments)}
				/>
			</StoneGroup>
		</section>
	);
}

function SavedRow({
	href,
	icon,
	title,
	amount,
	children,
}: {
	href: string;
	icon: ReactNode;
	title: string;
	amount: string;
	children?: ReactNode;
}) {
	return (
		<Link
			href={href}
			className="flex items-center gap-3.5 px-5 py-4 text-foreground active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
		>
			<span aria-hidden className="shrink-0 flex">
				{icon}
			</span>
			<span className="flex-1 min-w-0 flex flex-col gap-1.5">
				<span className="flex items-baseline justify-between gap-2 text-body font-medium">
					<span className="truncate">{title}</span>
					<span className="tabular-nums whitespace-nowrap">
						<HideableAmount value={amount} />
					</span>
				</span>
				{children}
			</span>
		</Link>
	);
}
