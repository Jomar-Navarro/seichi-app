"use client";

import { Suspense, use, useEffect, useId, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ChevronsUpDown, LogOut, Plus } from "lucide-react";
import Avatar from "./Avatar";
import Button from "./Button";
import Enso from "./Enso";
import MenuSurface from "./MenuSurface";
import ThemePicker from "./ThemePicker";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "@/components/features/I18nProvider";
import { AccountMenuRows } from "@/components/features/DeviceAccountRow";
import SignInSheet from "@/components/features/SignInSheet";
import { useDeviceAccounts } from "@/components/features/DeviceAccountsProvider";
import ExitDialog from "@/components/features/ExitDialog";
import { useAccountSwitch } from "@/components/features/useAccountSwitch";
import { useExit, type Exit } from "@/components/features/useExit";
// Solo TIPO: cancellato in compilazione, quindi `lib/account.ts` — che importa
// il client Supabase del server — non entra nel bundle del browser. Stesso
// schema di `JobHealthNotice` con `lib/jobs.ts`.
import type { SidebarProfile } from "@/lib/account";
import { SHORTCUT_KEYS, type Shortcut } from "@/lib/shortcuts";
import { SIDEBAR_MEDIA_QUERY, writeSidebarCookie } from "@/lib/sidebar";
import { useNavHidden } from "./useNavVisibility";
import { useNavTarget } from "./useNavTarget";
import { whenModalEntryGone } from "./useCloseOnBack";
import { useMenuDismiss } from "./useMenuDismiss";
import { useShortcuts } from "./useShortcuts";
import { NAV_ITEMS } from "./navItems";
import Pebble from "./Pebble";

/** La voce che «/» apre e che ne mostra il tasto. */
const SEARCH_HREF = "/transazioni";

/* Impostazioni sta in fondo, da sola; le altre pagine in due gruppi, quelle della barra in
   basso e le altre (#295). */
const SETTINGS = NAV_ITEMS.filter((item) => item.key === "settings");
const PAGES = NAV_ITEMS.filter((item) => item.key !== "settings");
const FIRST_GROUP = PAGES.filter((item) => item.bar);
const SECOND_GROUP = PAGES.filter((item) => !item.bar);

/*
 * Dove sta il ciottolo, in voci da 48 (44 e i 4 fino alla prossima). Fra i due gruppi c'è
 * la linea, un blocco di 20: coi suoi 4 di distacco vale MEZZA voce esatta, quindi il
 * secondo gruppo sta a mezzi. Cambiando l'altezza della linea si rifà questo conto.
 */
const slot = (index: number) => (index < FIRST_GROUP.length ? index : index + 0.5);

/**
 * La rail persistente da `lg:` in su (Fase 28a) — sostituisce la pillola
 * mobile, non la affianca: `BottomNav` porta `lg:hidden`, questa
 * `hidden lg:flex`. Nasconde alle stesse condizioni della pillola
 * (`useNavHidden`), così il gutter che `MainContentShell` le riserva sparisce
 * in accordo, mai con uno spazio vuoto lasciato dietro.
 *
 * Dalla #295 è il canvas C: marchio, «Nuovo movimento», le pagine in due
 * gruppi, e in fondo Impostazioni, chi è entrato, il tema ed «Esci», senza
 * menu da aprire: ne ha uno solo chi tiene più account qui (#292).
 *
 * `profile` è una PROMISE, non un valore: la avvia il layout di `(main)` senza
 * attenderla, e qui la legge `use()` dentro un `<Suspense>` attorno alla sola
 * riga di chi è entrato. Il perché — e quanto costa — è scritto nel layout.
 *
 * `null` invece di una promise = il layout ha SALTATO le query, perché il
 * cookie di `lib/sidebar.ts` diceva che su questo dispositivo la rail non si
 * vede (review post-merge del #108).
 */
