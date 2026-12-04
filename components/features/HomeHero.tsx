"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { Eye, EyeOff } from "lucide-react";
import { useI18n } from "@/components/features/I18nProvider";
import { GlassCard } from "@/components/UI/Surface";
import { currencyDecimals, currencySymbol, formatNumber, splitAmount } from "@/lib/i18n/format";
import { formatAmount } from "@/lib/transaction-utils";
import { useUIStore } from "@/store/useUIStore";
import HideableAmount from "./HideableAmount";

interface HomeHeroProps {
	/**
	 * Il saldo e le parole che lo accompagnano, già decisi dal server (che ha
	 * letto i conti). `null` quando i conti non si sono letti: vedi sotto.
	 */
	balance: { amount: number; label: string; note: string } | null;
	/** entrate − spese − abbonamenti del mese (`flussoDaTotali`). */
	flow: number;
	/** Le tre parti del flusso, dagli stessi totali (D14). */
	parts: { income: number; expenses: number; subscriptions: number };
	/**
	 * Il nome del mese, dal SERVER: i confini del mese li calcola
	 * `getDashboardTotals` col suo orologio, e l'etichetta deve descrivere gli
	 * stessi numeri. Calcolata qui, nelle prime ore del mese scriverebbe
	 * «dicembre» sopra i totali di novembre.
	 */
	monthLabel: string;
	/** Il conto guardato: le parti del flusso lo portano in Movimenti. */
	accountId: string | null;
}

type PartKey = keyof HomeHeroProps["parts"];

/*
 * Le parti del flusso: il tipo che filtrano in Movimenti, il segno e il
 * pallino del colore del tipo. Classi scritte per intero (lo scanner di
 * Tailwind legge il testo).
 */
const PARTS: { key: PartKey; type: string; sign: "+" | "−"; dot: string }[] = [
	{ key: "income", type: "entrata", sign: "+", dot: "bg-midori" },
	{ key: "expenses", type: "spesa", sign: "−", dot: "bg-aka" },
	{ key: "subscriptions", type: "abbonamento", sign: "−", dot: "bg-murasaki" },
];

/**
 * Il vetro della home (D12): la sola superficie di vetro della pagina, con i
 * due numeri che la home esiste per dire, **uno sotto l'altro** sul telefono e
 * affiancati dal computer. Fino alla 30b erano due card in un carosello, e il
 * flusso stava dietro uno scorrimento: un numero nascosto dietro un gesto non
 * si legge in un secondo.
 *
 * - **Saldo**: lo stesso numero della pagina Conti, dalla stessa vista. Neutro,
 *   mai colorato: una giacenza non è buona o cattiva. La spiegazione sta dietro
 *   un tocco sull'etichetta (D5), non più sotto la cifra.
 * - **Flusso**, colorato dal segno, e sotto **le sue parti** (D14): entrate,
 *   spese e abbonamenti, ognuna una porta su Movimenti filtrato su quel tipo e
 *   sul mese. Sono la spiegazione del flusso: la frase che prima stava sotto il
 *   numero non serve più.
 *
 * ⚠️ Senza conti il saldo NON si rende. `getAccounts()` può fallire e la home
 * degrada invece di sparire; ma questa card afferma, e «Saldo € 0,00» a chi ha
 * quindicimila euro è peggio di un numero assente.
 *
 * L'occhio copre TUTTI gli importi della pagina (store, `amountsHidden`): una
 * cifra coperta accanto a una scoperta non nasconde niente.
 */
