"use client";

import { ListPlus } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useState } from "react";
import { fillPlan, type FillResult } from "@/app/(main)/pianifica/actions";
import { useI18n } from "./I18nProvider";
import { PlanError } from "./PlanRowSheet";
import { announce } from "@/components/UI/Announcer";
import CommandRow from "@/components/UI/CommandRow";
import { logClientError } from "@/lib/client-errors";
import { fill, formatDate, listNames, plural } from "@/lib/i18n/format";

interface Outcome {
	month: string;
	error?: string;
	notes: string[];
}

/**
 * «Compila». Lo stato sta nella pagina e non nella riga: compilando un mese vuoto la riga si
 * smonta, e ciò che c'è da dire deve restare. L'esito è legato al suo mese.
 */
export function usePlanFill(month: string) {
	const { t, locale } = useI18n();
	const [busy, setBusy] = useState(false);
	const [outcome, setOutcome] = useState<Outcome | null>(null);
	const name = formatDate(`${month}-01`, locale, { month: "long" });

	function notesOf({ added = 0, skipped = [], sources = 0 }: FillResult): string[] {
		const notes: string[] = [];
		if (added === 0 && sources > 0) notes.push(fill(t.plan.nothingMissing, { month: name }));
		if (added === 0 && sources === 0) notes.push(fill(t.plan.nothingToFill, { month: name }));
		if (skipped.length) notes.push(fill(t.plan.skipped, { names: listNames(skipped, locale) }));
		return notes;
	}

	async function run() {
		setBusy(true);
		setOutcome(null);
		try {
			const result = await fillPlan(month);
			if (result.error) setOutcome({ month, error: result.error, notes: [] });
			else {
				const notes = notesOf(result);
				announce([...(result.added ? [plural(t.plan.filledCount, result.added, locale)] : []), ...notes].join(" "));
				setOutcome({ month, notes });
			}
		} catch (e) {
			unstable_rethrow(e);
			logClientError("[pianifica] compilazione:", e);
			setOutcome({ month, error: t.common.genericError, notes: [] });
		} finally {
			setBusy(false);
		}
	}

	/** Svuotato il piano, «Non manca niente» sarebbe falso. */
	return { busy, outcome: outcome?.month === month ? outcome : null, run, forget: () => setOutcome(null) };
}

export default function PlanFillRow({ subtitle, busy, onClick }: { subtitle: string; busy: boolean; onClick: () => void }) {
	const { t } = useI18n();
	return (
		<CommandRow
			icon={<ListPlus size={22} strokeWidth={1.5} />}
			label={t.plan.fill}
			subtitle={subtitle}
			trailing="none"
			onClick={onClick}
			disabled={busy}
			wrap
		/>
	);
}

export function PlanFillOutcome({ outcome }: { outcome: ReturnType<typeof usePlanFill>["outcome"] }) {
	return (
		<div className="flex flex-col gap-1 empty:hidden">
			{outcome?.notes.map((note) => (
				<p key={note} className="text-note text-center text-muted">
					{note}
				</p>
			))}
			{outcome?.error && <PlanError>{outcome.error}</PlanError>}
		</div>
	);
}
