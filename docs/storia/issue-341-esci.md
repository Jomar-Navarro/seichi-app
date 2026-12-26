# #341 — «Esci» dice quando non riesce

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

Due difetti trovati lavorando alla #301, con la stessa causa: un guasto che nessuno raccoglie.

- `signOut()` non guardava l'errore del servizio di accesso, e portava a `/welcome` lo stesso. Chi lasciava il
  computer a un altro credeva di essere uscito, e la sessione era ancora lì.
- I moduli di password, email ed eliminazione chiamavano la loro action senza `catch`: se non rispondeva, la pagina
  d'errore prendeva il posto del modulo, con ciò che c'era scritto.

### Cosa è stato deciso, e perché

- **Ogni uscita passa dalla route `/auth/signout`, con un hook solo** (`useSignOut()`): barra laterale, menu del
  profilo, Impostazioni, `/start` e il velo del PIN, che la usava già dalla #301. La prima versione teneva la server
  action e le aggiungeva le frasi, ed era finita, con gli scenari verdi. Rileggendola sono venuti fuori tre casi che
  un'action non sa reggere: sono le prime tre trappole.
- **Due cause, due frasi**: il servizio che non risponde, o la connessione che manca. Prima il velo diceva
  «controlla la connessione» anche quando era il servizio a rifiutare.
- **«Non è stato possibile uscire», non «Non sei uscito»**: la seconda dà un genere a chi legge, il motivo per cui
  era sparito «Bentornato».
- **La tendina del profilo resta aperta finché l'uscita è in corso**, al massimo dieci secondi: chiudendosi si
  porterebbe via la frase.
- **Dopo l'uscita si carica una pagina intera**: ciò che l'app teneva in memoria era di chi è uscito.
- **Nei tre moduli la frase non dice che cosa è successo**, perché non lo sappiamo: l'action può avere agito prima
  di perdere la risposta. «Se quella attuale non viene più accettata, vale la nuova.»
- **I tre moduli non lasciano in sospeso un'operazione sensibile.** Se la rete manca già al tocco non parte niente, e
  si legge «Qui serve la connessione»: Next avrebbe tenuto l'action, e cambiato la password o eliminato l'account da
  sé al ritorno della rete, anche ore dopo. Se la rete cade a richiesta partita la ripete Next, e non si può fermare:
  allora si legge «La connessione è caduta. Appena torna, riproviamo noi.»
- **Lo si legge accanto al bottone, non solo nell'avviso «Sei offline».** Quello sta in cima alla pagina, dice che ciò
  che si salva aspetta la rete, e con la tastiera aperta può non vedersi. Se la rete manca lo dice a entrambi la
  stessa funzione (`useIsOffline()`).

### Trappole

- ⚠️ **A sessione già finita un'action non può uscire.** Il proxy rimanda a `/welcome` la sua POST; lì l'action non
  c'è, Next la inoltra alla pagina che ce l'ha, il proxy la rimanda di nuovo, e al browser arriva `{}`, che per lui è
  un errore. Si vedeva «il servizio non risponde» a ogni tocco, coi cookie già tolti. Capita con due schede aperte, e
  a chi un'ora prima è uscito da un altro dispositivo. La route è un percorso pubblico: risponde lei.
- **Senza rete un'action non fallisce**: Next la ripete quando la rete torna (`experimental.useOffline`). La tendina
  non si chiudeva più, e al ritorno della rete si usciva da soli, anche per un tocco dato per sbaglio.
- **Dopo un deploy l'action non esiste più** (#301): «Esci» poteva solo invitare a ricaricare.
- **Una pagina intera apre una finestra che prima non c'era**: `/welcome` toglie il segnalibro della pagina senza rete
  solo da idratata. Chi chiudeva subito l'app lasciava lì il proprio account; ora lo toglie l'uscita.
- **Un `onClick` non fa niente prima dell'idratazione.** Su `/start` «Esci» era un modulo vero dalla #294, e la
  prima versione l'aveva perso senza che nessuno scenario se ne accorgesse: l'ha trovato `/code-review`. Ora lì e in
  Impostazioni il modulo punta alla route, e l'hook lo intercetta; toccato troppo presto, esce il browser da sé.
- **Un campo rosso manda a controllare ciò che c'è scritto.** Nel cambio dell'email la password si colorava a ogni
  errore, anche quando il servizio non rispondeva: ora solo se è sbagliata.
- **Un comando spento perde il fuoco**, che finisce su `body`: a uscita non riuscita gli torna, se nel frattempo chi
  usa la tastiera non l'ha portato altrove.
- **Next ripete un'action anche quando il server l'ha già eseguita.** Per lui una `fetch` fallita vuol dire che la
  richiesta non è mai arrivata, ma può essersi persa solo la risposta. Con l'account appena eliminato la seconda
  volta rispondeva «Non autenticato», e le annotazioni restavano sul telefono. Ora `deleteAccount()` riconosce
  l'account che non c'è più (`gone`) e porta a `/welcome` come la prima volta. L'ha trovato la revisione.
- **Lo scenario gemello stava in un altro file**: `viaggi-senza-rete.spec.ts` aspettava la pagina d'errore dopo
  un'eliminazione fallita. Il primo giro aveva lanciato solo gli scenari toccati, e non se n'era accorto.
- **In uno scenario la rete cade con l'action, non un istante prima**: se fallisce prima un'altra richiesta, il modulo
  la trova già giù, e dice giustamente l'altra frase. Passava quasi sempre.
- **`serviceWorkers: "block"` di Playwright non si può usare qui**: la registrazione restituisce `undefined`, e
  l'app solleva un'eccezione che non è un suo difetto.

### Cosa resta fuori

- **A sessione finita ogni altra action dice ancora «riprova»**, per la prima trappola: un salvataggio non riuscirà mai
  finché non si ricarica la pagina. Non perde dati, ma la frase indica la causa sbagliata.
- **Un salvataggio si ripete allo stesso modo**: persa la risposta, un movimento nuovo diventa due. Provato
  lavorando qui, e più vecchio di questa issue: si corregge a parte.
- **Lo stesso vale per password ed email, senza danni ma senza una spiegazione**: persa la risposta di un cambio
  riuscito, la password porta alla pagina di accesso (il cambio chiude la sessione di prima, e vale la nuova), l'email
  dice «Troppi tentativi» con la prima richiesta già partita.
- **Chi tocca «Esci» e cambia pagina prima della risposta** non legge la frase di un'uscita non riuscita, che se ne
  va con il comando. Resta però nell'app, con i suoi dati davanti.
- L'uscita chiude ancora tutte le sessioni dell'account: lo cambia la #292.

### Collaudo

- `tests/e2e/uscita.spec.ts`, con le controprove in testa al file. Il servizio che rifiuta è vero: un trigger su
  `auth.sessions`, solo per l'utente del test. Le due sessioni finite cadono sul codice della prima versione.
- `tests/e2e/impostazioni.spec.ts`, «quando l'action non risponde»: i tre moduli col servizio che risponde male, con la
  rete che manca già e con la rete che cade a richiesta partita; un cambio di password che al ritorno cambia una volta
  sola, contato nel database; l'eliminazione riuscita con la risposta persa.
- `lib/network-failure.test.ts` e `lib/signout-route.test.ts`.
- Non provato: un iPhone vero.
