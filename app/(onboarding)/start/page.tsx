import { Globe, Landmark, LayoutGrid } from "lucide-react";
import { signOut } from "@/app/(main)/impostazioni/actions";
import AuthShell, { AuthHeading, Spacer } from "@/components/UI/AuthShell";
import Button from "@/components/UI/Button";
import CommandRow from "@/components/UI/CommandRow";
import OnboardingProgress from "@/components/UI/OnboardingProgress";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { fill } from "@/lib/i18n/format";
import { getI18n } from "@/lib/i18n/server";

/**
 * L'inizio dell'onboarding (30g): dice cosa verrà preparato, conto compreso.
 *
 * Il conto lo crea già `ensureFirstAccount()` (`../actions.ts`), ma prima non lo
 * diceva: chi entrava trovava un conto che non aveva scelto. Il nome nella riga
 * è quello che si scriverà (`onboarding.firstAccountName`), mai scritto a mano;
 * e le «25 proposte» sono quelle del catalogo, contate, non un numero nel testo.
 *
 * Le tre righe si leggono e non si toccano: niente segno in fondo (D17).
 * Server component: il bottone è un link, e funziona prima dell'idratazione.
 *
 * ⚠️ «Esci» sta qui perché dalla #294 ogni altra pagina riporta a questa: chi è
 * entrato con l'account sbagliato non arriva più al menu del profilo, e nella
 * PWA installata non c'è una barra degli indirizzi. Per lo stesso motivo c'è il
 * link all'eliminazione (#313), esente dal rimando (`gateAppliesTo()`): porta a
 * una pagina e non elimina niente, quindi non è in rosso.
 */
export default async function StartPage() {
	const { t } = await getI18n();
	const s = t.onboarding.start;

	return (
		<AuthShell center>
			<OnboardingProgress step={1} t={t.onboarding} />
			<div className="mt-8">
				<AuthHeading title={s.heading} description={s.description} />
			</div>

			<section aria-labelledby="prepare" className="mt-8">
				<SectionTitle id="prepare">{s.prepareTitle}</SectionTitle>
				<StoneGroup>
					<CommandRow
						icon={<Globe size={22} strokeWidth={1.5} />}
						label={s.languageTitle}
						subtitle={s.languageNote}
						trailing="none"
					/>
					<CommandRow
						icon={<LayoutGrid size={22} strokeWidth={1.5} />}
						label={s.categoriesTitle}
						subtitle={fill(s.categoriesNote, { n: Object.keys(t.presetCategories).length })}
						trailing="none"
					/>
					<CommandRow
						icon={<Landmark size={22} strokeWidth={1.5} />}
						label={s.accountTitle}
						subtitle={fill(s.accountNote, { name: t.onboarding.firstAccountName })}
						trailing="none"
					/>
				</StoneGroup>
			</section>

			<Spacer />
			<Button href="/preference">{s.cta}</Button>
			<div className="mt-2 flex flex-wrap justify-center gap-x-6">
				<form action={signOut}>
					<TextAction submit>{t.settings.signOut}</TextAction>
				</form>
				<TextAction href="/impostazioni/elimina">{t.settings.deleteAccount}</TextAction>
			</div>
		</AuthShell>
	);
}
