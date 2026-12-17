"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Delete, Fingerprint } from "lucide-react";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";

/**
 * Tastierino numerico per il PIN (Fase 26a), nella forma della 30g: sei punti
 * da 12, vuoti con l'anello e pieni nell'inchiostro principale man mano che si
 * scrive; tasti tondi da 72, cifre a 28/400, senza superficie (solo un anello
 * sottile), «Cancella» in basso a destra. Niente lettere sotto le cifre: erano
 * decorazione. Non riprende il tastierino importo di `TransactionModal`
 * (issue #86/#81): quello compone un totale, questo conta cifre.
 *
 * ⚠️ L'accesso biometrico, quando c'è, occupa il tasto in basso a sinistra
 * (dove sul tastierino telefonico sta l'asterisco): `AppLockScreen` decide se
 * passare `onBiometric`; senza, quella casella resta vuota.
 *
 * Il colore dello stato è il testo: il PIN sbagliato svuota i punti e li
 * disegna con l'anello aka (l'errore lo dice già la frase sopra); mai verde,
 * che direbbe «entrata» (v2 §6).
 *
 * 29f (#284): ogni cifra riempie il suo punto dal centro (il pieno è un
 * elemento interno, l'anello resta: 180 ms, opacità e scala da .3), e col PIN
 * giusto (`accepted`) i punti pulsano uno dopo l'altro (300 ms, 32 ms di scarto).
 * Cancellare svuota di colpo, e il PIN sbagliato resta com'era. Movimento
 * ridotto: i punti si riempiono di colpo e non pulsano.
 */

const FILL_MS = 180;
const PULSE_MS = 300;
const PULSE_STAGGER_MS = 32;

/** Il pieno di un punto: nasce al montaggio e si apre dal centro. */
function DotFill() {
	const ref = useRef<HTMLSpanElement>(null);
	useLayoutEffect(() => {
		const el = ref.current;
		// Movimento ridotto: di colpo, senza animazione.
		if (!el || prefersReducedMotion()) return;
		// Senza `fill`: a fine corsa resta lo stile a riposo, già pieno.
		const animation = el.animate(
			{ opacity: [0, 1], transform: ["scale(.3)", "none"] },
			{ duration: FILL_MS, easing: EASE_OUT },
		);
		return () => animation.cancel();
	}, []);
	return <span ref={ref} className="absolute inset-0 rounded-full bg-cta" />;
}

const KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "", "0", "⌫"];

/** Vedi il commento su `lastPressRef` per perché 80ms e non 300. */
const DUPLICATE_PRESS_WINDOW_MS = 80;

/**
 * Vero se `key` è già la stessa cifra registrata da `ref` meno di
 * `windowMs` fa — e in ogni caso aggiorna `ref` al tentativo corrente.
 *
 * ⚠️ A livello di MODULO, non dentro `PinPad`: `Date.now()` è una chiamata
 * impura, e il lint di questo progetto la vieta nel corpo di un componente
 * (anche in una funzione annidata come `press`) — stesso motivo per cui
 * `chiaveLocale()` in `AttachmentPicker.tsx` vive fuori dal suo componente.
 * `ref` arriva come parametro esplicito invece che per chiusura.
 */
function isDuplicatePress(
	ref: { current: { key: string; time: number } | null },
	key: string,
	windowMs: number,
): boolean {
	const now = Date.now();
	const last = ref.current;
	const duplicate = last !== null && last.key === key && now - last.time < windowMs;
	ref.current = { key, time: now };
	return duplicate;
}

/**
 * Assorbe il PROSSIMO click, ovunque cada, una volta sola — poi si toglie.
 *
 * ⚠️ Il "click fantasma": su mobile il browser sintetizza comunque un click
 * di compatibilità dopo un tocco, anche con `preventDefault()` sul
 * `pointerdown` che l'ha preceduto. Di norma non si vede, perché il click
 * arriva sulla STESSA riga toccata. Ma l'ultima cifra del PIN fa scattare
 * `onComplete`, che nel chiamante cambia schermo ALL'ISTANTE (sblocco,
 * passo successivo del wizard…): quando il click sintetico arriva, il
 * tastierino non c'è più, e il browser lo fa atterrare su QUALUNQUE bottone
 * si trovi ORA in quella posizione — non quello che l'utente ha toccato
 * davvero. Sintomo riportato: l'ultima cifra "clicca" un bottone dietro,
 * e porta altrove.
 *
 * Si intercetta in fase di CATTURA (prima che l'evento raggiunga qualunque
 * `onClick` di React) e si cancella subito con `preventDefault` +
 * `stopPropagation`. Il timeout è solo una rete di sicurezza: se nessun
 * click fantasma arrivasse mai (la maggioranza dei casi, la maggior parte
 * dei browser), l'ascoltatore non deve restare armato in attesa di un tocco
 * successivo del tutto legittimo.
 */
