"use client";

import { Plus } from "lucide-react";
import { useI18n } from "./I18nProvider";
import { PLAN_TONE } from "./PlanResult";
import CategoryIcon from "@/components/UI/CategoryIcon";
import CommandRow from "@/components/UI/CommandRow";
import SectionTitle from "@/components/UI/SectionTitle";
import ShareRow from "@/components/UI/ShareRow";
import { StoneGroup } from "@/components/UI/Surface";
import { formatMoney, formatNumber } from "@/lib/i18n/format";
import type { PlanRow } from "@/lib/plan";

interface PlanGroupProps {
	title: string;
	rows: PlanRow[];
	total: number;
	/** La parte di ogni voce; le entrate non ne hanno. */
	percent?: Map<string, number | null>;
	/** La parte di tutte le voci insieme. */
	totalPercent?: number | null;
	addLabel: string;
	onOpen: (row: PlanRow) => void;
	onAdd: () => void;
}

/** Uno dei due elenchi del piano: le righe si toccano, sotto c'è il totale e in fondo si aggiunge. */
export default function PlanGroup({ title, rows, total, percent, totalPercent, addLabel, onOpen, onAdd }: PlanGroupProps) {
	const { t, locale, currency } = useI18n();
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });
	const share = (value: number | null | undefined) => (value == null ? undefined : formatNumber(value / 100, locale, { style: "percent" }));

	return (
		<section>
			<SectionTitle>{title}</SectionTitle>
			<StoneGroup>
				{rows.map((row) => {
					const income = row.side === "soldi";
					return (
						<ShareRow
							key={row.id}
							icon={
								row.category_id ? (
									<CategoryIcon name={row.icon} />
								) : (
									<span className="w-[22px] h-[22px] flex items-center justify-center">
										<span className="w-2.5 h-2.5 rounded-full bg-current" />
									</span>
								)
							}
							tone={PLAN_TONE[row.type]}
							title={row.label}
							amount={money(row.amount)}
							caption={income ? undefined : t.plan.kinds[row.type]}
							captionEnd={share(percent?.get(row.id))}
							onClick={() => onOpen(row)}
						/>
					);
				})}
				<div className="flex flex-col gap-1.5 px-5 py-4 tabular-nums">
					<p className="flex items-baseline justify-between gap-2 text-body font-semibold">
						<span>{t.plan.total}</span>
						<span className="whitespace-nowrap">{money(total)}</span>
					</p>
					{totalPercent != null && <p className="text-right text-caption text-muted">{share(totalPercent)}</p>}
				</div>
				<CommandRow icon={<Plus size={22} strokeWidth={1.5} />} label={addLabel} trailing="none" onClick={onAdd} />
			</StoneGroup>
		</section>
	);
}
