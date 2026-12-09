"use client";

import { Paperclip } from "lucide-react";
import { ListDay, ListRow, ListSheet, type RowTone } from "@/components/UI/List";
import { ICON_MAP } from "@/lib/icon-map";
import { GOAL_ICON_MAP } from "@/lib/goal-icons";
import { parseLocalDate, toLocalISODate } from "@/lib/dates";
import { capitalize, formatDate, relativeDayLabel } from "@/lib/i18n/format";
import { DIRECTION_ARROW, amountSign, formatAmount } from "@/lib/transaction-utils";
import { ArrowLeftRightIcon } from "@/lib/seichi-icons";
import { useUIStore } from "@/store/useUIStore";
import type { Transaction } from "@/types";
import HideableAmount from "./HideableAmount";
import { useI18n } from "./I18nProvider";
import { useClientToday } from "./useClientNow";

/**
 * Il tono di una riga è quello del TIPO (D13): l'icona dice il tipo, non la
 * categoria. Fino alla 30b l'icona prendeva il colore della categoria, in una
 * pastiglia tinta; ora una spesa è aka qualunque colore abbia la sua categoria.
 * Il trasferimento è neutro: non entra né esce (v2 §5).
 */
export const TONE: Record<string, RowTone> = {
	entrata: "midori",
	spesa: "aka",
	investimento: "ao",
	disinvestimento: "ao",
	risparmio: "kin",
	abbonamento: "murasaki",
	trasferimento: "neutral",
};

interface TransactionSheetProps {
	/** Già in ordine di data, dal più recente: i giorni seguono l'ordine. */
	transactions: Transaction[];
	/** Quante ricevute ha ogni movimento, dalla stessa lettura (`withAttachmentCounts`). */
	attachmentCounts?: Record<string, number>;
	/** Per nominare i conti: il titolo di un trasferimento, la destinazione, il sottotitolo senza nota. */
	accounts?: { id: string; name: string }[];
	/**
	 * Il conto guardato, se uno solo.
	 *
	 * ⚠️ Decide il SEGNO degli importi, non solo quali righe compaiono. Con un
	 * conto davanti la lista è il suo estratto conto e il denaro che arriva è
	 * `+`; senza, è il diario di ciò che hai fatto e un trasferimento resta
	 * senza segno (`amountSign()`). E decide se il sottotitolo può dire il
	 * conto: con un conto davanti lo direbbe a ogni riga uguale (D9).
	 */
	viewedAccountId?: string | null;
	/**
	 * Se l'occhio della home copre gli importi (Fase 30b). Solo dove l'occhio
	 * è a schermo: altrove una scelta fatta in home coprirebbe le cifre di una
	 * pagina che non ha il comando per scoprirle.
	 */
	hideable?: boolean;
}

/**
 * La lista dei movimenti della v2 (D3): **un foglio solo**, raggruppato per
 * giorno, la stessa in home, in Movimenti e nel dettaglio di un conto (30c).
 * Fino alla 30c la home aveva la sua copia e Movimenti la vecchia lista a card;
 * una riga scritta due volte diverge alla prima modifica (la «migrazione a
 * campione» di CLAUDE.md).
 *
 * La riga è quella di §8 (D9): il titolo è la categoria, il sottotitolo la
 * nota; senza nota il conto, quando la lista guarda tutti i conti. Chi la usa
 * decide cosa c'è attorno: titolo di sezione, stati vuoti, «Carica altri».
 */
