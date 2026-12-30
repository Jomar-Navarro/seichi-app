"use client";

import { CircleDashed, Plus } from "lucide-react";
import type { ReactNode } from "react";
import { useI18n } from "./I18nProvider";
import { PLAN_TONE } from "./PlanResult";
import { usePlanActualText } from "./usePlanActualText";
import CategoryIcon from "@/components/UI/CategoryIcon";
import CommandRow from "@/components/UI/CommandRow";
import SectionTitle from "@/components/UI/SectionTitle";
import ShareRow from "@/components/UI/ShareRow";
import { StoneGroup } from "@/components/UI/Surface";
import { fill, formatMoney, formatNumber, listNames } from "@/lib/i18n/format";
import type { PlanRow } from "@/lib/plan";
import type { SideActual } from "@/lib/plan-actuals";

/** Categorie con dei movimenti, ma senza una riga nel piano. */
export interface PlanOutside {
	amount: number;
	names: string[];
}

interface PlanGroupProps {
	title: string;
	rows: PlanRow[];
	total: number;
	/** `null` se il mese deve arrivare, o se i movimenti non si sono letti. */
	actual: SideActual | null;
	outside: PlanOutside[];
	/** La parte di ogni voce; le entrate non ne hanno. */
	percent?: Map<string, number | null>;
	/** La parte di tutte le voci insieme. */
	totalPercent?: number | null;
	addLabel: string;
	onOpen: (row: PlanRow) => void;
	onAdd: () => void;
	/** La forma a tabella dello stesso elenco: si vede quando il posto c'è. */
	table: ReactNode;
	/** Perché una riga appena aggiunta non si è salvata. */
	error?: string;
}

/** Uno dei due elenchi del piano: le righe si toccano, sotto c'è il totale e in fondo si aggiunge. */
export default function PlanGroup({
	title,
	rows,
	total,
	actual,
	outside,
	percent,
	totalPercent,
	addLabel,
	onOpen,
	onAdd,
	table,
	error,
}: PlanGroupProps) {
	const { t, locale, currency } = useI18n();
	const actualText = usePlanActualText();
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });
	const planned = (value: number) => fill(t.plan.plannedAmount, { amount: money(value) });
	const share = (value: number | null | undefined) => (value == null ? undefined : formatNumber(value / 100, locale, { style: "percent" }));

	return (
		<section>
			<SectionTitle>{title}</SectionTitle>
			<div className="@min-[560px]:hidden">
				<StoneGroup>
					{rows.map((row) => {
						const income = row.side === "soldi";
						const said = actual && actualText(row, actual);
						return (
							<ShareRow
								key={row.id}
								icon={
									row.category_id ? (
										<CategoryIcon name={row.icon} />
									) : (
										<span className="w-5.5 h-5.5 flex items-center justify-center">
											<span className="w-2.5 h-2.5 rounded-full bg-current" />
										</span>
									)
								}
								tone={PLAN_TONE[row.type]}
								title={row.label}
								amount={said ? said.amount : money(row.amount)}
								share={said?.share}
								caption={said ? planned(row.amount) : income ? undefined : t.plan.kinds[row.type]}
								captionEnd={
									said ? said.note && <span className={said.warn ? "text-aka-ink" : ""}>{said.note}</span> : share(percent?.get(row.id))
								}
								captionBelow={said?.trip ?? undefined}
								onClick={() => onOpen(row)}
							/>
						);
					})}
					{outside.map((o) => (
						<ShareRow
							key={o.names.join()}
							icon={<CircleDashed size={22} strokeWidth={1.5} />}
							tone="kiri"
							title={t.plan.outside}
							amount={money(o.amount)}
							caption={listNames(o.names, locale)}
						/>
					))}
					<div className="flex flex-col gap-1.5 px-5 py-4 tabular-nums">
						<p className="flex items-baseline justify-between gap-2 text-body font-semibold">
							<span>{t.plan.total}</span>
							<span className="whitespace-nowrap">{money(actual ? actual.total : total)}</span>
						</p>
						{actual ? (
							<p className="text-caption text-muted">{planned(total)}</p>
						) : (
							totalPercent != null && <p className="text-right text-caption text-muted">{share(totalPercent)}</p>
						)}
					</div>
					<CommandRow icon={<Plus size={22} strokeWidth={1.5} />} label={addLabel} trailing="none" onClick={onAdd} />
				</StoneGroup>
			</div>
			<div className="hidden @min-[560px]:block">{table}</div>
			{error && (
				<p role="alert" className="mt-2 text-note text-aka-ink">
					{error}
				</p>
			)}
		</section>
	);
}
