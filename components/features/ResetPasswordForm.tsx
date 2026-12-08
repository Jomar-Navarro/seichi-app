"use client";

import { useState, useTransition } from "react";
import PasswordField from "@/components/PasswordField";
import { AuthHeading } from "@/components/UI/AuthShell";
import Button from "@/components/UI/Button";
import PasswordRequirements from "@/components/UI/PasswordRequirements";
import TextAction from "@/components/UI/TextAction";
import { resetPassword } from "@/app/(auth)/recupera-password/actions";
import { PASSWORD_MIN_LENGTH } from "@/lib/password";
import { useI18n } from "@/components/features/I18nProvider";
import { logClientError } from "@/lib/client-errors";

/**
 * La nuova password dopo il link (30g): i due campi, i requisiti della
 * registrazione, «Salva la password». Se il link è scaduto, la frase dice cosa
 * fare e l'azione di testo porta a chiederne un altro.
 */
export default function ResetPasswordForm() {
	const { t } = useI18n();
	const [password, setPassword] = useState("");
	const [confirm, setConfirm] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [expired, setExpired] = useState(false);
	const [pending, startTransition] = useTransition();

	const ready = password.length >= PASSWORD_MIN_LENGTH && confirm.length > 0;

	function handleSubmit(event: React.FormEvent) {
		event.preventDefault();
		setError(null);
		setExpired(false);
		startTransition(async () => {
			// In caso di successo l'action fa redirect su /sign?reset=1 e non
			// torna qui: la conferma viene mostrata dalla pagina di accesso.
			try {
				const result = await resetPassword(password, confirm);
				if (result && "error" in result) {
					setError(result.error);
					setExpired(result.expired === true);
				}
			} catch (e) {
				logClientError("[reimposta password]", e);
				setError(t.common.genericError);
			}
		});
	}

	return (
		<>
			<AuthHeading title={t.auth.recovery.resetTitle} />
			<form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
				<div className="flex flex-col gap-2">
					<PasswordField
						name="new-password"
						label={t.auth.recovery.newPassword}
						autoComplete="new-password"
						autoFocus
						value={password}
						onChange={setPassword}
						describedBy="reset-requirements"
					/>
					<PasswordRequirements id="reset-requirements" password={password} />
				</div>
				<PasswordField
					name="confirm-password"
					label={t.auth.recovery.confirmPassword}
					autoComplete="new-password"
					value={confirm}
					onChange={setConfirm}
					error={confirm.length > 0 && confirm !== password ? t.auth.errors.passwordMismatch : undefined}
				/>

				{error && (
					<p role="alert" className="text-note text-aka-ink">
						{error}
					</p>
				)}
				{expired && (
					<div>
						<TextAction href="/recupera-password">{t.auth.recovery.requestAnother}</TextAction>
					</div>
				)}
				<Button type="submit" disabled={!ready || pending} className="mt-2">
					{pending ? t.auth.recovery.resetting : t.auth.recovery.reset}
				</Button>
			</form>
		</>
	);
}
