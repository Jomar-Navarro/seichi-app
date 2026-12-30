"use client";

import { useEffect, useRef } from "react";
import { takeOwnSteps } from "@/lib/own-steps";

/**
 * issue #86 — la seconda difesa contro lo swipe orizzontale che naviga la
 * cronologia invece di restare dentro il modale.
 *
 * `overscroll-behavior-x: none` (globals.css) è la prima, a costo zero, ma è
 * un gesto NATIVO di WKWebView (edge-swipe-to-go-back): il web non ha una
 * leva certa per impedirlo. Questo hook non prova a impedire il gesto — ne
 * NEUTRALIZZA l'effetto: al montaggio spinge una voce di cronologia SINTETICA
 * (stessa URL), e "andare indietro" — dal gesto o dal pulsante — consuma
 * quella voce invece di lasciare la pagina, e il `popstate` chiude il pannello.
 *
 * ⚠️ UNA VOCE PER PANNELLO, ANCHE ANNIDATO (#214). Prima la voce era un
 * booleano (`seichiModal`), e un pannello aperto dentro un altro — il visore
 * di una ricevuta dentro il wizard — non ne spingeva una seconda: i due
 * condividevano una voce, il `popstate` arrivava a entrambi, e Indietro col
 * visore aperto chiudeva l'intero wizard, form compreso. Ora ogni voce porta
 * la sua PROFONDITÀ (`seichiDepth`), e c'è un solo ascoltatore: al `popstate`
 * legge la profondità della voce su cui si è arrivati e chiude, dall'alto,
 * solo i pannelli che stavano più in su. Un Indietro, un pannello.
 *
 * È lo stesso schema della pila di Esc in `useDialog` (#165), e per lo stesso
 * motivo: due ascoltatori indipendenti chiuderebbero il pannello in cima e
 * quello sotto. Lo chiama `useDialog`, così ogni pannello modale ha la sua
 * voce — anche le conferme e il visore, che prima non ne avevano.
 *
 * ⚠️ Due strade di chiusura:
 * - DAL GESTO (popstate) → la voce l'ha già consumata il browser, e il pannello
 *   esce subito dalla pila.
 * - DAL CODICE (X, sfondo, Esc, salvataggio) → il pannello si smonta e la sua
 *   voce resta appesa in cima: va tolta, o il prossimo Indietro la
 *   consumerebbe senza effetto visibile. Le voci si tolgono in UN colpo solo
 *   (`history.go(-n)`): chiudendo il wizard col visore aperto si smontano due
 *   pannelli, e due `back()` di fila non sono affidabili.
 *
 * Voci e pannelli li mette d'accordo `sync()`, in un microtask dopo ogni
 * montaggio e ogni smontaggio: la cronologia deve avere la profondità del
 * pannello più in alto. Un pannello può andarsene da sotto un altro (la mappa a
 * tutto schermo, girando un tablet: #320), e la voce che lascia in mezzo si può
 * togliere solo quando quella sopra non c'è più.
 *
 * ⚠️⚠️ Nel microtask, e non nell'effetto, per il doppio montaggio di React in
 * sviluppo (mount → cleanup → mount, sulla STESSA istanza): quando `sync()`
 * guarda i tre giri sono finiti, e la voce è una. Senza, il modale si chiudeva
 * da solo un istante dopo l'apertura, in sviluppo soltanto.
 *
 * ⚠️ Memoria di modulo (react.md, «La memoria di modulo»): esiste solo nel
 * browser — la toccano solo gli effetti — e rispecchia i pannelli aperti adesso
 * e la voce su cui si è, non dati dell'utente.
 */

/** `inHistory`: la sua voce c'è. Non ancora, se si è montato con un passo indietro in volo. */
type Entry = { depth: number; close: () => unknown; inHistory: boolean };

/** I pannelli aperti con la loro voce, dal più basso al più alto. */
const open: Entry[] = [];
let syncQueued = false;
let listening = false;

