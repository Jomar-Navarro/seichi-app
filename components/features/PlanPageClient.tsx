"use client";

import { unstable_rethrow } from "next/navigation";
import { startTransition, useEffect, useOptimistic, useRef, useState } from "react";
import { removePlanRow, savePlanRow } from "@/app/(main)/pianifica/actions";
import type { MonthPlan, PlanCategory } from "@/app/(main)/pianifica/plan-data";
import { useI18n } from "./I18nProvider";
import PlanAddSheet from "./PlanAddSheet";
import PlanBudgetSheet from "./PlanBudgetSheet";
import PlanEmpty from "./PlanEmpty";
import PlanFillRow, { PlanFillOutcome, usePlanFill } from "./PlanFillRow";
import PlanGroup from "./PlanGroup";
import PlanResult from "./PlanResult";
import PlanRowSheet from "./PlanRowSheet";
import PlanTable from "./PlanTable";
import { useClientToday } from "./useClientNow";
import { StoneGroup } from "@/components/UI/Surface";
import { logClientError } from "@/lib/client-errors";
import { fill, formatDate } from "@/lib/i18n/format";
import { planSummary, withRow, type PlanRow, type PlanSide } from "@/lib/plan";
import { newUuid } from "@/lib/uuid";

type Sheet = { kind: "row"; row: PlanRow } | { kind: "add"; side: PlanSide } | { kind: "budget" };
type Change = { row: PlanRow } | { remove: string };
type Patch = Partial<Pick<PlanRow, "label" | "type" | "amount">>;

/**
 * Il piano del mese e i suoi pannelli. Anche il mese vuoto sta qui: il pannello aperto da
 * «Inizia da zero» resta montato quando la prima riga arriva nella pagina.
 */
