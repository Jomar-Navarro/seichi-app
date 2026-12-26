"use client";

import { useId } from "react";
import { applyPlanBudgets } from "@/app/(main)/pianifica/actions";
import { useI18n } from "./I18nProvider";
import { PlanError, usePlanAction } from "./PlanRowSheet";
import BottomSheetShell from "@/components/UI/BottomSheetShell";
import Button from "@/components/UI/Button";
import SaveButton from "@/components/UI/SaveButton";
import { clientClock } from "@/lib/dates";
import { fill, formatDate, formatMoney, listNames } from "@/lib/i18n/format";
import { budgetComparison, type BudgetChange, type PlanBudget, type PlanRow } from "@/lib/plan";

interface PlanBudgetSheetProps {
	month: string;
	/** Il mese di oggi per il browser, `YYYY-MM`. */
	currentMonth: string;
	rows: PlanRow[];
	limits: PlanBudget[];
	onClose: () => void;
}

/** La conferma di «Usa come budget»: che cosa cambia, categoria per categoria. */
export default function PlanBudgetSheet({ month, currentMonth, rows, limits, onClose }: PlanBudgetSheetProps) {
	const { t, locale, currency } = useI18n();
	const titleId = useId();
	const { stage, error, run } = usePlanAction(onClose);
	const { changes, left } = budgetComparison(rows, limits);
	const changed = changes.filter((c) => c.kind !== "same");
	const nothing = changed.length === 0 && stage === "idle";
	const name = formatDate(`${month}-01`, locale, { month: "long" });
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });

	const value = (c: BudgetChange) => {
		if (c.before === null) return fill(t.plan.budgetNew, { amount: money(c.amount) });
		if (c.kind === "same") return fill(t.plan.budgetSame, { amount: money(c.amount) });
		return `${money(c.before.amount)} → ${money(c.amount)}`;
	};

	const submit = () =>
		void run(
			() =>
				applyPlanBudgets(
					month,
					changed.map((c) => ({ categoryId: c.categoryId, amount: c.amount })),
					clientClock(),
				),
			t.plan.budgetsSaved,
		);

	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			<div className="flex flex-col gap-1 pb-4">
				<h2 id={titleId} className="text-section text-foreground">
					{fill(t.plan.budgetTitle, { month: name })}
				</h2>
				<p className="text-note text-muted">{month === currentMonth ? t.plan.budgetNow : fill(t.plan.budgetFrom, { month: name })}</p>
			</div>

			<ul>
				{changes.map((c) => (
					<li key={c.categoryId} className="flex flex-col gap-0.5 py-3 border-t border-line">
						<span className="flex items-baseline justify-between gap-3 text-body">
							<span className="min-w-0 wrap-break-word font-medium text-foreground">{c.name}</span>
							<span className="shrink-0 tabular-nums whitespace-nowrap text-foreground">{value(c)}</span>
						</span>
						{c.before && c.before.period !== "mensile" && (
							<span className="text-caption text-muted">
								{fill(c.before.period === "settimanale" ? t.plan.wasWeekly : t.plan.wasYearly, { amount: money(c.before.amount) })}
							</span>
						)}
					</li>
				))}
			</ul>

			{left.length > 0 && (
				<p className="pt-2 text-caption text-muted">
					{fill(t.plan.notBudgets, {
						names: listNames(
							left.map((l) => `${l.name} (${t.plan.notBudgetKinds[l.type === null || l.type === "spesa" ? "free" : l.type]})`),
							locale,
						),
					})}
				</p>
			)}

			<div className="mt-4 flex flex-col gap-3">
				{nothing ? (
					<>
						<p className="text-note text-center text-muted">{t.plan.noBudgetChanges}</p>
						<Button variant="secondary" onClick={onClose}>
							{t.common.close}
						</Button>
					</>
				) : (
					<>
						{error && <PlanError>{error}</PlanError>}
						<SaveButton stage={stage} label={t.plan.useAsBudget} savingLabel={t.common.saving} onClick={submit} />
						<Button variant="secondary" onClick={onClose} disabled={stage !== "idle"}>
							{t.common.cancel}
						</Button>
					</>
				)}
			</div>
		</BottomSheetShell>
	);
}