function swallowNextClick() {
	const swallow = (e: Event) => {
		e.preventDefault();
		e.stopPropagation();
	};
	document.addEventListener("click", swallow, { capture: true, once: true });
	setTimeout(() => document.removeEventListener("click", swallow, { capture: true }), 400);
}

interface PinPadProps {
	length: number;
	/** Chiamato UNA volta, quando l'utente ha digitato tutte le cifre. */
	onComplete: (pin: string) => void;
	/**
	 * Il chiamante ha rifiutato l'ultimo PIN completato: i pallini restano
	 * PIENI e passano al colore d'errore (non si svuotano subito, o l'utente
	 * non farebbe in tempo a vedere che aveva finito di digitare) e il pad si
	 * scuote. Il pad si svuota da sé solo quando `rejected` torna a `false` —
	 * il chiamante decide per quanto tempo tenerlo acceso
	 * (`APP_LOCK_REJECT_DISPLAY_MS`).
	 */
	rejected?: boolean;
	/**
	 * Il chiamante ha accettato il PIN: i punti pulsano e il pad non prende più
	 * niente (cifre, cancella, biometrico). Il velo lo toglie lui, dopo.
	 */
	accepted?: boolean;
	disabled?: boolean;
	/** Testo del tasto cancella per i lettori di schermo — dal dizionario del chiamante. */
	deleteLabel: string;
	/** Se presente, sostituisce con l'icona biometrica la casella vuota in
	 *  basso a sinistra della griglia. Il chiamante decide quando c'è
	 *  (`hasBiometricCredential()`), non questo componente. */
	onBiometric?: () => void;
	/** Aria-label del tasto biometrico — richiesto insieme a `onBiometric`. */
	biometricLabel?: string;
}

