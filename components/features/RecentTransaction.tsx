"use client";

import { Paperclip } from "lucide-react";
import Button from "@/components/UI/Button";
import SectionTitle from "@/components/UI/SectionTitle";
import TextAction from "@/components/UI/TextAction";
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
const TONE: Record<string, RowTone> = {
	entrata: "midori",
	spesa: "aka",
	investimento: "ao",
	disinvestimento: "ao",
	risparmio: "kin",
	abbonamento: "murasaki",
	trasferimento: "neutral",
};

interface RecentTransactionProps {
	transactions: Transaction[];
	/** Quante ricevute ha ogni movimento, dalla stessa lettura (`withAttachmentCounts`). */
	attachmentCounts?: Record<string, number>;
	/** Per nominare i conti: il titolo di un trasferimento e il sottotitolo senza nota. */
	accounts?: { id: string; name: string }[];
	/**
	 * Il conto guardato in home, se uno solo. Decide il segno degli importi
	 * (`amountSign`) e se il sottotitolo può dire il conto: con un conto
	 * davanti lo direbbe a ogni riga uguale (D9).
	 *
	 * ⚠️ Qui i trasferimenti compaiono, mentre il vetro sopra è una vista di
	 * flusso dove non entrano: questa è un estratto del registro, e nascondere
	 * un trasferimento appena registrato direbbe che non è mai avvenuto.
	 */
	viewedAccountId?: string | null;
	/** Classi sulla sezione, decise dalla pagina (la sua cella nella griglia). */
	className?: string;
}

/**
 * «Movimenti recenti»: gli ultimi cinque, sul **foglio unico** della v2 (D3),
 * lo stesso di Movimenti, raggruppati per giorno. La riga è quella di §8 (D9):
 * il titolo è la categoria, il sottotitolo la nota; senza nota il conto,
 * quando la home guarda tutti i conti.
 */
export default function RecentTransaction({
	transactions,
	attachmentCounts = {},
	accounts = [],
	viewedAccountId = null,
	className = "",
}: RecentTransactionProps) {
	const { openEditModal, openTransactionModal } = useUIStore();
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

	// I movimenti arrivano già in ordine di data: i gruppi seguono l'ordine.
	const days: { day: string; items: Transaction[] }[] = [];
	for (const tx of transactions) {
		const day = tx.date.slice(0, 10);
		const group = days.at(-1);
		if (group?.day === day) group.items.push(tx);
		else days.push({ day, items: [tx] });
	}

	return (
		<section aria-labelledby="home-recent-title" className={className}>
			<SectionTitle
				id="home-recent-title"
				// `-my-3`: il bersaglio dell'azione è 44, la riga del titolo resta 24.
				action={<TextAction href="/transazioni" className="-my-3">{t.home.seeAll}</TextAction>}
			>
				{t.home.recentTitle}
			</SectionTitle>

			{transactions.length === 0 ? (
				<div className="surface-stone rounded-card flex flex-col items-center gap-4 px-5 py-7 text-center">
					<div className="flex flex-col gap-1">
						<p className="text-body font-semibold">{t.home.emptyTitle}</p>
						<p className="text-note text-muted">{t.home.emptyDescription}</p>
					</div>
					<Button variant="secondary" size="compact" onClick={() => openTransactionModal()}>
						{t.nav.addTransaction}
					</Button>
				</div>
			) : (
				<ListSheet>
					{days.map(({ day, items }) => (
						<ListDay key={day} label={dayLabel(day)}>
							{items.map((tx) => {
								const isTransfer = tx.type === "trasferimento";
								const cat = tx.categories;
								const Icon = isTransfer
									? ArrowLeftRightIcon
									: cat
										? (ICON_MAP[cat.icon] ?? GOAL_ICON_MAP[cat.icon])
										: null;
								const title = isTransfer
									? `${accountName.get(tx.account_id) ?? "—"} ${DIRECTION_ARROW} ${
											(tx.to_account_id && accountName.get(tx.to_account_id)) ?? "—"
										}`
									: (cat?.name ?? "—");
								/*
									D9: la nota; senza nota il conto, solo guardando tutti i
									conti. Un trasferimento senza nota ha una riga sola: i conti
									li dice già il titolo.
								*/
								const subtitle =
									tx.notes ||
									(isTransfer || viewedAccountId ? undefined : accountName.get(tx.account_id));
								const receipts = attachmentCounts[tx.id] ?? 0;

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
										amount={
											<HideableAmount
												value={formatAmount(tx.amount, amountSign(tx, viewedAccountId), locale, currency)}
											/>
										}
									/>
								);
							})}
						</ListDay>
					))}
				</ListSheet>
			)}
		</section>
	);
}
