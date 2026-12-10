"use client";

import { ListRow, ListRows, ListSheet } from "@/components/UI/List";
import LoadError from "@/components/UI/LoadError";
import SectionTitle from "@/components/UI/SectionTitle";
import { GOAL_ICON_MAP } from "@/lib/goal-icons";
import { ICON_MAP } from "@/lib/icon-map";
import { formatDate } from "@/lib/i18n/format";
import { DIRECTION_ARROW, amountSign, formatAmount } from "@/lib/transaction-utils";
import { useUIStore } from "@/store/useUIStore";
import type { Account, Transaction } from "@/types";
import { useI18n } from "./I18nProvider";
import { TONE } from "./TransactionSheet";

/**
 * I versamenti recenti a tutti gli obiettivi, accanto alla lista da 1280 (#261,
 * scelta di Jomar sul mockup; 30h): è ciò che `/risparmi` mostra a destra
 * finché non si apre un obiettivo.
 *
 * Sono i movimenti `risparmio`, le righe di Movimenti (D3): il tocco apre il
 * movimento, il segno e il colore sono quelli della lista (`amountSign`,
 * `TONE`). Il giorno sta nel sottotitolo, non in un titolo di giorno: in una
 * colonna da cinque righe un titolo per riga sarebbe più alto delle righe.
 * Dopo il giorno la destinazione, o il conto da cui il denaro è partito.
 *
 * Dove e quando si vede lo decide la pagina.
 */
export default function RecentDeposits({
	transactions,
	accounts,
}: {
	/** `null`: la lettura è fallita (#124), non è un elenco vuoto. */
	transactions: Transaction[] | null;
	accounts: Pick<Account, "id" | "name">[];
}) {
	const { locale, t, currency } = useI18n();
	const { openEditModal } = useUIStore();
	const accountName = new Map(accounts.map((a) => [a.id, a.name]));

	/** «20 nov → Conto risparmio», o «20 nov · Conto corrente» se il denaro non si è spostato. */
	const subtitle = (tx: Transaction) => {
		const day = formatDate(tx.date.slice(0, 10), locale, { day: "numeric", month: "short" });
		const to = tx.to_account_id ? accountName.get(tx.to_account_id) : undefined;
		if (to) return `${day} ${DIRECTION_ARROW} ${to}`;
		const from = accountName.get(tx.account_id);
		return from ? `${day} · ${from}` : day;
	};

	return (
		// 10 sopra: il titolo sta sulla linea di «Obiettivi», al centro dei suoi 44.
		<section aria-labelledby="versamenti-recenti-titolo" className="pt-2.5">
			<SectionTitle id="versamenti-recenti-titolo">{t.goals.recentDeposits}</SectionTitle>
			{transactions === null ? (
				<LoadError variant="group" message={t.goals.depositsLoadError} />
			) : transactions.length === 0 ? (
				<p className="px-1 text-note text-muted">{t.goals.noDeposits}</p>
			) : (
				<ListSheet>
					<ListRows>
						{transactions.map((tx) => {
							const cat = tx.categories;
							// Lo stesso ordine di `TransactionSheet`: la stessa riga trova la stessa icona.
							const Icon = cat ? (ICON_MAP[cat.icon] ?? GOAL_ICON_MAP[cat.icon]) : null;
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
									title={cat?.name ?? "—"}
									subtitle={subtitle(tx)}
									amount={formatAmount(tx.amount, amountSign(tx, null), locale, currency)}
								/>
							);
						})}
					</ListRows>
				</ListSheet>
			)}
		</section>
	);
}
