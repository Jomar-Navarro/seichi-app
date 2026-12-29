"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useId, useState, useSyncExternalStore, type ReactNode } from "react";
import { ChevronRight, Download, KeyRound, LayoutGrid, Lock, LogOut, Mail, MonitorSmartphone, Repeat, Trash2, TriangleAlert, Upload } from "lucide-react";
import { useI18n } from "@/components/features/I18nProvider";
import Avatar from "@/components/UI/Avatar";
import CommandRow from "@/components/UI/CommandRow";
import ExplainTerm from "@/components/UI/ExplainTerm";
import { StoneGroup } from "@/components/UI/Surface";
import { isComputer, isPinEnabledOnClient, subscribeComputer, subscribePin } from "@/lib/app-lock";
import { useUIStore } from "@/store/useUIStore";
import SignOutOthersDialog from "./SignOutOthersDialog";
import ExitDialog from "./ExitDialog";
import { useSettingsAccounts } from "./SettingsAccounts";
import { useExit } from "./useExit";
import { useSignOutOthers } from "./useSignOutOthers";
import { fill } from "@/lib/i18n/format";
import pkg from "@/package.json";

/**
 * L'elenco di Impostazioni, a gruppi (30f), in un posto solo.
 *
 * Lo montano due chiamanti: la pagina `/impostazioni`, che sul telefono e sul
 * tablet È l'elenco, e da 1280 il layout di `/impostazioni`, che lo tiene a
 * sinistra della sottopagina aperta (#261, D21: una pagina con poco contenuto
 * sta accanto all'elenco da cui si sceglie). Le righe non esistono in due
 * copie: una riga aggiunta qui compare in entrambi.
 *
 * Client per sapere quale riga è aperta (`usePathname`) e per il PIN, che sta
 * nel browser. I dati arrivano dal server (`loadSettingsIndex`).
 */
export interface SettingsIndexData {
	displayName: string;
	avatarUrl: string | null;
	initials: string;
	email: string;
	/** Il conteggio, o «non disponibile» su una lettura fallita (#124): mai uno 0 inventato. */
	categoriesValue: string | number;
	/** Chi gestisce la password di un account entrato con un provider; `null` se ne ha una. */
	passwordManagedBy: string | null;
	/** La copia del PIN nel cookie: solo il primo disegno (#125). */
	pinEnabled: boolean;
	/** L'etichetta dell'avviso del job fermo (#47, #160), o `null` a job sano. */
	jobAlert: string | null;
}

/** Le icone delle righe: Lucide a 22, tratto 1,5, nel testo secondario (D13). */
const ICON = { size: 22, strokeWidth: 1.5 } as const;

/** La riga apre la pagina aperta accanto, o una sua figlia. */
function isCurrent(pathname: string, href: string) {
	return pathname === href || pathname.startsWith(`${href}/`);
}

/** Un gruppo con il suo titolo di sezione (18 a 600, v2 §8): niente maiuscolo spaziato. */
export function SettingsSection({
	id,
	title,
	children,
	className = "",
}: {
	id: string;
	title: string;
	children: ReactNode;
	className?: string;
}) {
	return (
		<section id={id} aria-labelledby={`${id}-titolo`} className={className}>
			<h2 id={`${id}-titolo`} className="text-section mb-3">
				{title}
			</h2>
			{children}
		</section>
	);
}

/**
 * L'avviso del job (#47, #160): compare SOLO quando il job è fermo, perché una
 * riga permanente «automazioni: ok» sarebbe rumore. Il kin resta, perché qui il
 * colore dice uno stato (v2 §6), ambra e non rosso: il rosso in questa app è
 * «uscite». Porta a /impostazioni/ricorrenti, dove l'avviso spiega cosa manca.
 */
export function JobAlertRow({ label, className = "" }: { label: string; className?: string }) {
	return (
		<StoneGroup className={className}>
			<Link
				href="/impostazioni/ricorrenti"
				className="flex items-center gap-3.5 min-h-14 px-5 py-3 text-kin-ink hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
			>
				<TriangleAlert aria-hidden {...ICON} className="shrink-0 text-kin" />
				<span className="flex-1 min-w-0 text-body font-medium">{label}</span>
				<ChevronRight aria-hidden size={20} strokeWidth={1.5} className="shrink-0 text-muted" />
			</Link>
		</StoneGroup>
	);
}

