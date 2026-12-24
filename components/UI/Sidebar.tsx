"use client";

import { Suspense, use, useEffect, useRef } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import Button from "./Button";
import Enso from "./Enso";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "@/components/features/I18nProvider";
import ProfileMenu from "@/components/features/ProfileMenu";
import { plural } from "@/lib/i18n/format";
// Solo TIPO: cancellato in compilazione, quindi `lib/account.ts` — che importa
// il client Supabase del server — non entra nel bundle del browser. Stesso
// schema di `JobHealthNotice` con `lib/jobs.ts`.
import type { SidebarProfile } from "@/lib/account";
import { SHORTCUT_KEYS, type Shortcut } from "@/lib/shortcuts";
import { SIDEBAR_MEDIA_QUERY, writeSidebarCookie } from "@/lib/sidebar";
import { useNavHidden } from "./useNavVisibility";
import { useNavTarget } from "./useNavTarget";
import { whenModalEntryGone } from "./useCloseOnBack";
import { useShortcuts } from "./useShortcuts";
import { NAV_ITEMS } from "./navItems";
import Pebble from "./Pebble";

/** La voce che «/» apre e che ne mostra il tasto. */
const SEARCH_HREF = "/transazioni";

/**
 * La rail persistente da `lg:` in su (Fase 28a) — sostituisce la pillola
 * mobile, non la affianca: `BottomNav` porta `lg:hidden`, questa
 * `hidden lg:flex`. Nasconde alle stesse condizioni della pillola
 * (`useNavHidden`), così il gutter che `MainContentShell` le riserva sparisce
 * in accordo, mai con uno spazio vuoto lasciato dietro.
 *
 * Dalla 30b segue il canvas A2: marchio, «Nuovo movimento», le pagine con la
 * voce attiva sul fondo della scelta, e in fondo il profilo, che apre lo
 * STESSO menu della home (`ProfileMenu`, variante `sidebar`).
 *
 * `profile` è una PROMISE, non un valore: la avvia il layout di `(main)` senza
 * attenderla, e qui la legge `use()` dentro un `<Suspense>` attorno al solo
 * footer. Il perché — e quanto costa — è scritto nel layout.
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
	 * saltate: la rail compare senza dati per il footer. Allora un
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

	const litItem = NAV_ITEMS.findIndex((item) => lit(item.href));

	return (
		/*
			La barra laterale della v2 (Fase 30b, canvas A2): larga 256 come il
			gutter di `MainContentShell` (`lg:pl-64`), il marchio in alto, il
			bottone principale, tutte le pagine nell'ordine della barra in basso
			più Investimenti, Analisi e Impostazioni (v2 §10), e in fondo il
			profilo. Non è arrotondata, quindi la linea a destra può essere
			un'ombra interna senza la trappola di Firefox.
		*/
		<div
			ref={root}
			className="no-print hidden lg:flex fixed left-0 top-0 bottom-0 w-64 flex-col bg-surface backdrop-blur-2xl shadow-[inset_-1px_0_0_var(--line)] z-30"
			style={{
				paddingTop: "env(safe-area-inset-top)",
				paddingBottom: "env(safe-area-inset-bottom)",
			}}
		>
			{/*
				⚠️ Il profilo sta FUORI dal contenitore che scorre, non in fondo a
				esso con `mt-auto` come nel canvas: su una finestra bassa scorrerebbe
				via con la navigazione, e `overflow-y-auto` ritaglia anche in
				orizzontale, quindi il menu che si apre sopra avrebbe l'ombra
				tagliata al bordo della barra.
			*/}
			<div className="flex flex-col gap-6 flex-1 min-h-0 px-4.5 pt-6 overflow-y-auto scrollbar-none">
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
					className="group w-full shrink-0"
				>
					{t.nav.addTransaction}
				</Button>

				<nav aria-label={t.nav.label} className="relative flex flex-col gap-1">
					{/* 48: una voce da 44 e i 4 fino alla prossima. */}
					<Pebble
						index={litItem === -1 ? null : litItem}
						axis="y"
						size="48px"
						shape="h-11 rounded-inner"
						className="inset-0"
					/>
					{NAV_ITEMS.map(({ href, icon: Icon, key }) => (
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
							className={`group relative h-11 px-3 rounded-inner flex items-center gap-3 text-note transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${
								lit(href)
									? "font-semibold text-foreground"
									: "font-medium text-muted hover:text-foreground"
							}`}
						>
							<Icon size={18} strokeWidth={1.5} className="shrink-0" aria-hidden />
							{t.nav[key]}
							{href === SEARCH_HREF && <KeyHint shortcut="search" className="ml-auto" />}
						</Link>
					))}
				</nav>
			</div>

			<div className="shrink-0 px-4.5 pt-6 pb-6">
				{/*
					Senza promise il segnaposto, non il vuoto: se questa barra si vede
					mentre il layout ha saltato le query, il refresh dell'effetto qui
					sopra è già partito e i dati stanno arrivando.
				*/}
				{profile ? (
					<Suspense fallback={<ProfileFooterSkeleton />}>
						<ProfileFooter profile={profile} />
					</Suspense>
				) : (
					<ProfileFooterSkeleton />
				)}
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
 * Il footer del profilo, dalla promise del layout.
 *
 * `null` (nessun utente, o un guasto che `getSidebarProfile()` ha assorbito)
 * non disegna niente: il menu è una comodità, e la voce "Impostazioni" nella
 * nav porta comunque a tema, profilo e uscita.
 *
 * Il sottotitolo usa le STESSE parole della card saldo in home
 * (`t.accounts.activeCount`), così i due conteggi non possono dire due cose.
 * Senza conteggio non c'è sottotitolo: mai "0 conti attivi" per un errore.
 */
function ProfileFooter({ profile }: { profile: Promise<SidebarProfile | null> }) {
	const { t, locale } = useI18n();
	const data = use(profile);

	if (!data) return null;

	return (
		<ProfileMenu
			variant="sidebar"
			initials={data.initials}
			avatarUrl={data.avatarUrl}
			name={data.displayName}
			subtitle={
				data.activeAccounts === null
					? undefined
					: plural(t.accounts.activeCount, data.activeAccounts, locale)
			}
		/>
	);
}

/**
 * Segnaposto della stessa misura della card vera — 56, cioè l'avatar da 36
 * più 10 sopra e sotto — o la barra salterebbe quando la promise risolve.
 * Fermo, come lo scheletro della home.
 */
function ProfileFooterSkeleton() {
	return (
		<div aria-hidden="true" className="flex items-center gap-3 h-14 px-3 rounded-inner surface-stone">
			<span className="w-9 h-9 rounded-full bg-track shrink-0" />
			<span className="flex flex-col gap-1.5">
				<span className="h-3 w-24 rounded-full bg-track" />
				<span className="h-2.5 w-16 rounded-full bg-track" />
			</span>
		</div>
	);
}