export default function PinPad({
	length,
	onComplete,
	rejected,
	accepted,
	disabled,
	deleteLabel,
	onBiometric,
	biometricLabel,
}: PinPadProps) {
	const [value, setValue] = useState("");
	const dotsRef = useRef<HTMLDivElement>(null);

	// Il PIN giusto: i punti pulsano, uno dopo l'altro.
	useEffect(() => {
		// Movimento ridotto: non pulsano (chi chiama sblocca subito).
		if (!accepted || prefersReducedMotion()) return;
		const dots = dotsRef.current?.querySelectorAll<HTMLElement>("[data-pin-dot]") ?? [];
		const animations = Array.from(dots).map((dot, i) =>
			dot.animate(
				[{ transform: "none" }, { transform: "scale(1.5)", offset: 0.4 }, { transform: "none" }],
				{ duration: PULSE_MS, delay: i * PULSE_STAGGER_MS, easing: EASE_OUT },
			),
		);
		return () => animations.forEach((animation) => animation.cancel());
	}, [accepted]);

	// Svuotamento sincrono al CAMBIO del prop, durante il render — non in un
	// `useEffect` (render a cascata, vietato dal lint qui): è il pattern
	// "adjusting state when a prop changes" di React. Si svuota quando
	// `rejected` torna a FALSE, non quando diventa vero: il design vuole i
	// pallini pieni e rossi visibili per un istante, non un lampo.
	const [prevRejected, setPrevRejected] = useState(rejected);
	if (rejected !== prevRejected) {
		setPrevRejected(rejected);
		if (!rejected) setValue("");
	}

	// `press` è ridefinita a ogni render e chiusa sul `value` di QUESTO render —
	// non serve l'updater funzionale `setValue(v => …)`, e non doverlo usare è
	// ciò che permette a `onComplete` di stare qui invece che dentro l'updater.
	//
	// ⚠️ Ci stava, con `queueMicrotask` a rimandarlo "fuori dal render". Sbagliato:
	// l'updater funzionale può essere invocato PIÙ VOLTE da React (lo fa già in
	// sviluppo, sotto Strict Mode, apposta per scovare updater impuri) — ed
	// `onComplete` con un effetto collaterale dentro era esattamente quell'errore.
	//
	// ⚠️ Trovato ancora sul telefono, dopo il fix del contatore qui sopra: quel
	// contatore accoppia un pointerdown con IL SUO click fantasma, ma non può
	// vedere un secondo `pointerdown` DUPLICATO per lo stesso tocco fisico
	// (hardware/browser che sintetizza due volte l'evento di discesa) — lì
	// sono due pressioni "legittime" dal suo punto di vista, perché non ha
	// modo di sapere che nascono dallo stesso dito. Serve una difesa
	// indipendente, sullo stesso RISULTATO invece che sulla causa: se la
	// STESSA cifra arriva due volte a meno di `DUPLICATE_PRESS_WINDOW_MS` di
	// distanza è quasi certamente un duplicato, qualunque sia la sua origine.
	//
	// ⚠️ Trovato dall'utente: un PIN con cifre ripetute (es. "00000") è un
	// caso reale, non un edge case — e 300ms erano troppi per un dito che
	// digita in fretta LO STESSO tasto più volte di seguito, cosa che questo
	// pad deve permettere. La finestra è stata abbassata a 80ms perché
	// `touch-manipulation` (sotto) toglie al browser il ritardo fino a 300ms
	// dell'ambiguità doppio-tocco-per-zoom: un duplicato vero arriva ora
	// quasi subito (pochi millisecondi), non serve più una finestra larga
	// quanto quel ritardo per intercettarlo.
	const lastPressRef = useRef<{ key: string; time: number } | null>(null);

	function press(key: string) {
		// ⚠️ `rejected` blocca TUTTO, cancellare compreso — non solo le nuove
		// cifre. Trovato dal code-review: senza, la cancellazione (non era
		// coperta dal controllo `value.length >= length` qui sotto, che vale
		// solo per le cifre) restava viva durante la finestra di lettura
		// dell'errore, e si poteva togliere l'ultima cifra e ridigitarne una
		// diversa — un secondo `onComplete` prima che il primo timer del
		// chiamante fosse scaduto, due tentativi in corsa fra loro.
		if (disabled || rejected || accepted || key === "") return;
		if (isDuplicatePress(lastPressRef, key, DUPLICATE_PRESS_WINDOW_MS)) return;

		if (key === "⌫") {
			setValue(value.slice(0, -1));
			return;
		}
		if (value.length >= length) return;
		const next = value + key;
		setValue(next);
		if (next.length === length) {
			swallowNextClick();
			onComplete(next);
		}
	}

	// ⚠️ Trovato dal code-review: i tasti avevano SOLO `onPointerDown`, mai
	// raggiungibile da tastiera — attivare un bottone a fuoco con Invio o
	// Spazio genera un `click`, non un `pointerdown`, quindi nessuna cifra
	// si poteva mai digitare senza un puntatore. `PinPad` è l'UNICO modo di
	// sbloccare l'app: senza questo, chi naviga solo da tastiera restava
	// chiuso fuori.
	//
	// `onClick` da solo raddoppierebbe la pressione per chi TOCCA lo schermo
	// (pointerdown la esegue già), quindi si distingue con un CONTATORE: ogni
	// click fantasma si accoppia al PIÙ VECCHIO pointerdown non ancora
	// confermato, invece che a "un pointerdown qualsiasi appena successo".
	//
	// ⚠️ Trovato usando l'app vera, digitando in fretta: con un booleano solo
	// (versione precedente) due tocchi ravvicinati su cifre DIVERSE potevano
	// far "rubare" il reset al click sbagliato — pointerdown(A) alza il
	// flag, pointerdown(B) lo trova già alzato (nessun danno), il click
	// fantasma di A lo consuma correttamente PER SÉ ma lo riporta a `false`
	// anche per B, e il click fantasma di B — trovando il flag già basso —
	// veniva scambiato per un tocco da tastiera vero: la cifra B risultava
	// digitata due volte. Un contatore non ha questa ambiguità: ogni
	// pointerdown incrementa, ogni click consuma UNA unità qualunque cifra
	// l'abbia generata, quindi il conteggio resta corretto anche quando i
	// gesti di due tasti diversi si intrecciano.
	const pendingPointerPressesRef = useRef(0);

	// Generalizzata rispetto alla versione originale (che prendeva solo una
	// cifra) perché il tasto biometrico ha bisogno della STESSA deduplica
	// pointerdown/click, non di una copia scritta apposta — due implementazioni
	// dello stesso meccanismo sarebbero due occasioni di farle divergere.
	function onPointerDownAction(action: () => void) {
		pendingPointerPressesRef.current += 1;
		action();
		setTimeout(() => {
			pendingPointerPressesRef.current = Math.max(0, pendingPointerPressesRef.current - 1);
		}, 400);
	}
	function onClickAction(action: () => void) {
		if (pendingPointerPressesRef.current > 0) {
			pendingPointerPressesRef.current -= 1;
			return;
		}
		action();
	}
	// Accettato il PIN, anche il tasto biometrico tace (la cerimonia sbloccherebbe due volte).
	function runBiometric() {
		if (!accepted) onBiometric?.();
	}
	function onPointerDownKey(key: string) {
		onPointerDownAction(() => press(key));
	}
	function onClickKey(key: string) {
		onClickAction(() => press(key));
	}

	return (
		<div>
			{/* Una scossa sola quando il PIN è sbagliato; con il movimento ridotto
			    resta ferma (`zg-shake`, globals.css). */}
			<div ref={dotsRef} className={`flex items-center justify-center gap-4 mb-10 ${rejected ? "zg-shake" : ""}`}>
				{Array.from({ length }).map((_, i) => {
					// Sbagliato: i punti si svuotano (il valore resta nello stato finché il
					// chiamante non spegne `rejected`, che azzera il pad).
					const filled = !rejected && i < value.length;
					return (
						<span
							key={i}
							data-pin-dot
							className={`relative w-3 h-3 rounded-full transition-colors motion-reduce:transition-none ${
								rejected
									? "shadow-[inset_0_0_0_1.5px_var(--color-aka)]"
									: "shadow-[inset_0_0_0_1.5px_var(--line-strong)]"
							}`}
						>
							{filled && <DotFill />}
						</span>
					);
				})}
			</div>

			<div className="grid grid-cols-3 gap-x-7 gap-y-4 justify-items-center">
				{KEYS.map((key, i) => {
					if (key === "") {
						if (!onBiometric) return <div key={i} className="w-18 h-18" />;
						return (
							<button
								key={i}
								type="button"
								disabled={disabled}
								onPointerDown={(e) => {
									e.preventDefault();
									onPointerDownAction(runBiometric);
								}}
								onClick={() => onClickAction(runBiometric)}
								aria-label={biometricLabel}
								// `touch-manipulation` (`touch-action: manipulation`): toglie al
								// browser l'ambiguità del doppio-tocco-per-zoom, la causa più
								// comune di eventi fantasma duplicati su bottoni non nativi.
								className="w-18 h-18 rounded-full flex items-center justify-center text-foreground active:opacity-70 disabled:opacity-50 touch-manipulation focus-visible:outline-2 focus-visible:outline-foreground"
							>
								<Fingerprint size={26} strokeWidth={1.5} />
							</button>
						);
					}
					const isDelete = key === "⌫";
					return (
						<button
							key={i}
							type="button"
							disabled={disabled}
							onPointerDown={(e) => {
								e.preventDefault();
								onPointerDownKey(key);
							}}
							onClick={() => onClickKey(key)}
							aria-label={isDelete ? deleteLabel : key}
							// `touch-manipulation`: vedi il commento sul tasto biometrico.
							className={`w-18 h-18 rounded-full flex items-center justify-center text-foreground active:opacity-70 disabled:opacity-50 touch-manipulation focus-visible:outline-2 focus-visible:outline-foreground ${
								isDelete ? "" : "ring-border text-title font-normal tabular-nums"
							}`}
						>
							{isDelete ? <Delete size={26} strokeWidth={1.5} /> : key}
						</button>
					);
				})}
			</div>
		</div>
	);
}