/** Account: il profilo (l'avatar da 40, il nome e la «›») e l'email. Sotto, gli altri di questo dispositivo (#292). */
export function AccountGroup({ data, idPrefix }: { data: SettingsIndexData; idPrefix: string }) {
	const { t } = useI18n();
	const pathname = usePathname();
	const profileCurrent = isCurrent(pathname, "/impostazioni/profilo");
	const accounts = useSettingsAccounts(data.displayName);
	return (
		<>
			<SettingsSection id={`${idPrefix}account`} title={t.settings.groups.account}>
				<StoneGroup>
					{/* L'email non c'è: la dice la riga sotto (v2 §11). */}
					<Link
						href="/impostazioni/profilo"
						aria-current={profileCurrent ? "page" : undefined}
						className={`flex items-center gap-3.5 min-h-16 pl-4 pr-5 py-3 text-foreground focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${
							profileCurrent ? "bg-selected" : "hover:bg-selected active:bg-selected"
						}`}
					>
						<Avatar src={data.avatarUrl} initials={data.initials} size={40} />
						<span className="flex-1 min-w-0 text-body font-medium truncate">{data.displayName}</span>
						<ChevronRight aria-hidden size={20} strokeWidth={1.5} className="shrink-0 text-muted" />
					</Link>
					<CommandRow
						icon={<Mail {...ICON} />}
						label={t.settings.email}
						value={data.email}
						trailing="page"
						href="/impostazioni/email"
						current={isCurrent(pathname, "/impostazioni/email")}
					/>
					{accounts.addRow}
				</StoneGroup>
			</SettingsSection>
			{accounts.others && (
				<SettingsSection id={`${idPrefix}altri-account`} title={t.accountSwitch.others}>
					{accounts.others}
				</SettingsSection>
			)}
			{accounts.panels}
		</>
	);
}

/** Dati: categorie, ricorrenti, import, export. */
export function DataGroup({ data, idPrefix }: { data: SettingsIndexData; idPrefix: string }) {
	const { t } = useI18n();
	const pathname = usePathname();
	const row = (href: string, icon: ReactNode, label: string, value?: string | number) => (
		<CommandRow icon={icon} label={label} value={value} trailing="page" href={href} current={isCurrent(pathname, href)} />
	);
	return (
		<SettingsSection id={`${idPrefix}dati`} title={t.settings.groups.data}>
			<StoneGroup>
				{row("/impostazioni/categorie", <LayoutGrid {...ICON} />, t.settings.groups.categories, data.categoriesValue)}
				{row("/impostazioni/ricorrenti", <Repeat {...ICON} />, t.settings.recurringTransactions)}
				{row("/impostazioni/importa", <Upload {...ICON} />, t.settings.importData)}
				{row("/impostazioni/esporta", <Download {...ICON} />, t.settings.exportData)}
			</StoneGroup>
		</SettingsSection>
	);
}

/**
 * «Blocco con PIN». Sul computer il PIN non si offre (#125, il perché è su
 * `isComputer()`): senza un PIN da togliere la riga non apre più una pagina
 * che non ha niente da fare (#261). È spenta, dice «Su telefono e tablet», e
 * il nome si tocca per leggere il perché (D5). Con un PIN impostato altrove
 * la riga resta un link: la pagina serve a toglierlo.
 *
 * Il criterio è l'input del dispositivo, non la larghezza: un iPad Pro in
 * orizzontale vede l'elenco affiancato e il PIN normale. Il server non conosce
 * gli input, quindi il primo disegno è quello del telefono, com'è in
 * `AppLockSettings`: il contrario scriverebbe «Su telefono e tablet» su un
 * telefono.
 */
function PinLockRow({ serverEnabled, current }: { serverEnabled: boolean; current: boolean }) {
	const { t } = useI18n();
	const enabled = useSyncExternalStore(subscribePin, isPinEnabledOnClient, () => serverEnabled);
	const onComputer = useSyncExternalStore(subscribeComputer, isComputer, () => false);
	const [explain, setExplain] = useState(false);
	const noteId = useId();

	if (onComputer && !enabled) {
		return (
			<div>
				<div className="flex items-center gap-3.5 w-full min-h-14 px-5 py-3 text-foreground">
					<span aria-hidden className="shrink-0 flex text-muted">
						<Lock {...ICON} />
					</span>
					{/*
						Il nome non va a capo, il valore sì: in una colonna da ~332 (il
						tablet in orizzontale senza touch, a 1024) «Blocco con PIN» si
						spezzava a metà accanto a «Su telefono e tablet».
					*/}
					<span className="shrink-0 whitespace-nowrap">
						<ExplainTerm open={explain} onToggle={() => setExplain((o) => !o)} noteId={noteId}>
							{t.settings.pinLock}
						</ExplainTerm>
					</span>
					<span className="flex-1 min-w-0 text-right text-body text-muted">{t.settings.pinPhoneOnly}</span>
				</div>
				{explain && (
					<p id={noteId} role="note" className="mx-5 mb-4 px-3 py-3 rounded-inner surface-stone text-note text-foreground">
						{t.appLock.computerUnavailable}
					</p>
				)}
			</div>
		);
	}

	return (
		<CommandRow
			icon={<Lock {...ICON} />}
			label={t.settings.pinLock}
			value={enabled ? t.appLock.active : t.appLock.inactive}
			trailing="page"
			href="/impostazioni/blocco"
			current={current}
		/>
	);
}

