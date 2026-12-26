"use client";

import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import PinPad from "@/components/UI/PinPad";
import { useI18n } from "@/components/features/I18nProvider";
import Enso from "@/components/UI/Enso";
import { clearUnlockExits, LOCK_CONTENT_ATTR, unlockExit } from "@/components/UI/unlock-motion";
import { prefersReducedMotion } from "@/lib/motion";
import Button from "@/components/UI/Button";
import TextAction from "@/components/UI/TextAction";
import {
	APP_LOCK_PIN_LENGTH,
	APP_LOCK_REJECT_DISPLAY_MS,
	clearPin,
	hasBiometricCredential,
	isStoredPinAbsent,
	readStoredPin,
	verifyBiometric,
} from "@/lib/app-lock";
import { logClientError } from "@/lib/client-errors";
import { isNetworkFailure } from "@/lib/network-failure";

/**
 * Schermata di sblocco (Fase 26a) — velo a schermo intero, montato da
 * `AppLockProvider` finché `locked` è vero. Nessun modo di attraversarla
 * senza il PIN corretto: niente tap-fuori, niente Esc.
 *
 * Dal design (`PinCard.dc.html`): titolo e sottotitolo SCAMBIANO contenuto
 * quando il PIN è sbagliato, invece di aggiungere un terzo blocco di testo —
 * "Bentornato" diventa "PIN non corretto", non un avviso in più sotto.
 *
 * ⚠️ Copre il contenuto SOTTO di sé, ma non lo sostituisce: `{children}`
 * resta montato nel DOM (è un Server Component, i numeri sono già nell'HTML
 * arrivato dal server — vedi `lib/app-lock.ts`). Coerente con la promessa
 * dichiarata nell'issue #67: blocco dell'interfaccia, non dei dati.
 *
 * ⚠️ Il design mostra anche "Restano N tentativi prima del blocco
 * temporaneo": non adottato, qui non c'è un blocco temporaneo reale — dirlo
 * sarebbe promettere ciò che l'app non fa. Resta la via d'uscita onesta già
 * costruita: "Esci e accedi di nuovo".
 *
 * Il tasto impronta del design (Fase 26b) ora c'è, quando
 * `hasBiometricCredential()` dice che questo dispositivo l'ha registrato: dal
 * redesign occupa la casella in basso a sinistra DENTRO la tastiera numerica
 * (dove sul telefono sta l'asterisco), non più un bottone separato sopra il
 * pad — `PinPad` decide il rendering, questo componente decide solo se
 * passargli `onBiometric`. Resta un tocco esplicito, mai invocato da solo al
 * montaggio: WebAuthn richiede quasi ovunque un gesto dell'utente per il
 * ceremony `get()`, e un bottone lo garantisce senza bisogno di verificare
 * caso per caso quali browser lo richiedano davvero. Se annullato o fallito,
 * non succede nulla: si ricade sul PIN, che resta a schermo — nessun
 * messaggio d'errore, un tentativo biometrico mancato non è un "PIN errato".
 *
 * 30g (#247): sul modello della v2 — l'ensō da 72 senza tessera, titolo a 28,
 * tastierino senza lettere. «Hai dimenticato il PIN?» è sempre visibile (la
 * scheda lo chiede: dopo tre errori era una via d'uscita che chi sbaglia
 * una volta sola non sapeva di avere) e resta in due passi: la domanda rivela
 * il comando vero. Il PIN sbagliato dice «Riprova.» e svuota i punti.
 *
 * ⚠️ Quella frase era scritta nel dizionario (`signOutAndReset`) ma MAI
 * collegata — trovato dal code-review: il bottone usava
 * `t.appLock.forgotPin` ("Hai dimenticato il PIN?") come UNICA etichetta,
 * e un tocco eseguiva `forgotPin()` all'istante — sign-out immediato senza
 * conferma, dietro una domanda che non lo lasciava intuire. Ora è in due
 * passi, come `DeleteAccountFlow`: il primo tocco rivela il comando VERO
 * (`signOutAndReset`), il secondo lo esegue.
 *
 * 29f (#284): lo sblocco si vede. Col PIN giusto i punti pulsano (`accepted`)
 * e dopo 290 ms `onUnlock()`; poi il velo si scioglie e l'app viene avanti
 * (`unlock-motion.ts`). ⚠️ Il velo VERO resta per tutto il tempo: è lui che
 * garantisce che i dati non si vedano un istante prima del PIN giusto.
 * Movimento ridotto: `onUnlock()` subito e il velo sfuma e basta. Il biometrico
 * riuscito sblocca subito, come prima.
 *
 * #301 — l'uscita passa dalla route `/auth/signout`, non da una server action:
 * dopo un deploy l'action della scheda vecchia non esiste più, e sotto il velo
 * l'avviso di versione nuova è inerte. ⚠️ Il PIN si toglie solo a uscita
 * riuscita.
 */

