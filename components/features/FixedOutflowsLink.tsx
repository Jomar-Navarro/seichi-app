"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { getAvailableThisMonth } from "@/app/(main)/budget-actions";
import { StoneGroup } from "@/components/UI/Surface";
import { useI18n } from "@/components/features/I18nProvider";
import { logClientError } from "@/lib/client-errors";
import { clientClock } from "@/lib/dates";
import { formatMoney } from "@/lib/i18n/format";
import { RepeatIcon } from "@/lib/seichi-icons";
import { useUIStore } from "@/store/useUIStore";

/**
 * «Uscite fisse di questo mese» (issue #86, chiesto usando l'app): la porta su
 * Ricorrenti, sotto le spese per categoria. Quelle escludono DELIBERATAMENTE gli
 * abbonamenti, e senza questa riga l'unico modo di scoprire «quali abbonamenti
 * ho e quanto mi costano» era sapere che la gestione vive nelle impostazioni.
 *
 * Dalla 30j è una riga in un gruppo di pietra, come «Messi da parte» in home. La
 * frase sta sotto, a tutta larghezza: accanto all'importo si troncherebbe.
 *
 * ⚠️ Parla sempre del mese in corso e di TUTTI i conti, qualunque periodo e
 * conto guardi la pagina: il primo lo dice il titolo, il secondo la frase quando
 * c'è un conto scelto, o si leggerebbe come la cifra di quel conto (#121).
 *
 * Il totale è quello di `getAvailableThisMonth()`, la stessa fonte della card
 * del budget e del coach. Il mese dipende dal fuso dell'UTENTE, che un server
 * component non conosce: per questo lo chiede il browser.
 *
 * Degrada in silenzio su caricamento, errore e zero: non «€ 0,00» mentre ancora
 * non si sa, e non una riga vuota per chi non ha ricorrenti.
 */
export default function FixedOutflowsLink({ accountFiltered = false, className = "" }: { accountFiltered?: boolean; className?: string }) {
	const { locale, t, currency } = useI18n();
	const savedAt = useUIStore((s) => s.transactionSavedAt);
	const [amount, setAmount] = useState<number | null>(null);

	useEffect(() => {
		let cancelled = false;
		getAvailableThisMonth(clientClock())
			.then((res) => {
				if (cancelled) return;
				if (!("error" in res)) setAmount(res.data.fixedOutflows);
			})
			// Degrada anche su una promise RIFIUTATA, come sull'errore restituito:
			// senza, il rifiuto restava non gestito (stessa classe della #124).
			.catch((e) => logClientError("[analisi] uscite fisse:", e));
		return () => {
			cancelled = true;
		};
		// Un abbonamento aggiunto da qui col «+» cambia anche questa cifra: la pagina
		// si aggiorna da sola, questa lettura no.
	}, [savedAt]);

	if (!amount) return null;

	return (
		<StoneGroup className={className}>
			<Link
				href="/impostazioni/ricorrenti"
				className="flex items-center gap-3.5 min-h-14 px-5 py-3.5 text-foreground hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
			>
				<span aria-hidden className="shrink-0 flex text-murasaki">
					<RepeatIcon size={22} strokeWidth={1.5} />
				</span>
				<span className="flex-1 min-w-0 flex flex-col">
					<span className="flex items-baseline justify-between gap-2 text-body font-medium">
						<span>{t.analytics.fixedOutflowsTitle}</span>
						<span className="shrink-0 tabular-nums whitespace-nowrap">
							{formatMoney(amount, { locale, currency, decimals: 2 })}
						</span>
					</span>
					<span className="text-note text-muted">
						{accountFiltered ? t.analytics.fixedOutflowsAllAccounts : t.analytics.fixedOutflowsHint}
					</span>
				</span>
			</Link>
		</StoneGroup>
	);
}
