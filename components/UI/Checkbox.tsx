"use client";

import { Check } from "lucide-react";
import type { ReactNode } from "react";

/**
 * La casella della v2 (D19): **un cerchio**, la stessa per scegliere
 * categorie, accettare un consenso e mostrare un requisito soddisfatto.
 *
 * Vuota è un anello deciso (`--text-muted`, 1,5) sul fondo dei campi: `--line-strong` sul
 * chiaro stava sotto i 3:1 che servono a un comando (#312); piena è
 * nell'inchiostro principale con la spunta color carta. Mai verde: una spunta
 * verde direbbe «entrata» (v2 §6). Mai quadrata: un quadratino arrotondato
 * chiederebbe un quarto raggio (v2 §7).
 *
 * `CheckMark` è solo il segno, per chi ha già il suo controllo (una riga
 * `role="checkbox"`, un requisito della password); `Checkbox` è il controllo
 * intero, con l'`<input>` nativo nascosto ma presente, così tastiera, modulo e
 * screen reader funzionano come sempre.
 */

export function CheckMark({ checked, size = "md" }: { checked: boolean; size?: "md" | "sm" }) {
	const box = size === "md" ? "w-6 h-6" : "w-4 h-4";
	return (
		<span
			aria-hidden
			className={`${box} shrink-0 rounded-full flex items-center justify-center ${
				checked ? "bg-cta text-cta-text" : "bg-field shadow-[inset_0_0_0_1.5px_var(--text-muted)]"
			}`}
		>
			{checked && <Check size={size === "md" ? 14 : 10} strokeWidth={size === "md" ? 2.5 : 3} />}
		</span>
	);
}

interface CheckboxProps {
	checked: boolean;
	onChange: (checked: boolean) => void;
	/** Il testo accanto: una frase, che può contenere un link. */
	children: ReactNode;
	name?: string;
	/** Per chi lo raggiunge dall'esterno (un test, un `label for`). */
	id?: string;
	required?: boolean;
	disabled?: boolean;
}

export default function Checkbox({ checked, onChange, children, name, id, required, disabled }: CheckboxProps) {
	return (
		<label
			className={`relative flex items-start gap-3 min-h-11 py-2.5 text-note text-foreground ${
				disabled ? "opacity-50" : "cursor-pointer"
			}`}
		>
			<input
				type="checkbox"
				name={name}
				id={id}
				required={required}
				disabled={disabled}
				checked={checked}
				onChange={(e) => onChange(e.target.checked)}
				// Sopra il cerchio, trasparente, e non `sr-only`: un input da 1px finiva in un
				// angolo della riga, e il tocco (o un collaudo che lo cerca) trovava la
				// riga e non lui. Così il bersaglio vero è il cerchio, e resta un input.
				className="peer absolute left-0 top-2 w-6 h-6 m-0 opacity-0 cursor-pointer disabled:cursor-default"
			/>
			{/* Il fuoco da tastiera sta sull'input nascosto: lo si mostra sul cerchio. */}
			<span className="shrink-0 rounded-full -my-0.5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-foreground">
				<CheckMark checked={checked} />
			</span>
			<span className="min-w-0">{children}</span>
		</label>
	);
}