export default function HomeHero({ balance, flow, parts, monthLabel, accountId }: HomeHeroProps) {
	const { t, locale, currency } = useI18n();
	const hidden = useUIStore((s) => s.amountsHidden);
	const toggleHidden = useUIStore((s) => s.toggleAmountsHidden);
	const [noteOpen, setNoteOpen] = useState(false);
	const noteId = useId();

	const flowSign = flow > 0 ? "+" : flow < 0 ? "−" : null;
	// L'inchiostro, non l'accento (stili.md); zero e coperto restano neutri.
	const flowInk = hidden || flowSign === null ? "text-foreground" : flowSign === "+" ? "text-midori-ink" : "text-aka-ink";

	// Le parti si scrivono senza simbolo: il simbolo l'ha già detto il flusso sopra.
	const decimals = currencyDecimals(currency);
	const partText = (value: number, sign: "+" | "−") => {
		const digits = formatNumber(value, locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
		return value === 0 ? digits : `${sign} ${digits}`;
	};

	const partHref = (type: string) =>
		`/transazioni?tipo=${type}&periodo=mese${accountId ? `&conto=${accountId}` : ""}`;

	return (
		<GlassCard
			aria-label={t.home.heroLabel}
			className={`relative flex flex-col lg:grid lg:gap-10 lg:items-start lg:px-8 lg:py-7 ${
				balance ? "lg:grid-cols-[minmax(0,1fr)_1px_minmax(0,1.25fr)_44px]" : "lg:grid-cols-[minmax(0,1fr)_44px]"
			}`}
		>
			{/*
				L'occhio sta nell'angolo della card, non nella riga del saldo: sul
				computer i numeri sono due colonne e l'occhio è di entrambi. Il
				disegno è 18, il bersaglio 44.
			*/}
			<button
				type="button"
				onClick={toggleHidden}
				aria-label={t.common.toggleVisibility}
				aria-pressed={hidden}
				className="absolute top-3 right-2.5 lg:top-4.5 lg:right-5.5 w-11 h-11 flex items-center justify-center rounded-full text-muted cursor-pointer focus-visible:outline-2 focus-visible:outline-foreground"
			>
				{hidden ? <EyeOff size={18} strokeWidth={1.5} /> : <Eye size={18} strokeWidth={1.5} />}
			</button>

			{balance && (
				<>
					<div className="flex flex-col pr-10 lg:pr-0">
						{/*
							L'etichetta che si tocca (D5): una sottolineatura punteggiata, non
							un link colorato. Il bottone è alto quanto la riga; il bersaglio
							di 44 lo danno i 12 sopra e sotto.
						*/}
						<button
							type="button"
							onClick={() => setNoteOpen((o) => !o)}
							aria-expanded={noteOpen}
							aria-controls={noteId}
							className="self-start py-3 -my-3 text-note text-muted text-left underline decoration-dotted decoration-line-strong underline-offset-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-foreground rounded-inner"
						>
							{balance.label}
						</button>
						{noteOpen && (
							<p id={noteId} role="note" className="mt-2.5 px-3.5 py-3 rounded-inner surface-stone text-note text-foreground">
								{balance.note}
							</p>
						)}
						<p className="mt-1.5 flex items-baseline text-hero tabular-nums text-foreground">
							<Balance amount={balance.amount} hidden={hidden} />
						</p>
					</div>

					{/* La linea: orizzontale sul telefono, verticale fra le colonne dal computer. */}
					<div aria-hidden className="h-px my-5 bg-line lg:h-auto lg:my-0 lg:self-stretch" />
				</>
			)}

			<div className={`flex flex-col ${balance ? "" : "pr-10 lg:pr-0"}`}>
				<p className="text-note text-muted">
					{t.home.flowTitle} · {monthLabel}
				</p>
				<p className={`mt-1 text-title tracking-[-0.4px] tabular-nums lg:mt-1.5 lg:leading-11 ${flowInk}`}>
					<HideableAmount value={formatAmount(flow, flowSign, locale, currency)} />
				</p>
				<div className="mt-4 grid grid-cols-3 gap-2 lg:mt-2.5 lg:gap-3">
					{PARTS.map((part) => (
						<Link
							key={part.key}
							href={partHref(part.type)}
							className="min-h-11 flex flex-col gap-0.5 text-foreground rounded-inner active:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
						>
							<span className="flex items-center gap-1.5 text-caption text-muted">
								<span aria-hidden className={`w-1.5 h-1.5 rounded-full shrink-0 ${part.dot}`} />
								{t.home.parts[part.key]}
							</span>
							<span className="text-note font-medium tabular-nums">
								<HideableAmount value={partText(parts[part.key], part.sign)} mask="bare" />
							</span>
						</Link>
					))}
				</div>
			</div>
		</GlassCard>
	);
}

/**
 * La cifra protagonista: 40, con i centesimi ridotti a 24 nel testo secondario
 * (v2 §5). Coperta, il simbolo resta e le cifre diventano punti.
 */
function Balance({ amount, hidden }: { amount: number; hidden: boolean }) {
	const { locale, currency } = useI18n();
	const symbol = currencySymbol(currency, locale);
	if (hidden) return <>{`${symbol} ••••`}</>;
	const { sign, integer, decimal } = splitAmount(amount, { locale, currency });
	return (
		<>
			{sign ? `${sign} ${symbol} ${integer}` : `${symbol} ${integer}`}
			{/*
				`leading-none`: allineati alla linea di base nel `flex` del padre, i
				centesimi con la loro interlinea da 44 scendevano ~6px sotto il box
				del numero grande, e il vetro si accorciava chiudendo l'occhio.
			*/}
			{decimal && <span className="text-hero-cents leading-none text-muted">{decimal}</span>}
		</>
	);
}
