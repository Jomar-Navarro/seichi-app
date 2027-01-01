/**
 * Dizionario italiano — FONTE DI VERITÀ della Fase 19.
 *
 * Da qui si deriva il tipo `Dictionary`, e `en.ts` deve soddisfarlo: una chiave
 * dimenticata nella traduzione non compila, invece di apparire in produzione come
 * "settings.account.title" in mezzo alla pagina.
 *
 * ⚠️ NIENTE `as const`. Con le stringhe irrigidite a tipi letterali, `Dictionary`
 * pretenderebbe da `en.ts` esattamente le stesse parole italiane. Senza, ogni voce
 * è `string` e la struttura resta comunque vincolata — che è precisamente il
 * controllo che serve.
 *
 * ⚠️ SOLO stringhe, oggetti semplici e forme plurali. Mai funzioni: il dizionario
 * viene passato a `<I18nProvider>`, cioè attraversa il confine server→client, e
 * una funzione lì dentro romperebbe la serializzazione. Per i valori variabili si
 * usano i segnaposto `{nome}`, che `fill()` sostituisce a runtime.
 *
 * Convenzione di stile del progetto: sentence case ovunque, mai title case.
 */

export const it = {
	/** Titolo e descrizione del documento — la scheda del browser e le anteprime. */
	meta: {
		title: "Seichi",
		description:
			"Ordine finanziario, Come si prepara il terreno prima di costruire, Seichi ti aiuta a mettere ordine nelle tue finanze — con calma, chiarezza e controllo.",
	},

	/**
	 * Il marchio.
	 *
	 * ⚠️ "Seichi" e 整地 NON si traducono: sono il nome, e 整地 è la parola
	 * giapponese da cui viene ("preparazione del terreno"). Si traduce solo la
	 * riga che la spiega. Il maiuscolo lo mette il CSS, quindi qui sta minuscola.
	 */
	brand: {
		tagline: "ordine finanziario",
	},

	/** Vocabolario condiviso: se una parola serve in più di un'area, sta qui. */
	common: {
		save: "Salva",
		cancel: "Annulla",
		delete: "Elimina",
		edit: "Modifica",
		close: "Chiudi",
		back: "Indietro",
		/**
		 * Il contatore della descrizione (#220), da 200 caratteri in su. La barra
		 * si vede; allo screen reader va la frase intera.
		 */
		notesCounter: "{n}/{max}",
		notesCounterLabel: "{n} caratteri su {max}",
		/** Le frecce del calendario di `DatePicker`. */
		previousMonth: "Mese precedente",
		nextMonth: "Mese successivo",
		continue: "Continua",
		confirm: "Conferma",
		done: "Fatto",
		saving: "Salvataggio…",
		deleting: "Elimino…",
		loading: "Caricamento…",
		retry: "Riprova",
		/** La maniglia di una riga che si trascina, e dove è finita (#345): li legge lo screen reader. */
		move: "Sposta {name}",
		moved: "{name}: {n} di {total}.",
		/**
		 * Un campo il cui valore non si è potuto leggere (#150). Neutro rispetto al
		 * genere di proposito: lo stesso campo può essere un conto o una categoria,
		 * e «Non caricato» sbaglierebbe l'accordo con la seconda.
		 */
		unavailable: "Non disponibile",
		genericError: "Si è verificato un errore. Riprova.",
		/** Una pagina che non si è potuta costruire: `app/(main)/error.tsx` (#124). */
		pageLoadFailed: "Non è stato possibile caricare la pagina.",
		unknownError: "Errore sconosciuto",
		/** Segnaposto di un Select non ancora scelto: "Seleziona categoria". */
		selectPlaceholder: "Seleziona {field}",
		/** L'occhio che nasconde gli importi: è un bottone con la sola icona. */
		toggleVisibility: "Mostra o nascondi gli importi",
		/**
		 * I movimenti senza categoria, dove un totale li raggruppa per categoria
		 * (#121): il donut delle spese e le posizioni di `/investimenti`. Prima
		 * sparivano da lì mentre home e saldi li contavano.
		 */
		uncategorized: "Senza categoria",
	},

	/**
	 * Un importo scritto a mano che non si riesce a leggere — issue #119.
	 * `{example}` è 12,50 scritto nella lingua dell'app, `{max}` il massimo di
	 * una colonna `DECIMAL(10,2)`. Vedi `lib/amount.ts`.
	 */
	/**
	 * Gli esiti letti dagli screen reader quando un pannello si chiude da solo
	 * dopo un salvataggio (#165, `Announcer`). Chi vede capisce dalla lista; chi
	 * non vede sente queste. Frasi intere e non «{nome} salvato»: in italiano il
	 * participio si accorda col nome.
	 */
	announce: {
		transactionSaved: "Movimento salvato.",
		recurringCreated: "Ricorrenza creata.",
		recurringSaved: "Ricorrenza salvata.",
		accountSaved: "Conto salvato.",
		accountArchived: "Conto archiviato.",
		accountRestored: "Conto riattivato.",
		accountDeleted: "Conto eliminato.",
		categorySaved: "Categoria salvata.",
		goalSaved: "Obiettivo salvato.",
		goalDeleted: "Obiettivo eliminato.",
	},
	/**
	 * La barra «Movimento eliminato · Annulla» (#164). Una frase per tipo: il
	 * participio si accorda. Senza punto, perché nell'annuncio segue `hint`.
	 */
	undo: {
		action: "Annulla",
		hint: "Per qualche secondo puoi annullare.",
		deleted: {
			movement: "Movimento eliminato",
			rule: "Ricorrenza eliminata",
			category: "Categoria eliminata",
			receipt: "Ricevuta rimossa",
		},
		/** Ciò che la conferma di prima diceva, e che chi elimina una regola si chiede. */
		ruleNote: "I movimenti già creati restano.",
		restored: {
			movement: "Movimento ripristinato.",
			rule: "Ricorrenza ripristinata.",
			category: "Categoria ripristinata.",
			receipt: "Ricevuta ripristinata.",
		},
		/** L'eliminazione vera non è riuscita, e la riga è tornata: sotto c'è il motivo. */
		failed: {
			movement: "Movimento non eliminato",
			rule: "Ricorrenza non eliminata",
			category: "Categoria non eliminata",
			receipt: "Ricevuta non rimossa",
		},
	},
	amountInput: {
		invalid: "Importo non leggibile: scrivi solo cifre, per esempio {example}",
		decimals: "Al massimo due cifre decimali",
		/** Una valuta senza unità minori, lo yen (#171). */
		noDecimals: "Questa valuta non ha decimali: scrivi un numero intero",
		tooLarge: "L'importo massimo è {max}",
	},

	/** Barra di navigazione in fondo. */
	nav: {
		/** Il nome della barra in basso e della barra laterale, per lo screen reader. */
		label: "Navigazione principale",
		home: "Home",
		transactions: "Movimenti",
		accounts: "Conti",
		goals: "Obiettivi",
		investments: "Investimenti",
		// investments/analytics/settings: solo la barra laterale da `lg:` (D11):
		// sul telefono Investimenti e Analisi si aprono dalle loro card in home,
		// Impostazioni dal menu del profilo.
		analytics: "Analisi",
		plan: "Pianifica",
		trips: "Viaggi",
		settings: "Impostazioni",
		addTransaction: "Nuovo movimento",
	},

	/**
	 * Etichette dei tipi finanziari.
	 *
	 * ⚠️ Le CHIAVI restano italiane (`entrata`, `spesa`, `abbonamento`): sono i
	 * valori scritti in `transactions.type` e `categories.type`, vincolati da
	 * `categories_type_check`. Tradurle qui significherebbe tradurre il database.
	 * Si traduce l'etichetta, mai la chiave.
	 */
	types: {
		entrata: "Entrate",
		spesa: "Uscite",
		risparmio: "Risparmi",
		investimento: "Investimenti",
		disinvestimento: "Disinvestimenti",
		abbonamento: "Abbonamenti",
		trasferimento: "Trasferimenti",
	},

	/**
	 * Gli stessi tipi al SINGOLARE — intestazioni dei gruppi in /impostazioni/categorie.
	 * Lì `TIPO_LABEL` (plurale) direbbe "ENTRATE" sopra un gruppo che prima diceva
	 * "ENTRATA": voci separate per non cambiare il testo italiano traducendolo.
	 */
	typesSingular: {
		entrata: "Entrata",
		spesa: "Spesa",
		risparmio: "Risparmio",
		investimento: "Investimento",
		abbonamento: "Abbonamento",
		/*
		 * ⚠️ NIENTE `trasferimento` né `disinvestimento` qui, né in `newByType`, e
		 * non è una dimenticanza.
		 *
		 * Questi due elenchi servono SOLO alla UI delle categorie
		 * (`CategoryManager`, `CategorySheet`), e nessuno dei due tipi può avere
		 * una categoria propria — `categories_type_check` non li ammette — ma per
		 * ragioni OPPOSTE, che vale la pena tenere distinte:
		 *
		 *   · un `trasferimento` non ha categoria per costruzione (un CHECK la
		 *     vieta: `transactions_transfer_category_check`);
		 *   · un `disinvestimento` la categoria ce l'ha, ma è **in prestito** dagli
		 *     investimenti — vendi "ETF", non "disinvestimento ETF" — perché le due
		 *     righe devono compensarsi sulla stessa posizione (#52).
		 *
		 * In entrambi i casi le voci sarebbero codice morto in due lingue — il
		 * difetto che il code-review della 20a ha trovato otto volte.
		 *
		 * `t.types` (plurale) e `t.transactionTypes` invece ce l'hanno, perché
		 * quelli descrivono i TIPI DI MOVIMENTO e vengono resi davvero: il filtro
		 * dei movimenti, il sottotitolo delle righe, le card del modale.
		 */
	},

	/**
	 * "Nuova entrata", "Nuovo investimento"…
	 *
	 * ⚠️ Frasi INTERE, non "nuov{o|a} " + il nome del tipo. Il codice concatenava
	 * `nuova ${type}` per tutti e cinque, che in italiano è sbagliato per tre di
	 * essi: "nuova investimento", "nuova risparmio", "nuova abbonamento". Un
	 * aggettivo si accorda col genere del nome, e il genere non è deducibile da
	 * una chiave del database. In inglese il problema non esiste — ed è
	 * esattamente perché non esiste che un template pensato in inglese lo
	 * nasconde.
	 *
	 * ⚠️ Maiuscola solo sulla PRIMA parola (issue #126): la label è un
	 * comando a sé, non incastonato in una frase più lunga, e un
	 * `capitalize` in CSS l'avrebbe resa "Nuova Entrata" — maiuscolizzando
	 * anche la seconda parola, che in italiano non si fa.
	 */
	newByType: {
		entrata: "Nuova entrata",
		spesa: "Nuova spesa",
		risparmio: "Nuovo risparmio",
		investimento: "Nuovo investimento",
		abbonamento: "Nuovo abbonamento",
		/* Niente `trasferimento`: vedi la nota in `typesSingular`. */
	},

	/** Tema chiaro/scuro (Fase 18). */
	theme: {
		light: "chiaro",
		dark: "scuro",
		system: "sistema",
		/** Il nome della riga in Impostazioni (30f). */
		label: "Tema",
		/** Le tre scelte come chip: maiuscola di frase (v2 §4). */
		choices: { light: "Chiaro", dark: "Scuro", system: "Sistema" },
		/**
		 * Accanto al titolo, solo con «Sistema» scelto: cosa sta dando il sistema.
		 * Si aggiunge solo dopo l'idratazione — vedi ThemeSection.
		 */
		now: "ora {theme}",
	},

	/** Fase 25 — PWA: fallback offline, avviso di aggiornamento, suggerimento
	 *  di installazione iOS (Safari non emette mai `beforeinstallprompt`). */
	pwa: {
		offlineTitle: "Sei offline",
		offlineDescription: "Saldi e movimenti tornano con la rete.",
		/** Al posto della frase sopra, con un viaggio aperto e ancora niente di annotato (#309). */
		offlineInvite: "Saldi e movimenti tornano con la rete. Intanto puoi annotare una spesa e confermarla dopo.",
		offlineBack: "Torna alla home",
		/** Sotto «Sei offline», quando la rete cade con l'app aperta. Ciò che è in attesa
		 *  vive nella memoria della pagina (`experimental.useOffline`): chiusa l'app, si perde. */
		offlineWaiting: "Quello che salvi aspetta la rete, e si perde se chiudi l'app.",
		updateAvailable: "È disponibile una nuova versione di Seichi",
		updateNeeded: "Ricarica per continuare. Ciò che non hai salvato andrà riscritto.",
		updateReload: "Ricarica",
		installIosTitle: "Aggiungi Seichi alla schermata Home",
		installIosHint: "Tocca Condividi, poi «Aggiungi alla schermata Home».",
	},

	/**
	 * Blocco app con PIN (Fase 26a, issue #67) — la schermata di sblocco
	 * (`AppLockScreen`) e la pagina impostazioni (`/impostazioni/blocco`,
	 * `AppLockSettings`) condividono questo dizionario: sono lo stesso
	 * concetto in due punti dell'interfaccia.
	 */
	appLock: {
		/** Titolo/sottotitolo a RIPOSO — dal design (`PinCard`). */
		unlockTitle: "Bentornato",
		enterPin: "Inserisci il PIN per aprire Seichi.",
		/** Titolo/sottotitolo in ERRORE — il design li scambia, non aggiunge
		 *  un terzo blocco di testo: stessa struttura, contenuto diverso. */
		wrongPinTitle: "PIN non corretto",
		wrongPin: "PIN errato, riprova.",
		/** Sotto «PIN non corretto» nello sblocco (30g): il titolo dice già cosa è successo. */
		tryAgain: "Riprova.",
		forgotPin: "Hai dimenticato il PIN?",
		signOutAndReset: "Esci e accedi di nuovo",
		deleteKey: "Cancella",

		/** Fase 26b — aria-label del tasto biometrico dentro la tastiera PIN
		 *  (redesign: non più un bottone separato, vedi `PinPad`/`AppLockScreen`). */
		unlockWithBiometric: "Sblocca con la biometria",

		/** Onestà dichiarata — vedi issue #67: blocca lo SCHERMO, non i dati.
		 *  ⚠️ Diceva "dopo qualche minuto di inattività" (#125): un tempo
		 *  d'inattività non è mai esistito, si blocca quando la pagina viene
		 *  NASCOSTA — un'altra app, o lo schermo che si spegne. */
		disclaimer:
			"Blocca solo la schermata su questo dispositivo, quando esci dall'app o lo schermo si spegne per più del tempo scelto. Non protegge i dati: la sessione resta quella di sempre, come per ogni app.",
		active: "Attivo",
		/** Il valore della riga in Impostazioni a PIN spento (30f). */
		inactive: "Spento",
		setPin: "Imposta PIN",
		changePin: "Cambia PIN",
		removePin: "Rimuovi PIN",

		/** I quattro passi di `PinSetupCard` — badge, titolo, sottotitolo. */
		createTitle: "Crea il tuo PIN",
		createSubtitle: "Scegli {length} cifre che ricorderai. Servirà a ogni apertura di Seichi.",
		confirmTitle: "Conferma il PIN",
		confirmSubtitle: "Ripeti le stesse {length} cifre per fissarle.",
		mismatchTitle: "I PIN non coincidono",
		mismatchSubtitle: "Le cifre inserite sono diverse dalle prime. Riprova dal primo passo.",
		doneTitle: "PIN impostato",
		doneSubtitle: "Seichi si aprirà con il tuo PIN a {length} cifre.",
		doneContinue: "Torna alle impostazioni",

		/** `savePin()` ha rifiutato la scrittura (localStorage bloccato — capita
		 *  in navigazione privata su alcuni browser). Trovato dal code-review:
		 *  senza questo passo, il PIN sembrava impostato ma non lo era mai
		 *  stato, e l'app si sarebbe bloccata senza che nessun PIN digitato
		 *  potesse mai aprirla. */
		saveErrorTitle: "Impossibile salvare il PIN",
		saveErrorSubtitle:
			"Questo dispositivo non permette di salvare dati locali in questo momento — capita in navigazione privata. Riprova, o disattivala.",

		/** Verifica del PIN attuale (cambio/rimozione) — non è nel design,
		 *  stessa forma badge+titolo+sottotitolo per coerenza visiva. */
		currentTitle: "Inserisci il PIN attuale",
		currentSubtitle: "Conferma il PIN che usi oggi per continuare.",

		/** La riga "blocco con PIN" nella card di riposo — dal design
		 *  ("Seichi Blocco PIN Impostazioni"). */
		offSubtitle: "disattivato",
		onSubtitle: "attivo · {length} cifre",
		/** "richiedi il PIN dopo" — su richiesta esplicita è tornata TOCCABILE,
		 *  come nel design: quattro durate (`APP_LOCK_GRACE_OPTIONS_MS`). */
		graceLabel: "richiedi il PIN dopo",
		graceSeconds: { one: "{n} secondo", other: "{n} secondi" },
		graceMinutes: { one: "{n} minuto", other: "{n} minuti" },

		/** Solo nello stato SPENTO — spiega cosa succede impostando il PIN. */
		howItWorksTitle: "cosa succede dopo",
		howItWorksStep1: "Scegli {length} cifre e le confermi una volta.",
		/** ⚠️ Non promette più l'impronta come passo automatico: dalla Fase 26b
		 *  esiste, ma è un interruttore separato che l'utente accende da sé,
		 *  non una conseguenza dell'impostare il PIN. */
		howItWorksStep2: "Se esci dall'app o lo schermo si spegne per più del tempo scelto, al ritorno serve il PIN.",
		howItWorksStep3: "Se dimentichi il PIN, esci e rientri con la password.",

		/** Solo nello stato ACCESO, sotto i due bottoni. */
		activeDisclaimer:
			"Rimuovendo il PIN l'app si apre subito, senza schermata di blocco. Se lo dimentichi, esci e rientri con la password: i dati restano al loro posto.",

		/* ------------------------------------------------------- biometrico (Fase 26b) --- */

		/** Sotto-riga "Blocco biometrico" nella card di riposo — mostrata solo a PIN acceso. */
		biometricOnSubtitle: "attivo",
		biometricOffSubtitle: "disattivato",
		/** Contesto non sicuro (IP di LAN), o nessun lettore biometrico sul dispositivo. */
		biometricUnavailable: "non disponibile su questo dispositivo",
		/** Il dispositivo non c'entra: manca una connessione sicura (https). */
		biometricInsecureContext: "richiede una connessione sicura (https)",
		biometricEnableFailed: "Non è stato possibile attivare il blocco biometrico. Riprova.",
		/** I due nomi della passkey (#125) — il sistema operativo li mostra nel
		 *  proprio elenco, e quale dei due dipende dalla piattaforma. */
		passkeyUserName: "blocco-seichi",
		passkeyDisplayName: "Blocco Seichi",

		/* ------------------------------------------------------------------ #125 --- */

		/** Il cookie dice che c'è un PIN, ma il PIN non è più sul dispositivo:
		 *  nessuna cifra può coincidere, e "PIN errato" sarebbe falso. */
		pinMissingTitle: "Il PIN non c'è più",
		pinMissing:
			"Questo dispositivo ha perso il PIN salvato. Esci e accedi di nuovo con la password: i dati restano al loro posto.",
		/** Sul computer il PIN non si offre — il perché è su `isComputer()`. */
		computerUnavailable:
			"Sul computer il PIN non c'è. Il blocco coprirebbe lo schermo, ma i numeri resterebbero leggibili dagli strumenti del browser: qui a proteggere Seichi è il blocco schermo del sistema. Il PIN è per telefono e tablet.",
		/** …e chi ne aveva già impostato uno lo tiene finché non lo toglie. */
		computerExisting:
			"Sul computer il PIN non si imposta più: i numeri resterebbero leggibili dagli strumenti del browser, e qui a proteggere Seichi è il blocco schermo del sistema. Quello che hai continua a funzionare finché non lo togli.",
	},

	/** Il cambio di account su questo dispositivo (#292). */
	accountSwitch: {
		sessionExpired: "La sessione di questo account è scaduta: accedi di nuovo.",
		tooMany: "Hai già cinque account su questo dispositivo: togline uno per aggiungerne un altro.",
		alreadyActive: "È già l’account che usi.",
		offline: "Per cambiare account serve la connessione.",

		/** Nella riga di un account, prima del suo nome: la sente solo chi ascolta. */
		switchTo: "Passa a",
		/** Al posto dell'email mentre si passa, e sui bottoni. */
		wait: "Un momento…",
		switching: "Un momento, passo a {name}.",

		add: "Aggiungi un account",
		signInAgain: "Accedi di nuovo",
		expired: "La sessione di {name} è scaduta.",

		/** Al posto dei campi, per un account senza password. */
		providerOnly:
			"Questo account entra con Google o Facebook, e da qui non si può. Per usarlo di nuovo esci da tutti, poi accedi con quel servizio.",

		/** In Impostazioni, sotto «Account». */
		others: "Altri account",
		full: "Cinque account sono il massimo su un dispositivo: per aggiungerne un altro, togline uno.",
		remove: "Togli {name}",
		removeTitle: "Togliere {name} da questo dispositivo?",
		removeBody: "I suoi dati restano. Per rientrare servirà la password.",
		removeBodyProvider: "I suoi dati restano. Per rientrare dovrai accedere con Google o Facebook.",
		removeConfirm: "Togli",
		removed: "{name} non è più su questo dispositivo.",

		/** «Esci» con più account. */
		exit: {
			title: "Da quale account esci?",
			using: "Stai usando {name}.",
			next: "Se esci solo da questo, passi a {name}.",
			onlyThis: "Solo da questo",
			/** Quanti sono in tutto, quello in uso compreso. */
			all: { 2: "Da tutti e due", 3: "Da tutti e tre", 4: "Da tutti e quattro", 5: "Da tutti e cinque" } as Record<number, string>,
		},
	},

	/**
	 * Messaggi restituiti dalle server action.
	 *
	 * Le action girano sul server e possono leggere il cookie, quindi compongono
	 * il messaggio GIÀ TRADOTTO invece di restituire un codice che il client
	 * dovrebbe poi mappare. La seconda via sarebbe più pulita in astratto, ma qui
	 * significherebbe due elenchi da tenere allineati — codici e traduzioni — per
	 * frasi che nessuno mostra due volte in posti diversi.
	 */
	errors: {
		notAuthenticated: "Non autenticato",
		nameRequired: "Il nome è obbligatorio",
		nameTooLong: "Il nome è troppo lungo",
		invalidType: "Tipo non valido",
		/** Un id che la libreria non ha: arriva solo da una POST diretta (#147). */
		invalidIcon: "Icona non valida",
		unsupportedLanguage: "Lingua non supportata",
		unsupportedCurrency: "Valuta non supportata",
		noFileSelected: "Nessun file selezionato",
		unsupportedFormat: "Formato non supportato — usa JPG, PNG o WebP",
		enterPassword: "Inserisci la password",
		amountMustBePositive: "L'importo deve essere maggiore di zero",
		/** Un importo che la colonna non può scrivere: arriva solo da una POST
		 *  diretta, i campi lo fermano prima (issue #119). */
		amountInvalid: "Importo non valido",
		/**
		 * Una descrizione oltre il limite della colonna (#220). I campi si
		 * fermano prima: arriva solo da una POST costruita a mano.
		 */
		notesTooLong: "La descrizione supera i {max} caratteri",
		invalidEmail: "Indirizzo email non valido",
		sameEmail: "È già la tua email attuale",
		samePassword: "La nuova password deve essere diversa da quella attuale",
		wrongCurrentPassword: "La password attuale non è corretta",
		wrongPassword: "Password non corretta",
		emailMismatch: "L'email digitata non corrisponde al tuo account",
		/**
		 * ⚠️ Un guasto di GoTrue (rete, 5xx) NON è una password sbagliata né una
		 * sessione scaduta (#124): "riprova" lo risolve, ridigitare la password no.
		 * Vedi `authErrorMessage()` in `lib/errors.ts`.
		 */
		authUnavailable: "Non riesco a contattare il servizio di autenticazione. Riprova fra qualche istante.",
		tooManyAttempts: "Troppi tentativi. Aspetta qualche minuto e riprova.",
		weakPassword: "Questa password non è abbastanza sicura: scegline un'altra.",
		emailTaken: "Questo indirizzo è già usato da un altro account.",
		avatarRemoveFailed: "Non è stato possibile rimuovere la foto profilo. Riprova.",
		/**
		 * ⚠️ Frase PROPRIA e non `avatarRemoveFailed`: due cause diverse non possono
		 * avere lo stesso messaggio solo perché arrivano dallo stesso punto del
		 * codice. Dire "foto profilo" a chi sta eliminando l'account con delle
		 * ricevute allegate manderebbe a controllare una cosa sana — la stessa
		 * classe già corretta in `contoError()` nella 20b.
		 */
		receiptsRemoveFailed:
			"Non è stato possibile rimuovere le ricevute allegate. L'account non è stato eliminato: riprova.",
		/**
		 * Prima di cancellare un movimento, un obiettivo o un import si leggono i
		 * file delle sue ricevute (#120): dopo la cascata non li ritrova più
		 * nessuno. Se la lettura fallisce ci si ferma, e la frase dice che non è
		 * successo niente — è ciò che rende il "riprova" sicuro.
		 */
		receiptsReadFailed:
			"Non è stato possibile verificare le ricevute allegate, quindi non è stato eliminato niente. Riprova.",
		/**
		 * Cancellazione di una categoria che ha ancora movimenti.
		 *
		 * ⚠️ Era l'ULTIMA frase cablata dell'app, sopravvissuta alla Fase 19 —
		 * un template dentro una server action, quindi invisibile a uno scanner che
		 * guardi solo i `.tsx` o solo i nodi JSX. Un utente in inglese leggeva
		 * italiano proprio mentre l'app gli negava un'operazione.
		 *
		 * Il plurale passa da `plural()`: la versione cablata lo scriveva a mano,
		 * e nel ramo singolare sbagliava anche l'italiano — diceva "Spostali o
		 * eliminali" (pronome plurale) per un solo movimento.
		 */
		categoryHasTransactions: {
			one: "Questa categoria ha {n} movimento collegato. Spostalo o eliminalo prima di rimuoverla.",
			other: "Questa categoria ha {n} movimenti collegati. Spostali o eliminali prima di rimuoverla.",
		},
		/**
		 * ⚠️ La gemella della frase sopra (#117). Una regola sulla categoria non
		 * è un movimento, quindi il controllo sopra non la vedeva: la FK è
		 * `on delete set null`, e la regola restava attiva senza categoria,
		 * scrivendo ogni mese un movimento che non va da nessuna parte.
		 */
		categoryHasRecurring: {
			one: "Questa categoria ha {n} regola ricorrente. Cambiale categoria o eliminala in \"Movimenti ricorrenti\", poi riprova.",
			other: "Questa categoria ha {n} regole ricorrenti. Cambia loro categoria o eliminale in \"Movimenti ricorrenti\", poi riprova.",
		},
		/**
		 * Il TIPO di una categoria usata non si cambia (#122): il tipo di un
		 * movimento è fissato, e cambiando quello della categoria i movimenti
		 * resterebbero con una categoria di un altro tipo.
		 */
		categoryTypeLockedTransactions: {
			one: "Questa categoria ha {n} movimento collegato, quindi il tipo non si può cambiare. Crea una categoria nuova del tipo che ti serve.",
			other: "Questa categoria ha {n} movimenti collegati, quindi il tipo non si può cambiare. Crea una categoria nuova del tipo che ti serve.",
		},
		categoryTypeLockedRecurring: {
			one: "Questa categoria ha {n} regola ricorrente, quindi il tipo non si può cambiare. Crea una categoria nuova del tipo che ti serve.",
			other: "Questa categoria ha {n} regole ricorrenti, quindi il tipo non si può cambiare. Crea una categoria nuova del tipo che ti serve.",
		},
		/**
		 * Limiti di frequenza (#161). `{when}` è `formatRetryIn()`: "tra 12
		 * minuti", "tra 3 ore". Ogni frase dice la FINESTRA vera — scorre, quindi
		 * «nelle ultime 24 ore» e non «oggi», che sarebbe falso alle 00:05 — e
		 * non il tetto: il numero vive nel database, e qui diventerebbe falso al
		 * primo ritocco.
		 */
		rateLimit: {
			receipt: "Hai caricato molte ricevute nell'ultima ora. Potrai caricarne altre {when}.",
			import: "Hai importato molti file nelle ultime 24 ore. Potrai importare di nuovo {when}.",
			export: "Hai scaricato molti file CSV nell'ultima ora. Potrai scaricarne un altro {when}.",
			avatar: "Hai cambiato la foto profilo molte volte nell'ultima ora. Potrai cambiarla di nuovo {when}.",
			archive: "Hai scaricato molti archivi nelle ultime 24 ore. Potrai scaricarne un altro {when}.",
			push: "Hai mandato molte prove nell'ultima ora. Potrai mandarne un'altra {when}.",
		},
	},

	/**
	 * Autenticazione — l'unica parte dell'app PRE-LOGIN.
	 *
	 * Qui non esiste né utente né `profiles.language`: la lingua la decide
	 * `Accept-Language`, ed è l'unico posto dove quella negoziazione è davvero
	 * la fonte invece che un ripiego.
	 */
	auth: {
		welcome: {
			lead: "Prepara il terreno prima di costruire.",
			createAccount: "Crea il tuo account",
			haveAccount: "Hai già un account?",
			signIn: "Accedi",
		},

		signIn: {
			heading: "Accedi",
			email: "Email",
			password: "Password",
			forgotPassword: "Password dimenticata?",
			submit: "Accedi",
			/** Mentre l'invio è in corso: il bottone dice cosa sta facendo. */
			submitting: "Accesso…",
			noAccount: "Non hai un account?",
			signUp: "Registrati",
			or: "oppure",
			withGoogle: "Continua con Google",
			withFacebook: "Continua con Facebook",
			/** Conferma mostrata dopo un recupero password andato a buon fine. */
			passwordReset: "Password aggiornata. Accedi con quella nuova.",
		},

		signUp: {
			heading: "Crea il tuo account",
			firstName: "Nome",
			lastName: "Cognome",
			confirmPassword: "Conferma password",
			submit: "Crea account",
			submitting: "Creazione…",
			/** La frase del consenso è spezzata: due parti sono link. */
			consentBefore: "Accetto i ",
			consentTerms: "Termini di servizio",
			consentMiddle: " e l'",
			consentPrivacy: "informativa sulla privacy",
			consentAfter: " di Seichi.",
			/** Il nome dell'elenco dei requisiti, per chi usa uno screen reader. */
			requirementsLabel: "Requisiti della password",
			/**
			 * ⚠️ `{n}` viene da PASSWORD_MIN_LENGTH, non scritto a mano.
			 */
			requirements: {
				length: "Minimo {n} caratteri",
				number: "Minimo un numero",
				lowercase: "Minimo una lettera minuscola",
				uppercase: "Minimo una lettera maiuscola",
				special: "Minimo un carattere speciale",
			},
			sentTitle: "Controlla la tua email",
			sentBefore: "Abbiamo inviato un link di verifica a ",
			sentAfter: ". Aprilo per attivare l'account.",
			/** «Controlla la tua email»: cosa fare se il link non arriva (30g). */
			notArrived: "Non è arrivata?",
			resend: "Invia di nuovo il link",
			resending: "Invio…",
			resent: "Link inviato di nuovo",
			/** Il tempo che manca al prossimo invio possibile. */
			resendWait: "tra {s} s",
			otherAddress: "Usa un altro indirizzo",
			spamHint: "A volte il primo messaggio finisce nella posta indesiderata.",
			resentHint: "Ne puoi chiedere un altro fra un minuto. Guarda anche nella posta indesiderata.",
			alreadyConfirmed: "L'hai già confermato?",
		},

		recovery: {
			linkExpired: "Il link è scaduto o non è valido. Chiedine un altro.",
			requestAnother: "Chiedi un altro link",
			title: "Recupera la password",
			intro: "Inserisci la tua email: ti mandiamo un link per sceglierne una nuova.",
			sentTitle: "Controlla la tua email",
			/** Sempre la stessa risposta, anche per indirizzi inesistenti: vedi actions.ts. */
			sentDescription: "Se l'indirizzo è registrato, ti abbiamo mandato il link.",
			backToLogin: "Torna all'accesso",
			submit: "Invia il link",
			sending: "Invio…",
			newPassword: "Nuova password",
			confirmPassword: "Conferma password",
			reset: "Salva la password",
			resetting: "Salvataggio…",
			resetTitle: "Reimposta la password",
		},

		emailConfirmed: {
			title: "Email confermata",
			description:
				"Se ti è arrivata una conferma anche sul vecchio indirizzo, il cambio vale solo dopo aver aperto entrambi i link.",
			backToSettings: "Torna alle impostazioni",
			failedTitle: "Conferma non riuscita",
			failedDescription:
				"Il link non è valido o è scaduto. Riprova a cambiare email dalle impostazioni.",
			goToSettings: "Vai alle impostazioni",
		},

		codeError: {
			title: "Accesso non riuscito",
			description: "Il link di autenticazione non è valido o è scaduto. Riprova ad accedere.",
			backToLogin: "Torna all'accesso",
		},

		/** Titoli delle schede del browser: "<pagina> — Seichi". */
		meta: {
			recover: "Recupera la password — Seichi",
			reset: "Reimposta password — Seichi",
			emailConfirmed: "Email confermata — Seichi",
		},

		errors: {
			wrongCredentials: "Email o password non corrette.",
			/**
			 * Il caso normale il giorno in cui si riattiva *Confirm email* (#40):
			 * prima finiva in "credenziali errate", e mandava a ridigitare una
			 * password giusta (#124).
			 */
			emailNotConfirmed: "Devi prima confermare l'indirizzo email: controlla la posta.",
			alreadyRegistered: "Esiste già un account con questa email. Prova ad accedere.",
			signupDisabled: "Le registrazioni non sono aperte al momento.",
			acceptTerms: "Devi accettare i termini di servizio",
			passwordTooShort: "La password deve essere di almeno {n} caratteri",
			passwordMismatch: "Le password non corrispondono",
		},
	},

	onboarding: {
		/**
		 * Il nome del primo conto, creato insieme alle categorie.
		 *
		 * ⚠️ Sta nel dizionario ma viene scritto nel DATABASE al momento
		 * dell'insert, non letto a ogni render: da lì in poi è un dato
		 * dell'utente, rinominabile. Stessa regola dei nomi delle categorie
		 * preimpostate (Fase 19). L'inizio dell'onboarding lo dice (30g) con
		 * lo stesso valore, mai scritto a mano.
		 */
		firstAccountName: "Conto principale",
		/** «1 di 3»: la didascalia accanto ai tre segmenti. */
		progress: "{step} di 3",
		progressLabel: "Avanzamento",
		start: {
			heading: "Iniziamo",
			description: "Due scelte brevi, poi Seichi è pronto. Puoi cambiare tutto più tardi.",
			prepareTitle: "Cosa prepariamo",
			languageTitle: "Lingua e valuta",
			languageNote: "Il simbolo e i decimali di ogni importo",
			categoriesTitle: "Categorie",
			categoriesNote: "Quelle che userai, fra {n} proposte",
			accountTitle: "Un primo conto",
			accountNote: "«{name}», da rinominare in Conti",
			cta: "Inizia",
		},
		preference: {
			heading: "Lingua e valuta",
			languageTitle: "Lingua",
			currencyTitle: "Valuta",
			currencyNote: "Decide il simbolo e i decimali di tutti gli importi.",
		},
		category: {
			heading: "Scegli le categorie",
			description: "Quelle che userai. Puoi aggiungerne e toglierne quando vuoi.",
			/** «Entra in Seichi · 9 categorie»: il bottone fisso in fondo. */
			cta: "Entra in Seichi",
			count: { one: "{n} categoria", other: "{n} categorie" },
			/** A zero scelte il bottone è spento e lo dice; il server rifiuta con la stessa frase. */
			ctaNone: "Scegli almeno una categoria",
			needOne: "Scegli almeno una categoria.",
			/**
			 * L'invito a chi si è fermato prima delle categorie (#294). Lo stesso
			 * testo nella card dei primi passi e nel form del movimento: due
			 * versioni della stessa cosa sembrerebbero due cose.
			 */
			resumeTitle: "Completa la configurazione",
			resumeText: "Mancano le categorie: dicono in cosa spendi e da dove arrivano le entrate.",
			resumeAction: "Scegli le categorie",
			/**
			 * ⚠️ "Spese" e non `t.types.spesa` ("Uscite"): sono due parole diverse,
			 * e riusare il token avrebbe cambiato il testo italiano dell'onboarding
			 * mentre lo traducevo. Tradurre non è riscrivere.
			 */
			groups: {
				entrata: "Entrate",
				spesa: "Spese",
				risparmio: "Risparmi",
				investimento: "Investimenti",
				abbonamento: "Abbonamenti",
			},
		},
	},

	/**
	 * Le categorie proposte dall'onboarding.
	 *
	 * ⚠️ Serve a DUE cose, e la seconda non è interfaccia: `title` è anche il nome
	 * che `saveCategories()` SCRIVE in `categories.name`. Da quel momento è un dato
	 * dell'utente — rinominabile, e già copiato nel payload delle notifiche
	 * (`'category', c.name` nella migration della 17b). Per questo si traduce alla
	 * SCRITTURA e non alla lettura: un nome tradotto al render disaccorderebbe la
	 * lista dalle notifiche già emesse, mostrando due nomi per la stessa categoria
	 * nella stessa schermata.
	 *
	 * Le CHIAVI (`stipendio`, `alimentari`) restano italiane: sono identificatori,
	 * come i valori di `categories.type`.
	 */
	presetCategories: {
		// Entrate
		stipendio: { title: "Stipendio", subtitle: "Reddito mensile" },
		freelance: { title: "Freelance", subtitle: "Lavoro autonomo" },
		bonus: { title: "Bonus", subtitle: "Premi e incentivi" },
		regalo: { title: "Regalo", subtitle: "Entrate inaspettate" },
		rimborso: { title: "Rimborso", subtitle: "Spese rimborsate" },
		// Spese
		alimentari: { title: "Alimentari", subtitle: "Spesa e supermercato" },
		ristoranti: { title: "Ristoranti", subtitle: "Bar e locali" },
		trasporti: { title: "Trasporti", subtitle: "Auto, treni, bus" },
		salute: { title: "Salute", subtitle: "Visite e farmaci" },
		abbigliamento: { title: "Abbigliamento", subtitle: "Vestiti e accessori" },
		svago: { title: "Svago", subtitle: "Tempo libero" },
		casa_spesa: { title: "Casa", subtitle: "Arredi e manutenzione" },
		// Risparmi
		fondo_emergenza: { title: "Fondo emergenza", subtitle: "Cuscinetto di sicurezza" },
		vacanze: { title: "Vacanze", subtitle: "Viaggi e soggiorni" },
		obiettivo_casa: { title: "Obiettivo casa", subtitle: "Acquisto o affitto" },
		elettronica: { title: "Elettronica", subtitle: "Gadget e dispositivi" },
		// Investimenti
		etf: { title: "ETF", subtitle: "Fondi indicizzati" },
		azioni: { title: "Azioni", subtitle: "Mercati azionari" },
		crypto: { title: "Crypto", subtitle: "Asset digitali" },
		fondi: { title: "Fondi", subtitle: "Gestione attiva" },
		// Abbonamenti
		streaming: { title: "Streaming", subtitle: "Video on demand" },
		musica: { title: "Musica", subtitle: "Piattaforme audio" },
		palestra: { title: "Palestra", subtitle: "Fitness e sport" },
		utenze: { title: "Utenze", subtitle: "Luce, gas, internet" },
		affitto: { title: "Affitto", subtitle: "Casa e spazi" },
	},

	/**
	 * I sette tipi di movimento: il primo passo del pannello, la colonna «Tipo»
	 * dell'export, le destinazioni dell'import.
	 *
	 * Non è `typesSingular`, che ha solo i cinque tipi di categoria; dalla 30d
	 * i nomi coincidono dove si sovrappongono.
	 */
	transactionTypes: {
		/**
		 * «Spesa» e «Abbonamento», non «Uscita» e «Ricorrente» (30d, scheda del
		 * pannello §3): «uscite» nel glossario sono spese e abbonamenti insieme, e
		 * la ricorrenza è l'interruttore «Ripeti», che vale per ogni tipo.
		 */
		spesa: { label: "Spesa", description: "Acquisti di ogni giorno" },
		entrata: { label: "Entrata", description: "Stipendio, rimborsi, regali" },
		risparmio: { label: "Risparmio", description: "Verso un obiettivo" },
		investimento: { label: "Investimento", description: "Mercati, fondi, portafoglio" },
		abbonamento: { label: "Abbonamento", description: "Pagamenti che si ripetono" },
		/**
		 * ⚠️ "torna sul conto" fa il lavoro che nella riga sopra fa "fra i tuoi
		 * conti": dice ciò che il tipo NON è. Vendere non è guadagnare — è
		 * capitale tuo che rientra — e senza quelle parole il tipo si legge come
		 * un'entrata, che è proprio la scorciatoia scartata dalla #52 perché
		 * falsifica il Flusso.
		 */
		disinvestimento: {
			label: "Disinvestimento",
			description: "Vendi: il capitale torna sul conto",
		},
		/**
		 * ⚠️ I due estremi, non "sposta denaro": la descrizione deve dire anche
		 * ciò che il tipo NON fa. Un trasferimento non è una spesa, e l'unico modo
		 * di comunicarlo in una riga è nominare da dove e verso dove.
		 */
		trasferimento: { label: "Trasferimento", description: "Da un tuo conto a un altro" },
	},

	home: {
		/**
		 * Il saluto per ora del giorno (#172, Fase 30b): neutro, mentre
		 * «Bentornato» aveva un genere. L'ora è quella del browser, non del
		 * server, che è in UTC: lo sceglie `HomeGreeting`.
		 */
		greeting: {
			morning: "Buongiorno",
			afternoon: "Buon pomeriggio",
			evening: "Buonasera",
		},
		/** La card di vetro: il nome della regione per lo screen reader. */
		heroLabel: "Saldo e flusso",
		/**
		 * La spiegazione dietro un tocco sull'etichetta «Saldo» (D5): una frase
		 * sola, senza la precisazione dopo un trattino lungo di prima.
		 */
		balanceNoteAll: "Somma dei saldi dei conti attivi. Quelli archiviati restano fuori.",
		/** Dopo `balanceNoteAll`, solo con un viaggio aperto (#305). */
		balanceNoteTrips: "Comprende ciò che devi o ti devono nei viaggi aperti.",
		balanceNoteOne: "Il saldo di questo conto, oggi.",
		/** `flowTitle` si compone col mese: «Flusso · novembre». */
		flowTitle: "Flusso",
		/**
		 * Le parti del flusso, sotto il totale (D14). «Spese» e non «Uscite»:
		 * le uscite sono spese più abbonamenti (glossario), e qui stanno separate.
		 */
		parts: {
			income: "Entrate",
			expenses: "Spese",
			subscriptions: "Abbonamenti",
		},
		savedTitle: "Messi da parte",
		savings: "Risparmi",
		investments: "Investimenti",
		analyticsTitle: "Analisi",
		/** Il simbolo fra parentesi: le cifre sopra le barre non lo ripetono. */
		trendSubtitle: "Flusso degli ultimi sei mesi ({symbol})",
		/** Il grafico per lo screen reader: «giugno 1.120, luglio 980…». */
		trendAria: "Flusso degli ultimi sei mesi: {values}",
		trendAriaHidden: "Flusso degli ultimi sei mesi, importi nascosti",
		recentTitle: "Movimenti recenti",
		seeAll: "Vedi tutti →",
		emptyTitle: "Ancora nessun movimento",
		emptyDescription: "Qui compariranno gli ultimi cinque.",
		/** Il nome della graffetta di una riga con ricevuta. */
		withReceipt: "Con ricevuta",
	},

	/**
	 * La card «Primi passi» in home (#163, design B «pietre di passaggio»).
	 *
	 * «movimento», come la home dalla 30b: accanto al + («Nuovo movimento») e
	 * a «Movimenti recenti». Il pulsante della voce è la STESSA etichetta del
	 * +, perché fa la stessa cosa.
	 *
	 * ⚠️ `progress` è «2 su 4», non «2 di 4 fatti»: «1 di 4 fatti» non concorda.
	 */
	firstSteps: {
		title: "Primi passi",
		/** «2 su 4». */
		progress: "{done} su {total}",
		dismiss: "Ho capito",
		/** Il nome della lista delle pietre, per lo screen reader. */
		stepsLabel: "I quattro passi",
		/** Il nome di una pietra: sul telefono la pietra non ha testo visibile. */
		stepAria: "Passo {n}: {label}",
		stepAriaDone: "Passo {n}: {label}, fatto",
		stepAriaNext: "Passo {n}: {label}, il prossimo",
		/** L'etichetta sopra il titolo quando si guarda una voce già fatta. */
		done: "Fatto",
		steps: {
			balance: {
				label: "Imposta il saldo iniziale del conto",
				why: "I saldi della pagina Conti partono da questo numero.",
				action: "Imposta il saldo",
			},
			transaction: {
				label: "Registra il primo movimento",
				why: "Anche una sola spesa di oggi: il flusso del mese comincia da lì.",
				action: "Nuovo movimento",
			},
			budget: {
				label: "Imposta un budget",
				why: "Anche uno solo, sulle spese del mese.",
				action: "Imposta un budget",
			},
			goal: {
				label: "Dai un traguardo a un obiettivo",
				why: "Scegli quanto vuoi mettere da parte, e per quando.",
				action: "Scegli un traguardo",
			},
		},
		/** Solo sulla voce della transazione, e solo finché non c'è un import. */
		importLink: "Importa un estratto conto",
		finishedTitle: "Primi passi completati",
		finishedText: "Saldo, movimenti, budget e traguardo sono impostati.",
		close: "Chiudi",
	},

	/** Il piano di un mese (#146). Le parole sono in `docs/design/schede/pianifica.md`, § 6. */
	plan: {
		title: "Pianifica",
		homeSubtitle: "Dividi le entrate del mese",
		rehearsal: "È una prova: non cambia i movimenti né i budget.",
		previousMonth: "Mese precedente",
		nextMonth: "Mese successivo",
		left: "Ti resterebbero",
		ofIncome: "{pct} delle entrate",
		over: "Superi le entrate di",
		overNote: "Qui sotto, le parti sono sul totale delle voci, non sulle entrate.",
		noIncome: "Aggiungi un'entrata per vedere come dividerla.",
		incomes: "Entrate",
		items: "Come le dividi",
		total: "In tutto",
		addIncome: "Aggiungi un'entrata",
		addItem: "Aggiungi una voce",
		typeName: "Scrivi un nome",
		amount: "Importo previsto",
		name: "Nome",
		type: "Tipo",
		save: "Salva nel piano",
		add: "Aggiungi al piano",
		liveLeft: "Ti resterebbero {amount}.",
		liveOver: "Superi le entrate di {amount}.",
		remove: "Togli dal piano",
		removeNamed: "Togli {name} dal piano",
		emptyTitle: "{month} non ha ancora un piano",
		emptyText: "Scrivi le entrate che aspetti e come vuoi dividerle, oppure parti da ciò che Seichi sa già.",
		startEmpty: "Inizia da zero",
		copy: "Copia il piano di {month}",
		copySubtitle: "{incomes} e {items}, con gli importi di {month}",
		incomeCount: { one: "{n} entrata", other: "{n} entrate" },
		itemCount: { one: "{n} voce", other: "{n} voci" },
		loadError: "Non è stato possibile caricare il piano.",
		duplicate: "Questa categoria è già nel piano.",
		savedAnnounce: "Piano salvato.",
		removedAnnounce: "Tolto dal piano.",
		copiedAnnounce: "Piano copiato.",
		/** «Svuota il piano»: la domanda, e sotto ciò che resta. */
		clear: "Svuota il piano",
		clearQuestion: "Togliere tutte le righe di {month}?",
		clearNote: "I tuoi budget e i movimenti non cambiano.",
		clearedAnnounce: "Piano svuotato.",
		clearFailed: "Non svuotato: il piano è tornato com'era. Riprova.",
		/** Le intestazioni della tabella. */
		colIncome: "Entrata",
		colItem: "Voce",
		colPlanned: "Previsto",
		/** Ciò che è entrato o uscito davvero: a mese in corso, «finora». */
		colActual: "Effettivo",
		colActualNow: "Effettivo finora",
		colRemove: "Togli",
		/** I nomi dei campi nella riga, per lo screen reader. */
		amountOf: "{name}, importo previsto",
		incomeName: "Nome dell'entrata",
		itemName: "Nome della voce",
		notSaved: "Non salvato: è tornato l'importo di prima. Riprova.",
		notSavedRow: "Non salvato: la riga è tornata com'era. Riprova.",
		/** «Compila da ricorrenti e budget». */
		fill: "Compila da ricorrenti e budget",
		fillSubtitle: "Le ricorrenti di {month} e i budget mensili",
		fillNote: "Aggiunge ciò che manca, non toglie niente",
		filledCount: { one: "Aggiunta {n} riga al piano.", other: "Aggiunte {n} righe al piano." },
		nothingMissing: "Non manca niente: le ricorrenti e i budget di {month} ci sono già.",
		nothingToFill: "Non c'è niente da cui compilare: nessuna ricorrente a {month}, nessun budget mensile.",
		skipped: "Da scrivere a mano, perché il budget non è mensile: {names}.",
		/** L'effettivo accanto al previsto: finisce la frase sotto il titolo. */
		scopeNow: "Con il previsto vedi ciò che hai registrato finora, su tutti i conti.",
		scopePast: "Con il previsto vedi ciò che hai registrato, su tutti i conti.",
		/** La distanza dal previsto: `left` si può ancora spendere, `missing` deve ancora arrivare. */
		gaps: { more: "{amount} in più", less: "{amount} in meno", left: "restano {amount}", missing: "mancano {amount}" },
		ofWhichTrip: "di cui viaggio {amount}",
		noCategory: "senza categoria",
		outside: "Fuori dal piano",
		plannedAmount: "Previsto {amount}",
		actualAmount: "Effettivo {amount}",
		actualAmountNow: "Effettivo finora {amount}",
		kept: "Ti sono rimasti {amount}.",
		exceeded: "Hai superato le entrate di {amount}.",
		actualsError: "Non è stato possibile leggere i movimenti: per ora vedi solo il previsto.",
		/** Il limite in vigore, quando differisce dal piano. */
		limitMonthly: "Limite attuale {amount}",
		limitWeekly: "Limite attuale {amount} a settimana",
		limitYearly: "Limite attuale {amount} all'anno",
		/** «Usa come budget». */
		useAsBudget: "Usa come budget",
		budgetTitle: "Usa il piano di {month} come budget",
		budgetNow: "Vale da subito.",
		budgetFrom: "Vale dal 1° {month}: fino ad allora non cambia niente.",
		budgetNew: "Nuovo: {amount}",
		budgetSame: "Invariato: {amount}",
		wasWeekly: "Era {amount} a settimana: diventa mensile.",
		wasYearly: "Era {amount} all'anno: diventa mensile.",
		notBudgets: "Non diventano budget: {names}.",
		notBudgetKinds: { abbonamento: "abbonamento", risparmio: "risparmio", investimento: "investimento", free: "riga libera" },
		noBudgetChanges: "I budget sono già come nel piano.",
		budgetsSaved: "Budget aggiornati.",
		budgetsPartial: "Non tutti i budget sono cambiati. Riprova: quelli già fatti restano.",
		/** Le parti, nella card. */
		groups: { spesa: "Spese", abbonamento: "Abbonamenti", risparmio: "Risparmi", investimento: "Investimenti" },
		/** Il tipo di una voce. */
		kinds: { entrata: "Entrata", spesa: "Spesa", abbonamento: "Abbonamento", risparmio: "Risparmio", investimento: "Investimento" },
	},

	/** Conti multipli — Fase 20a. */
	/** I viaggi di gruppo (#305). Le parole sono nella scheda `docs/design/schede/viaggi.md`, § 6. */
	/** I viaggi di gruppo (#305). Le parole sono fissate in `docs/design/schede/viaggi.md`, § 6. */
	trips: {
		title: "Viaggi",
		newTitle: "Nuovo viaggio",
		editTitle: "Modifica viaggio",
		open: "In corso",
		closedTitle: "Chiusi",
		emptyTitle: "Ancora nessun viaggio",
		emptyDescription: "Quanto puoi ancora spendere, cosa ricordare prima di partire e, in compagnia, chi deve quanto a chi.",
		loadError: "Non è stato possibile caricare i viaggi.",
		tripLoadError: "Non è stato possibile caricare il viaggio.",
		notFound: "Questo viaggio non c'è più.",
		/** Le date, quando il ritorno non si sa ancora. */
		since: "Dal {date}",
		/** Dal conto collegato, in Conti e in home. */
		seeAll: "Vedi tutti",
		/** In Conti, quando non ce n'è uno aperto: la riga porta all'elenco. */
		none: "Nessun viaggio in corso",
		/**
		 * La direzione la dicono le parole, mai il segno né il colore. Tre forme: sopra la
		 * cifra, sotto la cifra in un elenco, e in una frase con la cifra dentro.
		 */
		owe: "Devi al gruppo",
		owed: "Ti devono",
		even: "Siete pari",
		/** La mia posizione a zero: gli altri possono avere ancora dei conti fra loro. */
		meEven: "Sei in pari",
		oweShort: "devi al gruppo",
		owedShort: "ti devono",
		oweAmount: "Devi {amount}",
		owedAmount: "Ti devono {amount}",
		/** La riga dell'utente fra i partecipanti, e in «Tu → Anna». */
		me: "Tu",
		myShare: "La tua parte",
		addExpense: "Aggiungi spesa",
		settleTitle: "Per pareggiare",
		settleHint: "Tocca una riga quando i soldi sono passati di mano.",
		noExpenses: "Ancora nessuna spesa",
		/** L'elenco delle voci: a destra la mia parte, sotto l'importo intero. */
		entriesTitle: "Ultime spese",
		allTitle: "Tutte le spese",
		showAll: "Vedi tutte e {n}",
		/** Sotto la mia parte, l'importo di cui è una parte. */
		partOf: "di {amount}",
		/** Nel riquadro sotto il vetro. */
		cashTitle: "Contanti",
		cashCost: "Ti sono costati {amount}",
		cashNone: "Segna un cambio o un prelievo",
		group: "Con il gruppo",
		groupHint: "Tocca per pareggiare",
		groupEvenHint: "Quanto avete speso insieme",
		/** Nel pannello: dalle spese alla posizione. */
		groupTotal: "Speso in tutto",
		groupPaid: "Hai pagato tu",
		groupGaveBack: "Hai già reso",
		groupGotBack: "Ti hanno già reso",
		/** Prima di partire, al posto delle date. */
		daysLeft: { one: "Manca {n} giorno", other: "Mancano {n} giorni" },
		groupOwe: "devi",
		groupOwed: "ti devono",
		paidByMe: "Pagato da te",
		paidBy: "Pagato da {name}",
		sharedBy: { one: "per uno", other: "in {n}" },
		onlyMe: "solo per te",
		onlyFor: "solo per {name}",
		refund: "Rimborso",
		moreTitle: "Altro",
		close: "Chiudi il viaggio",
		closeReady: "Siete pari: si può chiudere",
		closeAlone: "Resta qui, da rileggere",
		closeMissing: "Restano {amount} da pareggiare",
		closedNote: "Viaggio chiuso: si legge, non si cambia.",
		reopen: "Riapri il viaggio",
		reopenHint: "Per aggiungere o correggere una spesa",

		form: {
			name: "Dove vai",
			nameHint: "Per esempio Giappone",
			from: "Dal",
			to: "Al",
			noEnd: "Non lo so ancora",
			clearEnd: "Togli la data di ritorno",
			currency: "Valuta del posto",
			budget: "Quanto vuoi spendere",
			budgetHint: "Facoltativo. Conta la tua parte di tutto, anche ciò che paghi prima di partire.",
			budgetPerDay: { one: "Solo per te. Sono {amount}, per {n} giorno.", other: "Solo per te. Sono {amount} al giorno per {n} giorni." },
			subtitle: "Si cambia tutto anche dopo",
			aloneHint: "Per un viaggio in solitaria lascia solo «Tu».",
			people: "Chi viene",
			addPerson: "Aggiungi",
			personName: "Nome di chi parte con te",
			removePerson: "Togli {name}",
			create: "Crea viaggio",
			save: "Salva modifiche",
			delete: "Elimina viaggio",
			deleteHint: "Con tutte le sue spese",
			deleteQuestion: "Eliminare {name}?",
			deleteImpact: {
				one: "Va via {n} voce del viaggio, con i movimenti che ha scritto nei tuoi conti.",
				other: "Vanno via {n} voci del viaggio, con i movimenti che hanno scritto nei tuoi conti.",
			},
			deleteEmpty: "Non ha ancora nessuna spesa.",
		},

		expense: {
			newTitle: "Nuova spesa",
			editTitle: "Modifica spesa",
			changeAmount: "Cambia importo",
			/** Sotto la cifra, prima del trattino: da dove vengono gli importi proposti. */
			likeLast: "come l'ultima spesa",
			likeThis: "al cambio di questa spesa",
			likeCash: "dai tuoi contanti",
			likeExchange: "come l'ultimo cambio",
			likeToday: "cambio di oggi",
			cashShort: "più dei contanti segnati",
			cashLeft: "Restano {amount}.",
			cashAfter: "Dopo ti restano {amount}.",
			cashShortHint: "Restano {amount}: forse manca un cambio da segnare.",
			noRate: "Quanto ti è costata lo scrivi dopo",
			writeIn: "Scrivi in {currency}",
			/** Apre l'elenco di tutte, per la prima spesa in una valuta mai usata nel viaggio. */
			otherCurrency: "Altra valuta",
			whoPaid: "Chi ha pagato",
			forWhom: "Per chi",
			each: "{amount} a testa",
			nobody: "Scegli almeno una persona.",
			equal: "Parti uguali",
			different: "Importi diversi",
			partOf: "La parte di {name}",
			partEmpty: "Scrivi la parte di {name}, o togli la spunta.",
			myPartEmpty: "Scrivi la tua parte, o togli la spunta.",
			allAssigned: "Assegnati tutti i {amount}.",
			missing: "Mancano {amount} da assegnare.",
			exceeding: "Hai assegnato {amount} di troppo.",
			category: "Categoria",
			note: "Nota",
			notePlaceholder: "Per esempio cena",
			date: "Data",
			homeAmount: "Importo in {currency}",
			homeHintLast: "Dal cambio dell'ultima spesa. Se è diverso, correggilo.",
			homeHintExchange: "Dall'ultimo cambio di contanti. Se è diverso, correggilo.",
			homeHintCash: "Dai contanti rimasti. Se è diverso, correggilo.",
			homeHintThis: "Dal cambio di questa spesa. Se è diverso, correggilo.",
			/** Il secondo solo se ho pagato io con la carta: è lei che può applicarne un altro (#308). */
			homeHintToday: "Dal cambio di riferimento di oggi. Se è diverso, correggilo.",
			homeHintTodayCard: "Dal cambio di riferimento di oggi. La tua carta può usarne uno un po' diverso: correggilo con l'addebito.",
			/** Ho pagato io; ha pagato un altro. `homeNext` segue l'una o l'altra. */
			homeCharged: "Quanto ti è stato addebitato.",
			homeWorth: "A quanto corrisponde.",
			homeNext: "La prossima volta lo propongo io.",
			save: "Salva spesa",
			saveChanges: "Salva modifiche",
			delete: "Elimina spesa",
		},

		/** Le spese annotate senza rete (#309). «Annotata» non è «salvata»: resta sul telefono finché non la si conferma. */
		offline: {
			title: "Annota una spesa",
			subtitle: "Resta solo su questo telefono",
			/** Con un viaggio aperto: dove finirà la spesa. Le stesse parole dividono l'elenco (#351). */
			where: "Dove va la spesa",
			inTrip: "Nel viaggio",
			outsideTrip: "Fuori dal viaggio",
			/** Su uno schermo basso, dove l'etichetta «Nota» non si vede. */
			notePlaceholder: "Nota, per esempio cena",
			save: "Annota",
			announce: "Spesa annotata su questo telefono.",
			refused: "Non è annotata: il telefono non l'ha salvata, forse non ha più spazio. Scrivila altrove.",
			/** Nella pagina senza rete, che si apre senza PIN: quante, e nient'altro. */
			noted: { one: "{n} spesa annotata", other: "{n} spese annotate" },
			notedHint: "Da confermare quando torni in rete",
			/** In cima al viaggio e alla home, tornata la rete. */
			toConfirm: { one: "{n} spesa da confermare", other: "{n} spese da confermare" },
			toConfirmHint: { one: "Annotata senza rete su questo telefono", other: "Annotate senza rete su questo telefono" },
			/** L'elenco, quando sono più di una. */
			listTitle: "Da confermare",
			listSubtitle: { one: "Annotata senza rete", other: "Annotate senza rete" },
			listHint: "Tocca una spesa per controllarla e salvarla.",
			listFoot: { one: "Finché non la salvi resta solo su questo telefono.", other: "Finché non le salvi restano solo su questo telefono." },
			noNote: "Senza nota",
			/** Sotto «Nuova spesa». `{day}` è «oggi», «ieri» o «sabato 12 novembre». */
			notedAt: "{trip} · annotata {day} alle {time}",
			/** Sotto «Nuovo movimento». */
			movementNotedAt: "Annotato {day} alle {time}",
			/** Un'annotazione in un'altra valuta che diventa un movimento: Seichi non converte. */
			foreign: "Annotata in {amount}",
			foreignHint: "Annotata in {amount}. Tocca l'importo e scrivi quanto ti è costata in {currency}.",
			delete: "Elimina annotazione",
			deleted: "Annotazione eliminata.",
		},

		refundForm: {
			newTitle: "Rimborso",
			editTitle: "Modifica rimborso",
			amount: "Importo",
			notePlaceholder: "Per esempio bonifico",
			hint: "Un rimborso non è una spesa: la tua parte è già nelle Spese.",
			save: "Salva rimborso",
			delete: "Elimina rimborso",
		},

		/**
		 * Il riepilogo da mandare al gruppo (#308). Da `since` in giù sono le parole del
		 * messaggio: le legge in chat chi non usa Seichi, e un «tu» lì sarebbe chi legge.
		 */
		summary: {
			send: "Manda il riepilogo",
			/** Dove il browser non sa condividere: il bottone copia, e l'etichetta lo dice. */
			copy: "Copia il riepilogo",
			hint: "Un messaggio di testo, per chi non usa Seichi.",
			copied: "Riepilogo copiato: incollalo nella chat del gruppo.",
			/** Da qui in poi il bottone copia. */
			notSent: "La condivisione non è riuscita: puoi copiare il riepilogo.",
			failed: "Non è stato possibile copiare il riepilogo: il browser non lo permette.",
			/** Dopo il nome del viaggio e una virgola, quando il ritorno non si sa. */
			since: "dal {date}",
			shares: "La parte di ognuno",
			person: "{name} {share}, ha pagato {paid}",
			/** Chi scrive, se nel profilo non ha un nome: qui, e in «Io → Anna» o «Anna → me». */
			me: "Io {share}, ho pagato {paid}",
			meFrom: "Io",
			meTo: "me",
			refunds: "Rimborsi già fatti",
			even: "Siamo pari.",
		},

		/** I contanti cambiati (#306): il cambio non si chiede, risulta dai due importi. */
		cash: {
			command: "Ho cambiato dei soldi",
			commandHint: "In agenzia o a uno sportello",
			newTitle: "Ho cambiato dei soldi",
			editTitle: "Modifica cambio",
			subtitle: "Scrivi i due importi della ricevuta.",
			given: "Quanto hai dato",
			givenHint: "Commissioni comprese.",
			received: "Quanto hai ricevuto",
			currency: "Valuta ricevuta",
			rate: "Il cambio vero",
			rateHint: "Le spese pagate con questi contanti lo useranno.",
			save: "Salva cambio",
			delete: "Elimina cambio",
			/** Al posto del cambio, quando si è speso più di quanto si è segnato. */
			overspent: "Forse manca un cambio da segnare",
			/** Resta valuta, ma le spese scritte ne hanno già preso tutto il costo. */
			costSpent: "Il loro costo è già tutto nelle spese",
			/** Una riga fra le voci del viaggio. */
			entry: "Soldi cambiati",
		},

		/** «Scegli la valuta» (#344). «Cerca» e «Svuota la ricerca» sono quelli di `icons`. */
		currencies: {
			title: "Scegli la valuta",
			searchPlaceholder: "Paese o valuta",
			inTrip: "In questo viaggio",
			all: "Tutte",
			results: { one: "{n} valuta trovata", other: "{n} valute trovate" },
			noResults: "Nessuna valuta per «{query}»",
			noResultsHint: "Prova col nome del paese.",
			/** Una valuta con tre decimali: si dice quale, e in quale segnarla. */
			missing: "{country}: {currency}",
			missingHint: "Ha tre decimali e Seichi ne scrive due. Scrivi le spese in {currency}, per quanto ti sono costate.",
			/** Nel cambio di contanti: lì non c'è una spesa da segnare, ci saranno quelle fatte con quei soldi. */
			missingCash: "Ha tre decimali e Seichi ne scrive due: questo cambio non si può segnare. Scrivi le spese in {currency}, per quanto ti sono costate.",
			/** Nel cambio di contanti, chi cerca la valuta dei propri conti. */
			own: "È la valuta dei tuoi conti: scegli quella che hai ricevuto.",
		},

		/** Il vetro (#312): quanto resta di ciò che ho deciso di spendere. */
		budget: {
			left: "Puoi ancora spendere",
			over: "Oltre il budget di",
			spent: "Hai speso",
			note: "Il tuo budget meno la tua parte delle spese. I soldi anticipati per gli altri non contano: tornano.",
			spentNote: "La tua parte delle spese del viaggio, anche quelle pagate da altri.",
			spentAmount: "Spesi {amount}",
			of: "di {amount}",
			/** Accanto alla cifra al giorno. Prima di partire, in viaggio, l'ultimo giorno. */
			perDayBefore: { one: "Al giorno, per {n} giorno", other: "Al giorno, per {n} giorni" },
			perDayUntil: "Al giorno, fino al {date}",
			perDayLast: "Per oggi, l'ultimo giorno",
			/** Prima della stessa cifra nella valuta del posto: «circa JPY 8.533». */
			about: "circa",
			set: "Decidi quanto spendere",
			/** In un elenco di viaggi, sotto la cifra. */
			leftShort: "ancora da spendere",
			overShort: "oltre il budget",
			spentShort: "spesi",
		},

		/** «Le tue spese»: il grafico per giorno e le categorie, sempre la mia parte. */
		spending: {
			title: "Le tue spese",
			chart: "Le tue spese giorno per giorno",
			today: "Oggi, {date}",
			before: "Prima di partire",
			after: "Dopo il ritorno",
		},

		/** Il limite di una categoria, facoltativo. */
		limit: {
			command: "Metti un limite",
			newTitle: "Un limite",
			editTitle: "Modifica limite",
			category: "Categoria",
			amount: "Non più di",
			whole: "In tutto",
			perDay: "Al giorno",
			how: "Come conta",
			total: "In tutto fanno {amount}.",
			hint: "Quando ci sei vicino la barra cambia colore. Non blocca niente.",
			left: "Limite {total} · restano {left}",
			over: "Limite {total} · {amount} di troppo",
			reached: "Limite {total} · raggiunto",
			each: "{amount} al giorno",
			save: "Salva limite",
			delete: "Togli limite",
			exists: "Questa categoria ha già un limite.",
			saved: "Limite salvato.",
			deleted: "Limite tolto.",
		},

		/** I promemoria: cose da ricordare e regali, da portare o da riportare (#372). */
		tasks: {
			titleAll: "Promemoria",
			gifts: "Regali",
			/** Un elenco col suo conto, nella pagina del viaggio. */
			lists: {
				ricordare: "Da ricordare",
				smistare: "Regali da smistare",
				andata: "Regali per l'andata",
				ritorno: "Regali per il ritorno",
			},
			/** Gli stessi elenchi dentro «Regali». */
			groups: { smistare: "Da smistare", andata: "Per l'andata", ritorno: "Per il ritorno" },
			legs: { andata: "Andata", ritorno: "Ritorno" },
			/** Il nome del comando che smista un regalo, e ciò che si annuncia dopo. */
			moveTo: { andata: "{title}: per l'andata", ritorno: "{title}: per il ritorno" },
			progress: "{done} su {total}",
			addRemember: "Aggiungi una cosa",
			addGift: { andata: "Aggiungi un regalo per l'andata", ritorno: "Aggiungi un regalo per il ritorno" },
			giftHint: { andata: "Cosa porti", ritorno: "Cosa riporti" },
			add: "Aggiungi",
			/** Sotto ciò che si scrive: «Per», e i nomi da toccare. */
			giftFor: "Per",
			forPerson: "Per {name}",
			editRemember: "Da ricordare",
			editGift: "Regalo",
			title: "Che cosa",
			due: "Data",
			time: "Ora",
			timeOptional: "Facoltativa",
			noDue: "Nessuna data",
			clearDue: "Togli la data",
			person: "Per chi",
			when: "Per quando",
			people: "Persone",
			peopleTitle: "A chi fai i regali",
			peopleHint: "Valgono per tutti i viaggi. Se togli un nome, i regali già scritti lo tengono.",
			newPerson: "Nome",
			newPersonLabel: "Aggiungi un nome",
			addPerson: "Aggiungi nome",
			otherPerson: "Un altro nome",
			removePerson: "Togli {name}",
			personAdded: "Nome aggiunto: {name}.",
			personRemoved: "Nome tolto: {name}.",
			/** L'avviso (#394). */
			alert: "Avviso",
			noAlert: "Nessuno",
			/** Con un'ora: il tempo si conta da lì. */
			alerts: {
				"0m": "All'ora stabilita",
				"5m": "5 minuti prima",
				"10m": "10 minuti prima",
				"15m": "15 minuti prima",
				"30m": "30 minuti prima",
				"1h": "1 ora prima",
				"2h": "2 ore prima",
				"1d": "1 giorno prima",
				"2d": "2 giorni prima",
				"7d": "1 settimana prima",
			},
			/** Senza un'ora: arriva la mattina, alle 09:00 (`MORNING`). */
			dayAlerts: {
				"0m": "Il giorno stesso, alle 09:00",
				"1d": "1 giorno prima, alle 09:00",
				"2d": "2 giorni prima, alle 09:00",
				"7d": "1 settimana prima, alle 09:00",
			},
			/** Sopra il calendario: i giorni pronti del viaggio. */
			readyDays: {
				beforeLeaving: "Il giorno prima di partire",
				beforeReturning: "Il giorno prima di tornare",
				lastDay: "L'ultimo giorno del viaggio",
			},
			/** Un giorno del calendario, per chi ascolta. */
			inTrip: "{date}, in viaggio",
			/** Quando arriva: «venerdì 14 gennaio alle 18:30». Il soggetto si scrive: «Arriva domenica» sembrava un pacco. */
			arrives: "Riceverai un avviso {day} alle {time}.",
			arrivesThere: "Riceverai un avviso {day} alle {time}, ora di {place}.",
			/** I regali li fa chi legge: «se ti manca qualcosa» sembrava dirne di ricevuti. */
			arrivesGifts: {
				andata: "Riceverai un avviso {day} alle {time}, se non hai ancora preso tutti i regali da portare.",
				ritorno: "Riceverai un avviso {day} alle {time}, se non hai ancora preso tutti i regali da riportare.",
			},
			arrivesGiftsThere: {
				andata: "Riceverai un avviso {day} alle {time}, ora di {place}, se non hai ancora preso tutti i regali da portare.",
				ritorno: "Riceverai un avviso {day} alle {time}, ora di {place}, se non hai ancora preso tutti i regali da riportare.",
			},
			alertPast: "Questo momento è già passato: l'avviso non arriverà.",
			/** «Qui»: su un altro dispositivo possono essere accese. */
			pushOff: "Su questo dispositivo le notifiche sono spente: qui l'avviso resta nella campanella.",
			turnOnPush: "Attiva le notifiche",
			withAlert: "con avviso",
			/** L'avviso di un elenco di regali. */
			giftAlert: "Avviso per tutti i regali",
			alertMe: "Avvisami di tutti",
			alertMeLabel: { andata: "Avvisami di tutti i regali per l'andata", ritorno: "Avvisami di tutti i regali per il ritorno" },
			alertSetLabel: { andata: "Avviso per tutti i regali dell'andata: {when}", ritorno: "Avviso per tutti i regali del ritorno: {when}" },
			saveAlert: "Salva avviso",
			removeAlert: "Togli l'avviso",
			alertSaved: "Avviso salvato.",
			alertRemoved: "Avviso tolto.",
			save: "Salva modifiche",
			delete: "Elimina",
			titleInvalid: "Scrivi qualcosa, al massimo {max} caratteri.",
			saved: "Promemoria salvato.",
			deleted: "Promemoria eliminato.",
			added: "Aggiunto: {title}.",
			notSaved: "Non salvati: {titles}",
		},

		/** Le tappe (#319): dove si è, da quando a quando, dove si dorme. */
		stops: {
			title: "Tappe",
			seeAll: "Vedi tutte e {n}",
			seeFew: "Vedi le tappe",
			/** Davanti all'alloggio, nella pagina del viaggio: la tappa di oggi e la prossima. */
			today: "Oggi",
			next: "Poi",
			noLodging: "Alloggio da decidere",
			start: "Aggiungi tappe e voli",
			startHint: "Dove vai, da quando a quando",
			emptyTitle: "Dove si va?",
			emptyDescription: "Scrivi i posti, i giorni e i voli: li ritrovi in ordine, e i posti sulla mappa.",
			addFirst: "Aggiungi la prima tappa",
			add: "Aggiungi una tappa",
			none: "Nessuna tappa.",
			night: "notte {n} di {total}",
			nights: { one: "{n} notte", other: "{n} notti" },
			dayTrip: "in giornata",
			/** L'ultimo giorno in una tappa, quando non se ne dorme un'altra. */
			leaving: "si parte oggi",
			/** Riordinarle trascinando (#345). */
			order: {
				open: "Riordina",
				title: "Riordina le tappe",
				hint: "Le notti restano, i giorni si spostano",
				/** Accanto ai giorni nuovi: «era 13–16 nov». */
				was: "era {dates}",
				/** Sotto l'elenco: ciò che di una tappa può non valere più. */
				check: "Per {places} controlla l'alloggio e come ci arrivi.",
				flightsStay: "I voli non si spostano.",
				save: "Salva l'ordine",
				saved: "Ordine delle tappe salvato.",
			},
			before: { one: "Comincia {n} giorno prima del viaggio", other: "Comincia {n} giorni prima del viaggio" },
			after: { one: "Finisce {n} giorno dopo il viaggio", other: "Finisce {n} giorni dopo il viaggio" },
			newTitle: "Nuova tappa",
			editTitle: "Modifica tappa",
			place: "Dove",
			placeHint: "Per esempio Kyoto",
			lodging: "Dove dormi",
			arrival: "Come ci arrivi",
			/** Il nome della scelta per lo screen reader, diverso da quello del campo sotto. */
			modes: "Mezzo",
			/** Il nome del mezzo, sul suo bottone. */
			mode: { treno: "Treno", aereo: "Aereo", autobus: "Autobus", auto: "Auto", traghetto: "Traghetto", piedi: "A piedi" },
			/** Il mezzo fra due tappe; ciò che si è scritto segue dopo un punto: «In treno · la mattina». */
			byMode: { treno: "In treno", aereo: "In aereo", autobus: "In autobus", auto: "In auto", traghetto: "In traghetto", piedi: "A piedi" },
			notes: "Note",
			optional: "Facoltativo",
			pickDate: "Scegli il giorno",
			/** Sotto le date di una tappa nuova: da dove vengono. */
			proposedTrip: "Proposte: le date del viaggio.",
			proposedAfter: "Proposte: dalla fine di {place} alla fine del viaggio.",
			proposedFree: "Proposte: i primi giorni ancora senza una tappa.",
			covered: "Ogni giorno del viaggio ha già una tappa: scegli tu le date.",
			/** Il posto cercato mentre si scrive (#320). */
			search: {
				/** Per lo screen reader: quante voci sono comparse sotto il campo. */
				found: { one: "{n} posto trovato", other: "{n} posti trovati" },
				none: "Nessun posto con questo nome",
				failed: "La ricerca non risponde",
				asIs: "Usa «{text}» così com'è",
				asIsHint: "Resta nell'elenco, non sulla mappa",
				source: "Ricerca {service} · dati {data}",
				onMap: "Sulla mappa: {country}.",
				onMapPlain: "Sulla mappa.",
				offMap: "Non è sulla mappa: tocca il campo e scegli un posto.",
			},
			/** Un avviso sotto una tappa, quando le altre sulla mappa ci sono. */
			offMap: "Non è sulla mappa",
			/** Al posto della mappa, quando nessuna tappa ha un punto. */
			noneOnMap: "Nessuna tappa è sulla mappa",
			noneOnMapHint: "Modificane una e scegli il posto fra quelli trovati",
			directions: {
				from: "Da {from} a {to}",
				travel: "Come ti sposti",
				by: { transit: "Mezzi", driving: "Auto", walking: "A piedi" },
				open: "Indicazioni in Google Maps",
			},
			map: {
				title: "Le tappe sulla mappa",
				/** Il nome della mappa quando ci si arriva con la tastiera: non si legge a schermo. */
				hands: "Mappa: le frecce la spostano, + e − la ingrandiscono e la riducono",
				handsTilted: "Mappa in 3D: le frecce la spostano, + e − la ingrandiscono e la riducono, Maiusc e le frecce la girano e la inclinano",
				open: "Apri la mappa a tutto schermo",
				back: "Torna alle tappe",
				all: "Mostra tutte le tappe",
				/** Il bottone che la inclina: ciò che ci si legge sopra, e il suo nome intero. */
				tilt: "3D",
				tiltName: "Mappa in 3D",
				tiltHint: "Con due dita la giri e la inclini",
				/** Mancano le montagne, il resto c'è. */
				reliefFailed: "Il rilievo non risponde: per ora mancano i monti.",
				count: { one: "{n} tappa sulla mappa", other: "{n} tappe sulla mappa" },
				hint: "Tocca un numero per andarci",
				pin: "Tappa {n}, {place}",
				pinToday: "Tappa {n}, {place}, oggi",
				kind: "Tipo di mappa",
				kinds: { mappa: "Mappa", satellite: "Satellite", rilievo: "Rilievo", trasporti: "Trasporti" },
				kindKept: "La prossima volta si apre così.",
				/** Sotto «Trasporti»: da lontano è uguale alla mappa semplice. */
				linesNear: "Avvicinati per vedere le linee.",
				/** Mancano le foto o il rilievo, il resto c'è. */
				kindFailed: "{kind} non risponde: per ora resta la mappa semplice.",
				failed: "La mappa non risponde",
				unsupported: "Qui la mappa non si vede",
				unsupportedHint: "Questo browser non sa disegnarla. Le tappe restano nell'elenco.",
				listStays: "Le tappe restano nell'elenco",
				/** Davanti a «© OpenStreetMap»: di chi sono i dati. */
				data: "dati",
				photos: "Immagini",
				relief: "Rilievo",
			},
			maps: "Apri in Google Maps",
			expense: "Registra la spesa dell'alloggio",
			expenseHint: "Si apre con nome e data già scritti",
			save: "Salva tappa",
			delete: "Elimina tappa",
			deleteHint: "Le spese del viaggio restano",
			/** Se ha dei posti da vedere (#378): se ne vanno con lei. */
			deleteHintSights: "Anche i suoi posti da vedere. Le spese restano",
			placeInvalid: "Scrivi dove, al massimo {max} caratteri.",
			tooLong: "Al massimo {max} caratteri.",
			datesOrder: "La fine viene prima dell'inizio",
			saved: "Tappa salvata.",
			deleted: "Tappa eliminata.",
		},

		/** I posti da vedere in una tappa (#378): sempre «posto», mai «tappa», che è la città. */
		sights: {
			/** La riga nel pannello di una tappa, e cosa ci si trova. */
			title: "Da vedere",
			hint: "I posti, giorno per giorno",
			none: "Nessun posto segnato",
			/** Al posto della pagina di una città, tolta intanto da un altro dispositivo. */
			stopGone: "Questa tappa non c'è più.",
			/** Lo stesso di un posto, e di uno che si spunta mentre altrove cambia giorno. */
			gone: "Questo posto non c'è più.",
			changed: "Nel frattempo questo posto è stato spostato o tolto.",
			count: { one: "{n} posto", other: "{n} posti" },
			/** Nell'elenco delle tappe, dove accanto non c'è scritto di cosa si parla. */
			toSee: { one: "{n} posto da vedere", other: "{n} posti da vedere" },
			/** In viaggio e dopo: `{n}` sono i visti. */
			seenOf: { one: "{n} visto su {total}", other: "{n} visti su {total}" },
			/** I posti ancora senza un giorno, e come si chiamano a viaggio chiuso. */
			undecided: "Da decidere",
			noDay: "Senza un giorno",
			byDay: "Giorno per giorno",
			startHint: "Scrivi i posti adesso, il giorno lo scegli quando vuoi.",
			dayHint: "Tocca un giorno per metterci un posto.",
			add: "Un posto da vedere",
			added: "Posto aggiunto: {name}.",
			/** Il giorno 1 è quello in cui si arriva: si ricomincia in ogni città. */
			day: "Giorno {n}",
			dayAt: "Giorno {n} a {place}",
			/** Accanto a un giorno. Minuscole: stanno anche in mezzo a una frase, la maiuscola la mette chi le mostra. */
			events: {
				today: "oggi",
				arrive: "si arriva",
				leave: "si parte",
				home: "si torna a casa",
				outing: "{place} in giornata",
			},
			/** Nella pagina del viaggio. */
			today: "Oggi a {place}",
			/** Il nome della casella, e di un posto già visto dove la casella non c'è. */
			tick: "Visto: {name}",
			seen: "visto",
			/** Nel pannello di un posto. */
			dayMissing: "Giorno da decidere",
			whichDay: "Che giorno",
			unset: "Rimetti fra quelli da decidere",
			editTitle: "Modifica posto",
			name: "Che posto",
			time: "A che ora",
			notes: "Nota",
			optional: "Facoltativa",
			save: "Salva posto",
			delete: "Elimina posto",
			nameInvalid: "Scrivi un posto, al massimo {max} caratteri.",
			saved: "Posto salvato.",
			deleted: "Posto eliminato.",
			/** Riordinarli trascinando: le righe dei giorni restano ferme. */
			order: {
				open: "Riordina",
				title: "Riordina i posti",
				hint: "Trascina ogni posto nel suo giorno",
				/** Accanto al giorno in cui cadrebbe il posto che si trascina. */
				here: "lascialo qui",
			},
			/** Ciò che si annuncia quando un posto cambia giorno. */
			moved: "{name}: {day}.",
			/** I posti sulla mappa: metterceli, vederli, e la strada di un giorno. */
			map: {
				title: "I posti sulla mappa",
				back: "Torna ai posti",
				/** Un passo indietro senza lasciare la mappa: da una città, e dalla ricerca. */
				backTrip: "Torna a tutto il viaggio",
				backMap: "Torna alla mappa",
				put: "Metti sulla mappa",
				see: "Vedi sulla mappa",
				change: "Cambia punto",
				/** Finché nessun posto ha un punto. */
				none: "Metti i posti sulla mappa",
				noneHint: "Per vedere quali sono vicini",
				/** La città è stata scritta senza sceglierla: i suoi posti non saprebbero dove stare. */
				cityOff: "{place} non è sulla mappa, e i suoi posti nemmeno. La si mette da «Modifica», nella tappa.",
				/** Cambiato il testo della città, i posti che avevano un punto lo tengono. */
				cityOffSome: "Non tutti i posti sono sulla mappa. Per cercare chi manca serve prima {place} sulla mappa: la si mette da «Modifica», nella tappa.",
				/** Uno solo si chiama per nome. */
				missing: { one: "{name} non è sulla mappa", other: "{n} posti non sono sulla mappa" },
				find: { one: "Cercalo", other: "Cercali" },
				count: { one: "{n} posto sulla mappa", other: "{n} posti sulla mappa" },
				countOf: { one: "{n} posto su {total} sulla mappa", other: "{n} posti su {total} sulla mappa" },
				findRest: { one: "Cerca l'altro", other: "Cerca gli altri" },
				/** I giorni di una città, uno accanto all'altro: toccarne uno mostra la sua strada. */
				days: "La strada di un giorno",
				allDays: "Tutti i giorni",
				/** Fra un posto e il prossimo: «Shibuya, poi Ginza». */
				then: ", poi ",
				/** Quelli di quel giorno senza un punto: `{names}` sono i nomi. */
				off: { one: "{names} non è sulla mappa", other: "{names} non sono sulla mappa" },
				search: "Cerca un posto",
				/** Quale si sta cercando, quando sono più di uno. */
				of: "{n} di {total}",
				searching: "Cerco {query}…",
				which: "Quale posto",
				skip: "Salta",
				nothing: "Nessun posto trovato",
				nothingHint: "In inglese si trova più spesso. Senza un punto, resta comunque nell'elenco.",
				retype: "Cerca un altro nome",
				failed: "La ricerca non risponde",
				failedHint: "Senza un punto, resta comunque nell'elenco.",
				/** Al posto della mappa, nella pagina di una città. */
				listStays: "I posti restano nell'elenco",
				unsupportedHint: "Questo browser non sa disegnarla. I posti restano nell'elenco.",
				/** Ciò che si annuncia. */
				found: { one: "Trovato: {name}", other: "{n} posti trovati" },
				placed: "{name} è sulla mappa.",
				/** Che cos'è un posto trovato: dopo c'è la città, «Museo · Mitaka». */
				kinds: {
					artwork: "Opera d'arte",
					attraction: "Attrazione",
					beach: "Spiaggia",
					bridge: "Ponte",
					cafe: "Bar",
					castle: "Castello",
					church: "Chiesa",
					crossing: "Incrocio",
					district: "Quartiere",
					fountain: "Fontana",
					island: "Isola",
					mall: "Centro commerciale",
					market: "Mercato",
					monument: "Monumento",
					mosque: "Moschea",
					mountain: "Monte",
					museum: "Museo",
					park: "Parco",
					restaurant: "Ristorante",
					shop: "Negozio",
					shops: "Zona di negozi",
					shrine: "Santuario",
					square: "Piazza",
					stadium: "Stadio",
					station: "Stazione",
					stop: "Fermata",
					street: "Strada",
					synagogue: "Sinagoga",
					temple: "Tempio",
					theatre: "Teatro",
					themePark: "Parco a tema",
					tower: "Torre",
					town: "Città",
					viewpoint: "Punto panoramico",
					worship: "Luogo di culto",
					zoo: "Zoo",
				},
			},
		},

		/** I voli (#340), con le ore del biglietto. Gli scali non si scrivono: si ricavano da due voli. */
		flights: {
			/** «3 tappe · 4 voli · 2 scali»: ciò che non c'è non si conta (`countLabel()`). */
			count: {
				stops: { one: "{n} tappa", other: "{n} tappe" },
				flights: { one: "{n} volo", other: "{n} voli" },
				layovers: { one: "{n} scalo", other: "{n} scali" },
			},
			/** Al posto di «Vedi tutte e 3», quando non ci sono solo tappe. */
			seeAll: "Vedi tutto",
			leavingToday: "Si parte oggi",
			/** Al posto di «Oggi», dal decollo all'atterraggio; a destra l'ora in cui si arriva. */
			flying: "In volo",
			landing: "arriva {time}",
			at: "alle {time}",
			/** Un volo che atterra un altro giorno. ⚠️ Due forme: «del 3», ma «dell'8» e «dell'11» (`flightTimes()`). */
			otherDay: "{times} del {date}",
			otherDayElided: "{times} dell'{date}",
			duration: { hours: "{h} h", minutes: "{m} min", both: "{h} h {m} min" },
			layover: "Scalo di {time}",
			/** Nel pannello di un volo: lo scalo dopo, e quello prima. */
			layoverNext: "Poi {number} per {place}, alle {time}",
			layoverNextPlain: "Poi si parte per {place}, alle {time}",
			/** Le stesse due cose in una riga, sulla mappa. */
			layoverThen: "Scalo di {time}, poi {number} per {place}.",
			layoverThenPlain: "Scalo di {time}, poi si parte per {place}.",
			layoverBefore: "Prima, scalo di {time}",
			layoverBeforeHint: "Si arriva da {place} alle {time}",
			misses: "Parte prima che arrivi l'altro volo",
			missesNext: "Il volo dopo parte prima che questo arrivi",
			/** Nella pagina del viaggio, dove la frase intera non ci sta. */
			missed: "Coincidenza persa",
			before: { one: "Parte {n} giorno prima del viaggio", other: "Parte {n} giorni prima del viaggio" },
			after: { one: "Arriva {n} giorno dopo il viaggio", other: "Arriva {n} giorni dopo il viaggio" },
			status: "Stato del volo",
			statusHint: "Cerca {number} su Google",
			add: "Aggiungi un volo",
			newTitle: "Nuovo volo",
			editTitle: "Modifica volo",
			from: "Da",
			to: "A",
			leaves: "Parte il",
			lands: "Arriva il",
			time: "alle",
			/** I nomi dei due campi dell'ora per lo screen reader: a schermo tutti e due dicono «alle». */
			leavesAt: "Parte alle",
			landsAt: "Arriva alle",
			leavesHint: "10:50",
			landsHint: "17:20",
			timeInvalid: "Scrivi l'ora così: 10:50",
			/** Le scelte sotto un campo vuoto, prima di cercare. */
			known: "I posti di questo viaggio",
			/** Sotto la partenza di un volo nuovo: da dove viene ciò che c'è già scritto. */
			proposedReturn: "Proposti: {place} e il suo ultimo giorno.",
			proposedNext: "Proposti: {place} e il giorno in cui ci arrivi.",
			localTimes: "Le ore sono quelle del posto, come sul biglietto.",
			tooEarly: "L'arrivo viene prima della partenza: controlla il giorno.",
			tooLate: "L'arrivo è troppo dopo la partenza: controlla il giorno.",
			number: "Numero del volo",
			save: "Salva volo",
			saveAndNext: "Salva e aggiungi il volo dopo",
			delete: "Elimina volo",
			deleteHint: "Le tappe e le spese restano",
			saved: "Volo salvato.",
			deleted: "Volo eliminato.",
		},

		/** Con cosa si è pagato (#312): il conto c'è già, e si vede solo per cambiarlo. */
		pay: {
			how: "Con cosa hai pagato",
			howReceived: "Come li hai ricevuti",
			howGiven: "Come li hai dati",
			card: "Carta",
			transfer: "Sul conto",
			cash: "Contanti",
			account: "Conto",
			on: "Conto: {name}",
			change: "Cambia",
			newCash: "I contanti li tiene Seichi in un conto «Contanti», fra i tuoi conti.",
			noCard: "Non hai un altro conto: aggiungilo da Conti.",
		},

		announce: {
			cashSaved: "Cambio salvato.",
			cashDeleted: "Cambio eliminato.",
			tripSaved: "Viaggio salvato.",
			tripDeleted: "Viaggio eliminato.",
			tripClosed: "Viaggio chiuso.",
			tripReopened: "Viaggio riaperto.",
			expenseSaved: "Spesa salvata.",
			expenseDeleted: "Spesa eliminata.",
			refundSaved: "Rimborso salvato.",
			refundDeleted: "Rimborso eliminato.",
		},

		errors: {
			saveFailed: "Non è stato possibile salvare. Riprova.",
			/** Il viaggio c'è già: chi legge non deve rifarlo. */
			budgetFailed: "Il viaggio è salvato, il budget no. Riprova.",
			deleteFailed: "Non è stato possibile eliminare. Riprova.",
			nameRequired: "Scrivi un nome, al massimo 50 caratteri",
			datesOrder: "Il ritorno viene prima della partenza",
			closed: "Questo viaggio è chiuso: riaprilo per cambiarlo.",
			/** Riordinando: un altro dispositivo ne ha spostata o tolta una. */
			stopsChanged: "Nel frattempo le tappe sono cambiate. Chiudi e riapri «Riordina» per vederle.",
			/** Un posto messo in un giorno che la tappa non ha più: la pagina mostra già quelli nuovi. */
			stopDaysChanged: "Nel frattempo i giorni di questa tappa sono cambiati. Scegli fra quelli di adesso.",
			notEven: "Non siete ancora pari: segna prima i rimborsi.",
			/** Un'annotazione già confermata da un altro viaggio aperto (#309). */
			savedElsewhere: "È già salvata in un altro viaggio: qui puoi eliminare l'annotazione.",
			/** Confermata da una parte, con la risposta persa, e riproposta dall'altra (#351). */
			savedInTrip: "È già salvata in un viaggio: qui puoi eliminare l'annotazione.",
			savedAsMovement: "È già salvata fra i movimenti: qui puoi eliminare l'annotazione.",
			personHasExpenses: "Chi ha già delle spese nel viaggio non si può togliere.",
			/** Un movimento qualunque sul conto collegato. */
			accountLocked: "Questo conto appartiene a un viaggio: si muove solo dalle spese del viaggio.",
			/** Modificare o eliminare da Movimenti ciò che è nato da una spesa di viaggio. */
			movementLocked: "Questo movimento fa parte di un viaggio: si cambia dalla spesa del viaggio.",
			/** Rinominare, archiviare o eliminare il conto collegato da Conti. */
			accountManaged: "Questo conto lo gestisce il suo viaggio: si cambia da lì.",
			currencyLocked: "Con un viaggio aperto la valuta non si può cambiare: le sue spese sono già convertite in quella di adesso. Chiudi prima il viaggio: si può dal giorno della partenza.",
			/** Riaprire un viaggio nato con un'altra valuta del profilo: i suoi importi sono in quella. */
			otherCurrency: "Hai cambiato valuta da quando esiste questo viaggio: per riaprirlo, rimetti quella di prima in Impostazioni.",
			noReceipts: "A un movimento di viaggio non si allegano ricevute.",
		},
	},

	accounts: {
		title: "Conti",
		loadError: "Non è stato possibile caricare i conti.",

		/** Il selettore in home e il filtro nella lista movimenti. */
		all: "Tutti i conti",
		manage: "Gestisci conti",

		/**
		 * ⚠️ "Saldo", non "Saldo totale". Gli archiviati restano fuori dalla
		 * somma, quindi "totale" sarebbe falso in cifre grandi con la smentita in
		 * piccolo accanto — la trappola già elevata a regola nella 17a ("spese
		 * variabili", mai "spese totali").
		 */
		/** Etichetta del CAMPO nel form movimento — singolare, non il titolo della pagina. */
		fieldLabel: "Conto",
		balanceHeading: "Saldo",
		activeCount: { one: "{n} conto attivo", other: "{n} conti attivi" },
		/**
		 * La spiegazione dietro «Saldo» nel conto (D5, 30e). Quella di `/conti` è
		 * `home.balanceNoteAll`, la stessa frase della home: è lo stesso numero
		 * dalla stessa vista.
		 */
		balanceNoteOne: "Quanto c'è adesso su questo conto: il saldo iniziale più i suoi movimenti.",
		/** Sotto la cifra del conto: il fatto che la lista dei movimenti non mostra (#62). */
		initialBalanceLine: "Saldo iniziale {amount}",

		/** La sezione degli archiviati in `/conti`: titolo e la frase sotto. */
		archivedTitle: "Archiviati",
		archivedHint: "Fuori dal saldo. I loro movimenti restano.",
		/** Nel vetro di un conto archiviato, accanto a «Riattiva». */
		archivedNote: "Archiviato: fuori dal saldo.",
		reactivate: "Riattiva",
		/** Lo stato vuoto della lista del conto: il «Nuovo movimento» parte da qui (#112). */
		emptyMovements: "Ancora nessun movimento su questo conto",

		/**
		 * ⚠️ Etichette DECORATIVE, come `accounts.type` che le sceglie: servono a
		 * disegnare e a nient'altro. La natura di un movimento la decide sempre
		 * `transactions.type`, mai il conto su cui si trova.
		 */
		types: {
			corrente: "Corrente",
			contanti: "Contanti",
			risparmio: "Risparmio",
			investimento: "Investimento",
		},
		/** Ripiego quando `type` è NULL: la colonna è nullable, non ogni conto ne ha uno. */
		typeless: "Conto",

		newTitle: "Nuovo conto",
		editTitle: "Modifica conto",
		name: "Nome del conto",
		namePlaceholder: "Es. Conto corrente, Contanti…",
		color: "Colore",
		/**
		 * ⚠️ I nomi servono all'`aria-label` delle pastiglie colore, che non hanno
		 * testo visibile: senza, il nome accessibile sarebbe il token CSS.
		 */
		colors: {
			blue: "Blu",
			green: "Verde",
			gold: "Oro",
			purple: "Viola",
			red: "Rosso",
		},
		type: "Tipo",
		initialBalance: "Saldo iniziale",
		/**
		 * Il nome del comando ± accanto al saldo iniziale (#175), un interruttore:
		 * premuto, il saldo è negativo. Il tastierino decimale di iOS non ha il meno.
		 */
		negativeBalance: "Saldo negativo",
		/**
		 * ⚠️ Dice cosa NON fa, perché è la domanda che l'utente si pone: 2.400 €
		 * che compaiono senza un movimento sembrano un'entrata, e se lo fossero
		 * gonfierebbero i redditi del mese e ogni grafico.
		 */
		initialBalanceHint: "Il punto di partenza del conto. Non è un'entrata né una spesa.",
		/**
		 * In modifica il campo resta (Fase 20a): senza, un refuso sarebbe
		 * irreparabile, perché il conto non si cancella e il saldo deriva da lì.
		 */
		initialBalanceEditHint: "Cambiarlo sposta il saldo. Non crea entrate né spese.",
		save: "Salva conto",
		saving: "Salvataggio…",

		/**
		 * ⚠️ "Archivia", mai "Elimina", e come azione secondaria: un conto con
		 * storico non si cancella, perché cancellarlo porterebbe via anni di
		 * movimenti reali. Un conto chiuso in banca non fa sparire ciò che ci hai
		 * speso.
		 */
		archive: "Archivia il conto",
		/** Sotto il comando, nella sua riga: cosa fa prima del tocco (30e). */
		archiveHint: "Esce dal saldo. Si riattiva quando vuoi.",
		/** Sotto il comando spento, sull'ultimo conto attivo: perché non si può. */
		archiveLastHint: "È il tuo unico conto attivo.",
		/**
		 * ⚠️ La conferma è una DOMANDA con il nome del conto, al posto di «Salva
		 * conto», con «Annulla» accanto (30e): con un'etichetta che cambiava sul
		 * posto («Conferma archiviazione») non si capiva se il conto fosse già
		 * archiviato o aspettasse un altro tocco.
		 */
		archiveQuestion: "Archiviare «{name}»?",
		archiveBody: "Sparirà dai selettori. I suoi movimenti e il suo storico restano.",

		/**
		 * "Elimina", diverso da "Archivia" e visibile SOLO a zero movimenti
		 * (issue #62): qui `on delete no action` non ha niente da proteggere,
		 * quindi cancellare non porta via alcuno storico — è la ragione per cui
		 * questo comando può esistere accanto a uno che lo evita apposta.
		 */
		/** «Un comando dice cosa succede» (v2 §11): non il «Elimina» generico. */
		delete: "Elimina il conto",
		deleteHint: "Non ha movimenti. Non si annulla.",
		deleteQuestion: "Eliminare «{name}»?",
		deleteBody: "Non ha movimenti: eliminarlo non toglie niente, ma non si può annullare.",

		emptyTitle: "Ancora nessun conto",
		emptyDescription: "Aggiungi un conto per sapere dove si trova il tuo denaro.",
		/**
		 * Sotto la lista di `/conti` (30e): senza lo swipe, niente diceva che un
		 * conto si gestisce aprendolo. Detto da Jomar guardando la pagina.
		 */
		listHint: "Tocca un conto per vederne i movimenti, modificarlo o archiviarlo.",

		errors: {
			nameRequired: "Dai un nome al conto.",
			invalidColor: "Colore non valido.",
			/** Il form movimento senza conti: dice perché il salvataggio è spento. */
			none: "Serve un conto per registrare un movimento. Creane uno dalla pagina conti.",
			saveFailed: "Non è stato possibile salvare il conto. Riprova.",
			nameTooLong: "Il nome può avere al massimo 50 caratteri.",
			notFound: "Conto non trovato.",
			lastAccount:
				"Questo è il tuo unico conto attivo: ogni movimento deve appartenere a un conto.",
			/**
			 * Archiviazione rifiutata perché ci sono regole ricorrenti attive.
			 *
			 * ⚠️ Il messaggio dice cosa FARE, e non è cortesia: senza le due vie
			 * d'uscita nominate, l'utente si trova davanti a un divieto senza
			 * rimedio. È la stessa correzione fatta all'avviso del job giornaliero,
			 * il cui `hint` diceva "Controlla lo stato del database" a chi un
			 * database non ce l'ha.
			 */
			hasRecurring: {
				one: "C'è {n} regola ricorrente attiva su questo conto. Spostala su un altro conto o mettila in pausa, poi riprova.",
				other: "Ci sono {n} regole ricorrenti attive su questo conto. Spostale su un altro conto o mettile in pausa, poi riprova.",
			},
			/**
			 * ⚠️ Diverso da `lastAccount`: due cause diverse devono avere due
			 * frasi diverse, o l'utente cerca il rimedio sbagliato. Compare solo
			 * per una corsa persa fra due schede — l'interfaccia mostra "Elimina"
			 * già solo a zero movimenti, quindi in condizioni normali questo testo
			 * non si vede mai.
			 */
			hasMovements:
				"Questo conto ha dei movimenti collegati: non può essere eliminato. Puoi archiviarlo.",
		},
	},

	transactions: {
		title: "Movimenti",
		/** Una lettura fallita, detta come tale e non come una lista vuota (#124): vedi `LoadError`. */
		loadError: "Non è stato possibile caricare i movimenti.",
		modalNew: "Nuovo movimento",
		modalEdit: "Modifica movimento",
		modalTypeQuestion: "Che tipo di movimento vuoi registrare?",
		/**
		 * I gruppi del primo passo (30d): gli stessi nomi della home. I primi tre
		 * cambiano il flusso del mese, i secondi tre sono «Messi da parte», il
		 * trasferimento sposta denaro e basta.
		 */
		typeGroups: {
			flow: "Nel flusso",
			setAside: "Messi da parte",
			between: "Fra i tuoi conti",
		},

		/** Il form dentro il modale. */
		form: {
			amount: "Importo",
			category: "Categoria",
			description: "Descrizione",
			descriptionPlaceholder: "Es. Trenord, Esselunga…",
			/** Il riepilogo in cima ai dettagli: toccarlo riporta al tastierino (30d). */
			changeAmount: "Cambia l'importo",
			/** Il nome del tasto che cancella l'ultima cifra, per i lettori di schermo. */
			deleteDigit: "Cancella",
			date: "Data",
			/**
			 * Le due estremità di un trasferimento (Fase 20b). Dove il conto è uno
			 * solo, `t.accounts.fieldLabel` ("Conto") basta; qui no, perché accanto
			 * a un secondo campo non direbbe quale dei due.
			 *
			 * ⚠️ **"Conto di partenza", non "Dal conto"** — ed è una correzione
			 * fatta guardando lo schermo, non ragionando. `Select` compone il
			 * segnaposto come `Seleziona {etichetta minuscola}`, quindi "Dal conto"
			 * dava **"Seleziona dal conto"** e "Al conto" **"Seleziona al conto"**:
			 * due mezze frasi. In inglese era identico — *"Select to account"*.
			 *
			 * È letteralmente la trappola già documentata per la Fase 19
			 * ("Seleziona category", "Nuova investimento"), reintrodotta da chi
			 * l'aveva scritta. La regola che ne discende: **un'etichetta di campo
			 * non si sceglie da sola, si sceglie insieme alla frase che la
			 * conterrà** — e in questo progetto quella frase esiste sempre, perché
			 * `Select` la costruisce.
			 */
			fromAccount: "Conto di partenza",
			toAccount: "Conto di arrivo",
			/** La voce che RIMUOVE la destinazione: senza, la scelta è irreversibile. */
			noDestination: "Nessuno",
			/**
			 * ⚠️ Compare solo dove la destinazione è FACOLTATIVA (risparmio,
			 * investimento). Su un trasferimento il campo si spiega da sé; qui no,
			 * e ciò che non si spiega è esattamente il motivo per cui esiste —
			 * senza questa riga l'utente registra il risparmio E il trasferimento,
			 * cioè il doppio conteggio.
			 */
			/** «Sposta su un conto», non «Conto di arrivo»: qui la destinazione è facoltativa (30d). */
			moveTo: "Sposta su un conto",
			destinationHint: "Il denaro si sposta davvero su quel conto, e l'obiettivo avanza lo stesso.",
			repeat: "Ripeti",
			/** #222 — dal pannello di un movimento generato alla sua regola. */
			editRule: "Modifica la ricorrenza",
			/** La regola scrive solo i movimenti futuri: chi ne cambia l'importo non lo vede cambiare qui. */
			editRuleHint: "Le modifiche alla ricorrenza valgono per i prossimi movimenti: questo resta com'è.",
			/**
			 * Al posto delle ricevute con "Ripeti" acceso (#122): una regola non è un
			 * movimento, e prima la foto scelta spariva al salvataggio senza dirlo.
			 */
			receiptsNotOnRule:
				"Le ricevute si allegano ai singoli movimenti, non a una regola ricorrente: aprili dalla lista quando vengono generati.",
			/** Solo con foto IN CODA: un trasferimento non ha scontrino (#122). */
			receiptsNotOnTransfer:
				"Un trasferimento non ha ricevute: le foto scelte non verranno allegate. Le ritrovi tornando a un altro tipo.",
			saveChanges: "Salva modifiche",
			createRecurring: "Crea ricorrenza",
			/**
			 * La regola è salvata, ma il movimento già dovuto non è stato generato
			 * subito (#173). Non è un errore: «Qualcosa è andato storto» spingerebbe
			 * a riprovare, e un secondo «Crea ricorrenza» creerebbe una seconda
			 * regola. Il pannello resta aperto con questa frase e «Chiudi».
			 */
			ruleSavedNotGenerated:
				"Ricorrenza salvata, ma il movimento già dovuto non è stato registrato. Ci riproviamo stanotte; se non riesce, riceverai una notifica.",
			save: "Salva movimento",
			deleteConfirm: "Conferma eliminazione",
		},
		/** «Movimento», non «transazione» (D4, #251): la parola della barra e del titolo. */
		emptyTitle: "Ancora nessun movimento",
		emptyDescription: "Le tue entrate e uscite compariranno qui dal primo movimento.",
		/**
		 * Accanto a «Nuovo movimento» nella lista vuota (30c): chi arriva con uno
		 * storico in banca comincia da lì, non dal primo movimento a mano.
		 */
		importAction: "Importa un estratto conto",
		/**
		 * ⚠️ Voci SEPARATE per la lista vuota CON i filtri attivi.
		 * Riusare quelle sopra diceva "non hai ancora registrato nulla" a chi ha
		 * centinaia di movimenti e ha solo scelto un conto senza spese nel
		 * periodo: un'affermazione falsa che fa dubitare che i dati esistano
		 * ancora. Il difetto c'era già coi filtri tipo/periodo, ma il filtro per
		 * conto lo rende facile da incontrare.
		 */
		emptyFilteredTitle: "Nessun movimento con questi filtri",
		emptyFilteredDescription:
			"Prova ad allargare il periodo, o a scegliere un altro conto o tipo.",
		searchPlaceholder: "Cerca movimenti",
		/**
		 * ⚠️ Era "Tutte", ed è diventato ambiguo aggiungendo il filtro CATEGORIA
		 * (#9): due chip affiancati che dicevano "Tutte" e "Tutte le categorie"
		 * lasciavano indovinare a cosa si riferisse il primo. Il chip non ha
		 * un'etichetta accanto che lo spieghi — è l'etichetta — quindi deve
		 * nominare da sé la propria dimensione.
		 *
		 * La chiave resta `filterAll` perché descrive il RUOLO (l'opzione "tutti"
		 * del filtro tipo), non il testo.
		 */
		filterAll: "Tutti i tipi",
		/** L'opzione "tutte" del filtro categoria (#9). */
		filterAllCategories: "Tutte le categorie",
		/** Svuota il campo di ricerca: il bottone «×» dentro il campo (30c). */
		clearSearch: "Svuota la ricerca",
		/**
		 * La colonna dei filtri sul computer (30c): ogni riga dice la sua
		 * dimensione a sinistra e la scelta a destra.
		 */
		filtersTitle: "Filtri",
		filterNames: {
			period: "Periodo",
			account: "Conto",
			type: "Tipo",
			category: "Categoria",
		},
		/**
		 * Il nome accessibile di un chip: a schermo c'è solo la scelta («30
		 * giorni»), e un lettore di schermo deve sapere quale filtro apre.
		 */
		filterChipLabel: "{name}: {value}",
		/**
		 * ⚠️ "Azzera filtri" e non "Cancella": cancellare suggerisce di perdere
		 * dei dati, e qui non si perde niente — si torna allo stato con cui la
		 * pagina si apre.
		 */
		resetFilters: "Azzera filtri",
		/** Il pulsante in fondo alla lista paginata (#9). */
		loadMore: "Carica altri",
		/**
		 * #148 — rientrando in Movimenti la lista ricordata si mostra subito e si
		 * riaggiorna in sottofondo. Se l'aggiornamento fallisce, le righe a schermo
		 * restano ma vanno dichiarate VECCHIE: presentarle come attuali sarebbe una
		 * lettura fallita travestita da fatto (#124).
		 */
		/*
		 * ⚠️ "Non attuale", non "senza gli ultimi movimenti": dopo un'eliminazione
		 * fatta altrove la copia può contenere righe che NON esistono più, e la
		 * frase deve valere anche per quelle (review della #148).
		 */
		refreshFailed: "Non è stato possibile aggiornare la lista: quella a schermo potrebbe non essere attuale.",
		/**
		 * ⚠️ Parla di quante righe ha GUARDATO, non di quante ne ha trovate.
		 * Cercando, il tetto vale sulle righe scandite e non sulle corrispondenze:
		 * "altri risultati" sarebbe falso proprio quando non ce n'è nemmeno uno.
		 */
		searchScanLimit:
			"La ricerca ha guardato i {n} movimenti più recenti del periodo. Restringi il periodo per cercare più indietro.",
		periods: {
			"7d": "7 giorni",
			"30d": "30 giorni",
			mese: "Questo mese",
			"3m": "3 mesi",
			/** L'anno solare, come il chip «Anno» di Analisi, che apre questa lista (30j). */
			anno: "Quest'anno",
			tutto: "Tutto",
		},
	},

	/** Obiettivi di risparmio (Fase 11). */
	goals: {
		title: "Obiettivi",
		/** Una lettura fallita, detta come tale e non come una lista vuota (#124): vedi `LoadError`. */
		loadError: "Non è stato possibile caricare gli obiettivi.",
		/** Un link vecchio, o un obiettivo eliminato altrove. */
		notFound: "Obiettivo non trovato.",
		/** Sotto il titolo, e in home sotto la barra dei risparmi: lo stesso numero (`progressoTraguardi()`). */
		progress: "{pct}% dei traguardi",
		emptyTitle: "Nessun obiettivo ancora",
		emptyDescription: "Dai un nome e un traguardo a ciò per cui metti via dei soldi.",
		create: "Crea obiettivo",
		/** Il segnaposto del campo facoltativo: nella lista l'assenza non si scrive. */
		noDeadline: "Nessuna scadenza",
		reachedSection: "Raggiunti",
		// Da 1280, accanto alla lista (#261): i movimenti `risparmio` più recenti.
		recentDeposits: "Versamenti recenti",
		noDeposits: "Nessun versamento agli obiettivi, per ora.",
		depositsLoadError: "Non è stato possibile caricare i versamenti.",
		/** "40% di € 3.000", nella didascalia della riga e sotto la barra dell'obiettivo. */
		ofTarget: "{pct}% di {target}",
		/**
		 * `{date}` è il giorno del versamento che ha superato il traguardo, non la
		 * scadenza (#121). ⚠️ Due forme perché l'articolo si accorda col numero:
		 * «il 14 ottobre», ma «l'8 ottobre» e «l'11 ottobre». Sceglie
		 * `reachedOnLabel()` (`lib/goals.ts`).
		 */
		reachedOn: "Raggiunto il {date}",
		reachedOnElided: "Raggiunto l'{date}",
		deadline: "Scadenza: {date}",
		/**
		 * ⚠️ Plurale anche se il numero è un importo: in italiano il verbo si
		 * accorda con la cifra — "manca € 1", "mancano € 2" — ed è la classe di
		 * "Nuova investimento" (Fase 19) e di "il 0%" (24b), che un template
		 * pensato in inglese nasconde. `plural()` sceglie la forma, poi `fill()`
		 * mette `{amount}` già formattato in valuta.
		 */
		remaining: { one: "manca {amount}", other: "mancano {amount}" },
		/** Il vetro dell'obiettivo (30h): l'etichetta che si tocca, e la sua frase (D5). */
		saved: "Risparmiato",
		savedNote: "La somma dei versamenti a questo obiettivo.",
		deposits: "Versamenti",
		emptyDeposits: "Ancora nessun versamento",

		editTitle: "Modifica obiettivo",
		newTitle: "Nuovo obiettivo",
		nameLabel: "Nome",
		namePlaceholder: "Es. Viaggio in Giappone",
		nameRequired: "Inserisci un nome",
		targetLabel: "Traguardo (facoltativo)",
		amountInvalid: "Inserisci un importo valido",
		dateLabel: "Scadenza (facoltativa)",
		/** La «×» nella casella della scadenza. */
		clearDate: "Togli la scadenza",
		iconLabel: "Icona",
		saveChanges: "Salva modifiche",
		saveFailed: "Non è stato possibile salvare l'obiettivo. Riprova.",
		delete: "Elimina obiettivo",
		/** La frase sotto «Elimina obiettivo», prima del tocco: che cosa se ne va. */
		deleteHint: "Con i suoi versamenti. Non si annulla.",
		deleteQuestion: "Eliminare «{name}»?",
		deleteFailed: "Non è stato possibile eliminare l'obiettivo. Riprova.",
		/**
		 * ⚠️ Cosa sparisce, detto PRIMA della conferma (#117). La conferma diceva
		 * solo "Conferma eliminazione", mentre si cancellano tutti i versamenti —
		 * e con loro cambiano i saldi dei conti da cui e verso cui erano andati.
		 * `{amount}` è `saved_amount`, lo stesso numero che il vetro mostra.
		 */
		deleteImpact: {
			zero: "Non ci sono versamenti da cancellare.",
			one: "Verrà cancellato anche {n} versamento, per {amount}: i saldi dei conti tornano come se non fosse mai stato fatto.",
			other: "Verranno cancellati anche {n} versamenti, per {amount} in tutto: i saldi dei conti tornano come se non fossero mai stati fatti.",
		},
		/** Se il conteggio non si legge: vera comunque, perché non ha numeri. */
		deleteImpactUnknown:
			"Verranno cancellati anche tutti i versamenti verso questo obiettivo e le regole ricorrenti che lo alimentano: i saldi dei conti tornano come se i versamenti non fossero mai stati fatti.",
		deleteImpactRules: {
			one: "Verrà eliminata anche la regola ricorrente che lo alimenta.",
			other: "Verranno eliminate anche le {n} regole ricorrenti che lo alimentano.",
		},
	},

	investments: {
		title: "Investimenti",
		/** Una lettura fallita, detta come tale e non come una lista vuota (#124): vedi `LoadError`. */
		loadError: "Non è stato possibile caricare gli investimenti.",
		emptyTitle: "Nessun investimento ancora",
		/** Con un conto scelto: «ancora» era falso per chi ne ha su un altro conto (30i). */
		emptyTitleAccount: "Nessun investimento su questo conto",
		/** ⚠️ Cita il nome del tipo: arriva da `t.transactionTypes.investimento.label`. */
		emptyDescription: "Registra un movimento di tipo {type}: qui vedrai quanto hai versato e dove.",
		/**
		 * ⚠️ Mai «valore» né «portafoglio»: Seichi non ha quotazioni, e questo
		 * numero è la somma di quanto hai versato meno quanto hai ripreso (#52).
		 */
		capital: "Capitale versato",
		capitalNote: "Gli acquisti meno le vendite: non il valore di mercato, che Seichi non conosce.",
		/** Il numero di «Investimenti» in home: i soli acquisti, senza togliere le vendite. */
		monthlyPurchases: "Acquisti di questo mese {amount}",
		/** Sotto una posizione negativa: senza, il «−» sembra un errore dell'app. */
		negativeNote: "Hai venduto per più di quanto hai versato: la differenza è guadagno.",
		positions: "Posizioni",
		/**
		 * ⚠️ Un'altra divisione dello stesso capitale, non un sinonimo di
		 * «Posizioni»: una posizione è una categoria, e può mescolare più asset
		 * (#61). Due titoli diversi perché i numeri sono diversi.
		 */
		byTypeTitle: "Per tipologia",
		/** Gli ultimi movimenti dei due tipi, accanto al capitale che sommano (30i). */
		recent: "Acquisti e vendite",
		recentLoadError: "Non è stato possibile caricare gli acquisti.",
		noRecent: "Nessun acquisto e nessuna vendita, per ora.",
		/** Tipologie: le chiavi sono i valori di transactions.investment_type. */
		types: {
			etf: "ETF",
			azioni: "Azioni",
			obbligazioni: "Obbligazioni",
			crypto: "Crypto",
			altro: "Altro",
		},
	},

	analytics: {
		title: "Analisi",
		loadError: "Non è stato possibile caricare le analisi.",
		/**
		 * ⚠️ "Flusso", non più "Flusso netto" — ed è la stessa parola della home
		 * (`t.home.flowTitle`) perché è **lo stesso identico numero**, calcolato
		 * dalla stessa `flussoDaTotali()`.
		 *
		 * Fino alla 20a i due valori DIVERGEVANO — `/analisi` sottraeva anche
		 * risparmi e investimenti — e due nomi diversi erano coerenti con due cose
		 * diverse. La review della 20a ha allineato i numeri, e **così facendo ha
		 * reso i due nomi un difetto**: vale la regola già scritta per i conti,
		 * *stesso titolo o lo stesso numero ne avrebbe due*. "Netto" non aggiunge
		 * nulla — la formula è identica — e suggeriva una terza grandezza che non
		 * esiste.
		 *
		 * È il gemello della regola già registrata per la 20a: *correggere un
		 * numero può rendere falsa l'etichetta che lo descriveva*. Qui l'etichetta
		 * non è diventata falsa, è diventata **superflua e divergente** — e si
		 * scopre solo mettendo le due schermate una accanto all'altra.
		 */
		netFlow: "Flusso",
		/**
		 * Dopo «Flusso ·» nel vetro, e titolo del report con la maiuscola. Il mese e
		 * l'anno li scrive `Intl`.
		 *
		 * ⚠️ «tutto lo storico», non «tutto» come il chip: su un foglio stampato,
		 * letto senza lo schermo intorno, «Tutto» non dice tutto DI COSA.
		 */
		flowPeriods: {
			settimana: "ultimi 7 giorni",
			tutto: "tutto lo storico",
		},
		/**
		 * Al posto del confronto, quando prima del periodo non c'è alcun movimento
		 * (#121): «+ € 900 rispetto all'anno scorso» a chi l'anno scorso non usava
		 * Seichi sarebbe falso.
		 */
		firstPeriod: {
			settimana: "La tua prima settimana",
			mese: "Il tuo primo mese",
			anno: "Il tuo primo anno",
		},
		/**
		 * Dopo la differenza in denaro: «+ € 333,68 rispetto…» (D25). Mese e
		 * anno sono IN CORSO, quindi il confronto è a parità di giorni: dal 1° a
		 * oggi contro lo stesso tratto del periodo prima. La settimana sono due
		 * finestre intere di sette giorni.
		 */
		compareTo: {
			settimana: "rispetto ai 7 giorni prima",
			mese: "rispetto allo stesso periodo del mese scorso",
			anno: "rispetto allo stesso periodo dell'anno scorso",
		},
		tabs: {
			settimana: "Settimana",
			mese: "Mese",
			anno: "Anno",
			tutto: "Tutto",
		},
		legendIncome: "Entrate",
		/**
		 * ⚠️ "Uscite", NON "Uscite totali".
		 *
		 * La serie contiene `spesa` + `abbonamento`, non tutto ciò che non è
		 * entrata: risparmi e investimenti ne sono fuori, perché con i conti quel
		 * denaro è spostato, non speso (Fase 20a). "Totali" era vero prima di
		 * quella correzione e falso dopo — la stessa parola di troppo di "spese
		 * totali" nella 17a, prodotta questa volta *rendendo il calcolo più
		 * corretto*: correggere un numero può rendere falsa l'etichetta che lo
		 * descriveva.
		 */
		legendExpenses: "Uscite",
		/** Il titolo del grafico, e accanto che cosa è ogni colonna (30j). */
		trendTitle: "Entrate e uscite",
		trendUnit: {
			settimana: "giorno per giorno",
			mese: "ultimi sei mesi",
			anno: "mese per mese",
			tutto: "anno per anno",
		},
		/** Una coppia di colonne letta da uno screen reader: «Novembre: entrate € 2.150,00, uscite € 806,32». */
		columnLabel: "{name}: entrate {income}, uscite {expenses}",
		spendingByCategory: "Spese per categoria",
		/** Sotto le prime cinque, finché non si apre il resto: come i budget in Movimenti. */
		showAllCategories: "Mostra tutte le categorie",
		/**
		 * Sotto il titolo delle categorie (#168): che cos'è la cifra a destra di ogni
		 * riga. Le finestre sono quelle di `compareTo`, le stesse del flusso.
		 */
		categoryCompare: "In più o in meno {compare}",
		/** Al posto di «€ 0,00», che accanto a un importo sembrerebbe una spesa. */
		categorySame: "Come prima",
		/** Il calendario del mese (#168): le sole spese, come le categorie. */
		dailySpending: "Spese giorno per giorno",
		/** Un giorno letto da uno screen reader: «Martedì 24 novembre: € 61,30». */
		dayLabel: "{day}: {amount}",
		/** La legenda dell'intensità: «Meno ▢▢▢▢ Più». */
		heatLess: "Meno",
		heatMore: "Più",
		/**
		 * ⚠️ L'etichetta al centro del donut: **"Spese", non "Uscite"**.
		 *
		 * Il donut somma le sole transazioni `spesa`, mentre in quest'app
		 * **"uscite" significa deliberatamente l'insieme più largo** — spese PIÙ
		 * abbonamenti — ed è la parola scelta dalla 20a proprio per non far
		 * sparire l'affitto da un totale (*«uscite», non «spese», perché comprende
		 * gli abbonamenti*).
		 *
		 * Prima c'era `t.types.spesa`, che in italiano rende "Uscite": il grafico
		 * diceva quindi la parola larga sopra il numero stretto. Invisibile finché
		 * niente le stava accanto; il report della 23b ha messo su uno stesso
		 * foglio una card «Uscite € 785,30» e un donut «Uscite € 733,40» — la
		 * differenza sono esattamente i 51,90 di abbonamenti.
		 *
		 * È il gemello della regola già scritta per la #9: *aggiungere un elemento
		 * accanto a un testo può rendere quel testo ambiguo senza toccarlo.*
		 */
		spendingLabel: "Spese",
		/** Un periodo senza spese, al posto delle categorie: "Nessuna spesa questo mese". */
		noSpending: "Nessuna spesa {window}",
		/** La finestra dentro quella frase. */
		windows: {
			settimana: "questa settimana",
			mese: "questo mese",
			anno: "quest'anno",
			/**
			 * ⚠️ Senza questa voce la ciambella ripiegava su `mese`, e sotto
			 * l'intestazione "Tutto lo storico" compariva "Nessuna spesa questo
			 * mese". Una frase FALSA — e sul report finisce stampata e archiviata.
			 */
			tutto: "in tutto lo storico",
		},

		/**
		 * Scorciatoia verso /impostazioni/ricorrenti (issue #86, chiesto usando
		 * l'app): le spese per categoria qui sopra escludono gli abbonamenti
		 * (sono uscite fisse, non spese variabili), e senza un collegamento da
		 * qui l'unico modo di scoprire "quali abbonamenti ho e quanto mi
		 * costano" è sapere che la gestione vive nelle impostazioni. Non
		 * ripete l'elenco (già in `RecurringManager`): solo il totale e un link.
		 */
		/**
		 * ⚠️ «di questo mese» sta nel titolo (#121): la riga vive sotto i chip
		 * Settimana, Anno e Tutto, ma la cifra è SEMPRE il mese corrente.
		 */
		fixedOutflowsTitle: "Uscite fisse di questo mese",
		/** Con un conto selezionato la pagina è filtrata, la card no: lo dice. */
		fixedOutflowsAllAccounts: "Su tutti i conti",
		/** ⚠️ "Uscite fisse" da solo non dice DI COSA — chiesto usando l'app.
		 *  Stessa frase di `t.recurring.emptyDescription`, per riconoscibilità:
		 *  è la stessa lista, vista da due porte diverse. */
		fixedOutflowsHint: "Abbonamenti e pagamenti pianificati",

		/** Il report stampabile — Fase 23b. */
		report: {
			/** Sul foglio, e il comando di /analisi che lo apre. */
			title: "Report",
			print: "Stampa",
			/**
			 * ⚠️ La data di generazione sta SUL foglio, e non è decorazione: un
			 * report stampato sopravvive alla schermata che lo ha prodotto, e senza
			 * una data non si distingue quello di agosto da quello di settembre —
			 * che è esattamente la domanda che ci si pone rileggendolo mesi dopo.
			 */
			generatedOn: "generato il {date}",
			/**
			 * ⚠️ NON si riusa `t.home.flowExplain`, benché il numero sia lo stesso.
			 * Quella frase finisce con "per i saldi, scorri →", che su un foglio di
			 * carta non vuol dire niente: non c'è un carosello da scorrere. Stessa
			 * cifra e stessa spiegazione, parole diverse perché il supporto è
			 * diverso — ed è l'unico motivo legittimo per non condividere una voce.
			 */
			flowExplain: "entrate meno uscite del periodo — non è il saldo dei tuoi conti",
			trendTitle: "Andamento",
		},
	},

	/** Budget (Fase 17a). */
	/**
	 * Allegati / ricevute (Fase 22, issue #36).
	 *
	 * ⚠️ "Ricevute" e non "Allegati" nel titolo visibile: è la parola con cui
	 * l'utente cerca la funzione. "Allegato" descrive il MECCANISMO — un file
	 * appeso a un record — e resta nei nomi tecnici; "ricevuta" descrive la cosa
	 * che fotografi. È la stessa distinzione già fatta fra "giacenza" e
	 * "investito": il nome segue chi legge, non chi implementa.
	 */
	attachments: {
		title: "Ricevute",
		add: "Aggiungi ricevuta",
		/** ⚠️ `{max}` viene da `ATTACHMENT_MAX_BYTES`, mai scritto a mano qui. */
		hint: "JPG, PNG o WebP · massimo {max} MB",
		/** Il conteggio accanto al movimento nella lista. */
		count: { one: "{n} ricevuta", other: "{n} ricevute" },
		remove: "Rimuovi",
		open: "Apri a schermo intero",
		/** Il nome del visore a schermo intero (#165), e l'`alt` della sua immagine. */
		viewer: "Ricevuta",
		uploading: "Caricamento…",
		/** Mostrato al posto dell'anteprima quando il file non è più nel bucket. */
		missing: "File non disponibile",
		errors: {
			tooLarge: "L'immagine supera {max} MB. Scegline una più leggera.",
			notSaved: "Non è stato possibile allegare la ricevuta a questo movimento.",
			/**
			 * ⚠️ Lettura e rimozione hanno frasi PROPRIE (#120). Prima una lettura
			 * rifiutata dal server lasciava il picker su "Caricamento…" per sempre,
			 * e una rimozione rifiutata non diceva niente: la ricevuta restava a
			 * schermo come se il tocco non fosse arrivato. Una RETE caduta invece
			 * non rifiuta (`useOffline`, Fase 25): lì "Caricamento…" è la verità.
			 */
			loadFailed: "Non è stato possibile caricare le ricevute. Riprova.",
			removeFailed: "Non è stato possibile rimuovere la ricevuta. Riprova.",
		},
	},

	budget: {
		/**
		 * La riga del limite in Impostazioni (30f): la parola del glossario nel
		 * titolo, e «al mese» sotto. «Solo spese variabili» non serve più: lo dice
		 * il titolo.
		 */
		variableSpending: "Spese variabili",
		limitPerMonth: "Limite al mese",
		/** Il campo vuoto significa "nessun limite", che è diverso da "limite zero". */
		none: "Nessuno",
		limitAriaLabel: "Limite al mese delle spese variabili",
		/** Le parole del glossario: «Uscite fisse», mai «previste». La frase si apre col tocco (D5). */
		fixedOutflows: "Uscite fisse",
		fixedOutflowsNote: "Gli abbonamenti di questo mese, già registrati e ancora da generare. Restano fuori dal limite.",
		amountMustBePositive: "Inserisci un importo maggiore di zero",
		/**
		 * ⚠️ Senza `{reason}` dalla #124: il motivo era il testo grezzo di Postgres
		 * o di un'eccezione, in inglese. Ora resta nel log del server.
		 */
		readFailed: "Non è stato possibile leggere il budget. Riprova.",
		/**
		 * ⚠️ Una SCRITTURA fallita deve dirlo quanto una lettura. Senza, il tocco
		 * sul suggerimento non faceva niente e non spiegava perché — e un gesto
		 * muto si legge come «il comando non esiste», non come «è rotto».
		 */
		saveFailed: "Non è stato possibile salvare il budget. Riprova.",

		/**
		 * ⚠️ «Disponibile», mai «stipendio meno uscite fisse»: l'app non sa quale
		 * `entrata` sia lo stipendio, quindi il numero è la somma di TUTTE le
		 * entrate del mese. Vedi `getAvailableThisMonth()`.
		 */
		available: "Disponibile",
		availableNote: "Le entrate del mese meno le uscite fisse.",
		/**
		 * ⚠️ Compare quando il mese non ha ancora entrate registrate, ed è il caso
		 * NORMALE nei primi giorni: senza questa riga «− € 52» si legge come un
		 * buco nei conti invece che come «lo stipendio non è ancora arrivato».
		 * Un numero vero che si fa capire male è il difetto che questa fase
		 * esiste per non commettere.
		 */
		availableNoIncome: "Nessuna entrata registrata questo mese",
		/**
		 * Il suggerimento per il limite globale, rimandato qui dalla 17a.
		 * ⚠️ È un TETTO, non una raccomandazione: quanto puoi spendere in spese
		 * variabili senza intaccare il mese. Nessuna percentuale di metodo — il
		 * 50/30/20 non è calcolabile onestamente su questa tassonomia.
		 */
		useAvailable: "Usa il disponibile come limite: {amount}",
		useAvailableHint: "Quanto resta dopo le uscite fisse. È un tetto, non un consiglio.",

		/** Intestazione neutra: la finestra temporale la porta ogni card. */
		sectionTitle: "Budget",
		/**
		 * Nome del budget globale sulla card.
		 * ⚠️ "variabili" e mai "totali": affitto e utenze sono categorie
		 * `abbonamento` e restano fuori dal limite.
		 */
		variableExpenses: "Spese variabili",
		/** "del mese" va detto qui: l'intestazione non porta più l'arco temporale. */
		/**
		 * ⚠️ "USCITE fisse", non solo "fisse": la forma breve aveva perso il
		 * sostantivo e la riga si leggeva "fisse del mese € 52" — fisse cosa? È la
		 * stessa classe di "Tutte" accanto a "Tutte le categorie" nella barra
		 * filtri (#9): un testo che sta da solo deve nominare la propria dimensione,
		 * perché non ha un'etichetta accanto che lo spieghi.
		 *
		 * "del mese" resta perché senza quella parola la cifra non avrebbe un arco
		 * temporale — l'intestazione della sezione è neutra ("Budget") dalla 17a.
		 */
		fixedThisMonth: "uscite fisse del mese {amount}",
		/**
		 * ⚠️ Compare SOLO con un filtro conto attivo, e dice un ambito diverso.
		 *
		 * Un budget è un limite su una CATEGORIA, non su un conto: "€ 400 per la
		 * spesa" non si divide fra contanti e carta. Filtrarlo per conto
		 * inventerebbe budget per-conto che nessuno ha impostato; nasconderlo
		 * toglierebbe di vista i budget a chi filtra. Resta, e lo dichiara — la
		 * stessa mossa già fatta sulla FlowCard e su /analisi.
		 */
		acrossAllAccounts: "Su tutti i conti: il budget non appartiene a un conto.",
		/**
		 * La coda della riga di un budget (30c), dopo la cifra spesa: «€ 265,40
		 * di € 300», e oltre il limite «€ 131,50, sforato di € 11,50». Lo spazio
		 * e la virgola iniziali sono parte della frase: la cifra spesa sta
		 * davanti, in un altro inchiostro.
		 */
		ofLimit: " di {amount}",
		overBy: ", sforato di {amount}",
		/** Con più di tre budget se ne vedono tre (30c): il resto si apre qui. */
		showAll: "Mostra tutti i budget",
	},

	/**
	 * Il coach (Fase 24b).
	 *
	 * ⚠️ Sono tutte stringhe di INTERFACCIA — cornice — e per questo stanno qui.
	 * È il chiarimento che il criterio *«nessuna stringa fuori dai dizionari»*
	 * richiedeva: in 24b non esiste testo generato. Arriverà nella 24c, e quello
	 * sarà un **dato**, non una stringa: si conserva nel database coi segnaposto
	 * e non si traduce a posteriori.
	 */
	coach: {
		/** ⚠️ La bolla non è un fumetto di chat finché non c'è una tastiera (24c). */
		bubbleLabel: "Apri il coach",
		title: "Coach",
		subtitle: "Quello che dicono i tuoi numeri",
		close: "Chiudi",
		loading: "Sto guardando i tuoi numeri…",
		readFailed: "Non riesco a leggere i tuoi numeri. Riprova fra poco.",
		/** ⚠️ Dice cosa si può fare ORA: toccare, non scrivere. */
		hint: "Tocca una domanda",
		/**
		 * ⚠️ Compare SOLO con un filtro conto attivo sulla home, e dichiara un
		 * ambito diverso da quello della pagina sotto.
		 *
		 * La bolla galleggia su una home che può essere filtrata per conto, ma il
		 * coach guarda tutto: i budget valgono su tutti i conti per costruzione
		 * (17a), le uscite fisse arrivano dalle regole ricorrenti e il disponibile
		 * deve coincidere con quello della card in impostazioni. Filtrarlo
		 * spezzerebbe tutte e tre. Senza dirlo, invece, la home direbbe «Flusso
		 * € 120» e il coach un altro numero sotto la stessa parola: è la stessa
		 * mossa già fatta per i budget con `acrossAllAccounts`.
		 */
		acrossAccounts: "Questi numeri valgono su tutti i conti, non solo su quello selezionato.",
		opening: {
			available:
				"Questo mese hai incassato {income} e hai {fixed} di uscite fisse previste: ti restano {available} per le spese variabili.",
			/**
			 * ⚠️ Compare solo se qualcosa è già stato speso. Senza questa riga,
			 * «ti restano {available}» promette un margine intatto a chi se l'è già
			 * mangiato: `available` è entrate − uscite fisse e non sottrae le spese
			 * variabili.
			 */
			alreadySpent: "Di spese variabili ne hai già fatte {spent}.",
			/** ⚠️ All'inizio del mese è il caso NORMALE, non un buco nei conti. */
			availableNoIncome:
				"Questo mese non hai ancora registrato entrate, mentre di uscite fisse ne sono previste {fixed}. Il quadro si chiarisce quando arriva il primo incasso.",
			/**
			 * ⚠️ Il terzo ramo (#121): entrate registrate ma più basse delle uscite
			 * fisse. Senza, la frase diceva «ti restano − € 1.180,00 per le spese
			 * variabili» — un margine negativo enunciato come un margine. `{gap}` è
			 * la differenza in positivo.
			 */
			availableShort:
				"Questo mese hai incassato {income}, ma le uscite fisse previste sono {fixed}: le superano di {gap}.",
			/**
			 * ⚠️ La percentuale sta fra parentesi, e NON dopo un articolo.
			 *
			 * «cioè il {pct}%» si rompe da sola in italiano: l'articolo cambia col
			 * numero che segue — *il* 4%, *l'*8%, *lo* 0% — e il segnaposto non lo
			 * sa. È la stessa classe di «Nuova investimento» (Fase 19), e come
			 * quella **in inglese non esiste**: è esattamente il motivo per cui un
			 * template pensato in inglese la nasconde. Si chiude togliendo la
			 * costruzione, non irrobustendola.
			 */
			savingsRate:
				"Fra risparmi e investimenti stai mettendo da parte {amount} su {income} entrati ({pct}%).",
			/**
			 * ⚠️ Con zero da parte la frase precedente direbbe «stai mettendo da
			 * parte € 0,00, cioè lo 0%»: un non-fatto travestito da osservazione.
			 * Un coach che nota il nulla e lo dice come se fosse un dato smette di
			 * essere creduto.
			 */
			savingsRateNone:
				"Questo mese non hai ancora messo niente da parte, né in risparmi né in investimenti.",
			/**
			 * ⚠️ «Finora» e «l'intero mese scorso» non sono ornamenti: la frase
			 * confronta un mese PARZIALE con uno INTERO, e senza dirlo il primo del
			 * mese sembrerebbe un crollo. L'asimmetria si dichiara, non si nasconde
			 * dietro una soglia arbitraria tipo «solo dopo il quindici».
			 */
			flowSoFar: "Finora il flusso del mese è {flow}, contro {previous} dell'intero mese scorso.",
		},
		questions: {
			available: "Quanto mi resta?",
			budget: "Come vanno i budget?",
			goals: "A che punto sono gli obiettivi?",
			fixed: "Quanto pesano le uscite fisse?",
		},
		answers: {
			available:
				"Entrate {income} meno uscite fisse previste {fixed}: restano {available}. Di spese variabili ne hai già fatte {spent}.",
			availableNoIncome:
				"Senza entrate registrate non c'è ancora un disponibile da calcolare: per ora ci sono solo {fixed} di uscite fisse previste.",
			/** ⚠️ Vedi `opening.availableShort`. */
			availableShort:
				"Entrate {income} meno uscite fisse previste {fixed}: mancano {gap}. Di spese variabili ne hai già fatte {spent}.",
			budgetNone:
				"Non hai impostato nessun limite. Quello globale si mette nelle impostazioni, quelli per categoria nel form della categoria.",
			budgetGlobal: "Sul limite globale hai speso {spent} di {amount}.",
			budgetOver: "Hai superato il limite su: {names}.",
			budgetNear: "Ti stai avvicinando al limite su: {names}.",
			budgetOk: "Nessuna categoria è vicina al suo limite.",
			goalsNone: "Non hai obiettivi di risparmio attivi.",
			goalsNoTarget: "I tuoi obiettivi non hanno un traguardo impostato: da parte hai {amount}.",
			goalsAllDone: "Hai raggiunto tutti i tuoi obiettivi.",
			goalsClosest: "Il più vicino è {name}: {saved} di {target}, ne mancano {missing}.",
			/** ⚠️ Percentuale fra parentesi: vedi la nota su `savingsRate`. */
			fixed:
				"Le uscite fisse previste sono {fixed} su {income} entrati questo mese ({pct}%).",
			fixedNoIncome:
				"Le uscite fisse previste sono {fixed}. Senza entrate registrate, dirne il peso non significherebbe niente.",
		},
	},

	/**
	 * Stato del job giornaliero (issue #47).
	 *
	 * ⚠️ Il testo dice **cosa non funziona per l'utente**, non come si chiama il
	 * meccanismo: "job", "cron" e "pg_cron" non compaiono. Chi legge vuole sapere
	 * che i movimenti ricorrenti non vengono registrati, non quale processo è
	 * fermo — quello sta nella issue.
	 */
	jobHealth: {
		/**
		 * ⚠️ Due varianti annidate per AMBITO (`DailyJobScope`), non un testo solo.
		 * Quando fallisce il passo delle notifiche i movimenti ricorrenti SONO
		 * stati registrati: dire comunque che non lo sono è una dichiarazione
		 * falsa sui dati finanziari dell'utente. La versione precedente ne aveva
		 * una sola e la usava per entrambi i guasti.
		 */
		recurring: {
			/** Riga in /impostazioni. Compare SOLO quando c'è un problema. */
			rowLabel: "Automazioni ferme",
			/** Titolo dell'avviso in cima a /impostazioni/ricorrenti. */
			title: "I movimenti ricorrenti non vengono registrati",
			/**
			 * ⚠️ L'ultima frase dev'essere azionabile DA CHI LEGGE. Qui c'era
			 * "Controlla lo stato del database": un'istruzione per lo sviluppatore,
			 * data a un utente che non ha né database né credenziali — e per giunta
			 * l'unica cosa concreta dell'intero avviso.
			 */
			hint: "I movimenti pianificati potrebbero non comparire e i totali essere incompleti. Nel frattempo puoi inserirli a mano.",
		},
		notifications: {
			rowLabel: "Avvisi non aggiornati",
			title: "Alcuni avvisi potrebbero mancare",
			/** Rassicura sulla parte che NON è compromessa: è tutto il punto. */
			hint: "I tuoi movimenti sono registrati correttamente: a non essere stati generati sono gli avvisi su budget e obiettivi.",
		},
		/**
		 * `{when}` è già una frase relativa ("2 giorni fa") prodotta da
		 * `formatRelativeTime`: qui non si compone una data a mano.
		 */
		lastOk: "Ultimo controllo riuscito: {when}.",
		/**
		 * Il caso peggiore: nessuna traccia di alcuna esecuzione.
		 *
		 * ⚠️ Era codice morto finché il seme `installed` veniva contato come
		 * esecuzione riuscita — cioè finché lo stato che questa frase descrive era
		 * l'unico irraggiungibile. Vedi `20260811_job_health_fixes.sql`.
		 */
		never: "Non risulta alcuna esecuzione.",
		/** Il job ha girato ma un passo è fallito: diverso da "non ha girato". */
		withError: "L'ultima esecuzione è terminata con un errore.",
	},

	/**
	 * Cadenze delle regole ricorrenti (Fase 14).
	 * `label` nel selettore, `recur` sulle card ("Ogni mese").
	 */
	frequencies: {
		settimanale: { label: "Settimanale", recur: "Ogni settimana" },
		mensile: { label: "Mensile", recur: "Ogni mese" },
		annuale: { label: "Annuale", recur: "Ogni anno" },
	},

	/** Periodi di budget (Fase 17a). */
	budgetPeriods: {
		settimanale: { label: "Settimanale", suffix: "/ settimana", window: "questa settimana" },
		mensile: { label: "Mensile", suffix: "/ mese", window: "questo mese" },
		annuale: { label: "Annuale", suffix: "/ anno", window: "quest'anno" },
	},

	/**
	 * La scelta dell'icona (#147). I NOMI delle icone non stanno qui: vedi
	 * `dictionaries/icons.ts`, che pesa solo dove il selettore si può aprire.
	 */
	icons: {
		all: "Tutte le icone",
		title: "Scegli un'icona",
		search: "Cerca",
		searchPlaceholder: "Es. palestra, gatto, treno",
		clearSearch: "Svuota la ricerca",
		noResults: "Nessuna icona per «{query}»",
		results: { one: "{n} icona trovata", other: "{n} icone trovate" },
	},

	/** Gestione delle categorie (Fase 13). */
	categories: {
		/** Una lettura fallita, detta come tale e non come una lista vuota (#124): vedi `LoadError`. */
		loadError: "Non è stato possibile caricare le categorie.",
		/** Il titolo del motivo per cui una categoria non si può eliminare. */
		inUseTitle: "Categoria in uso",
		checkFailed: "Non è stato possibile controllare se la categoria è in uso. Riprova.",

		editTitle: "Modifica categoria",
		newTitle: "Nuova categoria",
		nameLabel: "Nome",
		namePlaceholder: "es. Palestra",
		nameRequired: "Inserisci un nome",
		typeLabel: "Tipo",
		iconLabel: "Icona",
		saveChanges: "Salva modifiche",
		create: "Crea categoria",

		budgetLabel: "Limite di budget (facoltativo)",
		/** Il nome del gruppo settimanale / mensile / annuale, per lo screen reader. */
		budgetPeriod: "Periodo del limite",
		budgetPlaceholder: "es. 250",
		budgetMustBePositive: "Il limite di budget deve essere un importo maggiore di zero",
		budgetHintExisting:
			"Svuota il campo per togliere il limite: i periodi passati restano com'erano.",
		budgetHintNew: "Lascia vuoto per non impostare nessun limite.",
		/**
		 * La lettura del budget fallita (#122). Prima il campo restava vuoto, cioè
		 * "nessun limite": una lettura fallita travestita da fatto — e cambiando il
		 * tipo la lapide non veniva scritta, perché il budget sembrava non esserci.
		 */
		budgetReadFailed:
			"Non è stato possibile leggere il limite di budget di questa categoria. Chiudi e riapri per riprovare.",
	},

	/** Transazioni ricorrenti (Fase 14). */
	recurring: {
		/** La risposta si è persa, la regola no, e intanto i dati sono cambiati (#366). */
		alreadySaved:
			"Questa ricorrenza è già salvata, con i dati di prima. Per cambiarla, chiudi e aprila da Impostazioni, Ricorrenti.",
		/** Una lettura fallita, detta come tale e non come una lista vuota (#124): vedi `LoadError`. */
		loadError: "Non è stato possibile caricare i pagamenti ricorrenti.",
		emptyTitle: "Nessun pagamento ricorrente",
		emptyDescription:
			"I tuoi abbonamenti e pagamenti pianificati appariranno qui non appena ne aggiungerai uno.",
		addAction: "Aggiungi ricorrente",
		/**
		 * ⚠️ Forme plurali, non una ternaria `n === 1 ? … : …` nel componente.
		 * Quella funziona in italiano e in inglese per caso: le categorie plurali
		 * sono una proprietà della lingua, e `plural()` le chiede a `Intl`.
		 */
		count: {
			one: "{n} pagamento pianificato",
			other: "{n} pagamenti pianificati",
		},
		paused: "in pausa",
		pause: "pausa",
		resume: "riprendi",
		edit: "modifica",
		delete: "elimina",
		/**
		 * ⚠️ Dice il RIMEDIO, non solo il divieto (#117). Pausa → archivia il conto
		 * → riprendi aggirava il rifiuto di `setAccountArchived`, e il job tornava
		 * a scrivere su un conto escluso da ogni totale. La via d'uscita è quella
		 * che la 20b ha aperto apposta: cambiare il conto della regola.
		 */
		resumeArchivedAccount:
			"Il conto di questa regola è archiviato. Cambia il conto da \"modifica\", poi riprendila.",
		toggleFailed: "Non è stato possibile aggiornare la regola. Riprova.",
		deleteFailed: "Non è stato possibile eliminare la regola. Riprova.",

		editTitle: "Modifica ricorrenza",
		amount: "Importo",
		category: "Categoria",
		noCategory: "Nessuna categoria",
		frequency: "Frequenza",
		nextDate: "Prossima data",
		description: "Descrizione",
		descriptionPlaceholder: "Opzionale",
		saveChanges: "Salva modifiche",
	},

	/** Gestione account e sicurezza (Fase 16). */
	account: {
		profile: {
			uploading: "Caricamento in corso…",
			replacePhoto: "Sostituisci la foto",
			uploadPhoto: "Carica una foto",
			/**
			 * ⚠️ `{max}` viene dal MAX_BYTES del componente invece di essere scritto
			 * a mano. CLAUDE.md elenca già quattro punti da allineare quando quel
			 * limite cambia (server action, bucket, AVATAR_MAX_BYTES, UI): due
			 * stringhe cablate per lingua ne avrebbero aggiunti altri due.
			 */
			photoHint: "JPG, PNG o WebP — massimo {max} MB",
			removePhoto: "Rimuovi foto",
			imageTooLarge: "L'immagine non può superare {max} MB",
			uploadFailed: "Caricamento non riuscito. Riprova.",
			removeFailed: "Rimozione non riuscita. Riprova.",
			saveFailed: "Salvataggio non riuscito. Riprova.",
			nameSection: "Nome",
			namePlaceholder: "Come vuoi essere chiamato",
			nameUpdated: "Nome aggiornato",
		},

		email: {
			confirmIdentity: "Conferma la tua identità",
			currentEmail: "Email attuale",
			password: "Password",
			verifying: "Verifica…",
			newEmailIntro: "Inserisci la tua nuova email",
			newEmailPlaceholder: "Nuova email",
			sendRequest: "Invia richiesta",
			sending: "Invio…",
			sentTitle: "Controlla la tua email",
			sentDescription:
				"Ti abbiamo inviato un link di conferma. Per sicurezza Supabase può chiedere la conferma anche dalla casella attuale: il cambio diventa effettivo solo dopo.",
			/**
			 * L'action è fallita senza rispondere (#341): può avere agito o no, e le
			 * due frasi non lo affermano.
			 */
			verifyNoAnswer: "Il servizio non ha risposto. Riprova fra qualche minuto.",
			requestNoAnswer:
				"Il servizio non ha risposto: non sappiamo se la richiesta è partita. Controlla la posta e, se non trovi il link, riprova.",
		},

		password: {
			current: "Password attuale",
			new: "Nuova password",
			confirm: "Conferma nuova password",
			update: "Aggiorna password",
			updating: "Aggiornamento…",
			updatedTitle: "Password aggiornata",
			noAnswer:
				"Il servizio non ha risposto: non sappiamo se la password è cambiata. Se quella attuale non viene più accettata, vale la nuova.",
		},

		/** Testo delle password, condiviso con il recupero pre-login. */
		passwordCommon: {
			show: "Mostra password",
			hide: "Nascondi password",
			tooShort: "La password deve essere di almeno {min} caratteri",
			mismatch: "Le password non corrispondono",
			/** Indicizzate dal punteggio 0–3 di `scorePassword`. */
			strength: {
				0: "troppo corta",
				1: "sicurezza bassa",
				2: "sicurezza media",
				3: "sicurezza alta",
			},
		},

		delete: {
			warning:
				"Questa azione è permanente. Perderai per sempre movimenti, obiettivi, categorie e regole ricorrenti — tutto. Non è possibile recuperare i dati dopo l'eliminazione.",
			typeEmail: "Digita il tuo indirizzo email per confermare",
			/** Non contiene l'indirizzo: scriverlo qui ridurrebbe la conferma a un copia-incolla. */
			emailPlaceholder: "il tuo indirizzo email",
			deleteForever: "Elimina definitivamente",
			deleting: "Eliminazione…",
			noAnswer: "Il servizio non ha risposto: non sappiamo se l'account è stato eliminato. Riprova fra qualche minuto.",
		},

		/** Accanto al bottone di password, email ed eliminazione (#341). */
		offline: {
			/** Toccato senza rete: non è partito niente, né partirà da sé. «Qui», perché l'avviso
			 *  «Sei offline» dice che ciò che si salva aspetta. */
			needed: "Qui serve la connessione. Riprova quando torna la rete.",
			/** La rete è caduta a richiesta partita: al ritorno la ripete Next. */
			dropped: "La connessione è caduta. Appena torna, riproviamo noi.",
		},
	},

	/** Menu che si apre dal gruppo avatar+nome in home (Fase 18). */
	profileMenu: {
		settings: "Impostazioni",
		signOut: "Esci",
	},

	/** Gli avvisi sul telefono (#167): la pagina di Impostazioni e le frasi che arrivano. */
	push: {
		title: "Notifiche",
		/** Il valore della riga in Preferenze. */
		on: "Attive",
		off: "Spente",
		blocked: "Bloccate",
		/** «Dispositivo» e non «telefono»: la pagina si apre anche su un computer. */
		thisDevice: "Su questo dispositivo",
		switchLabel: "Notifiche su questo dispositivo",
		offHint: "Avvisano anche ad app chiusa: i rinnovi degli abbonamenti e i promemoria dei viaggi.",
		blockedPhone: "Le hai bloccate per Seichi. Per riaverle, consentile nelle impostazioni del telefono, alla voce Notifiche.",
		/** Sul computer il permesso sta nel browser, accanto all'indirizzo. */
		blockedComputer: "Le hai bloccate per Seichi. Per riaverle, consentile nelle impostazioni del browser per questo sito.",
		install: "Su iPhone e iPad le notifiche arrivano solo dall'app sulla schermata Home. In Safari tocca Condividi, poi «Aggiungi alla schermata Home», e apri Seichi da lì.",
		unsupported: "Questo browser non riceve notifiche.",
		sendTest: "Manda una prova",
		sending: "Invio in corso…",
		testSent: "Prova inviata.",
		/** Il servizio del telefono non riconosce più l'iscrizione: basta rifarla. */
		testGone: "Questo dispositivo non era più collegato. Riattiva le notifiche.",
		testFailed: "La prova non è partita. Riprova.",
		saveFailed: "Non è stato possibile salvare. Riprova.",
		loadError: "Non è stato possibile caricare le notifiche.",
		what: "Cosa arriva",
		renewals: "Rinnovi degli abbonamenti",
		renewalsHint: "Il giorno prima, alle 09:00",
		tripAlerts: "Promemoria dei viaggi",
		tripAlertsHint: "Quando lo scegli tu",
		messages: {
			/** ⚠️ Mai un importo: lo schermo bloccato lo legge chiunque. */
			renewal: "Domani si rinnova {name}",
			renewalUnnamed: "Domani si rinnova un abbonamento",
			renewalBody: {
				settimanale: "Abbonamento settimanale",
				mensile: "Abbonamento mensile",
				annuale: "Abbonamento annuale",
			},
			test: "Le notifiche funzionano",
			testBody: "Gli avvisi di Seichi arriveranno così.",
			/** I promemoria dei viaggi (#394). */
			giftFor: "{title} per {person}",
			dayAt: "{day} alle {time}",
			giftsMore: "{titles} e altri {n}",
			giftsToTake: { one: "Hai ancora {n} regalo da portare", other: "Hai ancora {n} regali da portare" },
			giftsToBringBack: { one: "Hai ancora {n} regalo da riportare", other: "Hai ancora {n} regali da riportare" },
		},
	},

	/** Pannello notifiche (Fase 17b) — le frasi arrivano nel lotto 5. */
	notifications: {
		loading: "Caricamento…",
		empty: "Nessuna notifica",
		/** Meno di un minuto fa. Intl darebbe "ora", ambiguo accanto a "1 ora fa". */
		justNow: "adesso",
		title: "Notifiche",
		/** L'aria-label della campanella con dei non letti: era cablato in italiano. */
		bellUnread: { one: "Notifiche, {n} non letta", other: "Notifiche, {n} non lette" },
		markAllRead: "segna tutte come lette",
		/** Sotto un errore del pannello: minuscolo come `markAllRead`, è un comando di riga. */
		retry: "riprova",
		emptyDescription: "Qui arrivano gli avvisi su budget, obiettivi, rinnovi in arrivo e promemoria dei viaggi.",
		/** Il pannello parte compresso (~metà schermo): compaiono solo se la lista trabocca. */
		showAll: "mostra tutto",
		showLess: "mostra meno",
		/**
		 * Le frasi delle notifiche, composte dai FATTI salvati nel `payload` JSONB.
		 *
		 * È il motivo per cui la Fase 17b ha scelto di non salvare il testo già
		 * scritto: la riga registra "categoria X, speso 120, limite 100" e la frase
		 * nasce alla lettura, quindi **anche le notifiche di mesi fa cambiano lingua**
		 * insieme all'app. Salvando la frase, tutto lo storico sarebbe rimasto
		 * italiano per sempre — ed è esattamente ciò che quella decisione previde.
		 *
		 * ⚠️ Frasi INTERE per ogni caso, non un tronco comune più un aggettivo
		 * appeso. Il codice componeva `Budget "X" ` + ("superato" | "quasi
		 * esaurito"): funziona finché l'aggettivo va in coda, cioè finché la lingua
		 * è quella in cui è stato scritto.
		 */
		messages: {
			budgetExceeded: 'Budget "{category}" superato',
			budgetNearLimit: 'Budget "{category}" quasi esaurito',
			/** Budget GLOBALE: "variabili" e mai "totali" — affitto e utenze restano fuori. */
			globalExceeded: "Limite sulle spese variabili superato",
			globalNearLimit: "Limite sulle spese variabili quasi raggiunto",
			spentOf: "Hai speso {spent} su {amount}",

			goalReached: 'Obiettivo "{goal}" raggiunto',
			goalHalfway: 'Obiettivo "{goal}" a metà strada',
			savedOf: "Hai messo da parte {saved} su {target}",

			/**
			 * `{when}` è "oggi" / "domani" / "fra 3 giorni", oppure — per un
			 * rinnovo già passato — "ieri" / "2 settimane fa", prodotto da `Intl`.
			 * La distanza si calcola alla LETTURA dalla data del rinnovo (#123):
			 * salvata come numero, la riga diceva "fra 3 giorni" per sempre.
			 */
			renewal: 'Rinnovo "{name}" {when}',
			/** Riga senza data nel payload: si dice il rinnovo, non un tempo inventato. */
			renewalUndated: 'Rinnovo "{name}"',
			renewalFallbackName: "abbonamento",
			renewalAmount: "Sono previsti {amount}",
			/** Rinnovo già passato: "sono previsti" lo direbbe ancora da venire. */
			renewalAmountPast: "Erano previsti {amount}",

			/**
			 * Una regola che il job notturno ha saltato (#173). `{date}` è
			 * l'occorrenza bloccata: la regola non avanza finché fallisce, e la
			 * notifica è una sola per occorrenza, non una a notte. «Movimento» e non
			 * «ricorrenza»: la regola esiste ed è salvata, è il movimento a mancare.
			 */
			recurringSkipped: 'Movimento ricorrente "{name}" non registrato',
			/** La regola ha perso la categoria: niente nome inventato. */
			recurringSkippedUnnamed: "Un movimento ricorrente non è stato registrato",
			recurringSkippedBody: "{amount} del {date}: ci riproviamo ogni notte. Controlla la regola.",
			/** Payload senza una data leggibile: si dice l'importo, non una data inventata. */
			recurringSkippedBodyUndated: "{amount}: ci riproviamo ogni notte. Controlla la regola.",

			/** Un elenco di regali di un viaggio, quando il suo avviso è arrivato (#394). */
			giftsToTake: { one: "{n} regalo da portare", other: "{n} regali da portare" },
			giftsToBringBack: { one: "{n} regalo da riportare", other: "{n} regali da riportare" },

			recurringGenerated: {
				one: "Registrato {n} movimento ricorrente",
				other: "Registrati {n} movimenti ricorrenti",
			},

			/**
			 * Tipo sconosciuto. Il `CHECK` sui tipi vive nella migration e può
			 * crescere senza che questo file lo sappia: senza ripiego, `meta.icon`
			 * su `undefined` porterebbe via l'intera dashboard.
			 */
			fallback: "Notifica",
		},
	},

	settings: {
		title: "Impostazioni",
		/** Il valore della riga «Blocco con PIN» sul computer senza un PIN: il PIN non c'è (#125). */
		pinPhoneOnly: "Su telefono e tablet",
		/** Il titolo della pagina del cambio email; la riga in Impostazioni è `email`. */
		editEmail: "Modifica email",
		email: "Email",
		profilePhoto: "Foto profilo",

		/**
		 * I titoli dei gruppi (30f): titoli di sezione da 18, non etichette in
		 * maiuscolo. «Categorie» è anche il titolo della sua pagina e il nome della
		 * riga in «Dati».
		 */
		groups: {
			account: "Account",
			preferences: "Preferenze",
			budget: "Budget",
			categories: "Categorie",
			data: "Dati",
			security: "Sicurezza",
		},

		importData: "Importa movimenti",
		/** Dalla #162 la pagina esporta anche l'archivio completo, non solo i movimenti. */
		exportData: "Esporta dati",
		recurringTransactions: "Movimenti ricorrenti",
		/** Titolo della pagina dedicata: lì il contesto rende superfluo "Transazioni". */
		recurringTitle: "Ricorrenti",
		biometricLock: "Blocco biometrico",
		pinLock: "Blocco con PIN",
		/** Il titolo della pagina del cambio password; la riga in Impostazioni è `password`. */
		changePassword: "Cambia password",
		password: "Password",
		/** Account entrato con un provider: la riga resta, spenta, e dice chi la gestisce. */
		passwordManagedBy: "Gestita da {provider}",
		passwordManagedByOther: "Gestita dal provider",
		/** Nomi propri: uguali nelle due lingue. */
		providers: { google: "Google", facebook: "Facebook" },
		/** La didascalia in fondo alla pagina: non è una riga, non si tocca (v2 §2). */
		version: "Seichi · versione {version}",
		signOut: "Esci",
		/**
		 * «Esci» non riuscito, da ogni punto dell'app (#341): la sessione resta. Due
		 * cause, due frasi (lezione 8): il servizio che non risponde, e il dispositivo
		 * senza rete. Non «Non sei uscito», che ha un genere.
		 */
		signOutServiceDown: "Non è stato possibile uscire: il servizio non risponde. Riprova fra qualche minuto.",
		signOutOffline: "Non è stato possibile uscire: serve la connessione. Riprova quando torna la rete.",
		/**
		 * «Esci» chiude solo questo dispositivo, questo comando tutti gli altri (#292). ⚠️ «Entro
		 * un'ora» va detto: un token d'accesso già dato vale fino alla scadenza, e chi ha perso il
		 * telefono lo crederebbe già chiuso.
		 */
		signOutOthers: {
			label: "Esci dagli altri dispositivi",
			body: "I telefoni e i computer su cui hai fatto l'accesso escono entro un'ora, non subito. Su questo resti dentro.",
			confirm: "Esci dagli altri",
			pending: "Un momento…",
			/** Nella riga del comando, sotto il suo nome. */
			done: "Fatto: gli altri escono entro un'ora.",
			/** Questa sessione l'ha chiusa un altro dispositivo: da qui non si è chiuso niente. */
			sessionClosed: "La sessione su questo dispositivo era già chiusa, e gli altri non sono usciti. Accedi di nuovo e riprova.",
			noAnswer: "Il servizio non ha risposto: non sappiamo se gli altri dispositivi sono usciti. Riprova.",
		},
		deleteAccount: "Elimina il tuo account",

		preferences: {
			currency: "Valuta",
			language: "Lingua",
			/**
			 * Sotto la riga della valuta (#171). Seichi non converte: cambiare
			 * valuta cambia il simbolo accanto agli stessi numeri, e chi la cambia
			 * deve saperlo prima, non scoprirlo davanti al saldo.
			 */
			currencyHint: "Cambia solo il simbolo: gli importi restano quelli che hai scritto, senza conversione.",
			/** Una voce della tendina della valuta: «Euro (€)». */
			currencyOption: "{name} ({symbol})",
			/**
			 * In coda all'avviso, per una valuta senza decimali (lo yen): lì la
			 * frase sopra da sola non è vera a schermo, dove 12,50 si legge 13.
			 */
			currencyHintNoDecimals: "Questa valuta non ha decimali: gli importi con i centesimi si vedono arrotondati, e per modificarli vanno tolti.",
		},
		/**
		 * Nomi delle valute. Il CODICE ISO non si traduce, il nome sì:
		 * la riga si compone come "EUR — Euro".
		 */
		currencies: {
			EUR: "Euro",
			USD: "Dollaro",
			GBP: "Sterlina",
			CHF: "Franco",
			JPY: "Yen",
		},
	},

	/** Import di transazioni da file — Fase 21. */
	import: {
		title: "Importa movimenti",
		/**
		 * Conti o categorie non letti (#124): senza, il flusso diceva "non hai
		 * conti" e offriva di crearne uno — cioè un doppione.
		 */
		loadError: "Non è stato possibile caricare conti e categorie.",

		file: {
			/** Il gesto, non il formato: "trascina" è ciò che si può fare qui. */
			drop: "Trascina un file CSV",
			or: "o tocca per selezionare",
			/**
			 * ⚠️ Il limite dichiarato deve corrispondere a `IMPORT_MAX_BYTES`, che
			 * a sua volta sta sotto `bodySizeLimit` di `next.config.ts`. Sono tre
			 * numeri da tenere allineati, come per l'avatar.
			 */
			hint: "file .csv con data, importo e descrizione · massimo 2 MB",
			change: "Cambia file",
			/**
			 * ⚠️ Il conto si chiede QUI, nello stesso passo del file, e la frase
			 * dice perché: è una proprietà dell'estratto, non delle singole righe.
			 */
			accountLabel: "Conto dell'estratto",
			accountHint: "di quale conto è questo file",
			noAccounts: "Serve almeno un conto attivo per importare.",
			continue: "Continua",

			/** Il profilo riconosciuto, mostrato appena scelto il file. */
			recognised: "{source} · {n}",
			sources: {
				trade_republic: "Estratto Trade Republic",
				generico: "CSV generico",
			},
			/**
			 * ⚠️ Compare SOLO per i profili di broker, e questa riga esiste perché
			 * la sua assenza è costata un import sbagliato da 216 movimenti: chi
			 * carica un estratto Trade Republic non ha necessariamente un conto
			 * Trade Republic in Seichi, e il campo proponeva il primo conto della
			 * lista senza dire che era un'altra cosa.
			 */
			brokerHint:
				"È l'estratto del tuo conto Trade Republic: scegli il conto che lo rappresenta, o creane uno. Non il conto da cui parti per versare.",

			/** Creare un conto senza uscire dal flusso e perdere il file scelto. */
			newAccount: "Nuovo conto",
			newAccountName: "Nome del conto",
			create: "Crea",
		},

		/** Gli import già fatti, da cui si annulla. */
		history: {
			title: "Import precedenti",
			/**
			 * ⚠️ L'elenco è l'unico posto da cui si ANNULLA un import (Fase 21): se la
			 * lettura fallisce va detto, o sembra che non ce ne siano (#124).
			 */
			loadError: "Non è stato possibile caricare gli import precedenti.",
			/** ⚠️ Le righe si contano adesso: quelle cancellate a mano non ci sono più. */
			rows: { one: "{n} movimento", other: "{n} movimenti" },
		},

		/** Il passo che compare solo se il profilo non è riconosciuto. */
		mapping: {
			title: "Quali colonne servono",
			hint: "Il formato non è stato riconosciuto: indica dove stanno data e importo.",
			date: "Data",
			amount: "Importo",
			description: "Descrizione",
			none: "nessuna",
		},

		preview: {
			found: { one: "{n} movimento trovato", other: "{n} movimenti trovati" },
			/**
			 * ⚠️ "gruppi" e non "righe": è la differenza rispetto al mockup, che
			 * faceva decidere riga per riga. Duecento movimenti sono una quindicina
			 * di decisioni, e la frase deve dirlo o l'utente si aspetta duecento tap.
			 */
			explain: "Decidi per gruppo: una scelta vale per tutte le righe che contiene.",
			rows: { one: "{n} riga", other: "{n} righe" },
			/** #305 — un sospetto, non un verdetto: per questo «sembra», e dice cosa succede. */
			tripTwins: {
				one: "{n} riga sembra già registrata in un viaggio.",
				other: "{n} righe sembrano già registrate in un viaggio.",
			},
			/** La casella sotto l'avviso, accesa in partenza. */
			skipTwins: {
				one: "Saltala: conterebbe due volte",
				other: "Saltale: conterebbero due volte",
			},
			/** Il segno sulla riga, nella lista aperta. */
			tripTwin: "Già in un viaggio",
			/** Coda della lista aperta: dice che ce ne sono ALTRE, non quante in tutto. */
			more: { one: "+ {n} altra riga", other: "+ {n} altre righe" },
			undecided: { one: "{n} gruppo da decidere", other: "{n} gruppi da decidere" },
			becomes: "Tipo di movimento",
			category: "Categoria",
			noCategory: "nessuna",
			/** ⚠️ Etichette PIENE, non "Dal conto": `Select` compone "Seleziona {label}". */
			counterpart: "Conto di partenza",
			counterpartOut: "Conto di arrivo",
			noDetail: "controparte non indicata",
			showRows: "Mostra le righe",
			hideRows: "Nascondi le righe",
			continue: "Continua",
		},

		/** Le famiglie di righe. Le parole stanno qui, la meccanica in `lib/import/`. */
		groups: {
			acquisti: "Acquisti e piani d'accumulo",
			vendite: "Vendite",
			interessi: "Interessi",
			dividendi: "Dividendi",
			regalo: "Azioni in regalo",
			carta: "Pagamenti con carta",
			imposte: "Imposte e bolli",
			trasferimentoIn: "Denaro ricevuto",
			trasferimentoOut: "Denaro inviato",
			senzaCassa: "Righe senza movimento di denaro",
			movimenti: "Movimenti",
			altro: "Non riconosciuti",
		},

		/** Perché un gruppo va guardato. Compaiono sotto il titolo del gruppo. */
		notes: {
			/**
			 * ⚠️ Dice il problema, non solo la scelta. Seichi non ha un tipo per il
			 * disinvestimento (issue #52) e le due strade sbagliano in versi
			 * opposti: chi decide deve sapere quale prezzo sta pagando.
			 */
			vendite:
				"Diventano disinvestimenti: il capitale torna sul conto senza contare come guadagno. Come entrata gonfierebbero il flusso del mese.",
			senzaCassa:
				"Trasferimenti di titoli e accrediti gratuiti: non spostano denaro, quindi non diventano movimenti.",
			trasferimento: "Scegli l'altro conto, o l'app non sa da dove arriva il denaro.",
			altro: "Tipo di movimento sconosciuto: decidi tu cosa diventa.",
		},

		targets: {
			/** Non è un tipo di transazione: è la scelta di non scrivere niente. */
			ignora: "Non importare",
		},

		summary: {
			toImport: { one: "{n} movimento da importare", other: "{n} movimenti da importare" },
			ignored: { one: "{n} riga ignorata", other: "{n} righe ignorate" },
			unreadable: { one: "{n} riga illeggibile", other: "{n} righe illeggibili" },
			/** Le righe già registrate da un viaggio (#305): saltate, o importate lo stesso. */
			tripTwinsSkipped: {
				one: "{n} riga già in un viaggio, saltata",
				other: "{n} righe già in un viaggio, saltate",
			},
			tripTwins: {
				one: "{n} riga sembra già registrata in un viaggio",
				other: "{n} righe sembrano già registrate in un viaggio",
			},
			confirm: "Importa",
			importing: "Importazione…",
		},

		done: {
			title: "Import completato",
			imported: { one: "{n} movimento importato", other: "{n} movimenti importati" },
			/**
			 * ⚠️ "già presenti" e non "duplicati": non sono righe doppie nel file,
			 * sono movimenti che c'erano già da un import precedente. Chiamarli
			 * duplicati farebbe cercare un errore nel file.
			 */
			skipped: { one: "{n} già presente", other: "{n} già presenti" },
			nothing: "Nessun movimento nuovo: erano già tutti importati.",
			undo: "Annulla l'import",
			undoTitle: "Annullare l'import?",
			undoBody:
				"I movimenti scritti da questo import vengono eliminati, comprese le modifiche fatte a mano dopo.",
			undoConfirm: "Annulla l'import",
			undoCancel: "Tieni",
			backToSettings: "Torna alle impostazioni",
		},

		errors: {
			tooLarge: "Il file è troppo grande — massimo 2 MB",
			notCsv: "Serve un file .csv",
			empty: "Nessun movimento leggibile in questo file",
			unknownFormat: "Formato non riconosciuto",
			noAccount: "Scegli il conto a cui appartiene il file",
			undecided: "Decidi cosa fare di ogni gruppo",
			badDecisions: "Scelte non valide",
			transferNeedsAccount: "Scegli l'altro conto del trasferimento",
			/** Lo impone anche un CHECK del database; qui serve solo il messaggio. */
			sameAccount: "Il conto di partenza e quello di arrivo devono essere diversi",
			badCategory: "La categoria non corrisponde al tipo scelto",
			nothingToImport: "Non è rimasto niente da importare",
		},
	},

	/**
	 * Export dei movimenti in CSV — Fase 23a.
	 *
	 * ⚠️ La chiave è `export`, che è una parola riservata di JavaScript: come
	 * proprietà di un oggetto è legale, e c'è già il precedente di `import` qui
	 * sopra. Le due sezioni si chiamano come le due direzioni che descrivono.
	 */
	export: {
		title: "Esporta dati",
		/**
		 * ⚠️ Due frasi, e la seconda è la più importante: dice cosa il file NON è.
		 * Un CSV con le colonne che l'import si aspetta *invita* a reimportarlo, e
		 * il risultato sarebbe la duplicazione delle righe inserite a mano. Vedi la
		 * nota in testa a `lib/export/csv.ts`.
		 */
		intro: "Scarica i tuoi movimenti in un file CSV, da aprire in Excel o in un foglio di calcolo.",
		notBackup:
			"Non è un backup: le ricevute restano fuori (sono nell'archivio completo, più in basso), e per rimettere dei dati dentro Seichi si passa da Importa movimenti.",
		filters: "Cosa esportare",
		/**
		 * Le etichette dei quattro selettori.
		 *
		 * ⚠️ Stanno qui e non prese in prestito da `t.accounts` o `t.categories`,
		 * benché siano le stesse parole: `Select` compone il segnaposto come
		 * "Seleziona {etichetta}", quindi un'etichetta scritta per un'altra
		 * schermata potrebbe smettere di comporre una frase valida senza che
		 * nessuno guardi questa pagina. Stesso precedente di `t.import.mapping`.
		 */
		fields: {
			period: "Periodo",
			type: "Tipo",
			account: "Conto",
			category: "Categoria",
		},
		download: "Scarica il file CSV",
		/** ⚠️ Compare solo con zero conti o zero movimenti: un pulsante vivo che scarica un file vuoto è peggio. */
		nothing: "Non c'è ancora nessun movimento da esportare.",

		/**
		 * Le intestazioni delle colonne del file.
		 *
		 * ⚠️ Stanno nel dizionario come ogni altra parola, e la conseguenza va
		 * detta: **cambiando lingua cambiano le intestazioni**, quindi due export
		 * fatti in due lingue non si impilano in un solo foglio. È il prezzo della
		 * leggibilità, ed è coerente con la decisione di fondo — questo file parla
		 * alla persona, non a una macchina che si aspetta uno schema fisso.
		 */
		columns: {
			date: "Data",
			type: "Tipo",
			category: "Categoria",
			account: "Conto",
			toAccount: "Conto di arrivo",
			amount: "Importo",
			notes: "Note",
			/** Il NUMERO di ricevute: un CSV non può portare i file. Vedi `notBackup`. */
			attachments: "Ricevute",
		},

		errors: {
			/**
			 * ⚠️ Un filtro non riconosciuto viene RIFIUTATO, non ignorato — al
			 * contrario della lista movimenti, che degrada a "nessun filtro".
			 * Là il chip resta a schermo a dire cosa si sta guardando; un file
			 * scaricato non ha un'interfaccia che lo corregga, e un CSV vuoto si
			 * legge come "non hai movimenti".
			 *
			 * Dalla #162 si legge sulla pagina dell'export, dopo il rinvio della
			 * rotta: i filtri sono tornati ai valori iniziali, quindi la frase
			 * chiede di sceglierli di nuovo, non di «tornare indietro».
			 */
			badFilter: "Un filtro non era valido: scegli di nuovo i filtri e riprova.",
			failed: "Non è stato possibile preparare il file. Riprova.",
		},

		/**
		 * L'archivio completo (#162): tutti i dati dell'utente in uno ZIP, per la
		 * portabilità (art. 20 GDPR, #135). Storia: `docs/storia/issue-162-archivio`.
		 *
		 * ⚠️ Come il CSV, NON è un backup da reimportare, e lo dice accanto al
		 * comando: le ragioni sono quelle della 23a (nomi e id che su un altro
		 * account non risolvono, righe a mano senza `import_key`).
		 */
		archive: {
			title: "Archivio completo",
			intro:
				"Tutti i tuoi dati in un file ZIP: profilo, conti, categorie, movimenti, budget con la loro storia, ricorrenti, notifiche, import e le foto delle ricevute.",
			notBackup: "Serve a conservarli o a portarli altrove: Seichi non lo può reimportare.",
			/** Il conteggio delle ricevute che l'archivio includerà, sotto il testo. */
			receipts: {
				zero: "Non ci sono ricevute da includere.",
				one: "Include {n} ricevuta: può volerci qualche secondo.",
				other: "Include {n} ricevute: con molte foto può volerci un po'.",
			},
			download: "Scarica l'archivio",
			errors: {
				/**
				 * Oltre i limiti di uno ZIP senza ZIP64 (65.535 file o 4 GB). Una causa
				 * diversa da un guasto, quindi un messaggio diverso: «riprova» qui non
				 * servirebbe a niente.
				 */
				tooLarge: "I tuoi dati superano la dimensione massima di un archivio ZIP: non è possibile prepararlo.",
			},

			/**
			 * I nomi dei file per la PERSONA, nella sua lingua. Quelli per i
			 * programmi (`manifest.json`, `data/*.json`) restano fissi, come le
			 * colonne del database: un programma non deve cambiare a seconda della
			 * lingua di chi ha scaricato.
			 */
			files: {
				readme: "LEGGIMI.txt",
				transactionsCsv: "movimenti.csv",
				receipts: "ricevute",
				avatar: "foto-profilo",
			},

			/**
			 * Il file `LEGGIMI.txt` dentro l'archivio, composto da
			 * `archiveReadme()` in questo ordine. Testo semplice: si apre ovunque,
			 * anche sul telefono.
			 */
			readme: {
				title: "Seichi — l'archivio dei tuoi dati",
				generated: "Creato il {date} alle {time} (UTC).",
				intro:
					"Contiene tutti i dati che hai inserito in Seichi. Serve a conservarli o a portarli in un'altra app: non è un backup, e Seichi non lo può reimportare.",
				filesHeading: "I file",
				files: {
					readme: "{file} — questo file.",
					manifest:
						"manifest.json — l'indice per i programmi: quando è stato creato, quante righe ha ogni tabella, quali ricevute ci sono e quali mancano.",
					csv: "{file} — i movimenti in forma di tabella, da aprire in Excel o in un foglio di calcolo. È lo stesso file di «Esporta», su tutto il periodo.",
					data: "data/*.json — una tabella per file, per i programmi. I campi hanno il nome che hanno nel database, in inglese, e ogni riga ha il suo id: i legami fra le tabelle (account_id, category_id, transaction_id…) si ricostruiscono da lì.",
					receipts:
						"{folder}/ — le foto delle ricevute, una per file, con la data del movimento nel nome. Il campo «file» di data/attachments.json dice di quale movimento è ciascuna.",
					avatar: "{file} — la tua foto profilo.",
				},
				tablesHeading: "Le tabelle",
				tables: {
					profile:
						"data/profile.json — il profilo: le tue scelte (nome, valuta, lingua, tema…), l'indirizzo email e i metodi di accesso (email, Google…).",
					accounts:
						"data/accounts.json — i conti, anche archiviati, con il saldo iniziale (initial_balance).",
					categories:
						"data/categories.json — le categorie. Quelle di tipo «risparmio» con target_amount sono gli obiettivi.",
					transactions:
						"data/transactions.json — i movimenti: tipo, importo, data, conto, conto di arrivo (to_account_id), categoria, note, la regola ricorrente o l'import da cui vengono.",
					recurring_rules: "data/recurring_rules.json — i movimenti ricorrenti e la loro frequenza.",
					budgets:
						"data/budgets.json — i budget con la loro storia: ogni riga vale da valid_from in poi. category_id vuoto è il budget globale.",
					notifications: "data/notifications.json — le notifiche, con i fatti che le hanno generate (payload).",
					imports: "data/imports.json — gli import fatti: il file, la fonte e il conto.",
					attachments:
						"data/attachments.json — le ricevute: a quale movimento appartengono, il formato e il file nell'archivio.",
					trips: "data/trips.json — i viaggi: nome, date e la valuta proposta.",
					trip_people:
						"data/trip_people.json — chi partecipa a ogni viaggio. La riga con is_me vero sei tu, e non ha un nome.",
					trip_expenses:
						"data/trip_expenses.json — le spese, i rimborsi e i cambi di ogni viaggio: chi ha pagato, l'importo d'origine con la sua valuta (original_amount, currency) e quello nella valuta del profilo (amount).",
					trip_shares: "data/trip_shares.json — la parte di ognuno in ogni spesa di viaggio.",
					budget_plans: "data/budget_plans.json — i piani di spesa: di un viaggio (trip_id) o di un mese (month).",
					budget_plan_rows:
						"data/budget_plan_rows.json — le cifre di ogni piano. In un piano con un mese, side «soldi» sono le entrate previste e «voci» come si vogliono dividere; nel piano di un viaggio, «soldi» è quanto si vuole spendere e «voci» il limite di una categoria, al giorno se per_day è vero.",
					trip_tasks: "data/trip_tasks.json — i promemoria di ogni viaggio: le cose da ricordare e i regali, con per chi sono, se si portano all'andata o si riportano al ritorno (leg), e il giorno, l'ora e l'avviso.",
					trip_gift_alerts: "data/trip_gift_alerts.json — quando avvisarti dei regali da portare (andata) o da riportare (ritorno) di un viaggio.",
					trip_stops: "data/trip_stops.json — le tappe di ogni viaggio: posto, date, alloggio, con che mezzo e come ci si arriva, note, e il punto sulla mappa col suo paese, per quelle scelte dalla ricerca.",
					trip_sights: "data/trip_sights.json — i posti da vedere in ogni tappa: nome, giorno (vuoto: da decidere), ora, note, se li hai visti, in che ordine li hai messi, e il punto sulla mappa di quelli che ci hai messo.",
					trip_flights: "data/trip_flights.json — i voli di ogni viaggio: da dove a dove, quando si parte e quando si arriva (ore del posto, come sul biglietto), numero, note, e i punti sulla mappa col loro paese, per quelli scelti dalla ricerca.",
					gift_people: "data/gift_people.json — le persone a cui fai i regali, le stesse per ogni viaggio.",
				},
				notesHeading: "Come leggere i numeri",
				notes: {
					amounts:
						"Gli importi sono sempre positivi: la direzione la dice il campo «type» (spesa, entrata, trasferimento…).",
					/** La valuta per nome (#171): «quella del profilo» mandava a cercarla. */
					currency: "Gli importi sono in {currency}, la valuta del profilo. Seichi non converte fra valute, tranne le spese dei viaggi, che tengono anche l'importo d'origine.",
					dates:
						"La data dei movimenti (date) è scritta senza fuso orario, così com'è salvata: va letta com'è. I campi created_at sono in UTC.",
					balance:
						"Il saldo di un conto non è salvato: è il saldo iniziale, più entrate e disinvestimenti, meno ogni altro movimento. Un movimento con un conto di arrivo aggiunge il suo importo a quel conto.",
					budgets:
						"Una riga di budget con amount vuoto (null) vuol dire «da quel periodo, nessun budget».",
				},
				missingHeading: "Cosa manca",
				missing: {
					one: "{n} ricevuta non si è potuta scaricare e non è nell'archivio. Il suo id è qui sotto e in manifest.json: riprova a scaricare l'archivio più tardi.",
					other:
						"{n} ricevute non si sono potute scaricare e non sono nell'archivio. I loro id sono qui sotto e in manifest.json: riprova a scaricare l'archivio più tardi.",
				},
				avatarMissing:
					"La foto profilo non si è potuta scaricare e non è nell'archivio: riprova a scaricare l'archivio più tardi.",
			},
		},
	},
};

/**
 * La forma che ogni dizionario deve avere.
 *
 * Derivata dall'italiano e non scritta a mano: un tipo mantenuto separatamente
 * diventerebbe un terzo posto da tenere allineato, e il primo a divergere.
 */
export type Dictionary = typeof it;
