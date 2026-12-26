"use client";

import { ChevronDown, ChevronUp, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { PlanCategory } from "@/app/(main)/pianifica/plan-data";
import { useI18n } from "./I18nProvider";
import PlanAddMenu from "./PlanAddMenu";
import PlanAmountCell from "./PlanAmountCell";
import { useLimitText } from "./PlanRowSheet";
import CategoryIcon from "@/components/UI/CategoryIcon";
import ChoiceMenu from "@/components/UI/ChoiceMenu";
import { InSheetLayer } from "@/components/UI/SheetLayer";
import { ARM_MS } from "@/components/UI/useArmed";
import { fill, formatMoney, formatNumber } from "@/lib/i18n/format";
import { otherLimit, PLAN_ITEM_TYPES, type PlanBudget, type PlanRow, type PlanSide, type PlanType } from "@/lib/plan";

/* Per intero: lo scanner di Tailwind legge il testo, non il codice. */
const ICON_TONE: Record<PlanType, string> = {
	entrata: "text-midori",
	spesa: "text-aka",
	abbonamento: "text-murasaki",
	risparmio: "text-kin",
	investimento: "text-ao",
};
const DOT: Record<PlanType, string> = {
	entrata: "bg-midori",
	spesa: "bg-aka",
	abbonamento: "bg-murasaki",
	risparmio: "bg-kin",
	investimento: "bg-ao",
};
/** Il nome di una riga, contato per code point come fa Postgres. */
const NAME_MAX = 50;

interface RowHandlers {
	/** Ciò che si è scritto o scelto nella riga. */
	onChange: (id: string, patch: Partial<Pick<PlanRow, "label" | "type" | "amount">>) => void;
	onRemove: (id: string) => void;
}

interface PlanTableProps extends RowHandlers {
	title: string;
	side: PlanSide;
	/** Le righe del lato, comprese quelle non ancora salvate. */
	rows: PlanRow[];
	/** Tutte le righe del piano: una categoria entra una volta sola. */
	planRows: PlanRow[];
	/** Vuoto su un mese passato o se i budget non si sono letti. */
	limits: PlanBudget[];
	categories: PlanCategory[];
	total: number;
	percent?: Map<string, number | null>;
	totalPercent?: number | null;
	addLabel: string;
	/** Il motivo per cui una riga non si è salvata, per id. */
	errors: Record<string, string>;
	/** Le righe libere nate qui e non ancora salvate. */
	draftIds: Set<string>;
	onPick: (category: PlanCategory | null) => void;
}

/** Un lato del piano in tabella: ogni campo si scrive nella riga. */
export default function PlanTable(props: PlanTableProps) {
	const { side, rows, total, percent, totalPercent, addLabel, draftIds, errors, onChange, onRemove } = props;
	const { t, locale, currency } = useI18n();
	const [adding, setAdding] = useState<HTMLElement | null>(null);
	const rootRef = useRef<HTMLDivElement>(null);
	const addRef = useRef<HTMLButtonElement>(null);
	const income = side === "soldi";
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });
	const share = (value: number | null | undefined) => (value == null ? "" : formatNumber(value / 100, locale, { style: "percent" }));
	const head = "pt-3 pb-2 text-caption font-medium text-muted";

	function remove(id: string) {
		// Il fuoco si sposta prima che la riga se ne vada: sulla successiva, o su «Aggiungi».
		const next = rows[rows.findIndex((r) => r.id === id) + 1];
		const target = next ? rootRef.current?.querySelector<HTMLElement>(`[data-trash="${next.id}"]`) : addRef.current;
		target?.focus();
		onRemove(id);
	}

	return (
		<div ref={rootRef} data-plan-table={side} className="surface-stone rounded-card overflow-hidden">
			<table className="w-full table-fixed border-collapse">
				<caption className="sr-only">{props.title}</caption>
				<colgroup>
					<col />
					{!income && <col className="w-38" />}
					<col className="w-39" />
					{!income && <col className="w-12" />}
					{/* Largo quanto parte e cestino di là: i due «Previsto» stanno in colonna, e «Conferma» ci sta. */}
					<col className={income ? "w-28" : "w-16"} />
				</colgroup>
				<thead>
					<tr>
						<th scope="col" className={`${head} pl-5 pr-2 text-left`}>
							{income ? t.plan.colIncome : t.plan.colItem}
						</th>
						{!income && (
							<th scope="col" className={`${head} px-2 text-left`}>
								{t.plan.type}
							</th>
						)}
						<th scope="col" className={`${head} pl-2 pr-5 text-right`}>
							{t.plan.colPlanned}
						</th>
						{!income && (
							<th scope="col" className={`${head} px-2 text-right`}>
								{t.plan.colShare}
							</th>
						)}
						<th scope="col" className="pr-3">
							<span className="sr-only">{t.plan.colRemove}</span>
						</th>
					</tr>
				</thead>
				<tbody>
					{rows.map((row) => (
						<TableRow
							key={row.id}
							row={row}
							income={income}
							draft={draftIds.has(row.id)}
							share={share(percent?.get(row.id))}
							error={errors[row.id]}
							limit={otherLimit(row, props.limits)}
							onChange={onChange}
							onRemove={remove}
							// Una riga senza nome se ne va senza gesto: il fuoco è già altrove.
							onAbandon={onRemove}
						/>
					))}
				</tbody>
				<tfoot>
					<tr className="h-14 tabular-nums">
						<th scope="row" colSpan={income ? 1 : 2} className="border-t border-subtle pl-5 pr-2 text-left text-body font-semibold">
							{t.plan.total}
						</th>
						<td className="border-t border-subtle pl-2 pr-5 text-right text-body font-semibold whitespace-nowrap">{money(total)}</td>
						{!income && <td className="border-t border-subtle px-2 text-right text-note text-muted">{share(totalPercent)}</td>}
						<td className="border-t border-subtle" />
					</tr>
				</tfoot>
			</table>
			<div aria-hidden className="h-px bg-line" />
			<button
				ref={addRef}
				type="button"
				aria-haspopup="listbox"
				aria-expanded={adding !== null}
				onClick={(e) => setAdding(e.currentTarget)}
				className="w-full min-h-14 flex items-center gap-3 px-5 text-body font-medium text-left text-foreground cursor-pointer active:bg-selected focus-visible:bg-selected outline-none"
			>
				<Plus size={22} strokeWidth={1.5} aria-hidden />
				{addLabel}
			</button>
			{adding && (
				<PlanAddMenu
					anchor={adding}
					side={side}
					label={addLabel}
					rows={props.planRows}
					categories={props.categories}
					onPick={props.onPick}
					onClose={(refocus) => {
						setAdding(null);
						if (refocus) adding.focus();
					}}
				/>
			)}
		</div>
	);
}

