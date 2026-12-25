import AuthShell, { Spacer } from "@/components/UI/AuthShell";
import Button from "@/components/UI/Button";
import Enso from "@/components/UI/Enso";
import PromptLink from "@/components/UI/PromptLink";
import { ClearOfflineBookmark } from "@/components/features/OfflineBookmark";
import { getI18n } from "@/lib/i18n/server";

/**
 * Il benvenuto (30g): la pagina del marchio. L'ensō da 72, «Seichi» a 40, sotto
 * il nome giapponese con la sua riga, una frase sola; in fondo «Crea il tuo
 * account» e l'azione di testo per chi ha già un account.
 *
 * Server component: i due comandi sono link veri, che funzionano anche prima
 * dell'idratazione.
 */
export default async function WelcomePage() {
	const { t } = await getI18n();

	return (
		<AuthShell center>
			<ClearOfflineBookmark />
			<Spacer />
			<div className="flex flex-col items-center text-center">
				<Enso size={72} decorative />
				<h1 className="mt-6 text-hero">Seichi</h1>
				{/* 整地 resta: è il nome giapponese da cui viene «Seichi». */}
				<p className="mt-2 text-note text-muted">整地 · {t.brand.tagline}</p>
				<p className="mt-8 text-section font-normal">{t.auth.welcome.lead}</p>
			</div>
			<Spacer />
			<div className="flex flex-col items-stretch gap-1">
				<Button href="/sign?tab=signup">{t.auth.welcome.createAccount}</Button>
				<PromptLink text={t.auth.welcome.haveAccount} action={t.auth.welcome.signIn} href="/sign" />
			</div>
		</AuthShell>
	);
}
