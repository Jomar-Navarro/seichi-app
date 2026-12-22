"use client";

import type { ReactNode } from "react";

/**
 * Una scelta fra poche voci corte, tutte a vista: un gruppo di pietra con la
 * voce scelta in `surface-selected` (30d). Nata nel `FrequencySelector`, serve
 * anche al periodo del limite di una categoria (#147).
 *
 * Bottoni con `aria-pressed`, non `radio`: un gruppo di radio promette le frecce
 * e un solo posto nel giro del Tab, e questi sono bottoni.
 */
interface SegmentedControlProps<T extends string> {
	/** Il nome del gruppo per lo screen reader. */
	label: string;
	options: readonly { value: T; label: string; icon?: ReactNode }[];
	value: T;
	onChange: (value: T) => void;
	disabled?: boolean;
}

export default function SegmentedControl<T extends string>({
	label,
	options,
	value,
	onChange,
	disabled = false,
}: SegmentedControlProps<T>) {
	return (
		<div role="group" aria-label={label} className="grid grid-flow-col auto-cols-fr gap-1 p-1 rounded-card surface-stone">
			{options.map((option) => {
				const selected = value === option.value;
				return (
					<button
						key={option.value}
						type="button"
						aria-pressed={selected}
						disabled={disabled}
						onClick={() => onChange(option.value)}
						className={`h-11 flex items-center justify-center gap-2 rounded-inner text-note enabled:cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${
							selected ? "surface-selected font-medium text-foreground" : "text-muted"
						}`}
					>
						{option.icon}
						{option.label}
					</button>
				);
			})}
		</div>
	);
}
