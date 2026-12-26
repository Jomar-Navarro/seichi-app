"use client";

import { useState, useTransition } from "react";
import { unstable_isUnrecognizedActionError, unstable_rethrow, useRouter } from "next/navigation";
import { Check } from "lucide-react";
import PasswordInput from "@/components/UI/PasswordInput";
import PasswordStrength from "@/components/UI/PasswordStrength";
import StatusScreen from "@/components/UI/StatusScreen";
import SubmitButton from "@/components/UI/SubmitButton";
import { changePassword } from "@/app/(main)/impostazioni/account/actions";
import { useI18n } from "@/components/features/I18nProvider";
import { useIsOffline } from "@/components/features/useIsOffline";
import { PASSWORD_MIN_LENGTH } from "@/lib/password";
import { logClientError } from "@/lib/client-errors";

export default function PasswordChangeForm() {
	const router = useRouter();
	const { t } = useI18n();
	const [current, setCurrent] = useState("");
	const [next, setNext] = useState("");
	const [confirm, setConfirm] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [done, setDone] = useState(false);
	const [pending, startTransition] = useTransition();
	const isOffline = useIsOffline();
	// Senza rete un'action già partita non fallisce, aspetta: lo si dice qui, dove si è toccato.
	const message = pending && isOffline ? t.account.offline.dropped : error;

	const ready = current.length > 0 && next.length >= PASSWORD_MIN_LENGTH && confirm.length > 0;

	function handleSubmit() {
		if (isOffline) return setError(t.account.offline.needed);
		setError(null);
		startTransition(async () => {
			try {
				const result = await changePassword(current, next, confirm);
				if ("error" in result) setError(result.error);
				else setDone(true);
			} catch (e) {
				// L'action non ha risposto (#341): senza `catch` si prendeva la pagina
				// d'errore, con i campi. Se non esiste più dopo un deploy lo dice
				// l'avviso di versione nuova, che parte da `logClientError()`.
				unstable_rethrow(e);
				logClientError("[account] password:", e);
				if (!unstable_isUnrecognizedActionError(e)) setError(t.account.password.noAnswer);
			}
		});
	}

	if (done) {
		return (
			<StatusScreen
				icon={<Check size={30} style={{ color: "var(--color-midori)" }} strokeWidth={2.2} />}
				title={t.account.password.updatedTitle}
				shape="circle"
			>
				<SubmitButton label={t.common.done} onClick={() => router.push("/impostazioni")} />
			</StatusScreen>
		);
	}

	return (
		<>
			<PasswordInput
				name="current-password"
				label={t.account.password.current}
				value={current}
				onChange={setCurrent}
				autoComplete="current-password"
			/>
			<PasswordInput
				name="new-password"
				label={t.account.password.new}
				value={next}
				onChange={setNext}
				autoComplete="new-password"
			/>
			<PasswordInput
				name="confirm-password"
				label={t.account.password.confirm}
				value={confirm}
				onChange={setConfirm}
				autoComplete="new-password"
				invalid={confirm.length > 0 && confirm !== next}
			/>

			<PasswordStrength password={next} />

			{message && (
				<p role="alert" className="text-xs text-center mb-3 text-aka-ink">
					{message}
				</p>
			)}

			<SubmitButton
				label={t.account.password.update}
				pendingLabel={t.account.password.updating}
				pending={pending}
				disabled={!ready}
				onClick={handleSubmit}
			/>
		</>
	);
}
