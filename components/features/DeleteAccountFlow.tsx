"use client";

import { useState, useTransition } from "react";
import { unstable_isUnrecognizedActionError, unstable_rethrow, useRouter } from "next/navigation";
import { Lock } from "lucide-react";
import PasswordInput from "@/components/UI/PasswordInput";
import SubmitButton from "@/components/UI/SubmitButton";
import { deleteAccount } from "@/app/(main)/impostazioni/account/actions";
import { useI18n } from "@/components/features/I18nProvider";
import { useIsOffline } from "@/components/features/useIsOffline";
import { clearOfflineNotes } from "@/lib/offline-notes";
import { logClientError } from "@/lib/client-errors";

const AKA = "var(--color-aka)";

interface DeleteAccountFlowProps {
	userId: string;
	email: string;
	/** Gli account OAuth non hanno password: si conferma solo digitando l'email */
	hasPasswordIdentity: boolean;
}

export default function DeleteAccountFlow({ userId, email, hasPasswordIdentity }: DeleteAccountFlowProps) {
	const router = useRouter();
	const { t } = useI18n();
	const [confirmed, setConfirmed] = useState(false);
	const [typedEmail, setTypedEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, startTransition] = useTransition();
	const isOffline = useIsOffline();
	// Senza rete un'action già partita non fallisce, aspetta: lo si dice qui, dove si è toccato.
	const message = pending && isOffline ? t.account.offline.dropped : error;

	const emailMatches = typedEmail.trim().toLowerCase() === email.toLowerCase();
	const ready = emailMatches && (!hasPasswordIdentity || password.length > 0);

	function handleDelete() {
		if (isOffline) return setError(t.account.offline.needed);
		setError(null);
		startTransition(async () => {
			try {
				const result = await deleteAccount(typedEmail, password);
				if (result?.error) setError(result.error);
			} catch (e) {
				// Riuscita, la action rimanda a /welcome, e il rimando arriva qui come un errore di
				// Next: `unstable_rethrow()` lo riconosce e lo risolleva. Solo allora l'account non c'è
				// più, e con lui se ne vanno le sue spese annotate senza rete (#309). Un guasto passa
				// oltre, le annotazioni restano, e si dice sul posto (#341).
				try {
					unstable_rethrow(e);
				} catch (redirected) {
					clearOfflineNotes(userId);
					throw redirected;
				}
				logClientError("[account] eliminazione:", e);
				if (!unstable_isUnrecognizedActionError(e)) setError(t.account.delete.noAnswer);
			}
		});
	}

	/* Passo 1 — avviso */
	if (!confirmed) {
		return (
			<>
				<p className="text-[13.5px] text-muted leading-relaxed mb-7">
					{t.account.delete.warning}
				</p>

				<SubmitButton label={t.common.cancel} onClick={() => router.push("/impostazioni")} />

				<button
					type="button"
					onClick={() => setConfirmed(true)}
					// issue #69 — py-3.5 invece di py-2: ~44px, link isolato sotto il
					// bottone Annulla.
					className="w-full text-center text-sm font-medium mt-4.5 py-3.5 cursor-pointer"
					style={{ color: AKA }}
				>
					{t.common.continue}
				</button>
			</>
		);
	}

	/* Passo 2 — conferma esplicita */
	return (
		<>
			<p className="text-[13px] text-muted mb-5.5">{t.account.delete.typeEmail}</p>

			<input
				type="text"
				value={typedEmail}
				autoFocus
				// Il placeholder NON contiene l'email: scriverci dentro la risposta
				// ridurrebbe la conferma a un copia-e-incolla di ciò che è a schermo.
				placeholder={t.account.delete.emailPlaceholder}
				autoComplete="off"
				autoCapitalize="none"
				spellCheck={false}
				onChange={(e) => setTypedEmail(e.target.value)}
				className="w-full px-4 py-4 rounded-2xl bg-input outline-none text-base mb-4 placeholder:text-muted/60"
				// issue #81 — anello (box-shadow), non bordo: il colore è traslucido (30%).
				style={{ boxShadow: `color-mix(in srgb, ${AKA} 30%, transparent) 0px 0px 0px 1px inset` }}
			/>

			{hasPasswordIdentity && (
				<PasswordInput
					name="current-password"
					value={password}
					onChange={setPassword}
					placeholder={t.account.email.password}
					icon={<Lock size={18} className="shrink-0" />}
					autoComplete="current-password"
				/>
			)}

			{message && (
				<p role="alert" className="text-xs text-center mb-3 mt-1 text-aka-ink">
					{message}
				</p>
			)}

			<SubmitButton
				label={t.account.delete.deleteForever}
				pendingLabel={t.account.delete.deleting}
				pending={pending}
				disabled={!ready}
				onClick={handleDelete}
				danger
				className="mt-3"
			/>
		</>
	);
}
