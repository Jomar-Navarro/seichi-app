"use client";

import { useState, useTransition } from "react";
import { AuthHeading } from "@/components/UI/AuthShell";
import Button from "@/components/UI/Button";
import Field from "@/components/UI/Field";
import TextAction from "@/components/UI/TextAction";
import { requestPasswordReset } from "@/app/(auth)/recupera-password/actions";
import { useI18n } from "@/components/features/I18nProvider";
import { logClientError } from "@/lib/client-errors";

/**
 * Il recupero della password (30g): titolo, una frase, il campo Email, «Invia
 * il link» e, sotto, l'azione di testo per tornare all'accesso. Dopo l'invio
 * la stessa pagina dice «Controlla la tua email», e risponde sempre così: vedi
 * `requestPasswordReset()` sul perché non distingue gli indirizzi.
 */
export default function ForgotPasswordForm() {
	const { t } = useI18n();
	const [email, setEmail] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [sent, setSent] = useState(false);
	const [pending, startTransition] = useTransition();

	function handleSubmit(event: React.FormEvent) {
		event.preventDefault();
		setError(null);
		startTransition(async () => {
			// try/catch: senza, un'eccezione (rete, sessione) lascia il bottone
			// «Invio…» finché la transizione non finisce, e la pagina muta.
			try {
				const result = await requestPasswordReset(email);
				if ("error" in result) setError(result.error);
				else setSent(true);
			} catch (e) {
				logClientError("[recupero password]", e);
				setError(t.common.genericError);
			}
		});
	}

	if (sent) {
		return (
			<>
				<AuthHeading title={t.auth.recovery.sentTitle} description={t.auth.recovery.sentDescription} />
				<Button variant="secondary" href="/sign" className="mt-8 w-full">
					{t.auth.recovery.backToLogin}
				</Button>
			</>
		);
	}

	return (
		<>
			<AuthHeading title={t.auth.recovery.title} description={t.auth.recovery.intro} />
			<form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
				<Field
					name="email"
					label={t.auth.signIn.email}
					type="email"
					autoComplete="email"
					autoFocus
					required
					value={email}
					onChange={(e) => setEmail(e.target.value)}
				/>
				{error && (
					<p role="alert" className="text-note text-aka-ink">
						{error}
					</p>
				)}
				<Button type="submit" disabled={pending} className="mt-2">
					{pending ? t.auth.recovery.sending : t.auth.recovery.submit}
				</Button>
			</form>
			<div className="mt-3 flex justify-center">
				<TextAction href="/sign" size="body">
					{t.auth.recovery.backToLogin}
				</TextAction>
			</div>
		</>
	);
}
