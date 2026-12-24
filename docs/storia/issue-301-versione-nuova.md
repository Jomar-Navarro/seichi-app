# #301 — dopo un deploy, dire di ricaricare

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva (2026-12-24)

SEICHI-4 su Sentry: 18 secondi dopo il deploy della #296, una scheda rimasta
aperta ha chiesto il budget con il codice vecchio e Next ha sollevato
`UnrecognizedActionError`. L'app diceva «riprova», che non serve finché la
pagina non si ricarica. Era una lettura; può capitare a un salvataggio.

### Com'è fatto

- `lib/new-version.ts` riconosce l'errore e conta i rifiuti. È il solo a
  importare `unstable_isUnrecognizedActionError` di Next.
- Il riconoscimento sta in `logClientError()` e nell'ascoltatore delle promise
  di `ClientErrorReporter`: l'avviso si accende e a Sentry non parte niente.
  I `catch` che non passavano di lì (import, profilo, ricorrenze, lettura
  della campanella) ora ci passano.
- `NewVersionNotice`, nel layout di `(main)`: galleggia sopra i pannelli, sotto
  il velo del PIN, con `KEEP_ALIVE_ATTR` e la regione viva sempre montata. Non
  ricarica mai da sé: dice che ciò che non è salvato andrà riscritto. Chiuso,
  torna al rifiuto successivo. Sul telefono copre la testata del pannello, e
  per questo ha la X.
- Quando c'è stato un rifiuto, `PwaStatus` tace la sua riga «nuova versione».
- ⚠️ L'attributo `data-dialog-keep-alive` ora lo portano due elementi: gli
  scenari che cercavano la regione degli annunci la chiedono con `.sr-only`.

### Trovato dalla revisione

- ⚠️ **«Hai dimenticato il PIN?» toglieva il PIN anche se l'uscita non
  riusciva.** C'era da prima di questa issue: `clearPin()` girava prima di
  `signOut()`, quindi offline restavano la sessione e nessun blocco; dopo un
  deploy succedeva sempre, e l'avviso sotto il velo è inerte. Ora si esce dalla
  route `/auth/signout`, il cui indirizzo non cambia a ogni deploy e che
  risponde 503 se `signOut()` restituisce un errore. Il PIN si toglie solo a
  uscita riuscita; altrimenti resta, e una riga lo dice. Riuscita è solo il
  redirect della route, non seguito (`redirect: "manual"`): seguendolo, un
  `/sign` che non si carica avrebbe detto «non uscito» a chi era uscito.
  `/signout` riesporta la stessa route. Dopo un fallimento il fuoco torna sul
  bottone.
- **«Esci» dalla barra laterale** dopo un deploy sostituiva tutta l'app con la
  pagina d'errore di Next, perché sta fuori da `error.tsx`.
  `signOutOrNotice()` ferma solo quel rifiuto.
- Il ramo `onError` di `ClientErrorReporter` mandava ancora a Sentry l'action
  sconosciuta.
- **Esc col fuoco sull'avviso** chiudeva il pannello sotto, con ciò che c'era
  scritto.

### Cosa resta fuori

- **`deploymentId` / Skew Protection**: non adottato. Ricarica da sé solo alla
  navigazione dopo un deploy, quindi accorcia la finestra ma non copre un'action
  chiamata senza navigare; e per servirla dal deploy vecchio serve
  l'instradamento dell'host, che Next non fa.
- Le pagine di accesso e l'onboarding non hanno l'avviso, e «Esci» di `/start`
  resta un'action.
- Le action lanciate in `startTransition` senza `catch` (password, email,
  eliminazione dell'account) finiscono nel confine di `(main)/error.tsx`, come
  ogni loro eccezione: lì l'avviso compare, ma il modulo è già andato.

### Il collaudo

- Vitest (`lib/new-version.test.ts`): un altro errore, anche con lo stesso nome,
  non conta; ogni rifiuto conta e avvisa chi ascolta.
- Playwright (`versione-nuova.spec.ts`): il rifiuto è quello vero del server,
  cambiando `next-action` in un id sconosciuto. Una lettura, un salvataggio col
  pannello aperto, e un 500 che non deve accendere l'avviso.
- Controprove, ciascuna con la sua build: `noteUnrecognizedAction()` che
  risponde sempre `false` fa cadere i primi due sull'avviso che manca; in
  `logClientError()`, tolto il `return`, cadono sugli stessi due i rapporti
  partiti verso `/api/errori`. Il 500 resta verde in entrambe.
- Dalla revisione: in `blocco.spec.ts` l'uscita con ogni action rifiutata, e
  quella che non riesce (rete assente, e 503 della route); in
  `versione-nuova.spec.ts` «Esci» dalla barra
  laterale ed Esc dall'avviso. Controprove: `clearPin()` prima dell'uscita,
  `action={signOut}` nudo, `onKeyDown` spento fanno cadere ciascuna il suo
  scenario; tolto il controllo sulla risposta di `/auth/signout`, cade quello
  del 503.
- Quel 503 però lo finge Playwright, e la route non gira. Che sia lei a darlo
  quando `signOut()` fallisce lo prova `lib/signout-route.test.ts`, con le
  dipendenze finte: ignorando l'errore, risponde 302 e cade.
- Senza una prova sua: il ramo `onError` di `ClientErrorReporter`.
- Non provato: un deploy vero, un telefono vero, VoiceOver (un pannello
  `aria-modal` potrebbe tenergli nascosto ciò che sta fuori).
