"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { savePreferences } from "@/app/(onboarding)/actions";
import {
	Euro,
	DollarSign,
	PoundSterling,
	JapaneseYen,
	SwissFranc,
	Sprout,
} from "lucide-react";
import Button from "@/components/UI/legacy/Button";
import Select from "@/components/UI/Select";
import OnboardingProgress from "@/components/UI/OnboardingProgress";
import { CURRENCIES, DEFAULT_LOCALE, LOCALE_LABELS, type Currency } from "@/lib/i18n/config";
import { useI18n } from "@/components/features/I18nProvider";

/**
 * Solo l'icona: il nome viene da `t.settings.currencies`, l'elenco da
 * `CURRENCIES` (#171). Era una lista sua, senza il franco che le Impostazioni
 * offrivano: due elenchi della stessa cosa divergono. Il `Record` fa fallire
 * la compilazione a una valuta aggiunta senza icona.
 */
const CURRENCY_ICONS: Record<Currency, React.ReactNode> = {
	EUR: <Euro size={18} />,
	USD: <DollarSign size={18} />,
	GBP: <PoundSterling size={18} />,
	CHF: <SwissFranc size={18} />,
	JPY: <JapaneseYen size={18} />,
};

// I `value` sono i tag canonici minuscoli, gli stessi che finiscono in
// `profiles.language` e nel cookie. Erano "IT"/"EN" e le impostazioni leggevano
// minuscolo: la scelta dell'inglese si perdeva per strada senza dirlo.
// L'etichetta è l'endonimo e non si traduce — chi cerca l'inglese non riconosce
// la parola "Inglese".
const languages = [
	{
		value: "it",
		label: LOCALE_LABELS.it,
		icon: <span className="text-base">🇮🇹</span>,
	},
	{
		value: "en",
		label: LOCALE_LABELS.en,
		icon: <span className="text-base">🇬🇧</span>,
	},
];

export default function PreferencePage() {
	const router = useRouter();
	const { t } = useI18n();
	const currencies = CURRENCIES.map((value) => ({
		value,
		icon: CURRENCY_ICONS[value],
		label: t.settings.currencies[value],
	}));
	const [currency, setCurrency] = useState("EUR");
	const [language, setLanguage] = useState<string>(DEFAULT_LOCALE);
	const [isLoading, setIsLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);

	const handleContinue = async () => {
		setIsLoading(true);
		setError(null);
		// `catch` e non `finally`: vedi `handleComplete` in /category.
		try {
			const result = await savePreferences(currency, language);
			if ("error" in result) {
				setError(result.error ?? t.common.unknownError);
				setIsLoading(false);
				return;
			}
			router.push("/category");
		} catch {
			setError(t.common.genericError);
			setIsLoading(false);
		}
	};

	return (
		<div className="shrink grow basis-0 flex flex-col lg:flex-row overflow-hidden">
			{/* ── LEFT PANEL · desktop only ── */}
			<div className="hidden lg:flex flex-col w-2/5 lg:p-10 xl:p-14 border-r border-subtle onboarding-blur">
				<div className="flex items-center gap-2.5">
					{/* ⚠️ TRE livelli — issue #81. Guscio → vetro → contenuto. */}
					<div className="relative w-9 h-9 rounded-xl ring-border overflow-hidden shrink-0">
						<div className="absolute inset-0 bg-surface-elevated backdrop-blur-md" />
						<div className="relative w-full h-full flex items-center justify-center">
							<Sprout size={18} className="text-midori" />
						</div>
					</div>
					<span className="font-semibold text-sm">Seichi</span>
				</div>

				<div className="grow" />

				<div>
					<h4 className="uppercase tracking-[2.4px] text-xs text-muted mb-3">
						{t.onboarding.preference.eyebrow}
					</h4>
					<h2 className="lg:text-5xl xl:text-6xl 2xl:text-7xl font-semibold mb-4 leading-[1.1]">
						{t.onboarding.preference.headingLine1}
						<br />{t.onboarding.preference.headingLine2}
					</h2>
					<p className="lg:text-sm xl:text-base text-muted leading-[1.65] max-w-xs">
						{t.onboarding.preference.description}
					</p>
				</div>
			</div>

			{/* ── RIGHT PANEL ── */}
			<div className="grow lg:grow-0 lg:w-3/5 flex flex-col overflow-auto scrollbar-none">
				{/* Progress bar — true-centered at top */}
				<div className="relative z-10 pt-8 lg:pt-10">
					<OnboardingProgress currentStep={2} />
				</div>

				{/* ── MOBILE ── */}
				<div className="lg:hidden flex flex-col grow w-full max-w-md mx-auto px-6">
					<div className="mt-8 mb-6">
						<h4 className="uppercase tracking-[2.4px] text-xs text-muted mb-3">
							{t.onboarding.preference.eyebrow}
						</h4>
						<h2 className="text-4xl font-semibold mb-3 leading-[1.1]">
							{t.onboarding.preference.heading}
						</h2>
						<p className="text-muted leading-[1.65]">
							{t.onboarding.preference.description}
						</p>
					</div>
					<Select title={t.settings.preferences.currency} options={currencies} selected={currency} onChange={setCurrency} />
					<Select title={t.settings.preferences.language} options={languages} selected={language} onChange={setLanguage} />
					<div className="grow" />
					{error && <p className="text-aka-ink text-sm text-center mb-3">{error}</p>}
					<div className="pb-10">
						<Button onClick={handleContinue} disabled={isLoading} title={isLoading ? t.common.saving : t.common.continue} variant="welcome" />
					</div>
				</div>

				{/* ── DESKTOP ── */}
				<div className="hidden lg:flex flex-col grow px-14">
					<div className="grow flex items-center justify-center py-8">
						{/*
							⚠️ NIENTE `overflow-hidden` — issue #81 (i quadrati di Firefox).
							Questo pannello contiene DUE `Select`, e la loro tendina —
							`max-h-[min(340px,50dvh)]` — è quasi certamente più alta del
							pannello stesso, che qui è poco più di due righe di campo.
							Ritagliarlo taglierebbe la lista delle valute a metà. Stessa
							classe del riquadro categoria in `ImportFlow`: rimandato a un
							giro che progetti la separazione arrotonda/scorre apposta.
							Il BORDO invece si corregge comunque (`ring-border`, un
							box-shadow): non serve `overflow-hidden` per ritagliarsi bene
							in Firefox, solo lo sfocamento ne ha bisogno.
						*/}
						<div className="w-full max-w-lg xl:bg-surface xl:ring-border xl:rounded-2xl xl:px-10 xl:py-10 xl:backdrop-blur-sm">
							<Select title={t.settings.preferences.currency} options={currencies} selected={currency} onChange={setCurrency} />
							<Select title={t.settings.preferences.language} options={languages} selected={language} onChange={setLanguage} />
						</div>
					</div>
					{error && <p className="text-aka-ink text-sm text-center w-full max-w-lg mx-auto mb-3">{error}</p>}
					<div className="w-full max-w-lg mx-auto pb-14">
						<Button onClick={handleContinue} disabled={isLoading} title={isLoading ? t.common.saving : t.common.continue} variant="welcome" />
					</div>
				</div>
			</div>
		</div>
	);
}