/** Sicurezza: la password e il PIN. */
export function SecurityGroup({ data, idPrefix }: { data: SettingsIndexData; idPrefix: string }) {
	const { t } = useI18n();
	const pathname = usePathname();
	return (
		<SettingsSection id={`${idPrefix}sicurezza`} title={t.settings.groups.security}>
			<StoneGroup>
				{data.passwordManagedBy === null ? (
					<CommandRow
						icon={<KeyRound {...ICON} />}
						label={t.settings.password}
						trailing="page"
						href="/impostazioni/password"
						current={isCurrent(pathname, "/impostazioni/password")}
					/>
				) : (
					<CommandRow icon={<KeyRound {...ICON} />} label={t.settings.password} value={data.passwordManagedBy} trailing="none" disabled />
				)}
				{/*
				 * Fase 26b: niente più una riga "Blocco biometrico" separata qui. Il
				 * biometrico vive SOTTO il PIN (dipende da lui, si accende solo quando
				 * il PIN è già attivo — vedi lib/app-lock.ts): una seconda riga a
				 * livello della pagina sarebbe un secondo «›» verso la STESSA
				 * destinazione, con lo stesso stato duplicato in due posti.
				 */}
				<PinLockRow serverEnabled={data.pinEnabled} current={isCurrent(pathname, "/impostazioni/blocco")} />
			</StoneGroup>
		</SettingsSection>
	);
}

/**
 * In fondo, senza titolo. «Esci» è un comando e non è pericoloso: l'inchiostro
 * principale, ed esce subito: uscire non perde niente. Con più account chiede da quale (#292). Il rosso resta su
 * «Elimina il tuo account», l'unica azione che perde dati senza ritorno (v2 §6).
 *
 * «Esci dagli altri dispositivi» (#292) gli sta sotto perché i due si spiegano a
 * vicenda: uno chiude questo, l'altro tutti gli altri. Lui chiede conferma, perché
 * toccato per sbaglio fa rifare l'accesso ovunque.
 */
export function ExitGroup({ data }: { data: SettingsIndexData }) {
	const { t } = useI18n();
	const pathname = usePathname();
	const exit = useExit();
	const { form, disabled, message } = exit;
	const [asking, setAsking] = useState(false);
	const others = useSignOutOthers(() => setAsking(false));
	return (
		<div>
			<StoneGroup>
				<form {...form}>
					<CommandRow icon={<LogOut {...ICON} />} label={t.settings.signOut} trailing="none" submit disabled={disabled} />
				</form>
				<CommandRow
					icon={<MonitorSmartphone {...ICON} />}
					label={t.settings.signOutOthers.label}
					// L'esito sta qui: sotto il gruppo cadrebbe accanto a «Elimina il tuo account».
					subtitle={others.done ? t.settings.signOutOthers.done : undefined}
					trailing="none"
					onClick={() => {
						others.reset();
						setAsking(true);
					}}
				/>
				<CommandRow
					icon={<Trash2 {...ICON} className="text-aka-ink" />}
					label={t.settings.deleteAccount}
					tone="danger"
					trailing="page"
					href="/impostazioni/elimina"
					current={isCurrent(pathname, "/impostazioni/elimina")}
				/>
			</StoneGroup>
			{message && (
				<p role="alert" className="mt-2 px-5 text-note text-aka-ink">
					{message}
				</p>
			)}
			{exit.asking && <ExitDialog exit={exit} name={data.displayName} />}
			{asking && <SignOutOthersDialog others={others} onClose={() => setAsking(false)} />}
			{/* Una didascalia, non una riga: non si tocca e non fa niente (v2 §2). */}
			<p className="mt-4 text-center text-caption text-muted">{fill(t.settings.version, { version: pkg.version })}</p>
		</div>
	);
}

/**
 * L'elenco a sinistra della sottopagina aperta, da 1280 (#261, D21): le stesse
 * righe del telefono, larghe 360. A `/impostazioni` non c'è: lì l'indice è
 * la pagina, a tutta larghezza (scelta di Jomar dopo averla vista a 3440). Il
 * titolo riporta all'indice, dove stanno Preferenze e Budget.
 *
 * Il titolo è un `h2`: l'`h1` è della pagina aperta accanto, che è ciò che
 * l'indirizzo dice. Durante il wizard del PIN (a tutto schermo, `fullScreenActive`)
 * l'elenco si toglie come la barra laterale.
 */
export function SettingsRail({ data }: { data: SettingsIndexData }) {
	const { t } = useI18n();
	const pathname = usePathname();
	const fullScreenActive = useUIStore((s) => s.fullScreenActive);
	if (fullScreenActive || pathname === "/impostazioni") return null;

	return (
		<nav aria-labelledby="impostazioni-elenco-titolo" className="hidden xl:block w-90 shrink-0">
			<h2 id="impostazioni-elenco-titolo" className="text-title">
				<Link
					href="/impostazioni"
					className="rounded-inner hover:underline underline-offset-4 decoration-line-strong focus-visible:outline-2 focus-visible:outline-foreground"
				>
					{t.settings.title}
				</Link>
			</h2>
			{data.jobAlert && <JobAlertRow label={data.jobAlert} className="mt-6" />}
			<div className="mt-6 flex flex-col gap-8">
				<AccountGroup data={data} idPrefix="elenco-" />
				<DataGroup data={data} idPrefix="elenco-" />
				<SecurityGroup data={data} idPrefix="elenco-" />
				<ExitGroup data={data} />
			</div>
		</nav>
	);
}
