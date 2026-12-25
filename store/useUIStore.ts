import { create } from "zustand";
import type { Transaction } from "@/types";
import type { InkDrop } from "@/lib/ink-drop";
import type { JourneyPreview } from "@/lib/journey";
import type { OfflineNote } from "@/lib/offline-notes";
import type { Trip } from "@/lib/trips";

/** Una spesa annotata senza rete che diventa un movimento (#351). */
export interface NotedMovement {
	note: OfflineNote;
	/** Toglie l'annotazione dal telefono; `false` se il telefono rifiuta. */
	forget: () => boolean;
	/** L'elenco da cui si è arrivati, se c'era. */
	toList?: () => void;
}

interface UIStore {
	isTransactionModalOpen: boolean;
	selectedTransactionType: string | null;
	editingTransaction: Transaction | null;
	/** L'annotazione con cui il pannello nasce già scritto, o `null`. */
	notedMovement: NotedMovement | null;
	recurringDefault: boolean;
	transactionSavedAt: number;
	/**
	 * Il movimento appena salvato, per la goccia d'inchiostro sulla sua riga
	 * (29c, #281; `lib/ink-drop.ts`). Lo consuma la prima lista che lo mostra:
	 * la goccia compare una volta sola. Un salvataggio senza riga da indicare
	 * (un'eliminazione, una regola, un import) lo azzera.
	 */
	inkDrop: InkDrop | null;
	/**
	 * La riga di un conto o di un obiettivo appena toccata (29d, #282): nome e
	 * cifra, che lo scheletro del dettaglio mostra prima che il server risponda.
	 * Lo scheletro la usa solo se il suo id è quello dell'URL. La consuma la
	 * pagina vera quando arriva, e se non arriva (una pagina d'errore) scade da
	 * sé: tenuta, un'apertura più tardi da un altro link mostrerebbe nello
	 * scheletro un nome o un saldo che nel frattempo sono cambiati (react.md, la
	 * memoria scade). Lo scheletro la legge una volta, quando si monta: scadere
	 * mentre si carica non gli toglie il nome.
	 */
	journeyPreview: JourneyPreview | null;
	/** Il viaggio da cui si aprono le tappe (#326): il loro scheletro ha già l'elenco. Vive come `journeyPreview`. */
	tripPreview: Trip | null;
	/**
	 * «/» ha chiesto la ricerca di Movimenti (#172): il campo prende il fuoco appena c'è, anche
	 * se la pagina deve ancora arrivare. Scade come `journeyPreview`, o la visita dopo si
	 * aprirebbe con la tastiera nel campo senza che nessuno l'abbia chiesto.
	 */
	searchAsked: boolean;
	/**
	 * Un SOTTO-flusso a schermo intero è attivo dentro una pagina di `(main)`
	 * — oggi solo il wizard PIN (Fase 26a), che il design vuole senza barra
	 * di navigazione, a differenza della pagina impostazioni che lo ospita.
	 * `BottomNav` non può saperlo da sé: sta in un componente FRATELLO della
	 * pagina, non genitore/figlio, quindi serve uno stato condiviso — non
	 * `DOCUMENT_ROUTES` (quello è per l'intera ROTTA, qui la stessa route
	 * ha stati diversi).
	 */
	fullScreenActive: boolean;
	/**
	 * Il conto che la pagina aperta sta guardando, se ne guarda uno (#112).
	 *
	 * Il modale dei movimenti sta nel layout di `(main)` e lo aprono il FAB e la
	 * sidebar, che non sanno quale pagina c'è sotto: per questo il form
	 * proponeva sempre il primo conto attivo, anche con Revolut selezionato.
	 * Stesso problema di `fullScreenActive` — componenti fratelli, non
	 * genitore e figlio — e stessa soluzione.
	 *
	 * ⚠️ Lo scrivono le PAGINE, e non lo ricalcola nessuno nel client: è la
	 * scelta che il server ha già risolto (URL = istruzione, cookie = memoria,
	 * Fase 20b), oppure il filtro o il dettaglio che la pagina sta mostrando.
	 * Si dichiara con `<ViewedAccount>` o `useViewedAccount()`, mai con un `set`
	 * a mano: la dichiarazione va ritirata allo smontaggio, o sopravvivrebbe
	 * alla pagina che l'ha fatta.
	 *
	 * ⚠️ Non è sempre già validata: la home la dichiara prima di aver letto i
	 * conti, o arriverebbe dopo lo scheletro (#217). Chi la legge controlla che
	 * sia fra i conti dell'utente, come fa il form.
	 */
	viewedAccountId: string | null;
	openTransactionModal: (recurring?: boolean) => void;
	closeTransactionModal: () => void;
	setTransactionType: (type: string | null) => void;
	openEditModal: (transaction: Transaction) => void;
	openNotedMovement: (noted: NotedMovement) => void;
	/** `savedId`: il movimento scritto, nuovo o corretto, che riceverà la goccia. */
	notifyTransactionSaved: (savedId?: string) => void;
	/** Toglie la goccia, se è ancora quella di `id`: l'ha già posata una lista. */
	consumeInkDrop: (id: string) => void;
	setJourneyPreview: (preview: JourneyPreview) => void;
	/** Toglie l'anteprima, se è ancora quella di `id`: la sua pagina è arrivata. */
	consumeJourneyPreview: (id: string) => void;
	setTripPreview: (trip: Trip) => void;
	consumeTripPreview: (id: string) => void;
	askSearch: () => void;
	consumeSearch: () => void;
	setFullScreenActive: (active: boolean) => void;
	/**
	 * Dichiara il conto guardato e restituisce la funzione che ritira la
	 * dichiarazione — pensata per essere il cleanup di un effetto.
	 *
	 * ⚠️ Il ritiro azzera SOLO se nessuno ha dichiarato dopo. Passando da una
	 * pagina all'altra, l'ordine fra lo smontaggio della vecchia e il montaggio
	 * della nuova non è una cosa su cui appoggiarsi; e con lo stesso conto su
	 * entrambe (home → /analisi, Revolut in tutte e due) confrontare l'id non
	 * basterebbe, perché il ritiro della vecchia cancellerebbe la dichiarazione
	 * della nuova. Si confronta il turno, non il valore.
	 */
	viewAccount: (id: string) => () => void;
	/**
	 * L'ultimo esito da leggere agli screen reader (#165), con un numero che
	 * cambia a ogni annuncio: la stessa frase due volte di fila deve essere letta
	 * due volte, e la regione la rilegge solo se il nodo cambia. La legge solo
	 * `Announcer`; si scrive con `announce()`.
	 */
	announcement: { text: string; id: number } | null;
	announce: (text: string) => void;
	/**
	 * L'occhio della home (Fase 30b): nasconde TUTTI gli importi della pagina,
	 * non solo la cifra accanto a cui sta. Le cifre stanno in pezzi diversi —
	 * il vetro, «Messi da parte», le barre di Analisi, la lista — e alcuni sono
	 * server component, che leggono l'occhio attraverso `HideableAmount`.
	 *
	 * Vive qui e non in uno `useState` della card per due ragioni: è uno stato
	 * di più componenti fratelli, e sopravvive al rimontaggio della home a ogni
	 * cambio di conto (il Suspense ha una `key`). Chi ha coperto lo schermo non
	 * deve vederlo scoprirsi da solo cambiando conto. Non si salva fra una
	 * visita e l'altra: è un gesto del momento, non una preferenza.
	 */
	amountsHidden: boolean;
	toggleAmountsHidden: () => void;
}