interface TableRowProps extends RowHandlers {
	row: PlanRow;
	income: boolean;
	draft: boolean;
	share: string;
	error?: string;
	limit: PlanBudget | null;
	onAbandon: (id: string) => void;
}

function TableRow({ row, income, draft, share, error, limit, onChange, onRemove, onAbandon }: TableRowProps) {
	const { t } = useI18n();
	const limitText = useLimitText();
	const [amountError, setAmountError] = useState<string | null>(null);
	const [typeAnchor, setTypeAnchor] = useState<HTMLElement | null>(null);
	// Safari non dà il fuoco a un bottone toccato: il tocco dentro la riga si segna qui.
	const pressedInside = useRef(false);
	const linked = row.category_id !== null;
	const name = row.label || t.plan.name;
	const message = amountError ?? error;
	const cell = "border-t border-subtle py-1.5";

	return (
		<tr
			className="group/riga h-14"
			onPointerDown={() => {
				pressedInside.current = true;
			}}
			onFocus={() => {
				pressedInside.current = false;
			}}
			// Alzato il dito il tocco è finito: un'uscita dopo è un'uscita vera.
			onPointerUp={() => {
				pressedInside.current = false;
			}}
			onBlur={(e) => {
				// Col menu del tipo aperto il fuoco è là, in un altro punto del documento.
				if (!draft || typeAnchor) return;
				const tr = e.currentTarget;
				if (e.relatedTarget instanceof Node && tr.contains(e.relatedTarget)) return;
				// Cambiare finestra non è uscire dalla riga.
				if (tr.contains(document.activeElement)) return;
				if (!e.relatedTarget && pressedInside.current) {
					pressedInside.current = false;
					return;
				}
				if (!tr.querySelector<HTMLInputElement>("input[data-name]")?.value.trim()) onAbandon(row.id);
			}}
		>
			<th scope="row" className={`${cell} pl-5 pr-2 text-left font-normal`}>
				<div className="flex items-center gap-3">
					<span aria-hidden className={`w-[22px] shrink-0 flex justify-center ${ICON_TONE[row.type]}`}>
						{linked ? <CategoryIcon name={row.icon} /> : <span className="w-2 h-2 rounded-full bg-current" />}
					</span>
					<div className="min-w-0 flex-1">
						{linked ? (
							<span className="block truncate text-body font-medium text-foreground">{row.label}</span>
						) : (
							<NameCell
								rowId={row.id}
								label={row.label}
								accessibleName={income ? t.plan.incomeName : t.plan.itemName}
								onCommit={(label) => onChange(row.id, { label })}
							/>
						)}
						{limit && <p className="text-caption text-muted tabular-nums">{limitText(limit)}</p>}
						{message && (
							<p role="alert" className="text-caption text-aka-ink">
								{message}
							</p>
						)}
					</div>
				</div>
			</th>
			{!income && (
				<td className={`${cell} px-2`}>
					{linked ? (
						<span className="block truncate text-note text-muted">{t.plan.kinds[row.type]}</span>
					) : (
						<>
							<button
								type="button"
								aria-haspopup="listbox"
								aria-expanded={typeAnchor !== null}
								aria-label={`${t.plan.type}: ${t.plan.kinds[row.type]}`}
								onClick={(e) => setTypeAnchor(e.currentTarget)}
								className="max-w-full h-11 flex items-center gap-1 pl-3 pr-2 rounded-full bg-field ring-border text-note text-foreground cursor-pointer active:bg-selected"
							>
								<span className="truncate">{t.plan.kinds[row.type]}</span>
								{typeAnchor ? (
									<ChevronUp size={16} strokeWidth={1.5} aria-hidden className="shrink-0 text-muted" />
								) : (
									<ChevronDown size={16} strokeWidth={1.5} aria-hidden className="shrink-0 text-muted" />
								)}
							</button>
							{typeAnchor && (
								// ⚠️ La tabella sta in un `@container`: dove gli dà il contenimento di
								// layout, una tendina `fixed` lì dentro si posa sul contenitore e non
								// sulla finestra. Lo strato dei pannelli sta fuori.
								<InSheetLayer>
									<ChoiceMenu
										anchor={typeAnchor}
										label={t.plan.type}
										options={PLAN_ITEM_TYPES.map((type) => ({
											value: type,
											label: t.plan.kinds[type],
											icon: <span aria-hidden className={`w-2 h-2 shrink-0 rounded-full ${DOT[type]}`} />,
										}))}
										selected={row.type}
										onSelect={(value) => onChange(row.id, { type: value as PlanType })}
										onClose={(refocus) => {
											setTypeAnchor(null);
											if (refocus) typeAnchor.focus();
										}}
									/>
								</InSheetLayer>
							)}
						</>
					)}
				</td>
			)}
			<td className={`${cell} px-2`}>
				<PlanAmountCell
					rowId={row.id}
					name={name}
					amount={row.amount}
					invalid={amountError !== null}
					onCommit={(amount) => onChange(row.id, { amount })}
					onError={setAmountError}
				/>
			</td>
			{!income && (
				// «Conferma» si allarga fin qui: metà percentuale sotto la pastiglia sembrerebbe un guasto.
				<td className={`${cell} px-2 text-right text-note text-muted tabular-nums group-has-[[data-confirming]]/riga:invisible`}>{share}</td>
			)}
			<td className={`${cell} pr-3`}>
				<div className="flex justify-end">
					<TrashButton rowId={row.id} label={fill(t.plan.removeNamed, { name })} onRemove={() => onRemove(row.id)} />
				</div>
			</td>
		</tr>
	);
}

