"use client";

import Button from "@/components/UI/Button";
import ConfirmDialog from "@/components/UI/ConfirmDialog";
import { useI18n } from "./I18nProvider";
import type { useSignOutOthers } from "./useSignOutOthers";

/**
 * La conferma di «Esci dagli altri dispositivi» (#292). Dice prima ciò che chi ha perso un
 * telefono deve sapere: che gli altri escono entro un'ora e non subito, e che qui si resta.
 *
 * I bottoni stanno uno sopra l'altro: affiancati in un guscio da 320 «Esci dagli altri» non
 * ci sta. Non è rosso: non perde dati (v2 §6).
 */
export default function SignOutOthersDialog({
	others,
	onClose,
}: {
	others: ReturnType<typeof useSignOutOthers>;
	onClose: () => void;
}) {
	const { t } = useI18n();
	const { signOutOthers, pending, message } = others;

	return (
		<ConfirmDialog title={t.settings.signOutOthers.label} onClose={onClose}>
			<p className="text-note text-muted mb-5">{t.settings.signOutOthers.body}</p>
			{message && (
				<p role="alert" className="-mt-2 mb-4 text-note text-aka-ink">
					{message}
				</p>
			)}
			<div className="flex flex-col gap-2.5">
				<Button size="compact" onClick={signOutOthers} disabled={pending}>
					{pending ? t.settings.signOutOthers.pending : t.settings.signOutOthers.confirm}
				</Button>
				<Button size="compact" variant="secondary" onClick={onClose}>
					{t.common.cancel}
				</Button>
			</div>
		</ConfirmDialog>
	);
}
