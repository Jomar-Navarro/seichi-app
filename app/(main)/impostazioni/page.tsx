import Link from "next/link";
import type { ReactNode } from "react";
import { ChevronRight, Download, KeyRound, LayoutGrid, Lock, LogOut, Mail, Repeat, Trash2, TriangleAlert, Upload } from "lucide-react";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";
import { getAccountContext } from "@/lib/account";
import { getDailyJobHealth } from "@/lib/jobs";
import { getI18n } from "@/lib/i18n/server";
import { fill, lookup } from "@/lib/i18n/format";
import { APP_LOCK_ENABLED_COOKIE } from "@/lib/app-lock";
import Avatar from "@/components/UI/Avatar";
import CommandRow from "@/components/UI/CommandRow";
import PageHeader from "@/components/UI/PageHeader";
import { StoneGroup } from "@/components/UI/Surface";
import PinLockStatus from "@/components/features/PinLockStatus";
import PreferencesSection from "@/components/features/PreferencesSection";
import GlobalBudgetSection from "@/components/features/GlobalBudgetSection";
import { signOut } from "./actions";
import pkg from "@/package.json";
import { logServerError } from "@/lib/errors";

/** Un gruppo con il suo titolo di sezione (18 a 600, v2 §8): niente maiuscolo spaziato. */
function Section({ id, title, children, className = "" }: { id: string; title: string; children: ReactNode; className?: string }) {
	return (
		<section id={id} aria-labelledby={`${id}-titolo`} className={className}>
			<h2 id={`${id}-titolo`} className="text-section mb-3">
				{title}
			</h2>
			{children}
		</section>
	);
}

/** Le icone delle righe: Lucide a 22, tratto 1,5, nel testo secondario (D13). */
const ICON = { size: 22, strokeWidth: 1.5 } as const;

/**
 * `/impostazioni` (30f), sul modello approvato: un indice che si scorre a colpo
 * d'occhio, solo gruppi di pietra piatta (D12), senza vetro. Cinque gruppi più
 * uno finale senza titolo; il segno in fondo a ogni riga dice cosa apre (D17).
 * Scheda: `docs/design/schede/impostazioni.md`.
 */
