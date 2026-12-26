# #292, il primo pezzo — «Esci» chiude questo dispositivo, e un comando chiude gli altri

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

Preparando il cambio account ci si è chiesti che cosa volesse dire «Esci da questo account». La risposta era una
sorpresa: `signOut()` senza argomenti è `global`, e «Esci» sul computer faceva uscire anche il telefono. Nessuno l'aveva
scelto, era il default della libreria.

### Cosa è stato deciso, e perché

- **«Esci» e «Hai dimenticato il PIN?» chiudono solo questo dispositivo** (`local`). Le decisioni sono di Jomar, del
  2026-12-26, sulla issue.
- **Il recupero della password e l'eliminazione dell'account restano `global`**: dopo un recupero si chiudono tutte le
  porte, e un account eliminato non c'è più da nessuna parte. Ora l'ambito è scritto in ogni chiamata.
- **«Esci dagli altri dispositivi» arriva insieme.** Il vecchio «Esci» era l'unico modo di chiudere un telefono perso, e
  con `local` quel modo spariva.
- **Sta sotto «Esci», non nel gruppo Account**: i due si spiegano a vicenda.
- **Chiede conferma, non la password.** Toccato per sbaglio fa rifare l'accesso ovunque, ma non dà accesso a niente e
  non perde niente. E la password chi è entrato con Google non ce l'ha: resterebbe senza il comando che lo protegge.
- **La conferma dice «entro un'ora, non subito».** Un token d'accesso già dato non si revoca, e l'app lo verifica in
  locale. Senza dirlo, chi ha perso il telefono lo crederebbe già chiuso.

### Trappole

- ⚠️ **Con `local` un `error` non vuol dire «sei ancora dentro».** auth-js toglie la sessione dai cookie prima della
  richiesta, e l'errore dice solo che il server non l'ha revocata. La route rispondeva 503 su `error`: il velo avrebbe
  tenuto il PIN su un dispositivo senza sessione, e l'app avrebbe detto «non è stato possibile uscire» a chi era uscito.
  Ora l'errore va nel log, e si esce.
- **Quel comportamento è della libreria, quindi si prova la libreria.** Il test della route usava un `signOut()` finto,
  che risponde ciò che gli si dice. Ora usa l'auth-js vero con un servizio finto, nei quattro guasti: rifiuta o non
  risponde, col token valido o scaduto.
- ⚠️ **Con `others` un «riuscito» può essere falso.** Se questa sessione l'ha già chiusa un altro dispositivo, il
  servizio risponde 403, e auth-js lo legge come «già uscito»: nessun errore, e gli altri sono ancora dentro. È proprio
  il caso di chi ha il telefono rubato, se il ladro ha toccato il comando per primo. Prima si chiede l'utente vivo, e la
  frase dice che gli altri non sono usciti.
- **Quella frase nella conferma durava un istante.** Chiedendo l'utente vivo auth-js toglie dai cookie la sessione
  finita, e con lei se ne va la pagina: Next la ridisegna, il proxy manda a `/sign`, e la conferma sparisce con ciò che
  diceva. In locale lo scenario passava perché faceva in tempo a leggerla; in CI no, ed era l'app ad avere torto. Ora si
  va a `/sign` apposta, e la frase sta lì sopra i campi, dove si può anche rientrare.
- **«Fatto.» sotto il gruppo cadeva accanto a «Elimina il tuo account»**, e sembrava il suo esito. L'ha fatto vedere una
  foto, non uno scenario. Ora sta nella riga del comando.

### Come si prova

- `lib/signout-route.test.ts`: i cookie spariscono in ogni guasto, e la richiesta è `scope=local`.
- `tests/e2e/uscita.spec.ts`: due dispositivi veri con lo stesso account. Per sapere se una sessione c'è ancora non
  basta aprire una pagina, perché il token vale lo stesso per un'ora: si riscrive la scadenza nel cookie, e risponde il
  rinnovo.
