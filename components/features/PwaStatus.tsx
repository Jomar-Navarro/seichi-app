"use client";

import { type ReactNode, useEffect, useState, useSyncExternalStore } from "react";
import { RefreshCw, Share, WifiOff, X } from "lucide-react";
import { useOffline } from "next/offline";
import { useI18n } from "@/components/features/I18nProvider";
import OfflineNoteSheet from "@/components/features/OfflineNoteSheet";
import { useOfflineBookmark } from "@/components/features/useOfflineNotes";
import TextAction from "@/components/UI/TextAction";
import { getNewVersionCount, getServerNewVersionCount, subscribeNewVersion } from "@/lib/new-version";
import type { OfflineBookmark } from "@/lib/offline-notes";

const IOS_HINT_KEY = "seichi-pwa-ios-hint-dismissed";

/** Non c'è nulla a cui iscriversi: la risposta non cambia durante la vita del componente. */
const subscribeNever = () => () => {};

function subscribeNetwork(onChange: () => void) {
	window.addEventListener("online", onChange);
	window.addEventListener("offline", onChange);
	return () => {
		window.removeEventListener("online", onChange);
		window.removeEventListener("offline", onChange);
	};
}
const isDisconnected = () => !navigator.onLine;

/**
 * Va bene solo iOS + non già installata + non già respinta in passato.
 * Legge `navigator`/`matchMedia`/`localStorage`: nessuno esiste lato server,
 * quindi il default server è "no" (vedi la terza callback più sotto) — un
 * lampo di banner all'idratazione sarebbe peggio di un frame senza.
 */
function shouldShowIosHint() {
	const ios = /iPad|iPhone|iPod/.test(navigator.userAgent);
	if (!ios) return false;
	if (window.matchMedia("(display-mode: standalone)").matches) return false;
	try {
		return !localStorage.getItem(IOS_HINT_KEY);
	} catch {
		return false; // localStorage può lanciare in navigazione privata
	}
}

/**
 * La riga che la versione nuova e il suggerimento di iOS condividono — stessa forma
 * di `JobHealthNotice.tsx` (issue #81: anello via box-shadow, non bordo, per
 * lo stesso motivo — il colore è traslucido). Locale a questo file: gli
 * avvisi della Fase 25 sono nuovi e nascono già uniformi, mentre unificarla
 * con `JobHealthNotice` (Fase 17b, un file diverso con la propria storia)
 * è un refactoring a sé, non un effetto collaterale di questa fase.
 */
function Notice({
	accent,
	icon,
	children,
	action,
}: {
	accent: string;
	icon: ReactNode;
	children: ReactNode;
	action?: ReactNode;
}) {
	return (
		<div
			className="flex items-start gap-3 rounded-2xl px-4 py-3"
			style={{
				background: `color-mix(in srgb, ${accent} 12%, transparent)`,
				boxShadow: `var(--shadow-drop) 0px 8px 24px, var(--shadow-inset) 0px 1px 0px inset, color-mix(in srgb, ${accent} 32%, transparent) 0px 0px 0px 1px inset`,
			}}
			role="status"
		>
			{icon}
			<div className="min-w-0 flex-1">{children}</div>
			{action}
		</div>
	);
}

/**
 * Tre avvisi minori della Fase 25 (PWA), montati insieme perché condividono
 * lo stesso ciclo di vita (client-only, nessuno dei tre ha nulla da dire in un
 * render server): rete assente DURANTE l'uso, aggiornamento disponibile,
 * suggerimento di installazione iOS.
 *
 * Montato da `app/(main)/layout.tsx`, non dal root layout: riguardano l'app
 * autenticata che si usa ogni giorno, non le pagine di benvenuto/accesso —
 * mostrarlo sopra un form di login centrato sarebbe fuori posto, ed è lì che
 * il ciclo di vita "app installata" ha senso pieno (vedi CLAUDE.md, perché
 * questa fase precede il blocco PIN). La registrazione VERA del service
 * worker è `<SerwistProvider>` in app/layout.tsx — quello sì app-wide,
 * perché l'installabilità deve funzionare anche da /welcome.
 *
 * ⚠️ Il pannello per annotare (#309) sta fuori dagli avvisi: la rete che torna
 * toglie l'avviso che l'ha aperto, non ciò che si sta scrivendo.
 */