/**
 * La voce su cui si è, quando è nostra.
 *
 * ⚠️ Il segno scritto dentro la voce non basta (#328). Next la riscrive con uno
 * stato suo a ogni transizione del router, e dopo la risposta di una server
 * action il segno non c'è più, col pannello ancora aperto: alla chiusura la voce
 * sembrava non nostra, restava appesa, e dopo un salvataggio il primo Indietro
 * non faceva niente. Ciò che si ricorda qui vale finché l'indirizzo è lo stesso:
 * se dal pannello si è navigato altrove, la voce corrente è della pagina nuova.
 */
let here: { depth: number; href: string } | null = null;

/**
 * Un `history.go()` nostro, chiesto e non ancora arrivato (#316): è asincrono, e
 * finché non arriva la cronologia dice ancora dov'eravamo. Il timer è una rete,
 * per un passo che non arrivasse mai.
 */
let stepping: ReturnType<typeof setTimeout> | null = null;
const STEP_MAX_MS = 3000;
/** L'indirizzo da cui è partito quel passo. */
let steppingFrom = "";
/** Chi aspetta che una voce nostra se ne vada: si chiama a ogni passo, nostro o del browser. */
const waiting = new Set<() => void>();

/** La profondità scritta nella voce corrente: 0 se non è nostra, o se Next ha tolto il segno. */
function mark(): number {
	const state = window.history.state;
	if (typeof state?.seichiDepth === "number") return state.seichiDepth;
	// Una voce scritta prima della #214 (una scheda rimasta aperta durante il
	// deploy): un pannello solo, come allora.
	return state?.seichiModal ? 1 : 0;
}

/** La profondità della voce corrente: 0 è la pagina. */
function historyDepth(): number {
	return mark() || (here?.href === window.location.href ? here.depth : 0);
}

function rememberHere() {
	const depth = historyDepth();
	here = depth > 0 ? { depth, href: window.location.href } : null;
}

/** La profondità che la cronologia DEVE avere: quella del pannello più in alto. */
function wantedDepth(): number {
	return open.length ? open[open.length - 1].depth : 0;
}

/**
 * Un passo che toglie solo voci nostre, sulla stessa pagina: Next non lo vede (`lib/own-steps.ts`, #389).
 * Chiudendo un pannello subito dopo un salvataggio, la modifica spariva per un istante e il fuoco cadeva.
 *
 * L'indirizzo lasciato dev'essere quello su cui si è: se col pannello aperto si è navigato altrove, è un
 * ritorno vero.
 */
function takeStep(left: string | null): boolean {
	// Subito, anche se il passo va a Next: ridisegnando può smontare un pannello prima di `onPopState()`, e `sync()`
	// toglierebbe una voce che il passo ha già tolto. Si finiva sulla pagina prima.
	here = null;
	if ((stepping !== null ? steppingFrom : left) !== window.location.href) return false;
	if (stepping === null && !open.some((e) => e.inHistory && e.depth > mark())) return false;
	onPopState();
	return true;
}

function onPopState() {
	// Si è su un'altra voce: di lei vale solo il segno.
	here = null;
	rememberHere();
	const landed = historyDepth();
	const ours = stepping !== null;
	if (stepping !== null) clearTimeout(stepping);
	stepping = null;

	// Dall'alto: un Indietro chiude il pannello in cima, e solo lui. Un salto
	// di più voci (il menu lungo del pulsante Indietro) li chiude tutti. Chi non
	// ha ancora una voce si è montato a passo già in volo, e quel passo non è suo.
	let stayed = false;
	for (const entry of open.filter((e) => e.inHistory && e.depth > landed).reverse()) {
		const at = open.indexOf(entry);
		open.splice(at, 1);
		if (entry.close() !== false) continue;
		// Resta aperto: la sua voce l'ha consumata il browser, e `sync()` gliene dà un'altra.
		open.splice(at, 0, entry);
		entry.inHistory = false;
		stayed = true;
	}
	if (ours || stayed) sync();
	for (const check of [...waiting]) check();
}

/**
 * Rimette la profondità sulla voce del pannello sotto, prima di aprirne uno
 * sopra (#147).
 *
 * ⚠️ Next riscrive la voce corrente con uno stato suo a ogni transizione del
 * router (l'arrivo della pagina, un `refresh`), e il nostro segno sparisce.
 * Chiudendo il pannello sopra si tornava su una voce che valeva zero, e si
 * chiudeva anche quello sotto, con ciò che c'era scritto. Una voce si riscrive
 * solo mentre è quella corrente: rimesso il segno qui, da sotto non sparisce più.
 * Si guarda il segno e non `historyDepth()`: al ritorno `here` non saprà niente.
 */
