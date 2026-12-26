"use client";

import TextAction from "@/components/UI/TextAction";
import { useI18n } from "./I18nProvider";
import { useSignOut } from "./useSignOut";

/**
 * I due comandi in fondo a `/start`: «Esci» (#294) ed «Elimina il tuo account»
 * (#313). Un client component per «Esci», che dice quando non riesce (#341):
 * la frase sta sotto i due comandi, non fra l'uno e l'altro.
 */
export default function StartExits() {
	const { t } = useI18n();
	const { form, pending, message } = useSignOut();
	return (
		<div className="mt-2">
			<div className="flex flex-wrap justify-center gap-x-6">
				<form {...form}>
					<TextAction submit disabled={pending}>
						{t.settings.signOut}
					</TextAction>
				</form>
				<TextAction href="/impostazioni/elimina">{t.settings.deleteAccount}</TextAction>
			</div>
			{message && (
				<p role="alert" className="mt-2 text-note text-center text-aka-ink">
					{message}
				</p>
			)}
		</div>
	);
}
