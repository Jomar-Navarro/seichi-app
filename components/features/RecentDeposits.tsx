"use client";

import { Fragment } from "react";
import { ListRow, ListSheet } from "@/components/UI/List";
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
 * I versamenti recenti agli obiettivi, accanto alla griglia da 1280 (#261,
 * scheda `computer.md` §6, scelta di Jomar sul mockup): con due obiettivi la
 * pagina era una riga corta e il vuoto sotto.
 *
 * Sono i movimenti `risparmio`, le righe di Movimenti (D3): il tocco apre il
 * movimento, il segno e il colore sono quelli della lista (`amountSign`,
 * `TONE`). Il giorno sta nel sottotitolo, non in un titolo di giorno: in una
 * colonna da cinque righe un titolo per riga sarebbe più alto delle righe.
 * Dopo il giorno la destinazione, o il conto da cui il denaro è partito.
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

	return (
		<section aria-labelledby="versamenti-recenti-titolo" className="hidden xl:block w-90 shrink-0">
			<SectionTitle id="versamenti-recenti-titolo">{t.goals.recentDeposits}</SectionTitle>
			{transactions === null ? (
				<LoadError variant="group" message={t.goals.depositsLoadError} />
			) : transactions.length === 0 ? (
				<p className="px-1 text-note text-muted">{t.goals.noDeposits}</p>
			) : (
				<ListSheet>
					{transactions.map((tx, i) => {
						const cat = tx.categories;
						// Lo stesso ordine di `TransactionSheet`: la stessa riga trova la stessa icona.
						const Icon = cat ? (ICON_MAP[cat.icon] ?? GOAL_ICON_MAP[cat.icon]) : null;
						const toName = tx.to_account_id ? accountName.get(tx.to_account_id) : null;
						const where = toName ? `${DIRECTION_ARROW} ${toName}` : accountName.get(tx.account_id);
						const day = formatDate(tx.date.slice(0, 10), locale);
						return (
							<Fragment key={tx.id}>
							{/* La linea fra le righe, come in un giorno di Movimenti (`ListDay`). */}
							{i > 0 && <div aria-hidden className="h-px ml-14 bg-line" />}
							<ListRow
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
								subtitle={where ? `${day} · ${where}` : day}
								amount={formatAmount(tx.amount, amountSign(tx, null), locale, currency)}
							/>
							</Fragment>
						);
					})}
				</ListSheet>
			)}
		</section>
	);
}
