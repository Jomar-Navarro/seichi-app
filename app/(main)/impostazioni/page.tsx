import { getI18n } from "@/lib/i18n/server";
import PageHeader from "@/components/UI/PageHeader";
import { AccountGroup, DataGroup, ExitGroup, JobAlertRow, SecurityGroup, SettingsSection } from "@/components/features/SettingsIndex";
import PreferencesSection from "@/components/features/PreferencesSection";
import GlobalBudgetSection from "@/components/features/GlobalBudgetSection";
import { loadSettingsIndex } from "./settings-index";

/**
 * `/impostazioni` (30f), sul modello approvato: un indice che si scorre a colpo
 * d'occhio, solo gruppi di pietra piatta (D12), senza vetro. Cinque gruppi più
 * uno finale senza titolo; il segno in fondo a ogni riga dice cosa apre (D17).
 * Scheda: `docs/design/schede/impostazioni.md`.
 *
 * Da 1280 (#261, D21, variante A) l'elenco lo tiene il layout, a sinistra, e
 * questa pagina è il pannello «Generali»: Preferenze e Budget, i soli gruppi
 * che si usano sul posto. I gruppi che aprono qualcosa si nascondono da `xl:`
 * (`display: none`, fuori dal Tab: la copia viva è quella dell'elenco).
 * Scheda: `docs/design/schede/computer.md` §4.
 */
export default async function ImpostazioniPage() {
	const [{ account, index }, { t }] = await Promise.all([loadSettingsIndex(), getI18n()]);

	return (
		<div className="flex flex-col min-h-dvh px-5 pt-8 pb-36 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full xl:min-h-0! xl:p-0 xl:mx-0 xl:max-w-140">
			{/* La freccia solo sul telefono: sul computer la pagina è di primo livello. */}
			<div className="xl:hidden">
				<PageHeader title={t.settings.title} backHref="/" backPhoneOnly />
			</div>
			<div className="hidden xl:block">
				<PageHeader title={t.settings.general} />
			</div>

			{/*
				L'avviso del job (#47, #160), SOTTO il titolo e SOPRA ogni gruppo, a
				tutta larghezza: è l'unica riga della pagina su cui c'è qualcosa da
				fare, e sta dove si vede per prima. Da `xl:` sta in cima all'elenco.
			*/}
			{index.jobAlert && <JobAlertRow label={index.jobAlert} className="mt-6 xl:hidden" />}

			{/*
				Telefono: una colonna. Da `lg:` due colonne allineate in alto (scheda §5):
				a sinistra chi sei e come vedi l'app, a destra cosa gestisci. È
				l'ECCEZIONE alla regola «split da `xl:`» di `stili.md`, dalla #114: qui
				non ci sono importi grandi ma righe, le stesse del telefono, e a 1024 ogni
				colonna misura ~332, la larghezza di un iPhone SE. Da `xl:` torna una
				colonna sola, con Preferenze e Budget.
			*/}
			<div className="mt-6 flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:items-start xl:flex">
				<div className="flex flex-col gap-8">
					<div className="xl:hidden">
						<AccountGroup data={index} idPrefix="" />
					</div>

					<SettingsSection id="preferenze" title={t.settings.groups.preferences}>
						{/* Tema, valuta e lingua: il gruppo lo compone il client, per i divisori e le tendine. */}
						<PreferencesSection currency={account.currency} language={account.language} />
					</SettingsSection>

					{/*
						`id="budget"`: ci porta il passo «Imposta un budget» della card dei
						primi passi (#163), con `/impostazioni#budget`. Lo scroll lo fa Next da
						sé (Link con hash), istantaneo: nessuna animazione da dichiarare.
						⚠️ `scroll-mt`: nessuna pagina ha un header fisso (#86), ma la
						safe-area in alto è un padding del contenitore che scorre via; senza
						margine il titolo finirebbe a y=0, sotto la barra di stato della PWA su
						iOS. Safe-area più il `pt-8` con cui si apre ogni pagina.
						Carica da sé: i periodi di budget dipendono dal fuso dell'utente, che
						un server component non conosce.
					*/}
					<SettingsSection id="budget" title={t.settings.groups.budget} className="scroll-mt-[calc(env(safe-area-inset-top)+2rem)]">
						<GlobalBudgetSection />
					</SettingsSection>
				</div>

				<div className="flex flex-col gap-8 xl:hidden">
					<DataGroup data={index} idPrefix="" />
					<SecurityGroup data={index} idPrefix="" />
					<ExitGroup />
				</div>
			</div>
		</div>
	);
}
