"use client";

import { useRef, useState, type FormEvent } from "react";
import PasswordField from "@/components/PasswordField";
import Button from "@/components/UI/Button";
import Field from "@/components/UI/Field";
import PanelSheet from "@/components/UI/PanelSheet";
import { fill } from "@/lib/i18n/format";
import type { OtherAccount } from "@/lib/portachiavi";
import { useI18n } from "./I18nProvider";
import { requestSwitch } from "./useAccountSwitch";

/**
 * L'accesso a un altro account senza uscire da questo (#292): uno nuovo, o `account`, se la sua
 * sessione è scaduta.
 *
 * ⚠️ Mai «Password dimenticata?»: il link dell'email aprirebbe l'altro account al posto di quello in
 * uso, senza metterlo da parte. Per lo stesso motivo chi entra con Google o Facebook qui non può.
 */
export default function SignInSheet({ account, onClose }: { account: OtherAccount | null; onClose: () => void }) {
	const { t } = useI18n();
	const [email, setEmail] = useState(account?.email ?? "");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);
	const running = useRef(false);

	async function submit(e: FormEvent) {
		e.preventDefault();
		if (running.current) return;
		running.current = true;
		setPending(true);
		setError(null);
		const failure = await requestSwitch({ email, password }, t);
		if (!failure) return;
		running.current = false;
		setPending(false);
		setError(failure.error);
	}

	return (
		<PanelSheet
			title={account ? t.accountSwitch.signInAgain : t.accountSwitch.add}
			subtitle={account ? fill(t.accountSwitch.expired, { name: account.displayName }) : undefined}
			// L'accesso in corso non si annulla: chiuso, la pagina cambierebbe da sola un attimo dopo.
			onClose={() => (pending ? false : onClose())}
		>
			{account && !account.hasPassword ? (
				<p className="mt-4 text-body">{t.accountSwitch.providerOnly}</p>
			) : (
				<form onSubmit={submit} className="mt-4 flex flex-col gap-4">
					<Field
						name="email"
						label={t.auth.signIn.email}
						type="email"
						autoComplete="email"
						required
						value={email}
						onChange={(e) => setEmail(e.target.value)}
					/>
					<PasswordField
						name="password"
						label={t.auth.signIn.password}
						autoComplete="current-password"
						value={password}
						onChange={setPassword}
					/>
					{error && (
						<p role="alert" className="text-note text-aka-ink">
							{error}
						</p>
					)}
					{/* Non si spegne: spento perderebbe il fuoco, e il secondo invio lo ferma `running`. */}
					<Button type="submit" className="mt-2">
						{pending ? t.accountSwitch.wait : t.auth.signIn.submit}
					</Button>
				</form>
			)}
		</PanelSheet>
	);
}
