import { Suspense } from "react";
import { cookies } from "next/headers";
import BottomNav from "@/components/UI/BottomNav";
import Sidebar from "@/components/UI/Sidebar";
import MainContentShell from "@/components/UI/MainContentShell";
import TransactionModal from "@/components/UI/TransactionModal";
import { SheetLayers } from "@/components/UI/SheetLayer";
import AppLockProvider from "@/components/features/AppLockProvider";
import Announcer from "@/components/UI/Announcer";
import PwaStatus from "@/components/features/PwaStatus";
import NewVersionNotice from "@/components/features/NewVersionNotice";
import UndoBar from "@/components/features/UndoBar";
import ClientErrorReporter from "@/components/features/ClientErrorReporter";
import DeviceAccountsProvider from "@/components/features/DeviceAccountsProvider";
import StaleTabGuard from "@/components/features/StaleTabGuard";
import PushSync from "@/components/features/PushSync";
import { getSidebarProfile } from "@/lib/account";
import { getSessionUser } from "@/lib/auth";
import { readDeviceAccounts } from "@/lib/portachiavi-server";
import { SIDEBAR_COOKIE, sidebarVisibleFromCookie } from "@/lib/sidebar";
import {
	APP_LOCK_ACTIVE_UNTIL_COOKIE,
	APP_LOCK_ENABLED_COOKIE,
	isLockedFromCookies,
} from "@/lib/app-lock";

