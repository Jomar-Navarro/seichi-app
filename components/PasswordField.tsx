"use client";
import { Eye, EyeOff } from "lucide-react";
import { useState } from "react";
import Field from "@/components/UI/Field";
import { useI18n } from "@/components/features/I18nProvider";

interface PasswordFieldProps {
	id?: string;
	name: string;
	label: string;
	value: string;
	onChange: (value: string) => void;
	autoComplete: "current-password" | "new-password";
	error?: string;
	autoFocus?: boolean;
	/** Legato a un elenco di requisiti che lo descrive (`aria-describedby`). */
	describedBy?: string;
}

/**
 * Il campo password dei moduli dove l'app si presenta (30g): un `Field` della
 * v2, con l'etichetta sopra e, dentro la casella a destra, il comando che
 * mostra o nasconde. Niente icona a sinistra: ripeterebbe la parola (v2 §8).
 *
 * Il bersaglio del comando è 44×44 e sporge dalla casella (alta 52), perciò
 * `-mr-3`: l'icona resta dove la disegna il canvas.
 */
export default function PasswordField({
	id,
	name,
	label,
	value,
	onChange,
	autoComplete,
	error,
	autoFocus,
	describedBy,
}: PasswordFieldProps) {
	const { t } = useI18n();
	const [visible, setVisible] = useState(false);

	return (
		<Field
			id={id}
			name={name}
			label={label}
			type={visible ? "text" : "password"}
			value={value}
			onChange={(e) => onChange(e.target.value)}
			autoComplete={autoComplete}
			autoFocus={autoFocus}
			aria-describedby={describedBy}
			error={error}
			required
			trailing={
				<button
					type="button"
					onClick={() => setVisible((v) => !v)}
					aria-pressed={visible}
					aria-label={visible ? t.account.passwordCommon.hide : t.account.passwordCommon.show}
					className="-mr-3 w-11 h-11 shrink-0 flex items-center justify-center text-muted cursor-pointer rounded-full focus-visible:outline-2 focus-visible:outline-foreground"
				>
					{/* L'icona mostra l'AZIONE, non lo stato: a password visibile si
					    offre «nascondi». Concorda con l'aria-label. */}
					{visible ? <EyeOff size={20} strokeWidth={1.5} /> : <Eye size={20} strokeWidth={1.5} />}
				</button>
			}
		/>
	);
}