export default function Sidebar({ profile }: { profile: Promise<SidebarProfile | null> | null }) {
	const { openTransactionModal, askSearch, consumeSearch } = useUIStore();
	const { current, lit, go } = useNavTarget();
	const router = useRouter();
	const pathname = usePathname();
	const { t } = useI18n();
	const hidden = useNavHidden();
	const skipped = profile === null;
	const refreshed = useRef(false);
	const root = useRef<HTMLDivElement>(null);

	useShortcuts(root, (shortcut, e) => {
		if (shortcut === "new") {
			openTransactionModal();
			return;
		}
		askSearch();
		// Un pannello chiuso un attimo prima può avere ancora il suo passo indietro in volo.
		if (!current(SEARCH_HREF)) void whenModalEntryGone().then(() => go(SEARCH_HREF)(e));
	});
	// Chi l'ha chiesta e poi è andato altrove non la vuole più: la visita dopo prenderebbe il fuoco da sola.
	useEffect(() => {
		if (pathname !== SEARCH_HREF) consumeSearch();
	}, [pathname, consumeSearch]);

	/*
	 * Tiene aggiornato `SIDEBAR_COOKIE` con ciò che il browser sa e il server no:
	 * se la rail si vede. Prima del `return null` qui sotto, perché gli hook
	 * devono girare a ogni render — e scrivere il cookie è giusto anche mentre
	 * la rail è nascosta per scelta (report, wizard del PIN).
	 *
	 * ⚠️ Il caso che conta è il PASSAGGIO del breakpoint verso l'alto — un iPad
	 * ruotato, una finestra allargata — dopo un render che le query le aveva
	 * saltate: la rail compare senza dati per la riga di chi è entrato. Allora un
	 * `router.refresh()` rifà il layout, che ora legge "1" e le avvia.
	 * ⚠️ UNO per montaggio (`refreshed`): se il cookie non si potesse scrivere,
	 * il server continuerebbe a leggere "0" e un refresh ne chiamerebbe un altro
	 * per sempre. Verso il basso non serve niente: la rail sparisce da sé, e al
	 * render successivo le query non partono più.
	 *
	 * Nessun `setState`: il valore non serve al render, solo al server e al
	 * refresh — quindi niente render a cascata (`react-hooks/set-state-in-effect`).
	 */
	useEffect(() => {
		const mq = window.matchMedia(SIDEBAR_MEDIA_QUERY);
		function sync() {
			writeSidebarCookie(mq.matches);
			if (mq.matches && skipped && !hidden && !refreshed.current) {
				refreshed.current = true;
				router.refresh();
			}
		}
		sync();
		mq.addEventListener("change", sync);
		return () => mq.removeEventListener("change", sync);
	}, [skipped, hidden, router]);

	if (hidden) return null;

	const litPage = PAGES.findIndex((item) => lit(item.href));
	const link = ({ href, icon: Icon, key }: (typeof NAV_ITEMS)[number]) => (
		<Link
			key={href}
			href={href}
			onNavigate={(e) => {
				// Anche restando sulla stessa pagina, dove l'effetto qui sopra non gira.
				if (href !== SEARCH_HREF) consumeSearch();
				go(href)(e);
			}}
			aria-current={current(href) ? "page" : undefined}
			aria-keyshortcuts={href === SEARCH_HREF ? SHORTCUT_KEYS.search : undefined}
			// La voce attiva dal fondo e dal peso, senza pallini (v2 §10).
			// Il fondo è il ciottolo, e parte al tocco (#279).
			className={`group relative shrink-0 h-11 px-3 rounded-inner flex items-center gap-3 text-note transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${
				lit(href) ? "font-semibold text-foreground" : "font-medium text-muted hover:text-foreground"
			}`}
		>
			<Icon size={18} strokeWidth={1.5} className="shrink-0" aria-hidden />
			{t.nav[key]}
			{href === SEARCH_HREF && <KeyHint shortcut="search" className="ml-auto" />}
		</Link>
	);
	// 48: una voce da 44 e i 4 fino alla prossima.
	const pebble = { axis: "y", size: "48px", shape: "h-11 rounded-inner", className: "inset-0" } as const;

	return (
		/*
			Il canvas C (#295): staccata di 12 dai bordi e larga 244, cioè finisce a 256,
			dove `MainContentShell` comincia il contenuto (`lg:pl-64`). È il materiale di
			ciò che galleggia; niente sfocatura, perché sotto non le scorre niente, e niente
			bordo, perché è arrotondata (`stili.md`).
		*/
		<div
			ref={root}
			data-sidebar
			className="no-print hidden lg:flex fixed w-61 flex-col rounded-glass surface-float z-30 px-4 py-5"
			style={{
				top: "calc(12px + env(safe-area-inset-top))",
				bottom: "calc(12px + env(safe-area-inset-bottom))",
				left: "calc(12px + env(safe-area-inset-left))",
			}}
		>
			<Link
				href="/"
				onNavigate={consumeSearch}
				className="flex items-center gap-3 px-2 shrink-0 rounded-inner focus-visible:outline-2 focus-visible:outline-foreground"
			>
				{/* L'ensō (D7), il marchio definitivo della 30g: nell'inchiostro, senza tessera. */}
				<Enso size={36} decorative className="shrink-0" />
				{/* «Seichi» e 整地 non si traducono: sono il nome (`brand` in it.ts). */}
				<span className="flex flex-col min-w-0">
					<span className="text-body font-semibold">Seichi</span>
					<span className="text-caption text-muted font-normal">整地</span>
				</span>
			</Link>

			<Button
				icon={
					// Il tasto al posto del «+», nella stessa casella: accanto alla scritta non ci sta.
					<span className="grid shrink-0" aria-hidden="true">
						<Plus size={18} strokeWidth={1.75} className="col-start-1 row-start-1 group-hover:opacity-0 group-focus-visible:opacity-0" />
						<KeyHint shortcut="new" className="col-start-1 row-start-1" />
					</span>
				}
				onClick={() => openTransactionModal()}
				aria-keyshortcuts={SHORTCUT_KEYS.new}
				className="group w-full shrink-0 mt-6"
			>
				{t.nav.addTransaction}
			</Button>

			{/*
				Scorrono solo i due gruppi: Impostazioni e ciò che sta sotto restano a vista
				anche su una finestra bassa. Il blocco in fondo ha quindi il suo ciottolo.
			*/}
			<nav aria-label={t.nav.label} className="mt-6 flex-1 min-h-0 flex flex-col">
				<div className="flex-1 min-h-0 overflow-y-auto scrollbar-none">
					<div className="relative flex flex-col gap-1">
						<Pebble index={litPage === -1 ? null : slot(litPage)} {...pebble} />
						{FIRST_GROUP.map(link)}
						{/* 20: con il distacco vale mezza voce (`slot`). */}
						<div aria-hidden className="relative shrink-0 h-5 flex items-center">
							<div className="h-px flex-1 mx-3 bg-line" />
						</div>
						{SECOND_GROUP.map(link)}
					</div>
				</div>
				<div className="relative shrink-0 mt-3 flex flex-col">
					<Pebble index={SETTINGS.some((item) => lit(item.href)) ? 0 : null} {...pebble} />
					{SETTINGS.map(link)}
				</div>
			</nav>

			<div className="shrink-0 flex flex-col gap-3 mt-3">
				<div aria-hidden className="h-px mx-3 bg-line" />
				{/*
					Dalla promise dipende SOLO chi è entrato: tema ed «Esci» ci sono anche
					mentre arriva, o se non arriva. Senza promise il segnaposto, non il vuoto:
					se questa barra si vede mentre il layout ha saltato le query, il refresh
					dell'effetto qui sopra è già partito e i dati stanno arrivando.
				*/}
				{profile ? (
					<Suspense fallback={<IdentitySkeleton />}>
						<Identity profile={profile} />
					</Suspense>
				) : (
					<IdentitySkeleton />
				)}
				<ThemeAndSignOut profile={profile} />
			</div>
		</div>
	);
}

