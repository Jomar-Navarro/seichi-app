import AuthShell from "@/components/UI/AuthShell";
import AuthStatus from "@/components/UI/AuthStatus";
import Button from "@/components/UI/Button";
import { getI18n } from "@/lib/i18n/server";

/**
 * Dove `/callback` manda un link che non si scambia (30g): una pagina di esito,
 * con la frase di sempre e un solo comando, verso l'accesso. Server component,
 * perché il comando è un link e non serve altro.
 */
export default async function AuthCodeErrorPage() {
	const { t } = await getI18n();

	return (
		<AuthShell center>
			<AuthStatus title={t.auth.codeError.title} description={t.auth.codeError.description}>
				<Button variant="secondary" href="/sign" className="w-full">
					{t.auth.codeError.backToLogin}
				</Button>
			</AuthStatus>
		</AuthShell>
	);
}
