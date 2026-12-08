"use client";
import { useState, useActionState, useEffect } from "react";
import { Pencil, RotateCw } from "lucide-react";
import { resendSignupLink, signup } from "@/app/(auth)/sign/action";
import PasswordField from "@/components/PasswordField";
import { AuthHeading, Spacer } from "@/components/UI/AuthShell";
import Button from "@/components/UI/Button";
import Checkbox from "@/components/UI/Checkbox";
import CommandRow from "@/components/UI/CommandRow";
import Field from "@/components/UI/Field";
import PasswordRequirements from "@/components/UI/PasswordRequirements";
import PromptLink from "@/components/UI/PromptLink";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import OAuthButtons from "@/components/features/OAuthButtons";
import { useI18n } from "@/components/features/I18nProvider";
import { logClientError } from "@/lib/client-errors";
import { fill } from "@/lib/i18n/format";

interface SignUpFormProps {
	onGoToSignIn: () => void;
}

/** Quanto aspettare fra un nuovo invio e l'altro: quanto GoTrue concede a un utente. */
const RESEND_WAIT_SECONDS = 60;

/**
 * La registrazione (30g) e, dopo l'invio, «Controlla la tua email».
 *
 * I campi sono controllati, e il modulo resta montato mentre si guarda la
 * conferma: «Usa un altro indirizzo» torna ai campi già scritti. Dopo un
 * errore del server, poi, nessun campo si svuota (React 19 azzera quelli non
 * controllati).
 *
 * Il nuovo invio del link è `resendSignupLink()`: vedi lì perché non ha il
 * tetto di `consumeRateLimit()`.
 */
