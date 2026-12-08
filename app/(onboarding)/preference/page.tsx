"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { savePreferences } from "@/app/(onboarding)/actions";
import AuthShell, { AuthHeading, Spacer } from "@/components/UI/AuthShell";
import Button from "@/components/UI/Button";
import Chip, { ChipRow } from "@/components/UI/Chip";
import OnboardingProgress from "@/components/UI/OnboardingProgress";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import { CURRENCIES, LOCALE_LABELS, LOCALES, type Currency } from "@/lib/i18n/config";
import { currencySymbol } from "@/lib/i18n/format";
import { useI18n } from "@/components/features/I18nProvider";
import { logClientError } from "@/lib/client-errors";

/**
 * Lingua e valuta (30g): chip e righe al posto delle tendine, senza bandiere.
 * Due e cinque opzioni si vedono tutte senza aprire niente, e una bandiera è un
 * paese, non una lingua (l'inglese non è del Regno Unito).
 *
 * La lingua parte da quella che l'app sta già parlando (la negoziata dal
 * browser); la valuta da euro. I `value` sono i tag canonici minuscoli, gli
 * stessi che finiscono in `profiles.language` e nel cookie. L'etichetta di una
 * lingua è l'endonimo e non si traduce: chi cerca l'inglese non riconosce la
 * parola «Inglese».
 *
 * Le valute sono radio nativi dentro una riga: tastiera e screen reader
 * funzionano come sempre, e il simbolo viene da `Intl` (`currencySymbol`).
 */
export default function PreferencePage() {
	const router = useRouter();
	const { t, locale } = useI18n();
	const [currency, setCurrency] = useState<Currency>("EUR");
	const [language, setLanguage] = useState<string>(locale);
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const handleContinue = async () => {
		setIsLoading(true);
		setError(null);
		// `catch` e non `finally`: su un salvataggio riuscito il bottone deve
		// restare spento fino alla navigazione. Una promise rifiutata (rete,
		// sessione) invece lo lasciava spento per sempre, senza un messaggio.
		try {
			const result = await savePreferences(currency, language);
			if ("error" in result) {
				setError(result.error ?? t.common.unknownError);
				setIsLoading(false);
				return;
			}
			router.push("/category");
		} catch (e) {
			logClientError("[onboarding] preferenze:", e);
			setError(t.common.genericError);
			setIsLoading(false);
		}
	};

	const p = t.onboarding.preference;

	return (
		<AuthShell center>
			<OnboardingProgress step={2} t={t.onboarding} />
			<div className="mt-8">
				<AuthHeading title={p.heading} mark={false} />
			</div>

			<section aria-labelledby="pref-language" className="mt-8">
				<SectionTitle id="pref-language">{p.languageTitle}</SectionTitle>
				<ChipRow role="radiogroup" aria-labelledby="pref-language">
					{LOCALES.map((value) => (
						<Chip
							key={value}
							role="radio"
							aria-checked={language === value}
							selected={language === value}
							onClick={() => setLanguage(value)}
						>
							{LOCALE_LABELS[value]}
						</Chip>
					))}
				</ChipRow>
			</section>

			<section aria-labelledby="pref-currency" className="mt-8">
				<SectionTitle id="pref-currency">{p.currencyTitle}</SectionTitle>
				<StoneGroup divider="full">
					{CURRENCIES.map((value) => (
						<label
							key={value}
							className="relative flex items-center gap-3 min-h-13 px-5 text-body cursor-pointer has-focus-visible:outline-2 has-focus-visible:-outline-offset-2 has-focus-visible:outline-foreground"
						>
							<input
								type="radio"
								name="currency"
								value={value}
								checked={currency === value}
								onChange={() => setCurrency(value)}
								className="sr-only"
							/>
							<span className={`flex-1 ${currency === value ? "font-medium" : ""}`}>{t.settings.currencies[value]}</span>
							<span className="text-muted">{currencySymbol(value, locale)}</span>
							<span aria-hidden className="w-5 h-5 flex">
								{currency === value && <Check size={20} strokeWidth={1.75} />}
							</span>
						</label>
					))}
				</StoneGroup>
				<p className="mt-3 px-1 text-note text-muted">{p.currencyNote}</p>
			</section>

			<Spacer />
			{error && (
				<p role="alert" className="mb-3 text-note text-aka-ink">
					{error}
				</p>
			)}
			<Button onClick={handleContinue} disabled={isLoading}>
				{isLoading ? t.common.saving : t.common.continue}
			</Button>
		</AuthShell>
	);
}