export default function PwaStatus() {
	/** Il segnalibro con cui il pannello si è aperto, o `null` da chiuso. */
	const [noting, setNoting] = useState<OfflineBookmark | null>(null);
	return (
		<>
			<Notices onNote={setNoting} />
			{noting && <OfflineNoteSheet bookmark={noting} onClose={() => setNoting(null)} />}
		</>
	);
}

function Notices({ onNote }: { onNote: (bookmark: OfflineBookmark) => void }) {
	const { t } = useI18n();

	// `experimental.useOffline` (next.config.ts): rete che cade DURANTE l'uso —
	// una Server Action, una navigazione soft — non un'apertura a freddo (quella
	// la copre app/~offline via il service worker). Il framework fa già il
	// retry da solo; questo hook è SOLO la parte del contratto che manca senza
	// consumarlo — dirlo all'utente invece di lasciare un bottone che sembra
	// bloccato senza spiegazione. Ciò che aspetta vive nella memoria della pagina:
	// chiusa l'app si perde, e una spesa in viaggio si può annotare (#309).
	//
	// ⚠️ E finché è il browser a dire che la rete non c'è, l'avviso resta: Next la dà
	// per tornata se una sua prova non fallisce in 200 ms, il che capita anche a un
	// telefono che si risveglia. Con l'avviso se ne andava «Annota una spesa».
	const disconnected = useSyncExternalStore(subscribeNetwork, isDisconnected, () => false);
	const isOffline = useOffline() || disconnected;
	const bookmark = useOfflineBookmark();

	const [updateReady, setUpdateReady] = useState(false);
	// #301 — dopo un'action rifiutata la versione nuova la dice `NewVersionNotice`,
	// che galleggia: questa riga sarebbe lo stesso avviso due volte. Resta taciuta
	// anche se quello viene chiuso, o la X sembrerebbe non aver chiuso niente.
	const rejections = useSyncExternalStore(subscribeNewVersion, getNewVersionCount, getServerNewVersionCount);
	const showUpdate = updateReady && rejections === 0;
	// Letto una volta da un sistema esterno (userAgent/matchMedia/localStorage),
	// non da un `useEffect` + `setState` — la regola già scritta in CLAUDE.md
	// per lo stesso motivo di `EmailConfirmedStatus`: il valore differisce fra
	// server e client, quindi è `useSyncExternalStore` a doverlo esprimere,
	// non un effetto che lo scoprirebbe un render dopo.
	const iosHintAvailable = useSyncExternalStore(subscribeNever, shouldShowIosHint, () => false);
	const [iosHintDismissed, setIosHintDismissed] = useState(false);
	const showIosHint = iosHintAvailable && !iosHintDismissed;

	// Il service worker attiva la versione nuova da solo (`skipWaiting` +
	// `clientsClaim` in app/sw.ts): "controllerchange" è il momento in cui la
	// scheda APERTA passa sotto il suo controllo. Da qui in poi i chunk
	// serviti in rete sono quelli nuovi, ma l'HTML/JS già in memoria in
	// questa scheda restano i vecchi finché non ricarica — da cui l'avviso.
	// ⚠️ Mai un `location.reload()` automatico qui: chi sta compilando
	// TransactionForm non deve vedersi ricaricare la pagina sotto le dita —
	// la stessa ragione per cui <SerwistProvider> disattiva `reloadOnOnline`.
	// Questo è il caso ESPLICITAMENTE permesso dalla stessa regola sopra: uno
	// `useEffect` che si ISCRIVE a un sistema esterno e chiama `setState`
	// dentro il CALLBACK dell'evento, non sincronamente nel corpo dell'effetto.
	//
	// ⚠️ Non ogni "controllerchange" è un aggiornamento (issue #111). Alla PRIMA
	// installazione `clientsClaim` prende il controllo di una pagina che non ne
	// aveva nessuno, e l'evento scatta lo stesso: senza questo controllo, chi
	// apriva l'app per la prima volta leggeva "è disponibile una nuova versione"
	// senza che niente fosse cambiato — un avviso falso al primo contatto.
	// Una versione nuova c'è solo se prima del cambio un controller esisteva.
	// Il precedente si aggiorna a ogni cambio, non si fissa al montaggio: una
	// scheda aperta alla prima visita e rimasta aperta fino al deploy
	// successivo deve comunque ricevere l'avviso di quel deploy.
	useEffect(() => {
		if (!("serviceWorker" in navigator)) return;
		const sw = navigator.serviceWorker;
		let previous = sw.controller;
		const onControllerChange = () => {
			if (previous) setUpdateReady(true);
			previous = sw.controller;
		};
		navigator.serviceWorker.addEventListener("controllerchange", onControllerChange);
		return () =>
			navigator.serviceWorker.removeEventListener("controllerchange", onControllerChange);
	}, []);

	function dismissIosHint() {
		setIosHintDismissed(true);
		try {
			localStorage.setItem(IOS_HINT_KEY, "1");
		} catch {
			// Ignorabile: al peggio il suggerimento ricompare alla prossima visita.
		}
	}

	if (!isOffline && !showUpdate && !showIosHint) return null;

	return (
		// Da `lg:` la stessa cornice delle pagine della #108 — `lg:px-10`,
		// `max-w-360`, centrata — così l'avviso sta sopra la colonna del contenuto
		// e non su tutto il gutter della sidebar (issue #111). Sotto `lg:` com'era.
		<div className="px-5 pt-3 space-y-2 lg:px-10 lg:pt-5 lg:max-w-360 lg:mx-auto lg:w-full">

			{isOffline && (
				<div role="status" className={`surface-stone rounded-card flex gap-3.5 px-5 pt-3.5 ${bookmark ? "pb-0.5" : "pb-3.5"}`}>
					<WifiOff size={22} strokeWidth={1.5} aria-hidden className="shrink-0 mt-px text-aka" />
					<div className="flex-1 min-w-0">
						<p className="text-body font-medium">{t.pwa.offlineTitle}</p>
						<p className="text-note text-muted">{t.pwa.offlineWaiting}</p>
						{bookmark && <TextAction onClick={() => onNote(bookmark)}>{t.trips.offline.title}</TextAction>}
					</div>
				</div>
			)}

			{showUpdate && (
				<Notice
					accent="var(--color-ao)"
					icon={<RefreshCw size={16} strokeWidth={1.6} className="shrink-0" style={{ color: "var(--color-ao)" }} />}
					action={
						<button
							type="button"
							onClick={() => window.location.reload()}
							// issue #69 — -m-2.5 p-2.5: area toccabile ~44px, link isolato
							// nello slot `action` della notice.
							className="shrink-0 -m-2.5 p-2.5 text-[13px] font-semibold text-ao-ink underline underline-offset-2"
						>
							{t.pwa.updateReload}
						</button>
					}
				>
					<p className="text-[13px] text-ao-ink font-medium">{t.pwa.updateAvailable}</p>
				</Notice>
			)}

			{showIosHint && (
				<Notice
					accent="var(--color-midori)"
					icon={<Share size={16} strokeWidth={1.6} className="shrink-0 mt-0.5" style={{ color: "var(--color-midori)" }} />}
					action={
						<button
							type="button"
							onClick={dismissIosHint}
							aria-label={t.common.close}
							// issue #69 — p-4/-m-4 (44px) invece di p-1/-m-1.
							className="shrink-0 -m-4 p-4 text-muted"
						>
							<X size={15} strokeWidth={1.8} />
						</button>
					}
				>
					<p className="text-[13px] font-semibold text-midori-ink">{t.pwa.installIosTitle}</p>
					<p className="text-[12.5px] text-muted mt-0.5 leading-relaxed">{t.pwa.installIosHint}</p>
				</Notice>
			)}
		</div>
	);
}