/**
 * Il tasto della scorciatoia (#172), col puntatore sopra la voce o col fuoco da tastiera: chi
 * non le usa non deve leggerle ogni volta. Grande come le icone, perché ne prende il posto.
 * Allo screen reader lo dice `aria-keyshortcuts`.
 */
function KeyHint({ shortcut, className }: { shortcut: Shortcut; className: string }) {
	return (
		<span
			aria-hidden="true"
			className={`w-4.5 h-4.5 flex items-center justify-center rounded-full text-caption shadow-[0_0_0_1px_currentColor] opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 ${className}`}
		>
			{SHORTCUT_KEYS[shortcut]}
		</span>
	);
}

/**
 * Chi è entrato, dalla promise del layout. È un'informazione; con altri account su questo
 * dispositivo diventa il comando per passarci (#292).
 *
 * `null` (nessun utente, o un guasto che `getSidebarProfile()` ha assorbito)
 * non disegna niente.
 */
function Identity({ profile }: { profile: Promise<SidebarProfile | null> }) {
	const data = use(profile);
	const { others } = useDeviceAccounts();

	if (!data) return null;
	if (others.length > 0) return <AccountMenu data={data} />;

	return (
		<div data-identity className="flex items-center gap-3 px-2 h-9">
			<Avatar src={data.avatarUrl} initials={data.initials} size={36} />
			<div className="flex flex-col min-w-0">
				<span className="text-note font-medium truncate">{data.displayName}</span>
				{data.email && <span className="text-caption text-muted truncate">{data.email}</span>}
			</div>
		</div>
	);
}

