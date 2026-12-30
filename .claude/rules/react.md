---
paths:
  - "**/*.tsx"
  - "components/UI/*.ts"
  - "store/**"
---

# Componenti React

Storia: `docs/storia/issue-122-form-movimento`, `issue-148-movimenti`,
`issue-150-form-tre-stati`, `issue-124-errori`, `fase-22-ricevute`,
`fase-26a-pin`, `fase-28-responsive`, `issue-163-primi-passi`,
`issue-165-dialog`.

## Confini e stato

1. **Un server component non passa funzioni a un client component** (`icon`,
   `on*`, `render*`): la serializzazione RSC fallisce solo aprendo la pagina, e
   né `tsc` né `next build` lo vedono.
   - Si passano dati: stringhe e oggetti semplici.
   - Un componente che deve leggere la lingua resta server e usa `getI18n()`.
2. **I pannelli si montano e si smontano**:
   `{aperto && <Sheet key={record?.id ?? "new"} />}`, e gli inizializzatori di
   `useState` leggono le prop. Niente effetto che azzera, niente `eslint-disable`
   per farlo tacere.
3. **Mai `setState` sincrono dentro un effetto** (`react-hooks/set-state-in-effect`).
   - Un valore esterno che differisce fra server e client si legge con
     `useSyncExternalStore`.
   - Un caricamento si DERIVA da chiave e tentativo.
   - `setState` va bene dentro il callback di un evento a cui l'effetto si
     iscrive.
4. **Ogni stato ha un proprietario solo**: due copie della stessa coda divergono
   nel ramo d'errore. Quando due strade scrivono lo stesso campo, la precedenza è
   DICHIARATA (un ref), non dedotta dall'ordine degli eventi del browser.
5. **Un `eslint-disable` di `exhaustive-deps` dice quale valore congela.** Un
   valore letto allo smontaggio sta in un ref, non nella closure del montaggio.
6. **La memoria di modulo segue tre regole**:
   - esiste solo nel browser: sul server una variabile di modulo è condivisa fra
     tutti gli utenti;
   - è legata all'utente, e scade a ogni salvataggio (`transactionSavedAt`);
   - una copia mostrata si riaggiorna sempre, e se l'aggiornamento fallisce la
     pagina lo dice.

## Letture, errori, gesti

1. **Ogni lettura ha tre stati**: in caricamento, arrivata, fallita. Mai un array
   vuoto che li confonde (`useClientRows`, `Select` con `load`). Una lettura
   fallita è `LoadError` con «Riprova», mai `EmptyState`.
2. **Ogni gestore che chiama un'action ha `try`, `catch` e `finally`.** Senza
   `catch` un'eccezione sparisce e il gesto non dice niente; senza `finally`
   `pending` resta acceso per sempre. Un'action fallita si dice quanto una
   lettura fallita.
3. **Una richiesta superata si scarta con un contatore** (`requestId`). Oggi Next
   spedisce le action una alla volta, ma la documentazione lo chiama un dettaglio
   d'implementazione.
4. **Le letture che un client component fa all'apertura stanno in una sola
   action**, che le compone in parallelo sul server (`getMovimentiData`): più
   action si metterebbero in coda. Dove la pagina è un server component sottile
   che passa il lavoro al client (Movimenti), quel server component non legge
   niente dalla rete: si rende a ogni navigazione, e ritarderebbe il tocco sulla
   nav.
