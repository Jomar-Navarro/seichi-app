"use client";

import { Eye, EyeOff } from "lucide-react";
import { useRef } from "react";
import { useRollingDigits } from "@/components/UI/useRollingDigits";
import { useI18n } from "@/components/features/I18nProvider";
import { GlassCard } from "@/components/UI/Surface";
import { ExplainLabel, HeroAmount } from "@/components/UI/HeroFigure";
import { formatAmount } from "@/lib/transaction-utils";
import { useUIStore } from "@/store/useUIStore";
import { FlowParts, flowTone, type FlowPartsData } from "./FlowFigure";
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
	parts: FlowPartsData;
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
 *   numero non serve più. Sono le stesse di Analisi (`FlowFigure.tsx`).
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

	const { sign, ink } = flowTone(flow);
	// Le cifre del flusso girano quando cambia per un gesto (29c, #281, D27); con
	// l'occhio chiuso, di colpo.
	const flowRef = useRef<HTMLParagraphElement>(null);
	// Un altro conto o un altro mese è un altro numero: si scambia intero (D27).
	useRollingDigits(flowRef, { value: flow, enabled: !hidden, scope: `${accountId ?? ""}|${monthLabel}` });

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
						{/* L'etichetta che si tocca (D5) e la cifra: gli stessi pezzi di Conti (30e). */}
						<ExplainLabel label={balance.label} note={balance.note} />
						<HeroAmount amount={balance.amount} hidden={hidden} scope={accountId ?? ""} className="mt-1.5" />
					</div>

					{/* La linea: orizzontale sul telefono, verticale fra le colonne dal computer. */}
					<div aria-hidden className="h-px my-5 bg-line lg:h-auto lg:my-0 lg:self-stretch" />
				</>
			)}

			<div className={`flex flex-col ${balance ? "" : "pr-10 lg:pr-0"}`}>
				<p className="text-note text-muted">
					{t.home.flowTitle} · {monthLabel}
				</p>
				<p ref={flowRef} className={`mt-1 text-title tracking-[-0.4px] tabular-nums lg:mt-1.5 lg:leading-11 ${hidden ? "text-foreground" : ink}`}>
					<HideableAmount value={formatAmount(flow, sign, locale, currency)} />
				</p>
				<FlowParts parts={parts} period="mese" accountId={accountId} hideable className="mt-4 lg:mt-2.5" />
			</div>
		</GlassCard>
	);
}
