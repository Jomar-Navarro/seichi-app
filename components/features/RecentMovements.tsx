"use client";

import { useRef } from "react";
import CategoryIcon from "@/components/UI/CategoryIcon";
import { ListRow, ListRows, ListSheet } from "@/components/UI/List";
import LoadError from "@/components/UI/LoadError";
import { useInkDrop } from "@/components/UI/useInkDrop";
import SectionTitle from "@/components/UI/SectionTitle";
import { formatDate } from "@/lib/i18n/format";
import { DIRECTION_ARROW, amountSign, formatAmount, movementDetail } from "@/lib/transaction-utils";
import { useVisibleRows } from "@/lib/pending-deletion";
import type { Account, Transaction } from "@/types";
import { useI18n } from "./I18nProvider";
import { useOpenMovement } from "./useOpenMovement";
import { TONE } from "./TransactionSheet";

interface RecentMovementsProps {
	/**
	 * Quali movimenti sono: i versamenti agli obiettivi, accanto alla lista da
	 * 1280 (#261, 30h), o gli acquisti e le vendite di Investimenti (30i). Decide
	 * le parole e il sottotitolo, che vanno insieme: un titolo con la frase
	 * d'errore dell'altro direbbe che manca una cosa che c'è.
	 */
	kind: "deposits" | "investments";
	/** `null`: la lettura è fallita (#124), non è un elenco vuoto. */
	transactions: Transaction[] | null;
	accounts: Pick<Account, "id" | "name">[];
	/** Il conto guardato, se uno solo: il suo nome non si ripete a ogni riga (D9). */
	viewedAccountId?: string | null;
	className?: string;
}

/**
 * Gli ultimi movimenti di una sezione, accanto a ciò che la sezione somma.
 *
 * Sono le righe di Movimenti (D3): il tocco apre il movimento, il segno e il
 * colore sono quelli della lista (`amountSign`, `TONE`). Il giorno sta nel
 * sottotitolo, non in un titolo di giorno: in cinque righe un titolo per riga
 * sarebbe più alto delle righe.
 *
 * Dove, quando e quali si vedono lo decide la pagina.
 */
/** Lo stesso array vuoto a ogni render: `useInkDrop` riconosce le righe nuove dall'identità. */
const NO_ROWS: Transaction[] = [];

export default function RecentMovements({
	kind,
	transactions: rows,
	accounts,
	viewedAccountId = null,
	className = "",
}: RecentMovementsProps) {
	const { locale, t, currency } = useI18n();
	const openMovement = useOpenMovement();
	const visible = useVisibleRows(rows ?? NO_ROWS);
	const transactions = rows && visible;
	const accountName = new Map(accounts.map((a) => [a.id, a.name]));
	// La riga appena salvata si posa con la goccia, e la lista fa posto (29c, #281).
	const sheetRef = useRef<HTMLDivElement>(null);
	useInkDrop(visible, sheetRef);
	const titleId = `recent-${kind}-title`;
	const text =
		kind === "deposits"
			? { title: t.goals.recentDeposits, error: t.goals.depositsLoadError, empty: t.goals.noDeposits }
			: { title: t.investments.recent, error: t.investments.recentLoadError, empty: t.investments.noRecent };

	/**
	 * «21 nov · PAC mensile», «20 nov → Conto risparmio», «20 nov · Conto corrente».
	 * Un versamento dice dove è andato il denaro, non la nota: la sua domanda è
	 * quanto si è messo via e dove (#261).
	 */
	const subtitle = (tx: Transaction) => {
		const day = formatDate(tx.date.slice(0, 10), locale, { day: "numeric", month: "short" });
		const detail = movementDetail(kind === "deposits" ? { ...tx, notes: null } : tx, accountName, viewedAccountId);
		if (!detail) return day;
		return detail.startsWith(DIRECTION_ARROW) ? `${day} ${detail}` : `${day} · ${detail}`;
	};

	return (
		<section aria-labelledby={titleId} className={className}>
			<SectionTitle id={titleId}>{text.title}</SectionTitle>
			{transactions === null ? (
				<LoadError variant="group" message={text.error} />
			) : transactions.length === 0 ? (
				<p className="px-1 text-note text-muted">{text.empty}</p>
			) : (
				<ListSheet containerRef={sheetRef}>
					<ListRows>
						{transactions.map((tx) => (
							<ListRow
								key={tx.id}
								rowKey={tx.id}
								onClick={() => openMovement(tx)}
								tone={TONE[tx.type] ?? "neutral"}
								icon={<CategoryIcon name={tx.categories?.icon} />}
								title={tx.categories?.name ?? t.common.uncategorized}
								subtitle={subtitle(tx)}
								amount={formatAmount(tx.amount, amountSign(tx, viewedAccountId), locale, currency)}
							/>
						))}
					</ListRows>
				</ListSheet>
			)}
		</section>
	);
}