export default async function ImpostazioniPage() {
	const [account, jobHealth] = await Promise.all([
		getAccountContext(),
		getDailyJobHealth(),
	]);
	const { t } = await getI18n();

	const supabase = await createClient();
	// Il filtro esplicito è ridondante con la policy RLS, ed è voluto: se un
	// domani quella policy venisse allentata, il conteggio non deve diventare
	// globale senza che nessuno se ne accorga.
	const { count: categoriesCount, error: categoriesError } = await supabase
		.from("categories")
		.select("id", { count: "exact", head: true })
		.eq("user_id", account.userId);
	// ⚠️ Su un errore la riga non dice "0" (#124): uno zero è un'affermazione —
	// "non hai categorie" — e su una lettura fallita è falsa.
	if (categoriesError) logServerError("[impostazioni] conteggio categorie:", categoriesError.message);

	// Fase 26a — il PIN vero non lascia mai questo dispositivo (localStorage),
	// ma il flag "un PIN è configurato" è nel cookie apposta per questo: farlo
	// sapere anche a schermate che non sono la schermata di blocco. È solo la
	// copia del PIN (#125): `PinLockStatus` la usa per il primo disegno e nel
	// browser decide con `localStorage`, o chi ha il PIN leggerebbe «Spento».
	const pinEnabled = (await cookies()).get(APP_LOCK_ENABLED_COOKIE)?.value === "1";

	return (
		<div className="flex flex-col min-h-dvh px-5 pt-8 pb-36 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full">
			{/* La freccia solo sul telefono: sul computer la pagina è di primo livello. */}
			<PageHeader title={t.settings.title} backHref="/" backPhoneOnly />

			{/*
				L'avviso del job (#47, #160), SOTTO il titolo e SOPRA ogni gruppo, a
				tutta larghezza: è l'unica riga della pagina su cui c'è qualcosa da
				fare, e sta dove si vede per prima. Compare SOLO quando il job è fermo:
				una riga permanente «automazioni: ok» sarebbe rumore. Il kin resta,
				perché qui il colore dice uno stato (v2 §6) — ambra e non rosso: il
				rosso in questa app è «uscite». Porta a /impostazioni/ricorrenti, dove
				l'avviso spiega cosa manca. L'etichetta segue l'AMBITO: «automazioni
				ferme» sarebbe falso se a fallire sono state le sole notifiche.
			*/}
			{jobHealth?.stale && (
				<StoneGroup className="mt-6">
					<Link
						href="/impostazioni/ricorrenti"
						className="flex items-center gap-3.5 min-h-14 px-5 py-3 text-kin-ink hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
					>
						<TriangleAlert aria-hidden {...ICON} className="shrink-0 text-kin" />
						<span className="flex-1 min-w-0 text-body font-medium">{t.jobHealth[jobHealth.scope].rowLabel}</span>
						<ChevronRight aria-hidden size={20} strokeWidth={1.5} className="shrink-0 text-muted" />
					</Link>
				</StoneGroup>
			)}

			{/*
				Telefono: una colonna. Da `lg:` due colonne allineate in alto (scheda §5):
				a sinistra chi sei e come vedi l'app, a destra cosa gestisci. È
				l'ECCEZIONE alla regola «split da `xl:`» di `stili.md`, dalla #114: qui
				non ci sono importi grandi ma righe, le stesse del telefono, e a 1024 ogni
				colonna misura ~332, la larghezza di un iPhone SE.
			*/}
			<div className="mt-6 flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:gap-x-6 lg:items-start">
				<div className="flex flex-col gap-8">
					<Section id="account" title={t.settings.groups.account}>
						<StoneGroup>
							{/* Il profilo: l'avatar da 40, il nome e la «›». L'email non c'è: la dice la riga sotto (v2 §11). */}
							<Link
								href="/impostazioni/profilo"
								className="flex items-center gap-3.5 min-h-16 pl-4 pr-5 py-3 text-foreground hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
							>
								<Avatar src={account.avatarUrl} initials={account.initials} size={40} />
								<span className="flex-1 min-w-0 text-body font-medium truncate">{account.displayName}</span>
								<ChevronRight aria-hidden size={20} strokeWidth={1.5} className="shrink-0 text-muted" />
							</Link>
							<CommandRow
								icon={<Mail {...ICON} />}
								label={t.settings.email}
								value={account.email}
								trailing="page"
								href="/impostazioni/email"
							/>
						</StoneGroup>
					</Section>

					<Section id="preferenze" title={t.settings.groups.preferences}>
						{/* Tema, valuta e lingua: il gruppo lo compone il client, per i divisori e le tendine. */}
						<PreferencesSection currency={account.currency} language={account.language} />
					</Section>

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
					<Section id="budget" title={t.settings.groups.budget} className="scroll-mt-[calc(env(safe-area-inset-top)+2rem)]">
						<GlobalBudgetSection />
					</Section>
				</div>

				<div className="flex flex-col gap-8">
					<Section id="dati" title={t.settings.groups.data}>
						<StoneGroup>
							<CommandRow
								icon={<LayoutGrid {...ICON} />}
								label={t.settings.groups.categories}
								value={categoriesError ? t.common.unavailable : (categoriesCount ?? 0)}
								trailing="page"
								href="/impostazioni/categorie"
							/>
							<CommandRow
								icon={<Repeat {...ICON} />}
								label={t.settings.recurringTransactions}
								trailing="page"
								href="/impostazioni/ricorrenti"
							/>
							<CommandRow icon={<Upload {...ICON} />} label={t.settings.importData} trailing="page" href="/impostazioni/importa" />
							<CommandRow icon={<Download {...ICON} />} label={t.settings.exportData} trailing="page" href="/impostazioni/esporta" />
						</StoneGroup>
					</Section>

					<Section id="sicurezza" title={t.settings.groups.security}>
						<StoneGroup>
							{/*
							 * Per un account entrato con Google o Facebook la riga resta, spenta e
							 * senza «›», e dice chi gestisce la password: il provider si legge da
							 * `user.identities`, la stessa fonte di `hasPasswordIdentity`.
							 */}
							{account.hasPasswordIdentity ? (
								<CommandRow icon={<KeyRound {...ICON} />} label={t.settings.password} trailing="page" href="/impostazioni/password" />
							) : (
								<CommandRow
									icon={<KeyRound {...ICON} />}
									label={t.settings.password}
									value={
										account.externalProvider
											? lookup(
													t.settings.providers,
													account.externalProvider,
													(provider) => fill(t.settings.passwordManagedBy, { provider }),
													t.settings.passwordManagedByOther,
												)
											: t.settings.passwordManagedByOther
									}
									trailing="none"
									disabled
								/>
							)}
							{/*
							 * Fase 26b: niente più una riga "Blocco biometrico" separata qui. Il
							 * biometrico vive SOTTO il PIN (dipende da lui, si accende solo quando
							 * il PIN è già attivo — vedi lib/app-lock.ts): una seconda riga a
							 * livello della pagina sarebbe un secondo «›» verso la STESSA
							 * destinazione, con lo stesso stato duplicato in due posti.
							 */}
							<CommandRow
								icon={<Lock {...ICON} />}
								label={t.settings.pinLock}
								value={<PinLockStatus serverEnabled={pinEnabled} />}
								trailing="page"
								href="/impostazioni/blocco"
							/>
						</StoneGroup>
					</Section>

					{/*
						In fondo, senza titolo. «Esci» è un comando e non è pericoloso: l'inchiostro
						principale, ed esce subito: uscire non perde niente. Il rosso resta su
						«Elimina il tuo account», l'unica azione che perde dati senza ritorno (v2 §6).
					*/}
					<div>
						<StoneGroup>
							<form action={signOut}>
								<button
									type="submit"
									className="w-full text-left cursor-pointer hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
								>
									<CommandRow icon={<LogOut {...ICON} />} label={t.settings.signOut} trailing="none" />
								</button>
							</form>
							<CommandRow
								icon={<Trash2 {...ICON} className="text-aka-ink" />}
								label={t.settings.deleteAccount}
								tone="danger"
								trailing="page"
								href="/impostazioni/elimina"
							/>
						</StoneGroup>
						{/* Una didascalia, non una riga: non si tocca e non fa niente (v2 §2). */}
						<p className="mt-4 text-center text-caption text-muted">{fill(t.settings.version, { version: pkg.version })}</p>
					</div>
				</div>
			</div>
		</div>
	);
}