5. **Per navigare dopo aver chiuso un pannello, aspetta `whenModalEntryGone()`**:
   lo smontaggio toglie la voce del pannello dalla cronologia (`history.go`), e
   un `router.push` in volo verrebbe scartato. Anche un `router.refresh()`, che Next
   non rifà: i dati nuovi li porta la risposta dell'action, e ogni action che scrive
   dati mostrati sotto un pannello chiama `revalidatePath` (#328).
6. **Un form che resta montato fra un passo e l'altro fa sopravvivere ogni suo
   stato.**
   - Ciò che vale per un tipo (categoria, destinazione) si ricorda per tipo.
   - `createdId` vive nel modale e si scrive in un `finally`, o una riprova
     duplica il movimento.
7. **Il conto guardato lo dichiarano le pagine** (`<ViewedAccount>`,
   `useViewedAccount()`) e lo ritirano confrontando il turno, non l'id.
   - La dichiarazione sta fuori da ogni Suspense che aspetta dati. Perché:
     dentro si monta solo all'arrivo dei dati, e per tutto lo scheletro il +
     propone il primo conto attivo (#217).
   - Chi la legge controlla che il conto sia fra quelli dell'utente: la home la
     fa prima del suo `redirect`.
8. **Un aiuto facoltativo che non si legge si nasconde**, e registra il motivo.
   Non è un `LoadError`, perché non è il contenuto della pagina; e non mostra
   le voci come «da fare», perché inviterebbe a rifare ciò che esiste già.
   Perché: la card dei primi passi in home (#163).
9. **Un campo di testo che finisce in una colonna limitata si ferma al limite
   e lo dice**, contando come Postgres: per code point (`lib/notes.ts`,
   `NotesCounter`), mai con `maxLength`, che conta le unità UTF-16. L'action
   ripete il controllo, e ogni colonna che riceve quel testo ha lo stesso
   limite. Perché: la descrizione senza limite faceva saltare ogni notte una
   ricorrenza (#220, `issue-220-note-lunghe`).
10. **Il `catch` di un'action passa l'errore a `logClientError()`**, anche se la
    frase è generica. Perché: dopo un deploy l'action non esiste più, e solo lì
    lo si riconosce e si dice di ricaricare (#301, `issue-301-versione-nuova`).

## Tocco, tastiera, mouse

1. **Deduplica pointerdown e click**: il browser sintetizza un click anche dopo
   `preventDefault()`. Se l'ultimo tocco cambia schermata, il click fantasma va
   assorbito (`swallowNextClick()` in `PinPad`).
2. **Ogni comando funziona anche da tastiera** (`onClick`, non solo
   `onPointerDown`). Un ascoltatore globale dei tasti vive solo nel passo che lo
   usa. Una scorciatoia dell'app sta in `useShortcuts()`. Perché: è lì che si decide
   quando un tasto è testo, o è di un pannello, di una tendina o del velo del PIN (#172).
3. **Una voce di navigazione si accende al tocco**, non all'arrivo della pagina:
   `useNavTarget()`, con `aria-current` sulla pagina vera. Perché: finché il
   server non rispondeva il tocco sembrava perso (#279).
4. **Un trascinamento usa `setPointerCapture`**, e un flag che sopprime il click
   si azzera a ogni nuovo `pointerdown`.

## Accessibilità

1. **Ogni bottone di sole icone ha un nome accessibile** (`aria-label` dal
   dizionario), e `aria-pressed` o `aria-expanded` dicono ciò che si vede.
2. **Sotto un velo si usa `inert`, non `aria-hidden`**: il secondo lascia libero
   il fuoco della tastiera.
   - Chi toglie da schermo l'elemento a fuoco usa `focusAfter()`: lo passa a un
     bottone che resta. A un campo no, o sul telefono si alza la tastiera.
3. **Niente `capitalize` sul testo italiano**: maiuscolizza ogni parola. La
   maiuscola sta nel dizionario.
4. **Un pannello modale passa da `useDialog`, uno strato ancorato a un comando
   da `useDismissLayer`** (`components/UI/useDialog.ts`).
   - `useDialog` dà ruolo, nome dal titolo visibile (`aria-labelledby`), fuoco
     sul pannello, sfondo `inert` ed Esc, e restituisce il fuoco alla chiusura.
     `rootRef` va sull'elemento più esterno, sfondo compreso, o il tocco fuori
     smette di chiudere.
   - Mai un ascoltatore di Esc proprio: Esc chiude solo lo strato in cima alla
     pila, e due ascoltatori chiuderebbero il menu e il pannello sotto.
   - Niente `<dialog>` con `showModal()`: il top layer starebbe sopra il velo
     del PIN.
   - `useDialog` dà anche la voce nella cronologia (`useCloseOnBack`): una per
     pannello, con la sua profondità, così Indietro chiude il pannello in cima
     e solo lui, anche annidato. Mai una chiamata a parte, che spingerebbe una
     seconda voce per lo stesso pannello.
   - Le voci le dà e le toglie solo `sync()`, a ogni apertura e chiusura, anche
     dal gesto. Perché: un pannello che se ne va da sotto un altro (la mappa a
     tutto schermo, girando un tablet) lascia la sua voce in mezzo, e un Indietro
     andava a vuoto (#320).
   - `onClose` chiude, o torna `false`: solo per una richiesta in corso che non si
     annulla (#292). Perché: Indietro ha già consumato la voce del pannello, e senza
     `false` chi resta aperto non la riavrebbe: l'Indietro dopo lascerebbe la pagina
     con ciò che c'era scritto.
   - ⚠️ Ciò che si scrive in `history.state` non è al sicuro: Next riscrive la
     voce corrente a ogni transizione del router. Il segno si rimette prima di
     spingerne un'altra (`remarkBelow()`), o chiudendo un pannello si chiude
     anche quello sotto, con ciò che c'era scritto (#147). E senza segno la voce
     è ancora del pannello finché l'indirizzo è lo stesso: se no resta appesa, e
     dopo un salvataggio il primo Indietro non fa niente (#328).
   - `history.go()` è asincrono: finché il passo non arriva la cronologia non si
     legge e non si tocca. Perché: un pannello aperto in quell'istante prendeva
     per sua la voce dell'altro, e si chiudeva da solo (#316).
   - Il `popstate` che toglie la voce di un pannello Next non lo riceve (`lib/own-steps.ts`,
     iscritto prima di lui). Perché: lo credeva un ritorno, e scartava la risposta di un
     salvataggio appena arrivata; la modifica spariva per un istante e il fuoco cadeva (#389).
   - Chi chiude e naviga aspetta `whenModalEntryGone()`; chi passa a un altro
     pannello `beforeNextPanel()`, che ferma anche i tocchi: il secondo di un
     doppio tocco cadeva sulla pagina sotto e apriva un pannello di troppo (#319).

   Perché: #165 (`issue-165-dialog`), #214 (`issue-214-indietro`), #328 e #316
   (`issue-328-indietro-dopo-un-salvataggio`), #389 (`issue-389-scenari-a-caso`).
5. **Una scelta fra poche voci in una riga delle impostazioni è `RowMenu`**
   (`components/UI/RowMenu.tsx`), mai una `<select>` nativa invisibile: il menu
   che apre è quello del sistema operativo, non il design. `RowMenu` porta
   `aria-haspopup`, `role="option"`, frecce, Esc e il fuoco sulla scelta
   attuale. In un modulo la scelta è `SelectField` (v2, 30d), o `Select`
   compatto nei moduli non ancora passati. Perché: #171
   (`issue-171-valuta`).
6. **Un pannello che si chiude dopo una scrittura riuscita lo annuncia** con
   `announce(t.announce.…)` (`components/UI/Announcer.tsx`), prima di
   chiudere: il suo testo se ne va con lui. Un errore nel pannello aperto ha
   `role="alert"` sul suo paragrafo, separato dal testo che non è un avviso.
   Perché: chi usa uno screen reader non vede la riga nuova nella lista (#165).