export default function SignUpForm({ onGoToSignIn }: SignUpFormProps) {
	const { t } = useI18n();
	const [name, setName] = useState("");
	const [surname, setSurname] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [confirmPassword, setConfirmPassword] = useState("");
	const [consent, setConsent] = useState(false);
	const [passwordMismatch, setPasswordMismatch] = useState(false);
	const [state, formAction, pending] = useActionState(signup, {
		error: "",
		emailSent: false,
		email: "",
	});

	/*
	 * «Usa un altro indirizzo»: la conferma si lascia, ma lo `state` dell'action
	 * resta quello dell'ultimo invio. Si ricorda QUALE risultato si è lasciato:
	 * un nuovo invio ne produce un altro oggetto, e la conferma torna da sola.
	 */
	const [leftState, setLeftState] = useState<typeof state | null>(null);
	const showSent = state.emailSent && leftState !== state;

	// Il nuovo invio: la riga si spegne finché non passa il tempo.
	const [resending, setResending] = useState(false);
	const [resent, setResent] = useState(false);
	const [wait, setWait] = useState(0);
	const [resendError, setResendError] = useState<string | null>(null);

	useEffect(() => {
		if (wait <= 0) return;
		const id = setTimeout(() => setWait((w) => w - 1), 1000);
		return () => clearTimeout(id);
	}, [wait]);

	async function resend() {
		setResending(true);
		setResendError(null);
		try {
			const result = await resendSignupLink(state.email);
			if ("error" in result) {
				setResendError(result.error);
				return;
			}
			setResent(true);
			setWait(RESEND_WAIT_SECONDS);
		} catch (e) {
			logClientError("[nuovo invio del link]", e);
			setResendError(t.common.genericError);
		} finally {
			setResending(false);
		}
	}

	function chooseOtherAddress() {
		setLeftState(state);
		setResent(false);
		setWait(0);
		setResendError(null);
	}

	if (showSent) {
		const waiting = wait > 0;
		return (
			<>
				<AuthHeading
					title={t.auth.signUp.sentTitle}
					description={
						<>
							{t.auth.signUp.sentBefore}
							<strong className="font-medium text-foreground">{state.email}</strong>
							{t.auth.signUp.sentAfter}
						</>
					}
				/>

				<section aria-labelledby="not-arrived" className="mt-8">
					<SectionTitle id="not-arrived">{t.auth.signUp.notArrived}</SectionTitle>
					<StoneGroup>
						<CommandRow
							icon={<RotateCw size={22} strokeWidth={1.5} />}
							label={resending ? t.auth.signUp.resending : resent && waiting ? t.auth.signUp.resent : t.auth.signUp.resend}
							value={waiting ? fill(t.auth.signUp.resendWait, { s: wait }) : undefined}
							trailing="none"
							disabled={resending || waiting}
							onClick={resend}
						/>
						<CommandRow
							icon={<Pencil size={22} strokeWidth={1.5} />}
							label={t.auth.signUp.otherAddress}
							trailing="page"
							onClick={chooseOtherAddress}
						/>
					</StoneGroup>
					<p role="status" className="mt-3 px-1 text-note text-muted">
						{resendError ? (
							<span className="text-aka-ink">{resendError}</span>
						) : resent ? (
							t.auth.signUp.resentHint
						) : (
							t.auth.signUp.spamHint
						)}
					</p>
				</section>

				<Spacer />
				<PromptLink
					text={t.auth.signUp.alreadyConfirmed}
					action={t.auth.signIn.submit}
					onClick={onGoToSignIn}
					className="mt-6"
				/>
			</>
		);
	}

	return (
		<>
			<AuthHeading title={t.auth.signUp.heading} />

			<form
				onSubmit={(e) => {
					if (password !== confirmPassword) e.preventDefault();
					setPasswordMismatch(password !== confirmPassword);
				}}
				action={formAction}
				className="mt-6 flex flex-col gap-4"
			>
				<Field
					id="name"
					name="name"
					label={t.auth.signUp.firstName}
					type="text"
					autoComplete="given-name"
					required
					value={name}
					onChange={(e) => setName(e.target.value)}
				/>
				<Field
					id="surname"
					name="surname"
					label={t.auth.signUp.lastName}
					type="text"
					autoComplete="family-name"
					required
					value={surname}
					onChange={(e) => setSurname(e.target.value)}
				/>
				<Field
					id="email"
					name="email"
					label={t.auth.signIn.email}
					type="email"
					autoComplete="email"
					required
					value={email}
					onChange={(e) => setEmail(e.target.value)}
				/>

				<div className="flex flex-col gap-2">
					<PasswordField
						id="password"
						name="password"
						label={t.auth.signIn.password}
						autoComplete="new-password"
						value={password}
						onChange={setPassword}
						describedBy="password-requirements"
					/>
					<PasswordRequirements id="password-requirements" password={password} />
				</div>

				<PasswordField
					id="confirm-password"
					name="confirm-password"
					label={t.auth.signUp.confirmPassword}
					autoComplete="new-password"
					value={confirmPassword}
					onChange={setConfirmPassword}
					error={passwordMismatch && confirmPassword !== password ? t.auth.errors.passwordMismatch : undefined}
				/>

				<Checkbox id="privacy" name="privacy" checked={consent} onChange={setConsent}>
					{/* Spezzata in cinque perché due frammenti sono link: una frase unica
					    con segnaposto non potrebbe portare il markup. Le pagine legali non
					    esistono ancora (#135): per ora si sottolineano e basta. */}
					<span className="text-muted">
						{t.auth.signUp.consentBefore}
						<span className="font-medium text-foreground underline underline-offset-3 decoration-line-strong">
							{t.auth.signUp.consentTerms}
						</span>
						{t.auth.signUp.consentMiddle}
						<span className="font-medium text-foreground underline underline-offset-3 decoration-line-strong">
							{t.auth.signUp.consentPrivacy}
						</span>
						{t.auth.signUp.consentAfter}
					</span>
				</Checkbox>

				{state.error && (
					<p role="alert" className="text-note text-aka-ink">
						{state.error}
					</p>
				)}
				<Button type="submit" disabled={pending} className="mt-2">
					{pending ? t.auth.signUp.submitting : t.auth.signUp.submit}
				</Button>
			</form>

			<OAuthButtons />

			<PromptLink
				text={t.auth.welcome.haveAccount}
				action={t.auth.welcome.signIn}
				onClick={onGoToSignIn}
				className="mt-6"
			/>
		</>
	);
}
