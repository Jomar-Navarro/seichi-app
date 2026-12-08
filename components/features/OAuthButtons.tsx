"use client";

import { GoogleIcon, FacebookIcon } from "@/components/icons";
import Button from "@/components/UI/Button";
import { useI18n } from "@/components/features/I18nProvider";
import { signInWithFacebook, signInWithGoogle } from "@/app/(auth)/sign/action";

/**
 * «oppure» e i due servizi (scheda 30g, §3): una riga sottile con la parola al
 * centro, poi due bottoni secondari a tutta larghezza, uno sotto l'altro, con
 * il logo nei colori del servizio.
 *
 * Seguono il modulo e non stanno in fondo allo schermo: staccati dai campi non
 * si leggerebbero come l'alternativa (D18).
 */
export default function OAuthButtons() {
	const { t } = useI18n();

	return (
		<>
			<div className="my-6 flex items-center gap-3">
				<span aria-hidden className="flex-1 h-px bg-line" />
				<span className="text-caption text-muted">{t.auth.signIn.or}</span>
				<span aria-hidden className="flex-1 h-px bg-line" />
			</div>
			<div className="flex flex-col gap-3">
				<Button variant="secondary" icon={<GoogleIcon />} onClick={() => signInWithGoogle()} className="w-full">
					{t.auth.signIn.withGoogle}
				</Button>
				<Button variant="secondary" icon={<FacebookIcon />} onClick={() => signInWithFacebook()} className="w-full">
					{t.auth.signIn.withFacebook}
				</Button>
			</div>
		</>
	);
}