function NameCell({
	rowId,
	label,
	accessibleName,
	onCommit,
}: {
	rowId: string;
	label: string;
	accessibleName: string;
	onCommit: (label: string) => void;
}) {
	// `null`: il campo mostra il nome salvato.
	const [draft, setDraft] = useState<string | null>(null);

	return (
		<label className="field-ring flex items-center h-11 px-3 rounded-inner bg-field cursor-text">
			<input
				data-name={rowId}
				type="text"
				autoComplete="off"
				aria-label={accessibleName}
				value={draft ?? label}
				onChange={(e) => setDraft([...e.target.value].slice(0, NAME_MAX).join(""))}
				onBlur={() => {
					const value = (draft ?? label).trim();
					setDraft(null);
					onCommit(value || label);
				}}
				onKeyDown={(e) => {
					if (e.key === "Enter") e.currentTarget.blur();
					if (e.key === "Escape") setDraft(null);
				}}
				className="w-full min-w-0 bg-transparent text-body text-foreground text-ellipsis outline-none"
			/>
		</label>
	);
}

/** Due tocchi: il primo chiede conferma, il secondo (non subito) toglie. */
function TrashButton({ rowId, label, onRemove }: { rowId: string; label: string; onRemove: () => void }) {
	const { t } = useI18n();
	const [confirming, setConfirming] = useState(false);
	const askedAt = useRef(0);

	return (
		<button
			type="button"
			data-trash={rowId}
			data-confirming={confirming || undefined}
			aria-label={label}
			onClick={(e) => {
				if (!confirming) {
					askedAt.current = e.timeStamp;
					// Safari non dà il fuoco a un clic, e senza non c'è l'uscita che annulla.
					e.currentTarget.focus();
					setConfirming(true);
				} else if (e.timeStamp - askedAt.current >= ARM_MS) {
					setConfirming(false);
					onRemove();
				}
			}}
			onBlur={() => setConfirming(false)}
			className="w-11 h-11 flex items-center justify-end rounded-full text-muted cursor-pointer"
		>
			{confirming ? (
				<span className="shrink-0 h-7 flex items-center px-3 rounded-full bg-aka text-caption font-semibold text-on-accent">
					{t.common.confirm}
				</span>
			) : (
				<span className="w-11 flex justify-center">
					<Trash2 size={18} strokeWidth={1.5} aria-hidden />
				</span>
			)}
		</button>
	);
}
