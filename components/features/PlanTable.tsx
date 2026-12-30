"use client";

import { ChevronDown, ChevronUp, CircleDashed, Plus, Trash2 } from "lucide-react";
import { useRef, useState } from "react";
import type { PlanCategory } from "@/app/(main)/pianifica/plan-data";
import { useI18n } from "./I18nProvider";
import PlanAddMenu from "./PlanAddMenu";
import PlanAmountCell from "./PlanAmountCell";
import { useLimitText } from "./PlanRowSheet";
import type { PlanOutside } from "./PlanGroup";
import { usePlanActualText } from "./usePlanActualText";
import CategoryIcon from "@/components/UI/CategoryIcon";
import ChoiceMenu from "@/components/UI/ChoiceMenu";
import { InSheetLayer } from "@/components/UI/SheetLayer";
import { ARM_MS } from "@/components/UI/useArmed";
import { fill, formatMoney, formatNumber, listNames } from "@/lib/i18n/format";
import { otherLimit, PLAN_ITEM_TYPES, type PlanBudget, type PlanRow, type PlanSide, type PlanType } from "@/lib/plan";
import type { SideActual } from "@/lib/plan-actuals";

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
	/** `null` se il mese deve arrivare, o se i movimenti non si sono letti: la colonna non c'è. */
	actual: SideActual | null;
	outside: PlanOutside[];
	percent?: Map<string, number | null>;
	addLabel: string;
	/** Il motivo per cui una riga non si è salvata, per id. */
	errors: Record<string, string>;
	/** Le righe libere nate qui e non ancora salvate. */
	draftIds: Set<string>;
	onPick: (category: PlanCategory | null) => void;
}

/** Un lato del piano in tabella: ogni campo si scrive nella riga. */
export default function PlanTable(props: PlanTableProps) {
	const { side, rows, total, actual, percent, addLabel, draftIds, errors, onChange, onRemove } = props;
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
					<col className="w-39" />
					{actual && <col className="w-37" />}
					{/* Senza l'effettivo è più larga: «Conferma» ci sta senza coprire il campo. */}
					<col className={actual ? "w-16" : "w-28"} />
				</colgroup>
				<thead>
					<tr>
						<th scope="col" className={`${head} pl-5 pr-2 text-left`}>
							{income ? t.plan.colIncome : t.plan.colItem}
						</th>
						<th scope="col" className={`${head} pl-2 pr-5 text-right`}>
							{t.plan.colPlanned}
						</th>
						{actual && (
							<th scope="col" className={`${head} px-2 text-right`}>
								{actual.finished ? t.plan.colActual : t.plan.colActualNow}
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
							actual={actual}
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
					{props.outside.map((o) => (
						<tr key={o.names.join()} className="h-14">
							<th scope="row" colSpan={2} className="border-t border-subtle py-1.5 pl-5 pr-2 text-left font-normal">
								<div className="flex items-center gap-3">
									<CircleDashed size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-muted" />
									<div className="min-w-0 flex-1">
										<span className="block text-body font-medium text-foreground">{t.plan.outside}</span>
										<p className="text-caption text-muted wrap-break-word">{listNames(o.names, locale)}</p>
									</div>
								</div>
							</th>
							<td className="border-t border-subtle px-2 text-right text-body tabular-nums whitespace-nowrap">{money(o.amount)}</td>
							<td className="border-t border-subtle" />
						</tr>
					))}
				</tbody>
				<tfoot>
					<tr className="h-14 tabular-nums">
						<th scope="row" className="border-t border-subtle pl-5 pr-2 text-left text-body font-semibold">
							{t.plan.total}
						</th>
						<td className="border-t border-subtle pl-2 pr-5 text-right text-body font-semibold whitespace-nowrap">{money(total)}</td>
						{actual && <td className="border-t border-subtle px-2 text-right text-body font-semibold whitespace-nowrap">{money(actual.total)}</td>}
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
	actual: SideActual | null;
	draft: boolean;
	share: string;
	error?: string;
	limit: PlanBudget | null;
	onAbandon: (id: string) => void;
}

function TableRow({ row, income, actual, draft, share, error, limit, onChange, onRemove, onAbandon }: TableRowProps) {
	const { t } = useI18n();
	const limitText = useLimitText();
	const actualText = usePlanActualText();
	const said = actual && actualText(row, actual);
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
					{linked || income ? (
						<span aria-hidden className={`w-5.5 shrink-0 flex justify-center ${ICON_TONE[row.type]}`}>
							{linked ? <CategoryIcon name={row.icon} /> : <span className="w-2 h-2 rounded-full bg-current" />}
						</span>
					) : (
						// Il punto è anche il comando: il tipo di una riga libera si cambia da qui.
						<button
							type="button"
							aria-haspopup="listbox"
							aria-expanded={typeAnchor !== null}
							aria-label={`${t.plan.type}: ${t.plan.kinds[row.type]}`}
							onClick={(e) => setTypeAnchor(e.currentTarget)}
							className={`w-11 h-11 -mx-2.75 shrink-0 flex items-center justify-center gap-0.5 rounded-full cursor-pointer active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${ICON_TONE[row.type]}`}
						>
							<span aria-hidden className="w-2 h-2 rounded-full bg-current" />
							{typeAnchor ? (
								<ChevronUp size={14} strokeWidth={1.75} aria-hidden className="text-muted" />
							) : (
								<ChevronDown size={14} strokeWidth={1.75} aria-hidden className="text-muted" />
							)}
						</button>
					)}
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
						{!income && (
							<p className={`text-caption text-muted tabular-nums ${linked ? "" : "mt-1"}`}>
								{share ? `${t.plan.kinds[row.type]} · ${share}` : t.plan.kinds[row.type]}
							</p>
						)}
						{limit && <p className="text-caption text-muted tabular-nums">{limitText(limit)}</p>}
						{message && (
							<p role="alert" className="text-caption text-aka-ink">
								{message}
							</p>
						)}
					</div>
				</div>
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
			</th>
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
			{said && (
				// «Conferma» si allarga fin qui: mezza cifra sotto la pastiglia sembrerebbe un guasto.
				<td className={`${cell} px-2 text-right tabular-nums group-has-data-confirming/riga:invisible`}>
					<span className={`block text-body whitespace-nowrap ${linked ? "text-foreground" : "text-muted"}`}>{said.amount}</span>
					{said.note && <span className={`block text-caption ${said.warn ? "text-aka-ink" : "text-muted"}`}>{said.note}</span>}
					{said.trip && <span className="block text-caption text-muted">{said.trip}</span>}
				</td>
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
