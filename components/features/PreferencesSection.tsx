"use client";

import { useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { Bell, Coins, Globe } from "lucide-react";
import { updatePreferences } from "@/app/(main)/impostazioni/actions";
import { useI18n } from "@/components/features/I18nProvider";
import ChoiceMenu from "@/components/UI/ChoiceMenu";
import CommandRow from "@/components/UI/CommandRow";
import { StoneGroup } from "@/components/UI/Surface";
import ThemeSection from "@/components/features/ThemeSection";
import { currencyDecimals, currencySymbol, fill } from "@/lib/i18n/format";
import {
	CURRENCIES,
	DEFAULT_LOCALE,
	LOCALE_LABELS,
	LOCALES,
	isCurrency,
	normalizeLocale,
	type Currency,
} from "@/lib/i18n/config";
import { logClientError } from "@/lib/client-errors";
import { pushSummary, subscribePushSummary } from "@/lib/push-client";

/**
 * Il gruppo «Preferenze» di Impostazioni (30f): il tema e due righe `CommandRow` con la «⌄»
 * (D17), da mettere in uno `StoneGroup`; ognuna apre la tendina `ChoiceMenu`
 * sotto di sé. La frase «Cambia solo il simbolo…» (#171) sta dentro la
 * tendina della valuta, in cima: si legge quando si sceglie, e a riposo la
 * riga dice solo la valuta.
 *
 * L'elenco e la guardia della valuta vivono in `lib/i18n/config.ts`, accanto a
 * `LOCALES`, perché servono anche alle server action che validano la
 * scrittura. Che ogni codice ammesso sia anche NOMINABILE lo dice il compilatore:
 * `currencies[code]` esce dalle chiavi del dizionario se se ne aggiunge una
 * senza tradurla.
 *
 * Il gruppo è questo: tema, valuta, lingua e notifiche. Un salvataggio fallito (tema a
 * parte, che è un cookie) mette la frase aka sotto il gruppo e riporta il valore
 * a com'era.
 */
interface PreferencesSectionProps {
	currency: string;
	language: string;
	userId: string;
}

type Menu = "currency" | "language";

export default function PreferencesSection({ currency, language, userId }: PreferencesSectionProps) {
	const router = useRouter();
	const { locale, t } = useI18n();
	const currencies = t.settings.currencies;
	const [cur, setCur] = useState<Currency>(isCurrency(currency) ? currency : "EUR");
	// ⚠️ `normalizeLocale` e non `language in LANGUAGES`: il confronto secco
	// falliva su "IT"/"EN", i valori che l'onboarding ha scritto per mesi, e
	// ripiegava su "it" mostrando "Italiano" a chi aveva scelto English.
	const [lang, setLang] = useState<string>(normalizeLocale(language) ?? DEFAULT_LOCALE);
	// Sta nel browser: il server non lo sa, e finché non si sa la riga non lo dice (#167).
	const push = useSyncExternalStore(subscribePushSummary, () => pushSummary(userId), () => null);
	const [saving, setSaving] = useState(false);
	const [error, setError] = useState<string | null>(null);
	// La tendina aperta e la riga che l'ha aperta: come in `SelectField`, l'ancora
	// viaggia nello stato e non in un ref letto durante il render.
	const [menu, setMenu] = useState<{ which: Menu; anchor: HTMLElement } | null>(null);

	/*
	 * ⚠️ La riga mostra la scelta PRIMA che il server la confermi, quindi un
	 * salvataggio fallito deve rimetterla com'era (#124). Prima l'esito veniva
	 * ignorato: la riga diceva "USD" o "English" mentre il database conteneva
	 * ancora la scelta di prima, e nessun messaggio lo spiegava — fino al
	 * ricaricamento, quando la scelta "salvata" spariva da sola.
	 *
	 * `previous` si passa da fuori e non si legge dallo stato: dentro `onSelect`
	 * lo stato è già stato aggiornato al valore nuovo.
	 */
	async function save(nextCur: Currency, nextLang: string, previous: { cur: Currency; lang: string }) {
		setSaving(true);
		setError(null);
		let failed: string | null = null;
		try {
			const res = await updatePreferences(nextCur, nextLang);
			if ("error" in res) failed = res.error ?? t.common.genericError;
			else router.refresh();
		} catch (e) {
			logClientError("[preferenze] salvataggio:", e);
			failed = t.common.genericError;
		} finally {
			setSaving(false);
		}
		if (failed) {
			setCur(previous.cur);
			setLang(previous.lang);
			setError(failed);
		}
	}

	/** «Euro (€)»: il nome e il simbolo, nella riga come nella tendina. */
	const currencyLabel = (code: Currency) =>
		fill(t.settings.preferences.currencyOption, { name: currencies[code], symbol: currencySymbol(code, locale) });

	// La frase della tendina: per una valuta senza decimali (lo yen) in coda
	// c'è l'avviso sui centesimi, che a schermo cambiano (12,50 si legge 13).
	const currencyNote =
		t.settings.preferences.currencyHint +
		(currencyDecimals(cur) === 0 ? ` ${t.settings.preferences.currencyHintNoDecimals}` : "");

	function open(which: Menu) {
		return (e: React.MouseEvent<HTMLButtonElement>) => {
			const anchor = e.currentTarget;
			// Un secondo tocco sulla riga aperta la chiude.
			setMenu((m) => (m?.which === which ? null : { which, anchor }));
		};
	}

	return (
		<>
			{/*
			 * Le righe sono figlie DIRETTE dello `StoneGroup`, che mette da sé i
			 * divisori contando i figli: dentro un componente non si vedrebbero.
			 * Per questo il gruppo sta qui e non nella pagina.
			 *
			 * Un solo salvataggio alla volta, e le righe si spengono mentre dura
			 * (review della #124): con due salvataggi sovrapposti il ripristino del
			 * primo cancellava la scelta del secondo.
			 */}
			<StoneGroup>
				<ThemeSection />
				<CommandRow
					icon={<Coins size={22} strokeWidth={1.5} />}
					label={t.settings.preferences.currency}
					value={currencyLabel(cur)}
					trailing="menu"
					expanded={menu?.which === "currency"}
					disabled={saving}
					onClick={open("currency")}
				/>
				<CommandRow
					icon={<Globe size={22} strokeWidth={1.5} />}
					label={t.settings.preferences.language}
					// Gli endonimi non passano dal dizionario: restano «Italiano» e «English»
					// in entrambe le lingue, altrimenti chi cerca la propria non la
					// riconoscerebbe.
					value={LOCALE_LABELS[lang as keyof typeof LOCALE_LABELS] ?? LOCALE_LABELS[DEFAULT_LOCALE]}
					trailing="menu"
					expanded={menu?.which === "language"}
					disabled={saving}
					onClick={open("language")}
				/>
				<CommandRow
					icon={<Bell size={22} strokeWidth={1.5} />}
					label={t.push.title}
					value={push && t.push[push]}
					trailing="page"
					href="/impostazioni/notifiche"
				/>
			</StoneGroup>

			{/* Sotto il gruppo, non sotto la riga: dice di un salvataggio, e il valore torna quello di prima. */}
			{error && (
				<p role="alert" className="mt-3 text-note text-aka-ink">
					{error}
				</p>
			)}

			{menu?.which === "currency" && (
				<ChoiceMenu
					anchor={menu.anchor}
					width="anchor"
					label={t.settings.preferences.currency}
					note={currencyNote}
					options={CURRENCIES.map((code) => ({ value: code, label: currencyLabel(code) }))}
					selected={cur}
					onSelect={(next) => {
						// La guardia stringe lo `string` al codice tipizzato. Le opzioni
						// le generiamo noi, quindi non può fallire — ma è il compilatore
						// a saperlo, non un commento.
						if (!isCurrency(next)) return;
						setCur(next);
						save(next, lang, { cur, lang });
					}}
					onClose={(refocus) => {
						setMenu(null);
						if (refocus) menu.anchor.focus();
					}}
				/>
			)}
			{menu?.which === "language" && (
				<ChoiceMenu
					anchor={menu.anchor}
					width="anchor"
					label={t.settings.preferences.language}
					options={LOCALES.map((code) => ({ value: code, label: LOCALE_LABELS[code] }))}
					selected={lang}
					onSelect={(next) => {
						setLang(next);
						save(cur, next, { cur, lang });
					}}
					onClose={(refocus) => {
						setMenu(null);
						if (refocus) menu.anchor.focus();
					}}
				/>
			)}
		</>
	);
}
