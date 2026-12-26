"use client";

import { useState } from "react";
import { flushSync } from "react-dom";
import { useI18n } from "./I18nProvider";
import { amountErrorMessage, amountInputMode, formatAmountInput, parseAmountInput } from "@/lib/amount";
import { currencyDecimals, currencySymbol, fill, formatNumber } from "@/lib/i18n/format";

interface PlanAmountCellProps {
	rowId: string;
	/** Il nome della voce, per il nome accessibile del campo. */
	name: string;
	/** L'importo salvato (o in salvataggio): il campo lo segue finché non ci si scrive. */
	amount: number;
	invalid: boolean;
	onCommit: (value: number) => void;
	onError: (message: string | null) => void;
}

/** L'importo scritto nella riga: si salva uscendo dal campo o con Invio. */
export default function PlanAmountCell({ rowId, name, amount, invalid, onCommit, onError }: PlanAmountCellProps) {
	const { t, locale, currency } = useI18n();
	// `null`: il campo mostra il valore salvato, coi centesimi: in colonna si confronta.
	const [draft, setDraft] = useState<string | null>(null);
	const decimals = currencyDecimals(currency);
	const atRest = formatNumber(amount, locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });

	function reset() {
		setDraft(null);
		onError(null);
	}

	function commit() {
		if (draft === null) return;
		const parsed = parseAmountInput(draft, locale, currency);
		if (parsed.status === "ok") {
			reset();
			onCommit(parsed.value);
		} else if (parsed.status === "empty") {
			reset();
		} else {
			onError(amountErrorMessage(parsed, t, locale, currency));
		}
	}

	return (
		<label
			data-invalid={invalid || undefined}
			className="field-ring flex items-center gap-2 h-11 px-3 rounded-inner bg-field cursor-text"
		>
			<span aria-hidden className="text-body text-muted">
				{currencySymbol(currency, locale)}
			</span>
			<input
				data-amount={rowId}
				type="text"
				inputMode={amountInputMode(currency)}
				autoComplete="off"
				aria-label={fill(t.plan.amountOf, { name })}
				aria-invalid={invalid || undefined}
				value={draft ?? atRest}
				onFocus={(e) => {
					if (draft !== null) return;
					// Cambiando il testo la selezione del Tab si perde: si rifà qui.
					flushSync(() => setDraft(formatAmountInput(amount, locale)));
					e.currentTarget.select();
				}}
				onChange={(e) => setDraft(e.target.value)}
				onBlur={commit}
				onKeyDown={(e) => {
					if (e.key === "Enter") e.currentTarget.blur();
					if (e.key === "Escape") {
						onError(null);
						setDraft(formatAmountInput(amount, locale));
					}
				}}
				className="w-full min-w-0 bg-transparent text-body text-right tabular-nums text-foreground outline-none"
			/>
		</label>
	);
}
