"use client";

import { FREQUENCIES } from "@/lib/recurring";
import SegmentedControl from "./SegmentedControl";
import { useI18n } from "@/components/features/I18nProvider";
import type { Frequency } from "@/types";

interface FrequencySelectorProps {
	value: Frequency;
	onChange: (f: Frequency) => void;
	color: string;
	/**
	 * issue #126 — stesso ruolo di `color`, ma per il TESTO (coppia come
	 * `TIPO_COLOR`/`TIPO_INK`): `color` resta sul riempimento, dove l'accento
	 * pieno serve a risaltare; l'etichetta selezionata lo usava anche per il
	 * testo, sotto soglia WCAG AA in tema chiaro. Facoltativo con ripiego
	 * neutro, per non rompere un chiamante che non lo passasse.
	 */
	ink?: string;
	/**
	 * `segmented`: il selettore a tre voci della v2 (30d, `SegmentedControl`).
	 * Senza colore del tipo: la scelta è un comando, non un significato (v2 §6),
	 * e il colore del tipo lo porta già l'interruttore sopra. `color` e `ink`
	 * valgono solo per la forma di prima, che resta a `RecurringSheet` finché
	 * non passa alla v2.
	 */
	variant?: "legacy" | "segmented";
}

export default function FrequencySelector({
	value,
	onChange,
	color,
	ink = "var(--ink-kiri)",
	variant = "legacy",
}: FrequencySelectorProps) {
	const { t } = useI18n();

	if (variant === "segmented") {
		return (
			<SegmentedControl
				label={t.recurring.frequency}
				options={FREQUENCIES.map((f) => ({ value: f, label: t.frequencies[f].label }))}
				value={value}
				onChange={onChange}
			/>
		);
	}

	return (
		<div className="grid grid-cols-3 gap-2">
			{FREQUENCIES.map((f) => {
				const selected = value === f;
				return (
					<button
						key={f}
						type="button"
						onClick={() => onChange(f)}
						// issue #81 — selezionato: bordo VERO (colore opaco, sicuro). A
						// riposo: anello (`--border` è traslucido, un bordo vero lì
						// romperebbe l'angolo su Firefox).
						// issue #69 — py-3.5 invece di py-2.5: griglia a 3 colonne fisse
						// e sempre 3 voci (una riga sola), quindi crescere in verticale
						// non rischia di scontrarsi con un'altra riga.
						className={`py-3.5 rounded-xl text-[12.5px] font-medium transition-all ${selected ? "border" : ""}`}
						style={{
							background: selected
								? `color-mix(in srgb, ${color} 16%, transparent)`
								: "var(--color-card)",
							borderColor: selected ? color : undefined,
							boxShadow: selected ? undefined : "var(--border) 0px 0px 0px 1px inset",
							color: selected ? ink : "var(--text-secondary)",
						}}
					>
						{t.frequencies[f].label}
					</button>
				);
			})}
		</div>
	);
}
