"use client";

import TextAction from "@/components/UI/TextAction";
import { useI18n } from "./I18nProvider";
import ExitDialog from "./ExitDialog";
import { useExit } from "./useExit";

/**
 * I due comandi in fondo a `/start`: «Esci» (#294) ed «Elimina il tuo account»
 * (#313). Un client component per «Esci», che dice quando non riesce (#341):
 * la frase sta sotto i due comandi, non fra l'uno e l'altro. Chi è arrivato qui aggiungendo un account
 * da «Esci» torna a quello di prima (#292): qui il nome può non esserci ancora, e lo dice l'email.
 */
export default function StartExits({ email }: { email?: string }) {
	const { t } = useI18n();
	const exit = useExit();
	const { form, disabled, message } = exit;
	return (
		<div className="mt-2">
			<div className="flex flex-wrap justify-center gap-x-6">
				<form {...form}>
					<TextAction submit disabled={disabled}>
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
			{exit.asking && <ExitDialog exit={exit} name={email} />}
		</div>
	);
}
