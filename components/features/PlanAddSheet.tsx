"use client";

import { Fragment, useState } from "react";
import type { PlanCategory } from "@/app/(main)/pianifica/plan-data";
import { useI18n } from "./I18nProvider";
import { PlanAmountField, PlanError, PlanNameFields, usePlanAction, usePlanFields } from "./PlanRowSheet";
import Button from "@/components/UI/Button";
import CategoryIcon from "@/components/UI/CategoryIcon";
import SaveButton from "@/components/UI/SaveButton";
import StepSheet, { StepBody, useSteps, WizardFooter } from "@/components/UI/StepSheet";
import { PLAN_ITEM_TYPES, type PlanRow, type PlanSide, type PlanType } from "@/lib/plan";
import { newUuid } from "@/lib/uuid";

/* Per intero: lo scanner di Tailwind legge il testo, non il codice. */
const TYPE_ICON: Record<PlanType, string> = {
	entrata: "text-midori",
	spesa: "text-aka",
	abbonamento: "text-murasaki",
	risparmio: "text-kin",
	investimento: "text-ao",
};

interface PlanAddSheetProps {
	month: string;
	side: PlanSide;
	rows: PlanRow[];
	categories: PlanCategory[];
	onClose: () => void;
}

/** Aggiungere al piano, in due passi: che cosa, poi quanto. */
export default function PlanAddSheet({ month, side, rows, categories, onClose }: PlanAddSheetProps) {
	const { t } = useI18n();
	const income = side === "soldi";
	const { step, goTo, carrierRef } = useSteps("type");
	// Un id per apertura: la stessa richiesta mandata due volte scrive una riga sola.
	const [id] = useState(() => newUuid());
	const [category, setCategory] = useState<PlanCategory | null>(null);
	const fields = usePlanFields(null, income ? "entrata" : "spesa");
	const { stage, error, save } = usePlanAction(onClose);

	// La categoria di questa riga resta, o sparirebbe da sotto mentre si salva.
	const taken = new Set(rows.filter((r) => r.id !== id).map((r) => r.category_id));
	const types: readonly PlanType[] = income ? ["entrata"] : PLAN_ITEM_TYPES;
	const free = categories.filter((c) => !taken.has(c.id));

	const type: PlanType = category?.type ?? fields.kind;
	const valid = fields.amount !== null && (category !== null || fields.name.trim() !== "");
	const draft: PlanRow | null =
		fields.amount === null
			? null
			: {
					id,
					side,
					type,
					category_id: category?.id ?? null,
					label: category?.name ?? fields.name,
					icon: category?.icon ?? null,
					amount: fields.amount,
					position: rows.length,
				};

	const choose = (choice: PlanCategory | null) => {
		setCategory(choice);
		goTo("amount");
	};

	const submit = () => {
		if (!valid) return;
		void save({ month, id, categoryId: category?.id ?? null, name: fields.name, type, amount: fields.amount as number });
	};

	return (
		<StepSheet
			onClose={onClose}
			onBack={step === "amount" ? () => goTo("type") : undefined}
			title={step === "amount" && category ? category.name : income ? t.plan.addIncome : t.plan.addItem}
			subtitle={step === "amount" && category ? t.plan.kinds[category.type] : undefined}
			carrierRef={carrierRef}
		>
			{() =>
				step === "type" ? (
					<>
						<StepBody>
							{free.length > 0 && (
								<div className="surface-stone rounded-card overflow-hidden pb-1">
									{types.map((group) => {
										const list = free.filter((c) => c.type === group);
										if (list.length === 0) return null;
										const caption = group === "entrata" ? null : t.plan.groups[group];
										return (
											<div key={group} role="group" aria-label={caption ?? t.plan.incomes}>
												{caption && (
													<p aria-hidden className="px-5 pt-4 pb-1 text-caption text-muted">
														{caption}
													</p>
												)}
												{list.map((c, i) => (
													<Fragment key={c.id}>
														{i > 0 && <div aria-hidden className="ml-14 h-px bg-line" />}
														<button
															type="button"
															onClick={() => choose(c)}
															className="w-full min-h-12 px-5 py-2 flex items-center gap-3.5 text-left text-body font-medium text-foreground cursor-pointer hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
														>
															<span aria-hidden className={`shrink-0 flex ${TYPE_ICON[c.type]}`}>
																<CategoryIcon name={c.icon} />
															</span>
															<span className="min-w-0 truncate">{c.name}</span>
														</button>
													</Fragment>
												))}
											</div>
										);
									})}
								</div>
							)}
						</StepBody>
						<WizardFooter>
							<Button variant="secondary" onClick={() => choose(null)}>
								{t.plan.typeName}
							</Button>
						</WizardFooter>
					</>
				) : (
					<form
						className="flex-1 min-h-0 flex flex-col"
						onSubmit={(e) => {
							e.preventDefault();
							submit();
						}}
					>
						<StepBody>
							<div className="flex flex-col gap-4">
								{!category && <PlanNameFields fields={fields} income={income} autoFocus />}
								<PlanAmountField fields={fields} rows={rows} draft={draft} autoFocus={category !== null} />
							</div>
						</StepBody>
						<WizardFooter>
							{error && <PlanError>{error}</PlanError>}
							<SaveButton stage={stage} label={t.plan.add} savingLabel={t.common.saving} onClick={submit} disabled={!valid} />
						</WizardFooter>
					</form>
				)
			}
		</StepSheet>
	);
}
