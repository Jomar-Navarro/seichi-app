"use client";

import { Copy, Plus } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useState, type ReactNode } from "react";
import { copyPreviousPlan } from "@/app/(main)/pianifica/actions";
import type { MonthPlan } from "@/app/(main)/pianifica/plan-data";
import { useI18n } from "./I18nProvider";
import { PlanError } from "./PlanRowSheet";
import { announce } from "@/components/UI/Announcer";
import CommandRow from "@/components/UI/CommandRow";
import { StoneGroup } from "@/components/UI/Surface";
import { logClientError } from "@/lib/client-errors";
import { capitalize, fill, formatDate, plural } from "@/lib/i18n/format";
import { shiftMonth } from "@/lib/plan";

interface PlanEmptyProps {
	month: string;
	previous: MonthPlan["previous"];
	onStart: () => void;
	/** La riga «Compila», il cui stato sta nella pagina. */
	fillRow: ReactNode;
}

/** Un mese senza piano: si comincia da zero, o si copia quello prima. */
export default function PlanEmpty({ month, previous, onStart, fillRow }: PlanEmptyProps) {
	const { t, locale } = useI18n();
	const [busy, setBusy] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const name = (value: string) => formatDate(`${value}-01`, locale, { month: "long" });
	const before = name(shiftMonth(month, -1));

	async function copy() {
		setBusy(true);
		setError(null);
		try {
			const result = await copyPreviousPlan(month);
			if (result.error) setError(result.error);
			else announce(t.plan.copiedAnnounce);
		} catch (e) {
			unstable_rethrow(e);
			logClientError("[pianifica] copia:", e);
			setError(t.common.genericError);
		} finally {
			setBusy(false);
		}
	}

	return (
		<section data-plan-empty className="mt-8 flex flex-col gap-1 xl:max-w-2xl">
			<h2 className="text-section text-foreground">{fill(t.plan.emptyTitle, { month: capitalize(name(month)) })}</h2>
			<p className="text-note text-muted">{t.plan.emptyText}</p>
			<StoneGroup className="mt-3">
				<CommandRow
					icon={<Plus size={22} strokeWidth={1.5} />}
					label={t.plan.startEmpty}
					trailing="none"
					onClick={onStart}
					disabled={busy}
					wrap
				/>
				{previous && (
					<CommandRow
						icon={<Copy size={22} strokeWidth={1.5} />}
						label={fill(t.plan.copy, { month: before })}
						subtitle={fill(t.plan.copySubtitle, {
							incomes: plural(t.plan.incomeCount, previous.incomes, locale),
							items: plural(t.plan.itemCount, previous.items, locale),
							month: before,
						})}
						trailing="none"
						onClick={() => void copy()}
						disabled={busy}
						wrap
					/>
				)}
				{fillRow}
			</StoneGroup>
			{error && <PlanError>{error}</PlanError>}
		</section>
	);
}
