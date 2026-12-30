"use client";

import { X } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { removePlanRow, savePlanRow, type PlanRowInput } from "@/app/(main)/pianifica/actions";
import { useI18n } from "./I18nProvider";
import { usePlanActualText } from "./usePlanActualText";
import { announce } from "@/components/UI/Announcer";
import BottomSheetShell from "@/components/UI/BottomSheetShell";
import Button from "@/components/UI/Button";
import ConfirmActions from "@/components/UI/ConfirmActions";
import Field from "@/components/UI/Field";
import SaveButton, { SAVE_CHECK_MS, type SaveStage } from "@/components/UI/SaveButton";
import SelectField from "@/components/UI/SelectField";
import { amountErrorMessage, amountInputMode, formatAmountInput, parseAmountInput } from "@/lib/amount";
import { logClientError } from "@/lib/client-errors";
import { currencySymbol, fill, formatMoney } from "@/lib/i18n/format";
import { otherLimit, PLAN_ITEM_TYPES, planSummary, withRow, type PlanBudget, type PlanItemType, type PlanRow } from "@/lib/plan";
import type { SideActual } from "@/lib/plan-actuals";

/** Il nome di una riga, contato per code point come fa Postgres. */
const NAME_MAX = 50;

/** Salvataggio e rimozione: un gesto per volta, l'errore resta nel pannello. */
export function usePlanAction(onClose: () => void) {
	const { t } = useI18n();
	const [stage, setStage] = useState<SaveStage>("idle");
	const [error, setError] = useState<string | null>(null);
	const busy = useRef(false);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	async function run(action: () => Promise<{ error?: string }>, done: string) {
		if (busy.current) return;
		busy.current = true;
		setStage("saving");
		setError(null);
		let saved = false;
		try {
			const result = await action();
			if (result.error) {
				setError(result.error);
				return;
			}
			saved = true;
			announce(done);
			setStage("done");
			await new Promise((resolve) => setTimeout(resolve, SAVE_CHECK_MS));
			if (mounted.current) onClose();
		} catch (e) {
			unstable_rethrow(e);
			logClientError("[pianifica] salva:", e);
			setError(t.common.genericError);
		} finally {
			busy.current = false;
			if (!saved) setStage("idle");
		}
	}

	return { stage, error, run, save: (input: PlanRowInput) => run(() => savePlanRow(input), t.plan.savedAnnounce) };
}

/** «Limite attuale», detto allo stesso modo nella tabella e nel pannello. */
export function useLimitText() {
	const { t, locale, currency } = useI18n();
	return (limit: PlanBudget) => {
		const template =
			limit.period === "settimanale" ? t.plan.limitWeekly : limit.period === "annuale" ? t.plan.limitYearly : t.plan.limitMonthly;
		// Nella colonna stretta va a capo: il simbolo non si stacca dalla cifra.
		return fill(template, { amount: formatMoney(limit.amount, { locale, currency, decimals: 2 }).replace(" ", "\u00a0") });
	};
}

export function PlanError({ children }: { children: ReactNode }) {
	return (
		<p role="alert" className="text-note text-center text-aka-ink">
			{children}
		</p>
	);
}

/** I campi di una riga e ciò che se ne ricava: gli stessi per aggiungere e per modificare. */
export function usePlanFields(row: PlanRow | null, type: PlanRow["type"]) {
	const { t, locale, currency } = useI18n();
	const [name, setName] = useState(row?.label ?? "");
	const [kind, setKind] = useState<PlanRow["type"]>(row?.type ?? type);
	const [raw, setRaw] = useState(row ? formatAmountInput(row.amount, locale) : "");
	const parsed = parseAmountInput(raw, locale, currency);
	const amount = parsed.status === "ok" ? parsed.value : null;
	const amountError =
		parsed.status === "ok" || parsed.status === "empty" ? undefined : (amountErrorMessage(parsed, t, locale, currency) ?? undefined);
	return {
		name,
		setName: (value: string) => setName([...value].slice(0, NAME_MAX).join("")),
		kind,
		setKind,
		raw,
		setRaw,
		amount,
		amountError,
	};
}

type PlanFields = ReturnType<typeof usePlanFields>;

export function PlanNameFields({ fields, income, autoFocus }: { fields: PlanFields; income: boolean; autoFocus?: boolean }) {
	const { t } = useI18n();
	const length = [...fields.name].length;
	return (
		<>
			<Field
				label={t.plan.name}
				value={fields.name}
				onChange={(e) => fields.setName(e.target.value)}
				hint={length >= NAME_MAX ? `${length}/${NAME_MAX}` : undefined}
				autoFocus={autoFocus}
				autoComplete="off"
			/>
			{!income && (
				<SelectField
					label={t.plan.type}
					options={PLAN_ITEM_TYPES.map((value) => ({ value, label: t.plan.kinds[value] }))}
					selected={fields.kind}
					onChange={(value) => fields.setKind(value as PlanItemType)}
				/>
			)}
		</>
	);
}

