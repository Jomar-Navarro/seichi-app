"use client";
import { useActionState } from "react";
import Link from "next/link";
import { login, signInWithFacebook } from "@/app/(auth)/sign/action";
import { Mail } from "lucide-react";
import PasswordField from "@/components/PasswordField";
import { GoogleIcon, FacebookIcon } from "@/components/icons";
import Input from "@/components/UI/Input";
import Button from "@/components/UI/legacy/Button";
import SignTab from "@/components/UI/SignTab";
import BrandHeader from "./UI/BrandHeader";
import { signInWithGoogle } from "@/app/(auth)/sign/action";
import { useI18n } from "@/components/features/I18nProvider";

interface LoginFormProps {
	onTabChange?: (value: "signin" | "signup") => void;
	/** Conferma mostrata sopra il form, es. dopo un recupero password */
	notice?: string | null;
}

export default function LoginForm({ onTabChange, notice }: LoginFormProps) {
	const { t } = useI18n();
	const [state, formAction] = useActionState(login, { error: "" });

	return (
		<div className="grow shrink basis-0 flex flex-col h-full overflow-y-auto overscroll-contain scrollbar-none pt-12 px-7 pb-7 md:py-18 md:px-20 lg:p-8">
			{/*
				⚠️ TRE livelli, ma solo `lg:` conta — issue #81. Sotto `lg:` questo
				pannello non ha né arrotondamento né sfocatura: il vetro (sotto)
				resta un `div` vuoto e innocuo, senza alcun effetto sul mobile.
			*/}
			<div className="relative w-full max-w-md xl:max-w-lg 2xl:max-w-xl mx-auto grow lg:grow-0 my-auto flex flex-col lg:rounded-2xl lg:overflow-hidden lg:ring-border">
				<div className="absolute inset-0 lg:bg-surface lg:backdrop-blur-sm" />
				<div className="relative flex flex-col lg:px-8 lg:py-8 xl:px-10 xl:py-10">
				<div className="lg:hidden">
					<BrandHeader />
				</div>

				{/* Desktop heading */}
				<div className="hidden lg:block mb-6">
					<span className="text-xs text-muted uppercase tracking-widest mb-2 block">
						{t.auth.signIn.eyebrow}
					</span>
					<h2 className="text-3xl font-bold leading-tight">
						{t.auth.signIn.heading}
					</h2>
				</div>

				<SignTab
					onSignIn={() => {}}
					activeTab="signin"
					onSignUp={() => onTabChange?.("signup")}
				/>

				<div className="grow flex flex-col">
					{notice && (
						<p
							className="text-xs text-center rounded-2xl px-4 py-3 mb-4"
							// Testo sull'inchiostro, fondo e bordo sull'accento: è la
							// conferma di un'operazione di sicurezza appena riuscita, e
							// sul proprio stesso fondo l'accento la lasciava a ~3,1:1.
							// issue #81 — anello (box-shadow), non bordo: il colore è
							// traslucido (28%).
							style={{
								color: "var(--ink-midori)",
								background: "color-mix(in srgb, var(--color-midori) 12%, transparent)",
								boxShadow: "color-mix(in srgb, var(--color-midori) 28%, transparent) 0px 0px 0px 1px inset",
							}}
						>
							{notice}
						</p>
					)}

					{/* Form */}
					<form action={formAction} className="flex flex-col gap-3 mb-2">
						<Input
							id="email"
							name="email"
							placeholder={t.auth.signIn.email}
							type="email"
							icon={<Mail size={18} className="shrink-0" />}
						/>
						<PasswordField
							id="password"
							name="password"
							placeholder={t.auth.signIn.password}
						/>
						{state.error && (
							<div className="text-xs text-aka-ink text-center">{state.error}</div>
						)}
						<div className="text-right mb-2">
							<Link
								href="/recupera-password"
								className="text-xs cursor-pointer text-ao-ink tracking-widest"
							>
								{t.auth.signIn.forgotPassword}
							</Link>
						</div>
						<Button title={t.auth.signIn.submit} />
					</form>

					<p className="text-center text-sm text-muted mb-5">
						{t.auth.signIn.noAccount}{" "}
						<button
							onClick={() => onTabChange?.("signup")}
							type="button"
							// issue #69 — -m-2 p-2: link inline dentro una frase, non può
							// crescere quanto un bottone isolato senza rompere il testo;
							// resta un residuo dichiarato sotto i 44px pieni.
							className="-m-2 p-2 text-midori-ink cursor-pointer font-medium"
						>
							{t.auth.signIn.signUp}
						</button>
					</p>

					{/* Spacer — pushes OAuth to bottom on mobile */}
					<div className="grow" />

					<div className="flex items-center gap-3 mb-4">
						<span className="grow shrink basis-0 h-px bg-subtle" />
						<span className="text-muted text-xs">{t.auth.signIn.or}</span>
						<span className="grow shrink basis-0 h-px bg-subtle" />
					</div>

					<div className="flex gap-3 lg:pb-0">
						<Button
							onClick={() => signInWithGoogle()}
							title="Google"
							icon={<GoogleIcon />}
							variant="oauth"
						/>
						<Button
							onClick={() => signInWithFacebook()}
							title="Facebook"
							icon={<FacebookIcon />}
							variant="oauth"
						/>
					</div>
				</div>
				</div>
			</div>
		</div>
	);
}
