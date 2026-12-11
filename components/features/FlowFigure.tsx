"use client";

import Link from "next/link";
import { useI18n } from "@/components/features/I18nProvider";
import { currencyDecimals, currencySymbol, formatNumber, splitAmount } from "@/lib/i18n/format";
import type { TransactionPeriod } from "@/lib/transaction-utils";
import HideableAmount from "./HideableAmount";

/**
 * Il flusso dentro il vetro: i pezzi che home e Analisi condividono (30j). Lo
 * stesso numero, dalla stessa formula, con lo stesso segno, lo stesso colore e
 * le stesse parti sotto: fino alla 30j in home era colorato e in Analisi no.
 */

/** Le tre parti del flusso (D14). */
export interface FlowPartsData {
	income: number;
	expenses: number;
	subscriptions: number;
}

/**
 * Il segno del flusso e il suo inchiostro (mai l'accento, `stili.md`). Lo zero
 * è neutro e senza segno: un periodo in pari non è né buono né cattivo.
 */
export function flowTone(flow: number): { sign: "+" | "−" | null; ink: string } {
	if (flow > 0) return { sign: "+", ink: "text-midori-ink" };
	if (flow < 0) return { sign: "−", ink: "text-aka-ink" };
	return { sign: null, ink: "text-foreground" };
}

/**
 * Il flusso come cifra protagonista, in Analisi: la misura del saldo (40), col
 * segno e il simbolo a 24 e tutta nel colore del segno, centesimi compresi.
 */
export function FlowAmount({ amount, className = "" }: { amount: number; className?: string }) {
	const { locale, currency } = useI18n();
	const { sign, ink } = flowTone(amount);
	const { integer, decimal } = splitAmount(Math.abs(amount), { locale, currency });
	const symbol = currencySymbol(currency, locale);

	return (
		<p className={`flex items-baseline tabular-nums ${ink} ${className}`}>
			{/* Le parti piccole con `leading-none`, o scendono sotto il box della cifra (`HeroAmount`). */}
			<span className="mr-1.5 text-hero-cents leading-none font-medium whitespace-nowrap">
				{sign ? `${sign} ${symbol}` : symbol}
			</span>
			<span className="text-hero">{integer}</span>
			{decimal && (
				<span className={`text-hero-cents leading-none font-medium ${sign ? "" : "text-muted"}`}>{decimal}</span>
			)}
		</p>
	);
}

/*
 * Le parti del flusso: il tipo che filtrano in Movimenti, il segno e il
 * pallino del colore del tipo. Classi scritte per intero (lo scanner di
 * Tailwind legge il testo).
 */
const PARTS: { key: keyof FlowPartsData; type: string; sign: "+" | "−"; dot: string }[] = [
	{ key: "income", type: "entrata", sign: "+", dot: "bg-midori" },
	{ key: "expenses", type: "spesa", sign: "−", dot: "bg-aka" },
	{ key: "subscriptions", type: "abbonamento", sign: "−", dot: "bg-murasaki" },
];

interface FlowPartsProps {
	parts: FlowPartsData;
	/** Il periodo di Movimenti con gli stessi confini del numero (`periodWindow()`). */
	period: TransactionPeriod;
	/** Il conto guardato: le parti lo portano in Movimenti. */
	accountId: string | null;
	/** In home l'occhio copre gli importi; Analisi non ha un occhio. */
	hideable?: boolean;
	className?: string;
}

/**
 * Entrate, spese e abbonamenti in riga (D14): la spiegazione del flusso, e tre
 * porte su Movimenti filtrato su quel tipo e su quel periodo.
 */
export function FlowParts({ parts, period, accountId, hideable = false, className = "" }: FlowPartsProps) {
	const { t, locale, currency } = useI18n();

	// Si scrivono senza simbolo: l'ha già detto il flusso sopra.
	const decimals = currencyDecimals(currency);
	const partText = (value: number, sign: "+" | "−") => {
		const digits = formatNumber(value, locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
		return value === 0 ? digits : `${sign} ${digits}`;
	};
	/*
	 * ⚠️ Senza un conto l'indirizzo lo dice, con `conto=` vuoto: è un'istruzione,
	 * e batte il conto ricordato. Senza, una lista aperta da «Tutti i conti»
	 * prenderebbe il conto dal cookie di un'altra scheda.
	 */
	const href = (type: string) => `/transazioni?tipo=${type}&periodo=${period}&conto=${accountId ?? ""}`;

	return (
		<div className={`grid grid-cols-3 gap-2 lg:gap-3 ${className}`}>
			{PARTS.map((part) => {
				const text = partText(parts[part.key], part.sign);
				return (
					<Link
						key={part.key}
						href={href(part.type)}
						className="min-h-11 flex flex-col gap-0.5 text-foreground rounded-inner active:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
					>
						<span className="flex items-center gap-1.5 text-caption text-muted">
							<span aria-hidden className={`w-1.5 h-1.5 rounded-full shrink-0 ${part.dot}`} />
							{t.home.parts[part.key]}
						</span>
						<span className="text-note font-medium tabular-nums">
							{hideable ? <HideableAmount value={text} mask="bare" /> : text}
						</span>
					</Link>
				);
			})}
		</div>
	);
}
