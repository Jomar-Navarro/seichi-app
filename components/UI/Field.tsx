"use client";

import { useId, useRef, type InputHTMLAttributes, type ReactNode } from "react";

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
 *
 * Tutta la casella è il bersaglio: un tocco sul margine o sul simbolo della
 * valuta porta il fuoco all'`<input>`, come se fosse stato toccato lui. Un
 * tocco su un controllo di `trailing` resta suo.
 */

interface FieldProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "className" | "id"> {
	label: string;
	/** L'etichetta resta solo per chi ascolta, dove lo schermo è basso: allora il segnaposto deve dire il nome del campo. */
	hideLabel?: boolean;
	/** Di norma lo genera il campo; passalo se un altro elemento lo nomina. */
	id?: string;
	error?: string;
	hint?: string;
	leading?: ReactNode;
	trailing?: ReactNode;
	/** Una scelta che completa il campo, fra l'etichetta e la casella (il mezzo di una tappa, #326). */
	above?: ReactNode;
	className?: string;
}

export default function Field({
	label,
	hideLabel = false,
	id,
	error,
	hint,
	leading,
	trailing,
	above,
	className = "",
	"aria-describedby": callerDescribedBy,
	...input
}: FieldProps) {
	const generated = useId();
	const inputId = id ?? generated;
	const hintId = `${inputId}-hint`;
	const errorId = `${inputId}-error`;
	// Quello del chiamante si aggiunge, non sostituisce: l'errore e l'aiuto
	// devono restare legati al campo anche quando una pagina ne lega un altro.
	const describedBy =
		[error ? errorId : null, hint ? hintId : null, callerDescribedBy ?? null].filter(Boolean).join(" ") ||
		undefined;
	const inputRef = useRef<HTMLInputElement>(null);

	return (
		<div className={`flex flex-col gap-2 ${className}`}>
			<label htmlFor={inputId} className={hideLabel ? "sr-only" : "text-note font-medium text-foreground"}>
				{label}
			</label>
			{above}
			<div
				data-invalid={error ? "true" : undefined}
				onClick={(e) => {
					// Solo i tocchi sulla casella stessa o su `leading`, non quelli su un
					// controllo di `trailing` (che ha il suo gesto) né sull'input. Un
					// click e non un mousedown: iOS apre la tastiera con `focus()` solo
					// dentro un gesto che finisce, e il click lo è.
					const target = e.target as HTMLElement;
					if (target.closest("button, a, input, select, textarea")) return;
					inputRef.current?.focus();
				}}
				className="field-ring flex items-center gap-2 h-13 px-4 rounded-inner bg-field text-foreground cursor-text"
			>
				{leading && <span className="shrink-0 text-body text-muted">{leading}</span>}
				<input
					{...input}
					ref={inputRef}
					id={inputId}
					aria-invalid={error ? true : undefined}
					aria-describedby={describedBy}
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
