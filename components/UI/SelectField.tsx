"use client";

import { useId, useState, type MouseEventHandler, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import ChoiceMenu from "./ChoiceMenu";
import LoadError from "./LoadError";
import type { OptionsLoad } from "./Select";
import { useI18n } from "@/components/features/I18nProvider";
import { fill } from "@/lib/i18n/format";

/**
 * Il campo a scelta della v2 (§8, «Campi»), nato con il pannello del movimento
 * (30d): la stessa forma di `Field` (etichetta da 14 sopra, casella alta 52 col
 * testo da 16, raggio 12, `field-ring`), che apre la tendina della 30c
 * (`ChoiceMenu`) larga quanto il campo.
 *
 * Sostituisce, nelle schermate passate alla v2, la variante `compact` di
 * `Select`, che resta alle altre finché non passano anche loro.
 *
 * ⚠️ Lo stato della lettura (#150) sta qui, come in `Select`: finché le scelte
 * arrivano il campo dice «Caricamento…» e non si apre (mai «nessuna
 * categoria» prima che la lettura sia arrivata); se la lettura fallisce dice
 * «Non disponibile», con la frase e «Riprova» sotto.
 *
 * Dentro un dialogo la tendina, che è `fixed`, sta nel contesto di
 * impilamento del dialogo e gli resta sopra senza un livello suo.
 */

export interface SelectFieldOption {
	value: string;
	label: string;
	/** Mostrata nella casella quando la voce è scelta: l'icona della categoria o del conto. */
	icon?: ReactNode;
	/** Un filetto prima della voce, nella tendina. */
	divider?: boolean;
}

interface SelectFieldProps {
	/** L'etichetta sopra la casella; compone anche «Seleziona {etichetta}». */
	label: string;
	options: SelectFieldOption[];
	selected: string;
	onChange: (value: string) => void;
	load?: OptionsLoad;
	/** Un segno fisso nella casella, dove le voci non ne hanno uno loro: la campanella di un avviso. */
	icon?: ReactNode;
	/** Una frase che aiuta, sotto la casella (non un avviso). */
	hint?: string;
}

interface SelectTriggerProps {
	label: string;
	/** Ciò che la casella dice: la scelta, o la frase al suo posto. */
	value: string;
	icon?: ReactNode;
	/** La casella non ha una scelta da mostrare. */
	muted?: boolean;
	disabled?: boolean;
	onClick: MouseEventHandler<HTMLButtonElement>;
	/** `dialog` per chi apre un pannello invece della tendina. */
	"aria-haspopup": "listbox" | "dialog";
	"aria-expanded": boolean;
	"aria-describedby"?: string;
}

/** L'etichetta e la casella con la freccia. Il contenitore è di chi la usa. */
export function SelectTrigger({ label, value, icon, muted = false, ...button }: SelectTriggerProps) {
	const labelId = useId();
	return (
		<>
			<span id={labelId} className="text-note font-medium text-foreground">
				{label}
			</span>
			<button
				type="button"
				// «Categoria: Alimentari», come i chip della 30c.
				aria-labelledby={`${labelId} ${labelId}-value`}
				{...button}
				className="field-ring flex items-center gap-3 h-13 px-4 rounded-inner bg-field text-body text-left text-foreground enabled:cursor-pointer disabled:cursor-default focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
			>
				{icon && (
					<span aria-hidden className="shrink-0 flex">
						{icon}
					</span>
				)}
				<span id={`${labelId}-value`} className={`flex-1 min-w-0 truncate ${muted ? "text-muted" : ""}`}>
					{value}
				</span>
				<ChevronDown size={18} strokeWidth={1.75} aria-hidden className="shrink-0 text-muted" />
			</button>
		</>
	);
}

export default function SelectField({ label, options, selected, onChange, load, icon, hint }: SelectFieldProps) {
	const { t } = useI18n();
	// Il comando che ha aperto la tendina, o `null` da chiusa: come in
	// `MovimentiFilters`, l'ancora viaggia nello stato e non in un ref letto
	// durante il render.
	const [anchor, setAnchor] = useState<HTMLElement | null>(null);
	const open = anchor !== null;
	const hintId = useId();
	const current = options.find((o) => o.value === selected);
	const waiting = load?.status === "loading";
	const failed = load?.status === "failed";

	const shown = waiting
		? t.common.loading
		: failed
			? t.common.unavailable
			: current
				? current.label
				: fill(t.common.selectPlaceholder, { field: label.toLowerCase() });

	return (
		<div className="flex flex-col gap-2">
			<SelectTrigger
				label={label}
				value={shown}
				icon={waiting || failed ? undefined : (current?.icon ?? icon)}
				muted={!current || waiting || failed}
				aria-haspopup="listbox"
				aria-expanded={open}
				aria-describedby={hint ? hintId : undefined}
				disabled={waiting || failed}
				onClick={(e) => {
					const trigger = e.currentTarget;
					setAnchor((a) => (a ? null : trigger));
				}}
			/>
			{hint && (
				<p id={hintId} className="text-note text-muted">
					{hint}
				</p>
			)}
			{failed && load.failedMessage !== null && (
				<LoadError variant="inline" message={load.failedMessage} onRetry={load.retry} />
			)}
			{anchor && (
				<ChoiceMenu
					anchor={anchor}
					width="anchor"
					label={label}
					options={options}
					selected={selected}
					onSelect={onChange}
					onClose={(refocus) => {
						setAnchor(null);
						if (refocus) anchor.focus();
					}}
				/>
			)}
		</div>
	);
}