/** Oltre questo l'uscita si dà per non riuscita, e si può ritentare. */
const SIGN_OUT_TIMEOUT_MS = 10_000;

/** Il tempo dei punti che pulsano (300 ms, `PinPad`) meno uno scarto: poi si sblocca. */
const ACCEPT_PULSE_MS = 290;

export default function AppLockScreen({ onUnlock }: { onUnlock: () => void }) {
	const { t } = useI18n();
	const [rejected, setRejected] = useState(false);
	const [confirmingForgot, setConfirmingForgot] = useState(false);
	const forgotSlot = useRef<HTMLDivElement>(null);
	const rootRef = useRef<HTMLDivElement>(null);
	const [accepted, setAccepted] = useState(false);
	const unlockTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

	// Il timer dello sblocco non sopravvive al velo.
	useEffect(() => {
		return () => {
			if (unlockTimer.current) clearTimeout(unlockTimer.current);
		};
	}, []);

	/** Lo sblocco vero, una volta sola: dal timer, dal biometrico o dall'uscita dal primo piano. */
	function finishUnlock() {
		if (unlockTimer.current) clearTimeout(unlockTimer.current);
		unlockTimer.current = null;
		onUnlock();
	}

	// ⚠️ PIN giusto e app nascosta durante la pulsazione (trovato dal revisore,
	// 29f): su iOS il timer resta congelato e scatterebbe al ritorno, anche ore
	// dopo, aprendo l'app senza chiedere il PIN, ben oltre la finestra di grazia.
	// Si sblocca subito, come col movimento ridotto: la finestra parte da qui
	// (`markActiveNow()` in `unlock()`), e al ritorno decide lei.
	useEffect(() => {
		if (!accepted) return;
		function onVisibilityChange() {
			if (document.visibilityState === "hidden" && unlockTimer.current) finishUnlock();
		}
		document.addEventListener("visibilitychange", onVisibilityChange);
		return () => document.removeEventListener("visibilitychange", onVisibilityChange);
		// `finishUnlock` legge solo il ref e `onUnlock`, stabile (`useCallback` del provider).
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [accepted]);

	// L'uscita la fa una copia (movimento.md, 13): si prende nella pulizia, quando il
	// nodo è ancora nella pagina. Al montaggio le copie rimaste di uno sblocco
	// precedente si tolgono subito (l'app si è riblocata mentre una usciva).
	useLayoutEffect(() => {
		const root = rootRef.current;
		clearUnlockExits();
		return () => {
			if (root) unlockExit(root);
		};
	}, []);

	// Il secondo passo prende il posto del primo: il fuoco va sul comando
	// nuovo, o cadrebbe su `body` con l'elemento che si smonta.
	function confirmForgot() {
		flushSync(() => setConfirmingForgot(true));
		forgotSlot.current?.querySelector("button")?.focus();
	}
	// Stato e non una transizione: a uscita riuscita resta acceso fino alla
	// pagina nuova. Un altro render troverebbe il PIN appena tolto, e il velo
	// direbbe «il PIN non c'è più».
	const [signingOut, setSigningOut] = useState(false);
	const [signOutError, setSignOutError] = useState<string | null>(null);
	const [biometricBusy, setBiometricBusy] = useState(false);

	// `hasBiometricCredential()` legge `localStorage`: non esiste sul server,
	// quindi il default per l'idratazione è "assente" — stesso pattern di
	// `hasPin` in AppLockSettings.tsx. Qui non serve nemmeno un override: il
	// bottone non ha un comando che lo spenga da questa schermata.
	const hasBiometric = useSyncExternalStore(
		() => () => {},
		hasBiometricCredential,
		() => false,
	);

	// #125 — il velo è su perché il COOKIE dice che c'è un PIN, ma il PIN non
	// è più in `localStorage` (dati del sito cancellati a metà). Nessuna cifra
	// può coincidere: il tastierino risponderebbe "PIN errato" a quello giusto,
	// che è una frase falsa. Si dice cosa è successo e si offre subito l'unica
	// uscita — in un tocco, perché l'etichetta è già il comando vero, non una
	// domanda come "Hai dimenticato il PIN?". Fail-closed resta: sbloccare senza
	// un PIN da verificare riaprirebbe la #125 dall'altro lato.
	// ⚠️ "Assente", non "illeggibile" (`isStoredPinAbsent`): un'archiviazione
	// che rifiuta la lettura per un attimo non è un PIN perso, e l'uscita
	// cancellerebbe il PIN vero appena tornasse leggibile.
	const pinMissing = useSyncExternalStore(
		() => () => {},
		isStoredPinAbsent,
		() => false,
	);

	async function tryBiometric() {
		setBiometricBusy(true);
		// `try/finally`: `verifyBiometric()` non lancia oggi, ma senza questa
		// rete un'eccezione futura lascerebbe `biometricBusy` bloccato a `true`
		// e il PIN — che sotto resta comunque digitabile, vedi `disabled` sul
		// `PinPad` — inutilmente spento con lui. Stessa classe già pagata più
		// volte in questo progetto (Fase 21, 22, 24a).
		try {
			const ok = await verifyBiometric();
			// Un fallimento (annullato, non riconosciuto, non più disponibile) NON
			// conta come tentativo di PIN sbagliato: `attempts` misura le CIFRE
			// digitate male, non i tentativi di sblocco in generale — mescolarli
			// farebbe comparire la via di fuga dopo un rifiuto biometrico invece
			// che dopo tre PIN sbagliati veri.
			if (ok) finishUnlock();
		} finally {
			setBiometricBusy(false);
		}
	}

	function check(pin: string) {
		if (pin === readStoredPin()) {
			// Movimento ridotto: si sblocca subito, il velo sfuma e basta.
			if (prefersReducedMotion()) {
				onUnlock();
				return;
			}
			setAccepted(true);
			unlockTimer.current = setTimeout(finishUnlock, ACCEPT_PULSE_MS);
			return;
		}
		setRejected(true);
		// `rejected` torna false dopo la finestra di lettura dell'errore, non
		// subito: i pallini restano pieni e rossi abbastanza a lungo perché
		// l'utente veda che il PIN digitato è stato letto ed era sbagliato,
		// invece di sparire nell'istante stesso in cui finisce di digitare.
		setTimeout(() => setRejected(false), APP_LOCK_REJECT_DISPLAY_MS);
	}

	async function forgotPin(button: HTMLButtonElement) {
		// Il PIN giusto è già accettato e lo sblocco sta arrivando: uscire adesso
		// correrebbe contro di lui (29f).
		if (accepted) return;
		setSigningOut(true);
		setSignOutError(null);
		try {
			const res = await fetch("/auth/signout", {
				method: "POST",
				// L'esito è quello del POST: il redirect a `/sign` non si segue, o una
				// pagina che non si carica direbbe «non uscito» a chi è uscito. I
				// cookie della risposta il browser li applica lo stesso.
				redirect: "manual",
				signal: AbortSignal.timeout(SIGN_OUT_TIMEOUT_MS),
			});
			if (res.type !== "opaqueredirect") throw new Error(`uscita rifiutata: ${res.status}`);
		} catch (e) {
			// ⚠️ Sessione forse ancora aperta: il PIN resta.
			logClientError("[app-lock] uscita:", e);
			flushSync(() => {
				// Due cause, due frasi (#341): la rete che manca, o il servizio che
				// non risponde (un 503, una risposta inattesa, i dieci secondi).
				setSignOutError(isNetworkFailure(e) ? t.settings.signOutOffline : t.settings.signOutServiceDown);
				setSigningOut(false);
			});
			// Da spento aveva perso il fuoco, finito su `body`.
			button.focus();
			return;
		}
		// Toglie anche i due cookie. Un'accensione ancora in viaggio (#125) che
		// riscrivesse il flag porterebbe al più al velo «il PIN non c'è più».
		clearPin();
		// Una pagina intera, che porta anche la versione nuova; il velo resta su.
		window.location.replace("/welcome");
	}

	const escapeCommand = (
		<>
			<Button variant="secondary" onClick={(e) => forgotPin(e.currentTarget)} disabled={signingOut}>
				{signingOut ? "…" : t.appLock.signOutAndReset}
			</Button>
			{signOutError && (
				<p role="alert" className="mt-3 text-note text-aka-ink text-center">
					{signOutError}
				</p>
			)}
		</>
	);

	return (
		/*
		 * ⚠️ `z-65`: sopra QUALUNQUE livello dell'app, sotto solo `BootSplash`
		 * (z-70). Era `z-60`, e una card dell'import con la tendina aperta sale
		 * a 60 per superare la `BottomNav` (#125): stesso z-index nello stesso
		 * contesto di impilamento, e vinceva lei perché veniva dopo nel
		 * documento — la controparte del gruppo (nome e IBAN), gli importi e
		 * l'elenco aperto disegnati sopra il velo. `inert` impedisce di toccare,
		 * non di vedere. Chi aggiunge un livello sopra 60 deve guardare qui.
		 */
		<div
			ref={rootRef}
			className="fixed inset-0 z-65 overflow-clip"
			style={{ background: "var(--background)" }}
		>
			<div className="circle-1" />
			<div className="circle-3" />

			{/* Lo scorrimento sta su un livello a parte: gli aloni escono dal bordo, e un
			    contenitore che scorre li renderebbe spostabili di lato (come in AuthShell). */}
			<div className="absolute inset-0 overflow-y-auto" {...{ [LOCK_CONTENT_ATTR]: "" }}>
				<div className="relative min-h-full flex flex-col items-center px-5 pt-14 pb-[max(2rem,env(safe-area-inset-bottom))]">
					<div className="flex-1 min-h-6" />
					<div className="flex flex-col items-center w-full max-w-xs">
						<Enso size={72} className="mb-8" />

						{pinMissing ? (
							<>
								<h1 className="text-title text-center mb-3">{t.appLock.pinMissingTitle}</h1>
								<p className="text-body text-muted text-center mb-8">{t.appLock.pinMissing}</p>
								{escapeCommand}
							</>
						) : (
							<>
								<h1 className="text-title text-center mb-3">
									{rejected ? t.appLock.wrongPinTitle : t.appLock.unlockTitle}
								</h1>
								{/* Riga viva: chi usa uno screen reader sente l'esito del tentativo. */}
								<p
									role={rejected ? "alert" : undefined}
									className={`text-body text-center mb-10 ${rejected ? "text-aka-ink" : "text-muted"}`}
								>
									{rejected ? t.appLock.tryAgain : t.appLock.enterPin}
								</p>

								<PinPad
									length={APP_LOCK_PIN_LENGTH}
									onComplete={check}
									rejected={rejected}
									accepted={accepted}
									// ⚠️ Trovato dal code-review: senza `biometricBusy`, un PIN corretto
									// digitato MENTRE la cerimonia biometrica è ancora in sospeso poteva
									// chiamare `onUnlock()` una prima volta, e la promise biometrica
									// risolversi poco dopo e chiamarlo una seconda. Disabilitare l'intero
									// pad copre anche il tasto biometrico: non ha senso poterlo
									// ripremere mentre una cerimonia è già in corso.
									disabled={signingOut || biometricBusy}
									deleteLabel={t.appLock.deleteKey}
									onBiometric={hasBiometric ? tryBiometric : undefined}
									biometricLabel={t.appLock.unlockWithBiometric}
								/>
							</>
						)}
					</div>
					<div className="flex-1 min-h-6" />
					{!pinMissing && (
						<div ref={forgotSlot} className="mt-4 flex flex-col items-center">
							{confirmingForgot ? (
								escapeCommand
							) : (
								<TextAction onClick={confirmForgot}>{t.appLock.forgotPin}</TextAction>
							)}
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
