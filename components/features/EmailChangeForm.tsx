"use client";

import { useState, useTransition } from "react";
import { unstable_isUnrecognizedActionError, unstable_rethrow } from "next/navigation";
import { Lock, Mail } from "lucide-react";
import PasswordInput from "@/components/UI/PasswordInput";
import StatusScreen from "@/components/UI/StatusScreen";
import SubmitButton from "@/components/UI/SubmitButton";
import {
	requestEmailChange,
	verifyCurrentPassword,
} from "@/app/(main)/impostazioni/account/actions";
import { useI18n } from "@/components/features/I18nProvider";
import { useIsOffline } from "@/components/features/useIsOffline";
import { logClientError } from "@/lib/client-errors";

type Step = "identity" | "newEmail" | "sent";

export default function EmailChangeForm({ currentEmail }: { currentEmail: string }) {
	const { t } = useI18n();
	const [step, setStep] = useState<Step>("identity");
	const [password, setPassword] = useState("");
	const [newEmail, setNewEmail] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, startTransition] = useTransition();
	const isOffline = useIsOffline();
	// Senza rete un'action già partita non fallisce, aspetta: lo si dice qui, dove si è toccato.
	const message = pending && isOffline ? t.account.offline.dropped : error;

	function handleIdentity() {
		if (isOffline) return setError(t.account.offline.needed);
		setError(null);
		startTransition(async () => {
			try {
				const result = await verifyCurrentPassword(password);
				if ("error" in result) setError(result.error);
				else setStep("newEmail");
			} catch (e) {
				unstable_rethrow(e);
				logClientError("[account] verifica della password:", e);
				if (!unstable_isUnrecognizedActionError(e)) setError(t.account.email.verifyNoAnswer);
			}
		});
	}

	function handleSubmit() {
		if (isOffline) return setError(t.account.offline.needed);
		setError(null);
		startTransition(async () => {
			try {
				// La password viene rimandata al server: il passo 1 non lascia uno
				// stato di cui il server possa fidarsi.
				const result = await requestEmailChange(newEmail, password);
				if ("error" in result) setError(result.error);
				else {
					setPassword("");
					setStep("sent");
				}
			} catch (e) {
				unstable_rethrow(e);
				logClientError("[account] cambio dell'email:", e);
				if (!unstable_isUnrecognizedActionError(e)) setError(t.account.email.requestNoAnswer);
			}
		});
	}

	if (step === "sent") {
		return (
			<StatusScreen
				icon={<Mail size={30} style={{ color: "var(--color-midori)" }} strokeWidth={1.5} />}
				title={t.account.email.sentTitle}
				description={t.account.email.sentDescription}
			/>
		);
	}

	if (step === "identity") {
		return (
			<>
				<p className="text-[13px] text-muted mb-5.5">{t.account.email.confirmIdentity}</p>

				<div className="flex flex-col gap-1.5 mb-3.5">
					<span className="text-[11.5px] text-disabled ml-0.5">{t.account.email.currentEmail}</span>
					<p className="px-4 py-4 rounded-2xl bg-input ring-border text-sm text-muted truncate">
						{currentEmail}
					</p>
				</div>

				<PasswordInput
					name="current-password"
					value={password}
					onChange={setPassword}
					placeholder={t.account.email.password}
					icon={<Lock size={18} className="shrink-0" />}
					autoComplete="current-password"
					// Solo per la password sbagliata: con la rete che manca si controllerebbe la cosa sana.
					invalid={error === t.errors.wrongPassword}
				/>

				{message && (
					<p role="alert" className="text-xs text-center mb-3 text-aka-ink">
						{message}
					</p>
				)}

				<SubmitButton
					label={t.common.continue}
					pendingLabel={t.account.email.verifying}
					pending={pending}
					disabled={!password}
					onClick={handleIdentity}
					className="mt-3"
				/>
			</>
		);
	}

	return (
		<>
			<p className="text-[13px] text-muted mb-5.5">{t.account.email.newEmailIntro}</p>

			<div className="flex items-center gap-3 px-4 rounded-[18px] bg-input ring-border text-muted mb-6">
				<Mail size={18} className="shrink-0" />
				<input
					type="email"
					value={newEmail}
					autoFocus
					placeholder={t.account.email.newEmailPlaceholder}
					autoComplete="email"
					onChange={(e) => setNewEmail(e.target.value)}
					className="grow shrink basis-0 min-w-0 bg-transparent outline-none text-foreground text-base py-3.5 placeholder:text-muted/60"
				/>
			</div>

			{message && (
				<p role="alert" className="text-xs text-center mb-3 text-aka-ink">
					{message}
				</p>
			)}

			<SubmitButton
				label={t.account.email.sendRequest}
				pendingLabel={t.account.email.sending}
				pending={pending}
				disabled={!newEmail}
				onClick={handleSubmit}
			/>
		</>
	);
}
