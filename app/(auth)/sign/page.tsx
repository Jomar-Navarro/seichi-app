"use client";
import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import LoginForm, { type SignInNotice } from "@/components/LoginForm";
import SignUpForm from "@/components/SignUpForm";
import AuthShell from "@/components/UI/AuthShell";
import { useI18n } from "@/components/features/I18nProvider";
import { ClearOfflineBookmark } from "@/components/features/OfflineBookmark";

/**
 * Accesso e registrazione (30g): due viste della stessa pagina, senza le
 * linguette di prima. Ognuna rimanda all'altra con una riga in fondo («Non hai
 * un account? Registrati»). Se ne monta una sola: due moduli nascosti insieme
 * avrebbero due campi `email` nello stesso documento.
 */
export default function Sign() {
	const router = useRouter();
	const { t } = useI18n();
	const [tab, setTab] = useState<"signin" | "signup">("signin");
	const [notice, setNotice] = useState<SignInNotice | null>(null);

	useEffect(() => {
		const params = new URLSearchParams(window.location.search);
		const wantsSignup = params.get("tab") === "signup";
		// Impostato da resetPassword() dopo un recupero andato a buon fine
		const passwordReset = params.get("reset") === "1";
		// Da signOutOtherDevices(), se questa sessione l'aveva già chiusa un altro dispositivo
		const sessionClosed = params.get("sessione") === "chiusa";

		// Le setState in effect sono volute: i query param esistono solo a runtime
		// sul client e vengono subito ripuliti dall'URL. Basta un disable: la regola
		// segnala una volta per effetto, non per singola chiamata.
		// eslint-disable-next-line react-hooks/set-state-in-effect
		if (wantsSignup) setTab("signup");
		if (passwordReset) setNotice({ text: t.auth.signIn.passwordReset, done: true });
		if (sessionClosed) setNotice({ text: t.settings.signOutOthers.sessionClosed, done: false });
		if (wantsSignup || passwordReset || sessionClosed) router.replace("/sign");
		// `t` fra le dipendenze perché l'effetto ne legge una stringa. È stabile
		// (memoizzato in I18nProvider), quindi non fa rigirare nulla.
	}, [router, t]);

	return (
		<AuthShell center>
			<ClearOfflineBookmark />
			{tab === "signup" ? (
				<SignUpForm onGoToSignIn={() => setTab("signin")} />
			) : (
				<LoginForm onGoToSignUp={() => setTab("signup")} notice={notice} />
			)}
		</AuthShell>
	);
}
