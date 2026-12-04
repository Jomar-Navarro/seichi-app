"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { ChevronRight } from "lucide-react";
import { useI18n } from "@/components/features/I18nProvider";
import { currencySymbol, fill, formatNumber } from "@/lib/i18n/format";
import { useUIStore } from "@/store/useUIStore";

interface HomeTrendProps {
	/** Il flusso dei sei mesi, dal più vecchio al corrente (`flussoTrend`). */
	values: number[];
	/**
	 * I nomi dei sei mesi, dal SERVER: vengono dallo stesso orologio dei
	 * confini con cui `getDashboardTotals` ha sommato i bucket.
	 */
	months: { short: string; long: string }[];
	href: string;
}

/**
 * La card Analisi della home (v2 §9): un grafico che si legge. Il flusso degli
 * ultimi sei mesi in sei barre, con il valore sopra e il mese sotto; il mese in
 * corso nell'inchiostro principale, gli altri nel tono del binario. Al posto
 * della linea senza scala di prima (D6). Il dato è `flussoTrend`, già nella
 * lettura della home: nessuna richiesta in più.
 *
 * Tutta la card apre Analisi, con il conto guardato.
 *
 * Le barre misurano il valore assoluto, e il segno lo dice la cifra sopra: un
 * mese in rosso resta una barra, non un buco. Un mese a zero ha una barra di 2,
 * perché la colonna non sembri mancante.
 */
export default function HomeTrend({ values, months, href }: HomeTrendProps) {
	const { t, locale, currency } = useI18n();
	const hidden = useUIStore((s) => s.amountsHidden);

	const max = Math.max(...values.map((v) => Math.abs(v)), 0);
	const label = (v: number) => {
		const rounded = Math.round(v);
		const digits = formatNumber(Math.abs(rounded), locale, { maximumFractionDigits: 0 });
		return rounded < 0 ? `−${digits}` : digits;
	};
	const last = values.length - 1;

	const aria = hidden
		? t.home.trendAriaHidden
		: fill(t.home.trendAria, {
				values: values.map((v, i) => `${months[i]?.long ?? ""} ${label(v)}`).join(", "),
			});

	return (
		<Link
			href={href}
			className="surface-stone rounded-card flex flex-col gap-4 p-5 text-foreground lg:px-6 lg:pb-6 active:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
		>
			<span className="flex items-start justify-between gap-3">
				<span className="flex flex-col gap-0.5">
					<span className="text-body font-semibold">{t.home.analyticsTitle}</span>
					<span className="text-note text-muted">
						{fill(t.home.trendSubtitle, { symbol: currencySymbol(currency, locale) })}
					</span>
				</span>
				<ChevronRight aria-hidden size={20} strokeWidth={1.5} className="shrink-0" />
			</span>
			<span role="img" aria-label={aria} className="grid grid-cols-6 gap-3 items-end">
				{values.map((v, i) => {
					const current = i === last;
					const ratio = max > 0 ? Math.abs(v) / max : 0;
					return (
						<span key={i} aria-hidden className="flex flex-col items-center gap-1.5">
							<span className={`text-caption tabular-nums ${current ? "text-foreground" : "text-muted"}`}>
								{hidden ? "••" : label(v)}
							</span>
							<span
								className={`block w-full max-w-7 lg:max-w-8 rounded-full h-[max(2px,calc(var(--r)*64px))] lg:h-[max(2px,calc(var(--r)*88px))] ${
									current && v !== 0 ? "bg-cta" : "bg-track"
								}`}
								// L'altezza è un dato: una variabile, e le due misure nelle classi.
								style={{ "--r": ratio } as CSSProperties}
							/>
							<span className="text-caption text-muted">{months[i]?.short}</span>
						</span>
					);
				})}
			</span>
		</Link>
	);
}