export default function PlanPageClient({ month, rows, previous, categories, limits }: MonthPlan & { month: string }) {
	const { t, locale } = useI18n();
	const filling = usePlanFill(month);
	// Il mese di oggi lo dice il browser: finché non c'è, né limiti né «Usa come budget».
	const currentMonth = useClientToday()?.slice(0, 7) ?? null;
	const current = currentMonth !== null && month >= currentMonth ? currentMonth : null;
	const shownLimits = (current && limits) || [];
	const [sheet, setSheet] = useState<Sheet | null>(null);
	// Le righe come saranno: il risultato non aspetta il server.
	const [shown, apply] = useOptimistic(rows, (all: PlanRow[], change: Change) =>
		"row" in change ? withRow(all, change.row) : all.filter((r) => r.id !== change.remove),
	);
	// Le righe libere nate nella tabella e non ancora salvate.
	const [drafts, setDrafts] = useState<PlanRow[]>([]);
	const [errors, setErrors] = useState<Record<string, string>>({});
	const [addErrors, setAddErrors] = useState<Partial<Record<PlanSide, string>>>({});
	/** Il campo da prendere appena la sua riga compare. */
	const wanted = useRef<string | null>(null);
	const close = () => setSheet(null);
	const summary = planSummary(shown);
	const draftIds = new Set(drafts.map((d) => d.id));

	useEffect(() => {
		if (!wanted.current) return;
		const field = document.querySelector<HTMLInputElement>(wanted.current);
		if (!field) return;
		wanted.current = null;
		field.focus();
		field.select();
	});

	function setRowError(id: string, message: string | null) {
		setErrors((all) => {
			const next = { ...all };
			if (message) next[id] = message;
			else delete next[id];
			return next;
		});
	}

	function save(row: PlanRow, notSaved = t.plan.notSaved) {
		const draft = draftIds.has(row.id);
		const added = !draft && !rows.some((r) => r.id === row.id);
		setRowError(row.id, null);
		setAddErrors((all) => ({ ...all, [row.side]: undefined }));
		startTransition(async () => {
			apply({ row });
			const failed = (cause?: string) => {
				// Una riga nuova sparisce con la sua frase: il motivo va sotto il gruppo.
				if (added) setAddErrors((all) => ({ ...all, [row.side]: cause ?? t.common.genericError }));
				else setRowError(row.id, draft ? (cause ?? t.common.genericError) : notSaved);
			};
			try {
				const result = await savePlanRow({
					month,
					id: row.id,
					categoryId: row.category_id,
					name: row.label,
					type: row.type,
					amount: row.amount,
				});
				if (result.error) failed(result.error);
				else if (draft) startTransition(() => setDrafts((all) => all.filter((d) => d.id !== row.id)));
			} catch (e) {
				unstable_rethrow(e);
				logClientError("[pianifica] salvataggio", e);
				failed();
			}
		});
	}

	function change(id: string, patch: Patch) {
		const current = shown.find((r) => r.id === id);
		const base = current ?? drafts.find((r) => r.id === id);
		if (!base) return;
		const next = { ...base, ...patch };
		if (draftIds.has(id)) setDrafts((all) => all.map((d) => (d.id === id ? next : d)));
		if (!next.label.trim()) return;
		if (!current || current.amount !== next.amount || current.label !== next.label || current.type !== next.type) {
			save(next, patch.amount === undefined ? t.plan.notSavedRow : undefined);
		}
	}

	function remove(id: string) {
		setDrafts((all) => all.filter((d) => d.id !== id));
		setRowError(id, null);
		if (!shown.some((r) => r.id === id)) return;
		startTransition(async () => {
			apply({ remove: id });
			try {
				const result = await removePlanRow(month, id);
				if (result.error) setRowError(id, result.error);
			} catch (e) {
				unstable_rethrow(e);
				logClientError("[pianifica] rimozione", e);
				setRowError(id, t.common.genericError);
			}
		});
	}

	function pick(side: PlanSide, category: PlanCategory | null) {
		const row: PlanRow = {
			id: newUuid(),
			side,
			type: category?.type ?? (side === "soldi" ? "entrata" : "spesa"),
			category_id: category?.id ?? null,
			label: category?.name ?? "",
			icon: category?.icon ?? null,
			amount: 0,
			position: shown.length,
		};
		if (category) {
			wanted.current = `[data-amount="${row.id}"]`;
			save(row);
		} else {
			wanted.current = `[data-name="${row.id}"]`;
			setDrafts((all) => [...all, row]);
		}
	}

	const group = (side: PlanSide) => {
		const income = side === "soldi";
		const title = income ? t.plan.incomes : t.plan.items;
		const addLabel = income ? t.plan.addIncome : t.plan.addItem;
		const saved = shown.filter((r) => r.side === side);
		const total = income ? summary.income : summary.planned;
		const percent = income ? undefined : summary.rowPercent;
		const totalPercent = income ? undefined : summary.plannedPercent;
		return (
			<PlanGroup
				title={title}
				rows={saved}
				total={total}
				percent={percent}
				totalPercent={totalPercent}
				addLabel={addLabel}
				error={addErrors[side]}
				onOpen={(row) => setSheet({ kind: "row", row })}
				onAdd={() => setSheet({ kind: "add", side })}
				table={
					<PlanTable
						title={title}
						side={side}
						rows={[...saved, ...drafts.filter((d) => d.side === side && !saved.some((r) => r.id === d.id))]}
						planRows={shown}
						limits={shownLimits}
						categories={categories}
						total={total}
						percent={percent}
						totalPercent={totalPercent}
						addLabel={addLabel}
						errors={errors}
						draftIds={draftIds}
						onChange={change}
						onRemove={remove}
						onPick={(category) => pick(side, category)}
					/>
				}
			/>
		);
	};

	return (
		<>
			{shown.length === 0 && drafts.length === 0 ? (
				<PlanEmpty
					month={month}
					previous={previous}
					onStart={() => setSheet({ kind: "add", side: "soldi" })}
					fillRow={
						<PlanFillRow
							subtitle={fill(t.plan.fillSubtitle, { month: formatDate(`${month}-01`, locale, { month: "long" }) })}
							busy={filling.busy}
							onClick={() => void filling.run()}
						/>
					}
				/>
			) : (
				<div className="mt-6 flex flex-col gap-8 xl:grid xl:grid-cols-[minmax(0,1fr)_clamp(320px,100%-684px,420px)] xl:items-start">
					<div className="xl:col-start-2 xl:row-start-1 xl:sticky xl:top-9">
						<PlanResult
							summary={summary}
							month={month}
							onUseAsBudget={
								current && limits && shown.some((r) => r.type === "spesa" && r.category_id !== null && r.amount > 0)
									? () => setSheet({ kind: "budget" })
									: undefined
							}
						/>
					</div>
					<div className="@container flex flex-col gap-8 min-w-0 xl:col-start-1 xl:row-start-1">
						{group("soldi")}
						{group("voci")}
						<div className="flex flex-col gap-2">
							<StoneGroup>
								<PlanFillRow subtitle={t.plan.fillNote} busy={filling.busy} onClick={() => void filling.run()} />
							</StoneGroup>
							<PlanFillOutcome outcome={filling.outcome} />
						</div>
					</div>
				</div>
			)}
			{shown.length === 0 && drafts.length === 0 && (
				<div className="mt-3 xl:max-w-2xl">
					<PlanFillOutcome outcome={filling.outcome} />
				</div>
			)}
			{sheet?.kind === "budget" && current && limits && (
				<PlanBudgetSheet month={month} currentMonth={current} rows={shown} limits={limits} onClose={close} />
			)}
			{sheet?.kind === "row" && (
				<PlanRowSheet key={sheet.row.id} month={month} row={sheet.row} rows={shown} limits={shownLimits} onClose={close} />
			)}
			{sheet?.kind === "add" && (
				<PlanAddSheet key={sheet.side} month={month} side={sheet.side} rows={shown} categories={categories} onClose={close} />
			)}
		</>
	);
}