/** Quanto resta nella regione un annuncio: abbastanza per essere letto in coda ad altro. */
const ANNOUNCEMENT_MS = 7000;
/** Il tempo di una navigazione lenta: oltre, l'anteprima della riga non è più di nessuno. */
const JOURNEY_PREVIEW_MS = 15_000;

export const useUIStore = create<UIStore>((set, get) => {
	// Il turno dell'ultima dichiarazione del conto guardato (vedi `viewAccount`).
	let viewTurn = 0;
	// Il numero dell'ultimo annuncio (vedi `announce`).
	let announceTurn = 0;
	let searchTimer: ReturnType<typeof setTimeout> | undefined;

	return {
		isTransactionModalOpen: false,
		selectedTransactionType: null,
		editingTransaction: null,
		notedMovement: null,
		recurringDefault: false,
		transactionSavedAt: 0,
		inkDrop: null,
		journeyPreview: null,
		tripPreview: null,
		searchAsked: false,
		fullScreenActive: false,
		viewedAccountId: null,
		announcement: null,
		amountsHidden: false,
		toggleAmountsHidden: () => set((s) => ({ amountsHidden: !s.amountsHidden })),
		// ⚠️ `=== true`, non il valore così com'è (#117). Passata come handler
		// nudo (`onClick={openTransactionModal}`) la funzione riceve il MouseEvent
		// come `recurring`: un oggetto, cioè vero, e "Ripeti" partiva acceso — il
		// salvataggio creava una regola mensile al posto di un movimento singolo.
		// `tsc` non lo vede, perché `() => void` accetta una funzione con un
		// parametro opzionale.
		openTransactionModal: (recurring = false) =>
			set({ isTransactionModalOpen: true, editingTransaction: null, notedMovement: null, recurringDefault: recurring === true }),
		closeTransactionModal: () =>
			set({
				isTransactionModalOpen: false,
				selectedTransactionType: null,
				editingTransaction: null,
				notedMovement: null,
				recurringDefault: false,
			}),
		setTransactionType: (type) => set({ selectedTransactionType: type }),
		openEditModal: (transaction) =>
			set({ isTransactionModalOpen: true, editingTransaction: transaction, notedMovement: null, recurringDefault: false }),
		openNotedMovement: (noted) =>
			set({
				isTransactionModalOpen: true,
				selectedTransactionType: "spesa",
				editingTransaction: null,
				notedMovement: noted,
				recurringDefault: false,
			}),
		/*
		 * ⚠️ `typeof === "string"`, non il valore così com'è: passata come handler
		 * nudo riceverebbe un evento (la stessa trappola di `openTransactionModal`).
		 */
		notifyTransactionSaved: (savedId) => {
			const now = Date.now();
			set({
				transactionSavedAt: now,
				inkDrop: typeof savedId === "string" ? { id: savedId, at: now } : null,
			});
		},
		consumeInkDrop: (id) => set((s) => (s.inkDrop?.id === id ? { inkDrop: null } : s)),
		setJourneyPreview: (preview) => {
			set({ journeyPreview: preview });
			setTimeout(() => {
				if (get().journeyPreview === preview) set({ journeyPreview: null });
			}, JOURNEY_PREVIEW_MS);
		},
		consumeJourneyPreview: (id) => set((s) => (s.journeyPreview?.id === id ? { journeyPreview: null } : s)),
		setTripPreview: (trip) => {
			set({ tripPreview: trip });
			setTimeout(() => {
				if (get().tripPreview === trip) set({ tripPreview: null });
			}, JOURNEY_PREVIEW_MS);
		},
		consumeTripPreview: (id) => set((s) => (s.tripPreview?.id === id ? { tripPreview: null } : s)),
		askSearch: () => {
			clearTimeout(searchTimer);
			set({ searchAsked: true });
			searchTimer = setTimeout(() => set({ searchAsked: false }), JOURNEY_PREVIEW_MS);
		},
		consumeSearch: () => {
			clearTimeout(searchTimer);
			set({ searchAsked: false });
		},
		setFullScreenActive: (active) => set({ fullScreenActive: active }),
		/*
		 * Dopo qualche secondo la frase si toglie: lasciata lì, chi rilegge la
		 * pagina col lettore di schermo la ritroverebbe in fondo, fuori contesto
		 * («Conto salvato.» ore dopo). Si toglie solo se nel frattempo non ne è
		 * arrivata un'altra.
		 */
		announce: (text) => {
			const id = ++announceTurn;
			set({ announcement: { text, id } });
			setTimeout(() => {
				if (announceTurn === id) set({ announcement: null });
			}, ANNOUNCEMENT_MS);
		},
		viewAccount: (id) => {
			const turn = ++viewTurn;
			set({ viewedAccountId: id });
			return () => {
				if (viewTurn === turn) set({ viewedAccountId: null });
			};
		},
	};
});
