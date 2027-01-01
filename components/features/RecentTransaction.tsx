"use client";

import Button from "@/components/UI/Button";
import SectionTitle from "@/components/UI/SectionTitle";
import TextAction from "@/components/UI/TextAction";
import { useVisibleRows } from "@/lib/pending-deletion";
import { useUIStore } from "@/store/useUIStore";
import type { Transaction } from "@/types";
import { useI18n } from "./I18nProvider";
import TransactionSheet from "./TransactionSheet";

interface RecentTransactionProps {
	transactions: Transaction[];
	/** Quante ricevute ha ogni movimento, dalla stessa lettura (`withAttachmentCounts`). */
	attachmentCounts?: Record<string, number>;
	/** Per nominare i conti: il titolo di un trasferimento e il sottotitolo senza nota. */
	accounts?: { id: string; name: string }[];
	/**
	 * Il conto guardato in home, se uno solo: vedi `TransactionSheet`.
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
 * «Movimenti recenti»: gli ultimi cinque, sul foglio unico della v2 (D3),
 * lo stesso di Movimenti (`TransactionSheet`). Qui l'occhio della home copre
 * gli importi (`hideable`).
 */
export default function RecentTransaction({
	transactions: rows,
	attachmentCounts = {},
	accounts = [],
	viewedAccountId = null,
	className = "",
}: RecentTransactionProps) {
	const { openTransactionModal } = useUIStore();
	const { t } = useI18n();
	const transactions = useVisibleRows(rows);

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
				<TransactionSheet
					transactions={transactions}
					attachmentCounts={attachmentCounts}
					accounts={accounts}
					viewedAccountId={viewedAccountId}
					hideable
				/>
			)}
		</section>
	);
}
