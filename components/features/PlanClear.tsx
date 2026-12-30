"use client";

import { Trash2 } from "lucide-react";
import { useId, useRef, useState } from "react";
import { useI18n } from "./I18nProvider";
import Button from "@/components/UI/Button";
import CommandRow from "@/components/UI/CommandRow";
import ConfirmActions from "@/components/UI/ConfirmActions";
import { focusAfter } from "@/components/UI/focus-after";
import { fill, formatDate } from "@/lib/i18n/format";
import { scrollBehavior } from "@/lib/motion";

interface PlanClearProps {
	month: string;
	disabled: boolean;
	/** La domanda si apre: l'esito della volta prima non serve più. */
	onAsk: () => void;
	onClear: () => void;
}

/** «Svuota il piano»: la riga, e al suo posto la domanda che dice che cosa resta. */
export default function PlanClear({ month, disabled, onAsk, onClear }: PlanClearProps) {
	const { t, locale } = useI18n();
	const [confirming, setConfirming] = useState(false);
	const root = useRef<HTMLDivElement>(null);
	const questionId = useId();
	// Il bottone toccato sparisce: il fuoco va al primo di ciò che compare.
	const show = (value: boolean) => {
		focusAfter(() => setConfirming(value), () => root.current?.querySelector("button"));
		// La domanda è più alta della riga, che sta in fondo: i bottoni nascerebbero sotto la barra.
		root.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
	};

	return (
		<div ref={root} data-plan-clear className="scroll-mb-32 lg:scroll-mb-8">
			{confirming ? (
				<div role="group" aria-labelledby={questionId} className="flex flex-col gap-4 px-5 py-4">
					<div id={questionId} className="flex flex-col gap-1">
						<p className="text-body font-medium">
							{fill(t.plan.clearQuestion, { month: formatDate(`${month}-01`, locale, { month: "long" }) })}
						</p>
						<p className="text-note text-muted">{t.plan.clearNote}</p>
					</div>
					<ConfirmActions>
						<Button variant="secondary" size="compact" onClick={() => show(false)} className="flex-1">
							{t.common.cancel}
						</Button>
						<Button variant="danger" size="compact" onClick={onClear} disabled={disabled} className="flex-1 whitespace-nowrap">
							{t.plan.clear}
						</Button>
					</ConfirmActions>
				</div>
			) : (
				<CommandRow
					icon={<Trash2 size={22} strokeWidth={1.5} />}
					label={t.plan.clear}
					trailing="none"
					tone="danger"
					onClick={() => {
						onAsk();
						show(true);
					}}
					disabled={disabled}
				/>
			)}
		</div>
	);
}
