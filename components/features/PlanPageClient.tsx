"use client";

import { useState } from "react";
import type { MonthPlan } from "@/app/(main)/pianifica/plan-data";
import { useI18n } from "./I18nProvider";
import PlanAddSheet from "./PlanAddSheet";
import PlanEmpty from "./PlanEmpty";
import PlanGroup from "./PlanGroup";
import PlanResult from "./PlanResult";
import PlanRowSheet from "./PlanRowSheet";
import { planSummary, type PlanRow, type PlanSide } from "@/lib/plan";

type Sheet = { kind: "row"; row: PlanRow } | { kind: "add"; side: PlanSide };

/**
 * Il piano del mese e i suoi pannelli. Anche il mese vuoto sta qui: il pannello aperto da
 * «Inizia da zero» resta montato quando la prima riga arriva nella pagina.
 */
export default function PlanPageClient({ month, rows, previous, categories }: MonthPlan & { month: string }) {
	const { t } = useI18n();
	const [sheet, setSheet] = useState<Sheet | null>(null);
	const close = () => setSheet(null);
	const summary = planSummary(rows);

	const group = (side: PlanSide) => {
		const income = side === "soldi";
		return (
			<PlanGroup
				title={income ? t.plan.incomes : t.plan.items}
				rows={rows.filter((r) => r.side === side)}
				total={income ? summary.income : summary.planned}
				percent={income ? undefined : summary.rowPercent}
				totalPercent={income ? undefined : summary.plannedPercent}
				addLabel={income ? t.plan.addIncome : t.plan.addItem}
				onOpen={(row) => setSheet({ kind: "row", row })}
				onAdd={() => setSheet({ kind: "add", side })}
			/>
		);
	};

	return (
		<>
			{rows.length === 0 ? (
				<PlanEmpty month={month} previous={previous} onStart={() => setSheet({ kind: "add", side: "soldi" })} />
			) : (
				<div className="mt-6 flex flex-col gap-8 xl:grid xl:grid-cols-[minmax(0,1fr)_clamp(320px,100%-684px,420px)] xl:items-start">
					<div className="xl:col-start-2 xl:row-start-1 xl:sticky xl:top-9">
						<PlanResult summary={summary} month={month} />
					</div>
					<div className="flex flex-col gap-8 min-w-0 xl:col-start-1 xl:row-start-1">
						{group("soldi")}
						{group("voci")}
					</div>
				</div>
			)}
			{sheet?.kind === "row" && <PlanRowSheet key={sheet.row.id} month={month} row={sheet.row} rows={rows} onClose={close} />}
			{sheet?.kind === "add" && (
				<PlanAddSheet key={sheet.side} month={month} side={sheet.side} rows={rows} categories={categories} onClose={close} />
			)}
		</>
	);
}
