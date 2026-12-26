"use client";
import { useActionState, useState } from "react";
import { Check, TriangleAlert } from "lucide-react";
import { login } from "@/app/(auth)/sign/action";
import PasswordField from "@/components/PasswordField";
import { AuthHeading, Spacer } from "@/components/UI/AuthShell";
import Button from "@/components/UI/Button";
import Field from "@/components/UI/Field";
import PromptLink from "@/components/UI/PromptLink";
import TextAction from "@/components/UI/TextAction";
import { StoneGroup } from "@/components/UI/Surface";
import OAuthButtons from "@/components/features/OAuthButtons";
import { useI18n } from "@/components/features/I18nProvider";

interface LoginFormProps {
	onGoToSignUp: () => void;
	/** Perché si è qui, sopra i campi */
	notice?: SignInNotice | null;
}

export interface SignInNotice {
	text: string;
	/** Una cosa riuscita, con la spunta, o una che non lo è. */
	done: boolean;
}

/**
 * L'accesso (30g, scheda §3): ensō da 40, «Accedi», i campi con l'etichetta
 * sopra, «Password dimenticata?» a destra sotto la password, il bottone
 * principale, poi «oppure» e i due servizi. In fondo la strada per chi non ha
 * un account.
 *
 * ⚠️ I due campi sono controllati: dopo un errore, React 19 azzera i campi non
 * controllati di un modulo con `action`, e chi ha sbagliato una lettera si
 * ritroverebbe a riscrivere tutto.
 */
export default function LoginForm({ onGoToSignUp, notice }: LoginFormProps) {
	const { t } = useI18n();
	const [state, formAction, pending] = useActionState(login, { error: "" });
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");

	return (
		<>
			<AuthHeading title={t.auth.signIn.heading} />

			{notice && (
				<StoneGroup divider="full" className="mt-6">
					<div role="status" className="flex items-center gap-3 px-5 py-4 text-note">
						{notice.done ? (
							<Check aria-hidden size={20} strokeWidth={1.75} className="shrink-0" />
						) : (
							<TriangleAlert aria-hidden size={20} strokeWidth={1.75} className="shrink-0 text-aka-ink" />
						)}
						<p>{notice.text}</p>
					</div>
				</StoneGroup>
			)}

			<form action={formAction} className="mt-6 flex flex-col gap-4">
				<Field
					id="email"
					name="email"
					label={t.auth.signIn.email}
					type="email"
					autoComplete="email"
					required
					value={email}
					onChange={(e) => setEmail(e.target.value)}
				/>
				<div className="flex flex-col gap-1">
					<PasswordField
						id="password"
						name="password"
						label={t.auth.signIn.password}
						autoComplete="current-password"
						value={password}
						onChange={setPassword}
					/>
					<div className="flex justify-end">
						<TextAction href="/recupera-password">{t.auth.signIn.forgotPassword}</TextAction>
					</div>
				</div>
				{state.error && (
					<p role="alert" className="text-note text-aka-ink">
						{state.error}
					</p>
				)}
				<Button type="submit" disabled={pending} className="mt-2">
					{pending ? t.auth.signIn.submitting : t.auth.signIn.submit}
				</Button>
			</form>

			<OAuthButtons />

			<Spacer />
			<PromptLink
				text={t.auth.signIn.noAccount}
				action={t.auth.signIn.signUp}
				onClick={onGoToSignUp}
				className="mt-6"
			/>
		</>
	);
}
