# Viaggi, una spesa senza rete — #309

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

Due decisioni qui sotto sono cambiate: si annota anche senza un viaggio aperto, e la riga sta anche in home
(`issue-351-annotare-ovunque`).

### Da dove arriva

Alla cassa, senza rete, Seichi non si apriva: solo «Sei offline». Nessuna pagina coi soldi va in cache
(`.claude/rules/pwa.md`), e quel vincolo resta: qui non si mostra niente, si annota soltanto. Safari non ha
Background Sync, quindi niente può partire da solo ad app chiusa.

### Com'è fatto

- **La pagina senza rete** offre «Annota una spesa»: importo, valuta, nota. L'annotazione resta in
  `localStorage`, una lista per account (`lib/offline-notes.ts`).
- **Tornata la rete** il viaggio aperto dice «1 spesa da confermare». Una sola apre il pannello della spesa già
  scritto, più d'una passano da un elenco. Gli euro, con cosa si è pagato e per chi si dicono lì, coi dati veri.
- **Se la rete cade con l'app aperta** l'avviso dice che ciò che si salva aspetta e si perde chiudendo, e porta
  allo stesso pannello.
- **Il segnalibro** (`seichi-offline-bookmark`) dice alla pagina senza rete chi può annotare e in quali valute:
  lì non c'è una sessione a cui chiederlo. Lo scrivono home, elenco e viaggio, se c'è un viaggio aperto.

### Cosa è stato deciso, e perché

- **L'annotazione nasce con l'id della spesa.** `save_trip_expense()` riscrive la stessa riga: un doppio tocco,
  o una conferma ripetuta dopo che la rete è caduta, non ne fanno due.
- **Dal telefono si toglie solo dopo il sì del server.** Se la risposta si è persa, la spesa è già nel viaggio e
  l'annotazione con lo stesso id se ne va da sola: riproposta, sembrerebbe ancora da salvare.
- **La pagina senza rete dice solo quante sono.** Si apre senza PIN: un importo o una nota li leggerebbe chiunque
  abbia il telefono in mano. Sono in chiaro, come il PIN.
- **Uscendo dall'account le annotazioni restano**, legate a lui: cancellarle perderebbe una spesa che non sta da
  nessun'altra parte. Chi entra dopo non le vede, e se ne vanno con l'account eliminato. Il segnalibro invece si
  toglie a ogni uscita.
- **Senza un viaggio aperto non si annota**: la spesa non avrebbe dove finire.
- **L'annotazione non dice di quale viaggio è.** Con due aperti la propongono entrambi, e si sceglie aprendo quello
  giusto. Se uno l'ha già salvata e la risposta si è persa, l'altro lo dice (`savedElsewhere`) e lascia solo
  eliminare l'annotazione. Se il viaggio si chiude prima di confermarla resta sul telefono, e torna riaprendolo o con un altro.
- **L'ora è quella del telefono, senza fuso**: la colazione annotata in Giappone e confermata a casa resta di quel
  giorno.
- **La riga sta solo nella pagina del viaggio**, com'è nelle tavole approvate.

### Trappole

- **Next dà la rete per tornata troppo presto**: prova con una `HEAD`, e se in 200 ms non fallisce smette di dirsi
  offline (`components/offline.js`). Su una rete che non risponde l'avviso spariva, e con lui «Annota una spesa»:
  ora resta finché lo dice anche il browser (`navigator.onLine`).
- **Il pannello sta fuori dall'avviso che lo apre**: la rete che torna toglie l'avviso, non ciò che si scrive.
- **«Torna alla home» ricarica davvero** (`reload` in `TextAction`): con `next/link` un tocco senza rete resta in
  sospeso, e quando la rete torna porterebbe via la pagina.
- **La nota sta accanto al tastierino**, che ascoltava la tastiera fisica ovunque: il 2 di «Ramen 2» finiva
  nell'importo. Un tasto premuto in un campo ora è suo (`isTyping()`).
- **La pagina senza rete non ha il layout di `(main)`**: lo strato dei pannelli e la regione degli annunci se li
  porta lei. L'HTML è quello scaricato col worker, uguale per tutti: chi può annotare lo sa solo il browser, e il
  posto del bottone è già tenuto, così niente si sposta.
- **La valuta del profilo viene dal segnalibro**: quella della pagina è di quando il worker l'ha scaricata.
- **La action che elimina l'account risponde con un rimando, che nel browser arriva come errore.** Lo riconosce
  `unstable_rethrow()`: a un guasto le annotazioni restano.
- **Una voce che non si sa leggere si salta ma non si butta**: una scheda rimasta alla versione vecchia non
  cancella ciò che ha scritto una più nuova.
- **Un «Salva» premuto senza rete resta in attesa anche a pannello chiuso.** Eliminando intanto l'annotazione, al
  ritorno della rete la spesa entra lo stesso nel viaggio, e si toglie da lì. L'avviso lo dice: «Quello che salvi
  aspetta la rete».

### Collaudo

- `lib/offline-notes.test.ts`: l'archivio rovinato, l'id ripetuto, l'account, la valuta del viaggio in cui si è.
- `tests/e2e/viaggi-senza-rete.spec.ts`, sulla build col suo worker. Le controprove sono in testa al file.
- Ciò che Playwright non può dire è se un iPhone in modalità aereo, con l'app installata e chiusa, apre la pagina
  e tiene l'annotazione: si prova dal deploy.