function remarkBelow(below: number) {
	if (mark() >= below) return;
	window.history.replaceState({ ...window.history.state, seichiModal: true, seichiDepth: below }, "");
}

/**
 * Mette d'accordo la cronologia coi pannelli aperti: toglie in un colpo solo le
 * voci che non hanno più un pannello, o ne dà una a chi non ce l'ha ancora.
 */
function sync() {
	// ⚠️ Un pannello montato con un passo in volo troverebbe la voce di quello
	// appena chiuso e la prenderebbe per sua; all'arrivo la voce non c'è più, e si
	// chiudeva da solo (#316). Si riconta quando il passo è arrivato.
	if (stepping !== null) return;
	const extra = historyDepth() - wantedDepth();
	if (extra > 0) {
		stepping = setTimeout(() => {
			stepping = null;
			if (open.length > 0) sync();
		}, STEP_MAX_MS);
		steppingFrom = window.location.href;
		window.history.go(-extra);
		return;
	}
	let depth = historyDepth();
	for (const entry of open) {
		if (entry.inHistory) {
			depth = Math.max(depth, entry.depth);
			continue;
		}
		entry.inHistory = true;
		// Chiuso un pannello e aperto un altro nello stesso istante, la voce resta: cambia padrone.
		if (entry.depth <= depth) continue;
		remarkBelow(depth);
		entry.depth = ++depth;
		window.history.pushState({ seichiModal: true, seichiDepth: depth }, "");
	}
	rememberHere();
}

function scheduleSync() {
	if (syncQueued) return;
	syncQueued = true;
	queueMicrotask(() => {
		syncQueued = false;
		sync();
	});
}

/**
 * @param onClose Chiude il pannello. `false` se non si può, perché una richiesta che non si annulla è in
 * corso (#292): il pannello resta e riprende la sua voce, o l'Indietro dopo lascerebbe la pagina.
 */
export function useCloseOnBack(onClose: () => unknown) {
	const onCloseRef = useRef(onClose);

	// Tiene `onCloseRef` allineata senza scrivere un ref durante il render
	// (vietato da `react-hooks/refs`): l'effetto sotto invece gira una volta.
	useEffect(() => {
		onCloseRef.current = onClose;
	});

	useEffect(() => {
		const entry: Entry = {
			depth: wantedDepth() + 1,
			close: () => onCloseRef.current(),
			inHistory: false,
		};
		open.push(entry);
		releaseTaps();
		// Resta anche a pannelli chiusi: un passo in volo arriva dopo l'ultimo smontaggio.
		if (!listening) {
			takeOwnSteps(takeStep);
			window.addEventListener("popstate", onPopState);
		}
		listening = true;
		scheduleSync();

		return () => {
			const i = open.lastIndexOf(entry);
			if (i !== -1) open.splice(i, 1);
			scheduleSync();
		};
		// Montaggio == apertura, smontaggio == chiusura (CLAUDE.md, «I pannelli
		// si montano e si smontano»): una volta sola per pannello.
	}, []);
}

