# #292, il secondo pezzo (#367) — il portachiavi: più account sullo stesso dispositivo

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

La #292 chiede di passare da un account all'altro senza rifare l'accesso. Il primo pezzo ha sistemato l'uscita
(`issue-292-esci-qui`); questo è la parte del server. Nessuna schermata la usa ancora: l'interfaccia aspetta il mockup.

### Cosa è stato deciso, e perché

- **Gli altri account stanno in un cookie httpOnly, ognuno col suo refresh token.** In `localStorage` li leggerebbe
  qualsiasi script della pagina, e nel database sarebbe una tabella di credenziali. L'account attivo resta nei cookie di
  Supabase, dove è sempre stato.
- **Al massimo cinque account, l'attivo compreso.** Un cookie ha un tetto, e oltre cinque l'elenco non si guarda più.
- **«Esci» e «Hai dimenticato il PIN?» chiudono tutti gli account del dispositivo.** Il PIN li copre tutti: chi lo
  dimentica e rientra in uno troverebbe gli altri aperti, senza PIN. Uscire da uno solo è già possibile
  (`/auth/signout?solo=questo`), e lo userà l'interfaccia.
- **Eliminato un account si passa al prossimo**, se c'è, invece che al benvenuto.
- **Togliere un account lo revoca sul server.** Dimenticarne la chiave lascerebbe la sessione aperta, e nessuno saprebbe
  più chiuderla da qui.
- **Il «dopo il login» è una funzione sola**, `afterSignIn()`: login, `/callback` e cambio account. Erano due copie della
  stessa regola, e il cambio sarebbe stato la terza.

### Trappole

- ⚠️ **Una chiave non si rinnova col client dei cookie.** Se GoTrue la rifiuta e il token d'accesso dell'attivo è scaduto,
  auth-js toglie la sessione che trova: quella dell'account sbagliato. Si usa un client che non ha memoria.
- ⚠️ **Un refresh token vale una volta sola.** Riusato, GoTrue chiude la sessione. Quello nuovo va nel cookie subito,
  prima di qualunque passo che possa fallire.
- ⚠️ **`setSession()` può togliere la sessione che c'era.** Succede se il server risponde che quella nuova non esiste più:
  il cambio fallisce, e chi l'ha chiesto si troverebbe fuori anche dal suo account. Si rimette quella di prima.
- **Una rete giù non è una sessione finita, e nemmeno troppi tentativi.** Solo se la sessione è finita davvero la chiave
  si toglie; negli altri casi resta, e la frase dice di riprovare.
- **`/callback` scriveva i cookie sulla risposta**, perché quella costruita a mano sembrava l'unica su cui arrivassero di
  sicuro. Next ci unisce quelli di `cookies()`: lo dicono il suo codice e lo scenario, che passa prima e dopo.

### Per chi farà l'interfaccia

- Col servizio giù il rinnovo di una chiave ci mette fino a 30 secondi prima di arrendersi: serve un tetto dal lato di chi
  tocca, come in `useSignOut()`.
- `useSignOut()` toglie il PIN. Uscendo da un account solo, con altri rimasti, il PIN deve restare.

### Come si prova

- `lib/portachiavi.test.ts`, `lib/cambio-account.test.ts` e `lib/signout-route.test.ts` usano l'auth-js vero con un servizio
  finto: i guasti sono suoi, non di un `signOut()` che risponde ciò che gli si dice.
- `tests/e2e/accesso.spec.ts`: l'arrivo da un link. Il codice che GoTrue spedirebbe si scrive nel database locale.
