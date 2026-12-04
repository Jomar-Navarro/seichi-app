"use client";

import { useId, type InputHTMLAttributes, type ReactNode } from "react";

/**
 * Il campo della v2 (§8): l'etichetta sopra (14 a 500), la casella alta 52 con
 * il testo da 16, raggio 12.
 *
 * Il testo resta a 16 anche sul computer: sotto, iOS ingrandisce la pagina al
 * fuoco (`stili.md`). Lo stato non aggiunge un bordo, riscrive l'anello
 * (`field-ring`): il fuoco nell'inchiostro principale, l'errore nell'inchiostro
 * aka, e l'errore resta visibile anche col fuoco.
 *
 * `error` è il testo che dice cosa correggere: sotto il campo, legato con
 * `aria-describedby`, e annunciato (`role="alert"`) quando compare. `hint` è
 * una frase che aiuta e non avvisa: non è un `alert`.
 *
 * `leading` e `trailing` stanno dentro la casella: il simbolo della valuta di
 * un importo, il bottone che mostra una password.
 */

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id"> {
	label: string;
	/** Di norma lo genera il campo; passalo se un altro elemento lo nomina. */
	id?: string;
	error?: string;
	hint?: string;
	leading?: ReactNode;
	trailing?: ReactNode;
	className?: string;
}

export default function Field({ label, id, error, hint, leading, trailing, className = "", ...input }: FieldProps) {
	const generated = useId();
	const inputId = id ?? generated;
	const hintId = `${inputId}-hint`;
	const errorId = `${inputId}-error`;
	const describedBy = [error ? errorId : null, hint ? hintId : null].filter(Boolean).join(" ") || undefined;

	return (
		<div className={`flex flex-col gap-2 ${className}`}>
			<label htmlFor={inputId} className="text-note font-medium text-foreground">
				{label}
			</label>
			<div
				data-invalid={error ? "true" : undefined}
				className="field-ring flex items-center gap-2 h-13 px-4 rounded-inner bg-field text-foreground"
			>
				{leading && <span className="shrink-0 text-body text-muted">{leading}</span>}
				<input
					id={inputId}
					aria-invalid={error ? true : undefined}
					aria-describedby={describedBy}
					{...input}
					className="flex-1 min-w-0 h-full bg-transparent text-body text-foreground placeholder:text-muted outline-none disabled:opacity-50"
				/>
				{trailing}
			</div>
			{hint && (
				<p id={hintId} className="text-note text-muted">
					{hint}
				</p>
			)}
			{error && (
				<p id={errorId} role="alert" className="text-note text-aka-ink">
					{error}
				</p>
			)}
		</div>
	);
}