/** L'importo e, sotto, la frase viva: la tastiera copre il risultato, che è il motivo per cui si scrive. */
export function PlanAmountField({ fields, rows, draft, autoFocus }: { fields: PlanFields; rows: PlanRow[]; draft: PlanRow | null; autoFocus?: boolean }) {
	const { t, locale, currency } = useI18n();
	return (
		<div className="flex flex-col gap-2">
			<Field
				label={t.plan.amount}
				leading={currencySymbol(currency, locale)}
				value={fields.raw}
				onChange={(e) => fields.setRaw(e.target.value)}
				error={fields.amountError}
				inputMode={amountInputMode(currency)}
				autoFocus={autoFocus}
				autoComplete="off"
			/>
			<PlanLive rows={rows} draft={draft} />
		</div>
	);
}

/** Quanto resterebbe con ciò che si sta scrivendo. Il posto c'è anche vuota: niente si sposta. */
function PlanLive({ rows, draft }: { rows: PlanRow[]; draft: PlanRow | null }) {
	const { t, locale, currency } = useI18n();
	const summary = draft ? planSummary(withRow(rows, draft)) : null;
	let text: ReactNode = null;
	if (summary?.hasIncome) {
		const template = summary.over ? t.plan.liveOver : t.plan.liveLeft;
		const [before, after] = template.split("{amount}");
		text = (
			<>
				{before}
				<span className={`font-medium whitespace-nowrap ${summary.over ? "" : "text-foreground"}`}>{formatMoney(summary.figure, { locale, currency, decimals: 2 })}</span>
				{after}
			</>
		);
	}
	return (
		<p aria-live="polite" className={`min-h-5 text-note tabular-nums ${summary?.over ? "text-aka-ink" : "text-muted"}`}>
			{text}
		</p>
	);
}

interface PlanRowSheetProps {
	month: string;
	row: PlanRow;
	rows: PlanRow[];
	/** Vuoto su un mese passato o se i budget non si sono letti. */
	limits: PlanBudget[];
	actual: SideActual | null;
	onClose: () => void;
}

/** Una riga del piano, aperta: cambiarla o toglierla. */
export default function PlanRowSheet({ month, row, rows, limits, actual, onClose }: PlanRowSheetProps) {
	const { t } = useI18n();
	const limitText = useLimitText();
	const limit = otherLimit(row, limits);
	const titleId = useId();
	const fields = usePlanFields(row, row.type);
	const { stage, error, run, save } = usePlanAction(onClose);
	const [confirming, setConfirming] = useState(false);
	const free = row.category_id === null;
	const actualText = usePlanActualText();
	const said = actual && !free ? actualText(row, actual) : null;
	const busy = stage !== "idle";
	const valid = fields.amount !== null && (!free || fields.name.trim() !== "");

	const submit = () => {
		if (!valid) return;
		void save({
			month,
			id: row.id,
			categoryId: row.category_id,
			name: fields.name,
			type: fields.kind,
			amount: fields.amount as number,
		});
	};

	const draft =
		fields.amount === null
			? null
			: { ...row, type: fields.kind, amount: fields.amount };

	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			<div className="flex items-start gap-2 pb-4">
				<div className="flex-1 min-w-0">
					<h2 id={titleId} className="text-section text-foreground wrap-break-word">
						{row.label}
					</h2>
					<p className="text-note text-muted">{t.plan.kinds[row.type]}</p>
				</div>
				<button
					type="button"
					onClick={onClose}
					aria-label={t.common.close}
					className="w-11 h-11 -mr-3 -mt-1.5 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={20} strokeWidth={1.75} />
				</button>
			</div>

			<form
				className="flex flex-col gap-4"
				onSubmit={(e) => {
					e.preventDefault();
					submit();
				}}
			>
				{free && <PlanNameFields fields={fields} income={row.side === "soldi"} />}
				<PlanAmountField fields={fields} rows={rows} draft={draft} autoFocus />
				{(said || limit) && (
					<div className="-mt-2 text-note text-muted tabular-nums">
						{said && (
							<p>
								{fill(actual?.finished ? t.plan.actualAmount : t.plan.actualAmountNow, { amount: said.amount })}
								{said.trip && `, ${said.trip}`}
							</p>
						)}
						{limit && <p>{limitText(limit)}</p>}
					</div>
				)}
				{error && <PlanError>{error}</PlanError>}
				<SaveButton stage={stage} label={t.plan.save} savingLabel={t.common.saving} onClick={submit} disabled={!valid} />
			</form>

			<div className="mt-3 flex flex-col">
				{confirming ? (
					<ConfirmActions>
						<Button variant="secondary" onClick={() => setConfirming(false)} disabled={busy} className="flex-1">
							{t.common.cancel}
						</Button>
						<Button
							variant="danger"
							onClick={() => void run(() => removePlanRow(month, row.id), t.plan.removedAnnounce)}
							disabled={busy}
							className="flex-1 whitespace-nowrap"
						>
							{t.plan.remove}
						</Button>
					</ConfirmActions>
				) : (
					<button
						type="button"
						onClick={() => setConfirming(true)}
						disabled={busy}
						aria-label={fill(t.plan.removeNamed, { name: row.label })}
						className="min-h-11 self-center px-4 text-body font-medium text-aka-ink cursor-pointer active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
					>
						{t.plan.remove}
					</button>
				)}
			</div>
		</BottomSheetShell>
	);
}