export default async function RootLayout({
	children,
}: Readonly<{
	children: React.ReactNode;
}>) {
	/*
	 * Chi è entrato, in fondo alla sidebar (issue #108) — avatar, nome, email — e
	 * il suo costo, deciso qui in chiaro.
	 *
	 * La promise NON si attende: parte qui e arriva alla Sidebar come prop, che
	 * la legge con `use()` dentro un <Suspense> attorno alla SOLA sua riga
	 * (node_modules/next/dist/docs/01-app/01-getting-started/06-fetching-data.md,
	 * "Streaming data with the `use` API"). La query non ritarda quindi la
	 * pagina: nel caso peggiore la riga mostra il segnaposto per un istante.
	 *
	 * Quanto costa: la lettura di `profiles` (l'email viene dalle claims, senza
	 * rete), che per di più è CONDIVISA con la home via `cache()` (`loadProfileHeader` in
	 * lib/account.ts) — layout e pagina girano nello stesso render. E NON a ogni
	 * vista: questo layout non si ri-renderizza nelle navigazioni lato client
	 * (…/01-getting-started/03-layouts-and-pages.md: "On navigation, layouts
	 * preserve state, remain interactive, and do not rerender"), ma solo al
	 * caricamento completo, a `router.refresh()` e a `revalidatePath("/",
	 * "layout")` — che quasi ogni mutazione di questa app chiama, comprese
	 * quelle che cambiano ciò che la riga mostra (nome e foto in
	 * `impostazioni/account/actions.ts`): è ciò che la tiene fresca. Il costo è
	 * per render del LAYOUT, non per pagina vista.
	 *
	 * ⚠️ E SOLO dove la rail si vede. Fino alla review post-merge del #108 le
	 * query partivano sempre, anche sul telefono, dove la rail è `hidden
	 * lg:flex`: il commento qui le giustificava con la `profiles` "condivisa con
	 * la home", ma lo è solo quando la pagina È la home — su ogni altra pagina, a
	 * ogni movimento salvato, erano due richieste per un footer invisibile. Ora
	 * decide `SIDEBAR_COOKIE` (lib/sidebar.ts), scritto dal client che conosce la
	 * larghezza della finestra: con "0" la promise non parte e la Sidebar riceve
	 * `null`. Senza cookie le query partono, com'era prima.
	 *
	 * ⚠️ Residuo, minore: sul DESKTOP le query partono anche dove la rail è
	 * nascosta per scelta (il report stampabile, il wizard del PIN), perché il
	 * layout non conosce il percorso. Lì la Sidebar non legge la promise.
	 *
	 * ⚠️ `getSidebarProfile()` non rifiuta mai e non fa mai `redirect()`: il
	 * perché è sulla funzione.
	 */

	// Fase 26a — letti qui, non nel client, per lo stesso motivo del tema
	// (Fase 18): il server deve già sapere se mostrare il velo, o un
	// fotogramma di dashboard vera passerebbe prima che il JS si idrati.
	// Vedi lib/app-lock.ts per cosa portano davvero questi due cookie.
	const store = await cookies();
	const initialLocked = isLockedFromCookies(
		store.get(APP_LOCK_ENABLED_COOKIE)?.value,
		store.get(APP_LOCK_ACTIVE_UNTIL_COOKIE)?.value,
	);

	const sidebarProfile = sidebarVisibleFromCookie(store.get(SIDEBAR_COOKIE)?.value)
		? getSidebarProfile()
		: null;

	return (
		<div
			className="app-scale overflow-x-hidden flex flex-col"
			// issue #86 — nessuna pagina di `(main)` ha un header FISSO: sono tutte
			// scroll naturale con lo stesso `pt-7`/`pt-8` di apertura, copiato in
			// ~15 file. Un solo punto, ADDITIVO al padding di ognuna (0 su un
			// device senza notch, quindi nessun cambiamento lì), evita di toccarli
			// tutti per lo stesso motivo. In alto sta in `MainContentShell` dalla
			// #280: la pagina che arretra dietro un foglio comincia dal bordo
			// dello schermo, notch compresa. In basso lo stesso ragionamento vale per
			// il margine oltre `BottomNav`. Dalla #260 la barra sta a 24 dal bordo
			// vero (vedi BottomNav.tsx), più in basso del bordo della safe area:
			// questo padding più il `pb-34`/`pb-36` di ogni pagina lasciano ~100 px
			// liberi sopra di lei, in abbondanza. Se si riducono, insieme.
			style={{
				background: "var(--background)",
				color: "var(--text-primary)",
				paddingBottom: "env(safe-area-inset-bottom)",
			}}
		>
			<DeviceAccountsProvider value={await readDeviceAccounts()}>
				<AppLockProvider initialLocked={initialLocked}>
					<Sidebar profile={sidebarProfile} />
					{/*
						⚠️ `PwaStatus` sta DENTRO il gutter, non accanto: fino alla 28a era
						un fratello di `MainContentShell`, quindi da `lg:` in su i suoi
						avvisi (rete assente, nuova versione) partivano da x = 20px — sotto
						la sidebar fissa, coperti per i primi 236px. Sotto `lg:` il
						contenitore non ha padding, e l'avviso resta dov'era: sopra la
						pagina, con lo stesso `px-5 pt-3`.
					*/}
					<MainContentShell>
						<PwaStatus />
						{children}
					</MainContentShell>
					<BottomNav />
					<TransactionModal />
					{/* #280 — i pannelli vivono qui, fuori dal contenuto che arretra
					    dietro di loro, ma dentro ciò che il velo del PIN rende inerte.
					    Vedi SheetLayer. */}
					<SheetLayers />
					{/* #301 — sopra i pannelli, e inerte sotto il velo del PIN come
					    tutto ciò che sta qui dentro. */}
					<NewVersionNotice />
					{/* #164 — stesso livello, in basso: «Eliminato · Annulla». */}
					<UndoBar />
				</AppLockProvider>
			</DeviceAccountsProvider>
			{/* #165 — la regione degli annunci: una sola, sempre montata, fuori dal
			    contenuto che il velo del PIN rende inerte. Vedi Announcer. */}
			<Announcer />
			<ClientErrorReporter />
			<Suspense fallback={null}>
				<Viewer />
			</Suspense>
		</div>
	);
}

/**
 * Di chi è la pagina, per la scheda rimasta indietro (#292) e per gli avvisi (#167). Senza rete (le claims), e in un Suspense
 * perché il layout non la aspetti. Un guasto la toglie soltanto: nel layout non c'è chi lo prenda, e la
 * pagina, che legge lo stesso utente, lo dice da sé.
 */
async function Viewer() {
	const user = await getSessionUser().catch(() => null);
	return (
		user && (
			<>
				<StaleTabGuard userId={user.id} />
				<PushSync userId={user.id} sessionId={user.sessionId} />
			</>
		)
	);
}
