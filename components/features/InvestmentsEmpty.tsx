"use client";

import EmptyGroup from "@/components/UI/EmptyGroup";
import { fill } from "@/lib/i18n/format";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";

/**
 * Nessun investimento (30i): il gruppo dove starebbero le posizioni, e il
 * comando che ne crea una. Niente vetro con € 0,00.
 *
 * ⚠️ Con un conto scelto la frase parla di quel conto: «Nessun investimento
 * ancora» era falso per chi ne ha su un altro.
 */
export default function InvestmentsEmpty({ oneAccount, className }: { oneAccount: boolean; className?: string }) {
	const { t } = useI18n();
	const openTransactionModal = useUIStore((s) => s.openTransactionModal);

	return (
		<EmptyGroup
			className={className}
			title={oneAccount ? t.investments.emptyTitleAccount : t.investments.emptyTitle}
			// Il nome del tipo viene dalla stessa voce del pannello: le due schermate
			// non possono chiamarlo in due modi.
			description={fill(t.investments.emptyDescription, { type: t.transactionTypes.investimento.label })}
			actionLabel={t.nav.addTransaction}
			onAction={() => openTransactionModal()}
		/>
	);
}
