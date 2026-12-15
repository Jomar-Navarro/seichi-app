"use client";

import { useId, useRef, useState } from "react";
import { useI18n } from "@/components/features/I18nProvider";
import { useRollingDigits } from "@/components/UI/useRollingDigits";
import { currencySymbol, splitAmount } from "@/lib/i18n/format";
import { targetMark } from "@/components/UI/journey-motion";

/**
 * I due pezzi del numero dentro il vetro (v2 §4, §5, D5), usati dalla home e da
 * Conti (30e): la stessa etichetta e la stessa cifra, perché nelle due pagine
 * il saldo è lo stesso numero dalla stessa vista.
 */

interface ExplainLabelProps {
	/** La parola del glossario: «Saldo», «Saldo · 3 conti attivi». */
	label: string;
	/** La frase sola che dice cosa contiene il numero. */
	note: string;
	className?: string;
}

/**
 * L'etichetta che si tocca (D5): la spiegazione sta dietro un tocco, sotto il
 * numero non c'è niente. Una sottolineatura punteggiata, non un link colorato.
 * Il bottone è alto quanto la riga; il bersaglio di 44 lo danno i 12 sopra e
 * sotto.
 */
export function ExplainLabel({ label, note, className = "" }: ExplainLabelProps) {
	const [open, setOpen] = useState(false);
	const noteId = useId();

	return (
		<div className={`flex flex-col ${className}`}>
			<button
				type="button"
				onClick={() => setOpen((o) => !o)}
				aria-expanded={open}
				aria-controls={open ? noteId : undefined}
				className="self-start py-3 -my-3 text-note text-muted text-left underline decoration-dotted decoration-line-strong underline-offset-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-foreground rounded-inner"
			>
				{label}
			</button>
			{open && (
				<p id={noteId} role="note" className="mt-2.5 px-3.5 py-3 rounded-inner surface-stone text-note text-foreground">
					{note}
				</p>
			)}
		</div>
	);
}

/**
 * La cifra protagonista: 40, con i centesimi ridotti a 24 nel testo secondario
 * (v2 §5). Neutra sempre: un saldo non è buono o cattivo, e il segno «−» basta
 * a dire che è negativo. Coperta (l'occhio della home), il simbolo resta e le
 * cifre diventano punti.
 */
export function HeroAmount({
	amount,
	hidden = false,
	scope,
	journeyId,
	className = "",
}: {
	amount: number;
	hidden?: boolean;
	/** Di che cosa è il numero (il conto guardato): se cambia, non gira (`useRollingDigits`). */
	scope?: string;
	/**
	 * L'id del conto o dell'obiettivo di cui è la cifra (29d, #282): la cifra
	 * della sua riga ci atterra (`useJourneyTarget`). Anche nello scheletro.
	 */
	journeyId?: string;
	className?: string;
}) {
	const { locale, currency } = useI18n();
	const symbol = currencySymbol(currency, locale);
	const { sign, integer, decimal } = splitAmount(amount, { locale, currency });
	// Le cifre girano quando il saldo cambia per un gesto (29c, #281, D27); coperto
	// dall'occhio, di colpo.
	const ref = useRef<HTMLParagraphElement>(null);
	useRollingDigits(ref, { value: amount, enabled: !hidden, scope });

	return (
		<p
			ref={ref}
			{...targetMark("amount", journeyId)}
			className={`flex items-baseline text-hero tabular-nums text-foreground ${className}`}>
			{hidden ? (
				`${symbol} ••••`
			) : (
				<>
					{sign ? `${sign} ${symbol} ${integer}` : `${symbol} ${integer}`}
					{/*
						`leading-none`: allineati alla linea di base nel `flex` del padre, i
						centesimi con la loro interlinea da 44 scendevano ~6px sotto il box
						del numero grande, e il vetro si accorciava.
					*/}
					{decimal && <span className="text-hero-cents leading-none text-muted">{decimal}</span>}
				</>
			)}
		</p>
	);
}
