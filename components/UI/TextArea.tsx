"use client";

import { useId } from "react";
import { limitNotesInput } from "@/lib/notes";
import NotesCounter from "./NotesCounter";

/**
 * Il campo a più righe della v2 (#319): `Field` per un testo che va a capo, come gli orari e
 * l'indirizzo di una tappa. Cresce con ciò che si scrive, fino a dieci righe; dove il browser
 * non sa farlo (`field-sizing`) ne mostra tre e scorre.
 *
 * Si ferma a `max` caratteri contati come Postgres, con il contatore che lo dice (#220): mai
 * `maxLength`, che conta le unità UTF-16.
 */
interface TextAreaProps {
	label: string;
	value: string;
	onChange: (value: string) => void;
	max: number;
	placeholder?: string;
}

export default function TextArea({ label, value, onChange, max, placeholder }: TextAreaProps) {
	const id = useId();
	return (
		<div className="flex flex-col gap-2">
			<label htmlFor={id} className="text-note font-medium text-foreground">
				{label}
			</label>
			<textarea
				id={id}
				rows={3}
				value={value}
				placeholder={placeholder}
				onChange={(e) => onChange(limitNotesInput(value, e.target.value, max))}
				className="field-ring field-sizing-content block w-full min-h-24 max-h-64 px-4 py-3.5 resize-none rounded-inner bg-field text-body text-foreground placeholder:text-muted outline-none"
			/>
			<NotesCounter value={value} max={max} />
		</div>
	);
}