export default function TransactionSheet({
	transactions,
	attachmentCounts = {},
	accounts = [],
	viewedAccountId = null,
	hideable = false,
}: TransactionSheetProps) {
	const { openEditModal } = useUIStore();
	const { locale, t, currency } = useI18n();
	const today = useClientToday();

	const accountName = new Map(accounts.map((a) => [a.id, a.name]));

	/*
	 * Il titolo del giorno: «Oggi» e «Ieri» secondo il giorno del BROWSER
	 * (`useClientToday`), che sul server non si conosce. Lì, e per gli altri
	 * giorni, la data: «22 novembre». Le due parole le dà `Intl`.
	 */
	const yesterday = today ? toLocalISODate(new Date(parseLocalDate(today).getTime() - 86_400_000)) : null;
	const dayLabel = (day: string) => {
		if (day === today) return capitalize(relativeDayLabel(0, locale));
		if (day === yesterday) return capitalize(relativeDayLabel(-1, locale));
		return formatDate(day, locale);
	};

	const days: { day: string; items: Transaction[] }[] = [];
	for (const tx of transactions) {
		const day = tx.date.slice(0, 10);
		const group = days.at(-1);
		if (group?.day === day) group.items.push(tx);
		else days.push({ day, items: [tx] });
	}

	return (
		<ListSheet>
			{days.map(({ day, items }) => (
				<ListDay key={day} label={dayLabel(day)}>
					{items.map((tx) => {
						const isTransfer = tx.type === "trasferimento";
						const cat = tx.categories;
						/*
							Un trasferimento non ha categoria (è un CHECK del database), quindi
							nemmeno l'icona che da lei deriva: prende le due frecce.
						*/
						const Icon = isTransfer
							? ArrowLeftRightIcon
							: cat
								? (ICON_MAP[cat.icon] ?? GOAL_ICON_MAP[cat.icon])
								: null;
						// Senza nome (i conti non sono ancora arrivati) la destinazione si tace.
						const toName = tx.to_account_id ? (accountName.get(tx.to_account_id) ?? null) : null;
						/*
							Il titolo di un trasferimento è la DIREZIONE: senza, due
							trasferimenti dello stesso importo nello stesso giorno sono righe
							identiche, e non si distingue quello sbagliato da correggere.
						*/
						const title = isTransfer
							? `${accountName.get(tx.account_id) ?? "—"} ${DIRECTION_ARROW} ${toName ?? "—"}`
							: (cat?.name ?? "—");
						/*
							⚠️ La destinazione di un risparmio o di un investimento si dice
							(20b): quel movimento SPOSTA denaro, e senza scriverlo la riga
							sembra identica a uno che non lo sposta, mentre i due lasciano
							saldi diversi. Dopo la nota, o da sola: in quel caso prende il
							posto del conto, che la riga di un movimento spostato direbbe
							a metà.
						*/
						const destination = !isTransfer && toName ? `${DIRECTION_ARROW} ${toName}` : null;
						/*
							D9: la nota; senza nota il conto, solo guardando tutti i conti.
							Un trasferimento senza nota ha una riga sola: i conti li dice già
							il titolo.
						*/
						const subtitle = tx.notes
							? destination
								? `${tx.notes} · ${destination}`
								: tx.notes
							: (destination ??
								(isTransfer || viewedAccountId ? undefined : accountName.get(tx.account_id)));
						const receipts = attachmentCounts[tx.id] ?? 0;
						const amount = formatAmount(tx.amount, amountSign(tx, viewedAccountId), locale, currency);

						return (
							<ListRow
								key={tx.id}
								onClick={() => openEditModal(tx)}
								tone={TONE[tx.type] ?? "neutral"}
								icon={
									Icon ? (
										<Icon size={22} strokeWidth={1.5} />
									) : (
										<span className="w-5.5 h-5.5 flex items-center justify-center">
											<span className="w-2 h-2 rounded-full bg-current" />
										</span>
									)
								}
								title={title}
								titleMark={
									receipts > 0 ? (
										<Paperclip
											size={13}
											strokeWidth={1.75}
											role="img"
											aria-label={t.home.withReceipt}
											className="shrink-0 text-muted"
										/>
									) : undefined
								}
								subtitle={subtitle}
								amount={hideable ? <HideableAmount value={amount} /> : amount}
							/>
						);
					})}
				</ListDay>
			))}
		</ListSheet>
	);
}