/**
 * Si risolve quando le voci dei pannelli appena chiusi sono state TOLTE dalla
 * cronologia (#122). Va chiamata DOPO `onClose()` e prima di navigare.
 *
 * ⚠️ Esiste perché chiudere e poi navigare non funziona, e non lo dice. Il
 * pannello smontato toglie la propria voce con `history.go()` (vedi
 * `sync`), e il `popstate` che ne nasce arriva al router di Next come
 * un "indietro" vero: un `ACTION_RESTORE` della pagina sotto, che scarta la
 * navigazione ancora in volo. Eliminando un conto da `/conti/[id]` il
 * `router.push("/conti")` veniva così annullato.
 *
 * Dalla #389 quel passo Next non lo vede più (`takeStep`), ma una navigazione chiesta
 * mentre `history.go()` è in volo cambierebbe la voce che si sta togliendo: si aspetta lo
 * stesso. Per un ritorno vero vale l'ordine: il nostro ascoltatore è registrato DOPO quello
 * di Next, e una navigazione chiesta adesso viene dopo il suo ripristino, e vince.
 *
 * Se in cima non c'è una voce nostra — già consumata, o mai spinta — si
 * risolve subito. Il tetto di tempo è solo una rete: senza, un `popstate` che
 * non arriva mai terrebbe ferma la navigazione.
 *
 * ⚠️ Guarda la CRONOLOGIA, non la pila dei pannelli: la si chiama subito dopo
 * `onClose()`, quando React non ha ancora smontato il pannello, che quindi è
 * ancora nella pila. Confrontare la cronologia con la pila direbbe «niente da
 * togliere» e lascerebbe partire la navigazione che il ritorno scarterà.
 * Serve ai pannelli di primo livello che chiudono e navigano: nessuno chiude
 * un pannello annidato per navigare. Per aprirne un altro c'è `beforeNextPanel()`.
 *
 * ⚠️ E la guarda a ogni `popstate`, non si ferma al primo: il visore chiuso dalla
 * X e, un attimo dopo, il pannello sotto sono due passi. Il secondo parte quando
 * arriva il primo, e scarterebbe una navigazione chiesta lì.
 */
export const whenModalEntryGone = (): Promise<void> => whenDownTo(0);

/** Si risolve quando sopra la profondità `floor` non c'è più una voce nostra. */
function whenDownTo(floor: number, timeoutMs = 1000): Promise<void> {
	return new Promise((resolve) => {
		if (historyDepth() <= floor) {
			resolve();
			return;
		}
		const done = () => {
			waiting.delete(onStep);
			clearTimeout(timer);
			resolve();
		};
		const onStep = () => {
			if (historyDepth() <= floor) done();
		};
		const timer = setTimeout(done, timeoutMs);
		waiting.add(onStep);
	});
}

/**
 * Si risolve quando se n'è andata la voce del pannello in cima, che si sta chiudendo adesso: chi chiama ha
 * appena chiesto di chiuderlo, e React non l'ha ancora smontato. Per chi salva chiudendo e non aspetta la
 * risposta: per Next quel passo era un ritorno, e scartava i dati nuovi che l'action porta con sé (#378). Dalla
 * #389 non lo vede più (`takeStep`); l'attesa resta per chi apre un altro pannello (`beforeNextPanel`).
 */
export const whenTopEntryGone = (): Promise<void> => whenDownTo(Math.max(0, wantedDepth() - 1));

/** Una rete: i tocchi tornano anche se il pannello nuovo non si monta. */
const TAPS_BACK_MS = 500;
let tapsBack: ReturnType<typeof setTimeout> | undefined;

function stopTap(e: MouseEvent) {
	// Dalla tastiera (`detail` 0) non è un doppio tocco.
	if (e.detail === 0) return;
	e.preventDefault();
	e.stopImmediatePropagation();
}

function releaseTaps() {
	clearTimeout(tapsBack);
	window.removeEventListener("click", stopTap, true);
}

/**
 * Da un pannello a un altro (#319): va chiamata dopo aver chiuso il primo, e quando si risolve si
 * apre il secondo. Aspetta la cronologia e intanto ferma i tocchi, che tornano quando il pannello
 * nuovo si monta (`useCloseOnBack`).
 *
 * ⚠️ Aspetta che se ne vada la voce del pannello chiuso, non tutte: sotto può restarne uno, come
 * la mappa a tutto schermo, e la pagina restava ferma un secondo intero, fino alla rete (#328).
 *
 * ⚠️ In quell'istante la pagina sotto è viva, e il secondo di un doppio tocco ci cadeva:
 * «Registra la spesa dell'alloggio» apriva la spesa e, dal «+» della barra lì sotto, anche «Nuovo
 * movimento». Solo qui: chi chiude e naviga non ha un pannello che ridia i tocchi, e si perdeva
 * il primo sulla pagina nuova; e due X nello stesso punto, toccate in fretta, chiudono due
 * pannelli e sono un gesto vero.
 */
export async function beforeNextPanel(): Promise<void> {
	clearTimeout(tapsBack);
	window.addEventListener("click", stopTap, true);
	await whenTopEntryGone();
	tapsBack = setTimeout(releaseTaps, TAPS_BACK_MS);
}