/** Il nome come comando: la tendina con gli altri account, verso l'alto. */
function AccountMenu({ data }: { data: SidebarProfile }) {
	const panelId = useId();
	const [open, setOpen] = useState(false);
	const ref = useRef<HTMLDivElement>(null);
	const triggerRef = useRef<HTMLButtonElement>(null);
	function close() {
		setOpen(false);
		triggerRef.current?.focus();
	}
	const accounts = useAccountSwitch(close);
	const held = accounts.goingTo !== null;
	const shown = open || held;
	useMenuDismiss({ ref, shown, held, onOutside: () => setOpen(false), onEscape: close });

	return (
		<div data-identity ref={ref} className="relative">
			<button
				ref={triggerRef}
				type="button"
				onClick={() => {
					if (held) return;
					if (!shown) accounts.dismiss();
					setOpen(!shown);
				}}
				aria-haspopup="menu"
				aria-expanded={shown}
				aria-controls={shown ? panelId : undefined}
				// 48 al tocco, ma il posto della riga resta 36: il blocco non cambia altezza.
				className={`flex items-center gap-3 px-2 h-12 -my-1.5 w-full rounded-inner text-left cursor-pointer hover:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${
					shown ? "bg-selected" : ""
				}`}
			>
				<Avatar src={data.avatarUrl} initials={data.initials} size={36} />
				<span className="flex-1 min-w-0 flex flex-col">
					<span className="text-note font-medium truncate">{data.displayName}</span>
					{data.email && <span className="text-caption text-secondary truncate">{data.email}</span>}
				</span>
				<ChevronsUpDown size={16} strokeWidth={1.5} className="shrink-0 text-muted" aria-hidden />
			</button>
			{shown && (
				<MenuSurface
					id={panelId}
					anchor={triggerRef}
					className="absolute left-0 bottom-full mb-3 z-50 w-72"
					radius="rounded-2xl"
					surface="modal-shadow-ring"
					glass="bg-modal backdrop-blur-2xl"
				>
					<AccountMenuRows accounts={accounts} />
				</MenuSurface>
			)}
			{accounts.sheet && <SignInSheet account={accounts.sheet.account} onClose={accounts.closeSheet} />}
		</div>
	);
}

/**
 * Segnaposto della stessa misura della riga vera — 36, l'avatar — o il blocco salterebbe
 * quando la promise risolve. Fermo, come lo scheletro della home.
 */
function IdentitySkeleton() {
	return (
		<div data-identity aria-hidden="true" className="flex items-center gap-3 px-2 h-9">
			<span className="w-9 h-9 rounded-full bg-track shrink-0" />
			<span className="flex flex-col gap-1.5">
				<span className="h-3 w-24 rounded-full bg-track" />
				<span className="h-2.5 w-16 rounded-full bg-track" />
			</span>
		</div>
	);
}

/**
 * Il tema ed «Esci», a un tocco (#295). Dove «Sign out» non sta accanto alla pillola del
 * tema va a capo, con l'icona sotto quelle delle voci, senza stringere i bottoni.
 */
function ThemeAndSignOut({ profile }: { profile: Promise<SidebarProfile | null> | null }) {
	const { t } = useI18n();
	// Un modulo vero: la barra sta già nell'HTML del server, e toccato prima dell'idratazione
	// un `onClick` non farebbe niente (`auth.md`).
	const exit = useExit();
	const { form, pending, message } = exit;

	return (
		<>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<ThemePicker variant="icons" />
				<form {...form}>
					<button
						type="submit"
						disabled={pending}
						className="h-11 px-3 inline-flex items-center gap-2 rounded-full text-note font-medium text-muted hover:text-foreground active:opacity-70 enabled:cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-foreground"
					>
						<LogOut size={18} strokeWidth={1.5} aria-hidden />
						{t.profileMenu.signOut}
					</button>
				</form>
			</div>
			{message && (
				<p role="alert" className="px-3 text-note text-aka-ink">
					{message}
				</p>
			)}
			{exit.asking && (
				<Suspense fallback={null}>
					<NamedExitDialog exit={exit} profile={profile} />
				</Suspense>
			)}
		</>
	);
}

/** La domanda col nome di chi è entrato, se il layout l'ha letto. */
function NamedExitDialog({ exit, profile }: { exit: Exit; profile: Promise<SidebarProfile | null> | null }) {
	return <ExitDialog exit={exit} name={(profile && use(profile))?.displayName} />;
}
