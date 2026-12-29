# #292, il terzo pezzo — la scheda rimasta sull'account di prima

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

La sessione è una per tutto il browser. Cambiato account in una scheda, le altre mostrano ancora quello di prima, e ciò
che vi si salva finisce sul nuovo: a schermo c'è il nome di uno, il movimento è dell'altro. Prima serviva uscire e
rientrare in un'altra scheda; col cambio rapido (`issue-292-portachiavi`) diventa un gesto di tutti i giorni.

### Cosa è stato deciso, e perché

- **Chi è attivo lo dice il cookie di sessione, non un cookie in più.** La issue proponeva `seichi-utente-attivo`: un
  secondo cookie per lo stesso dato andrebbe scritto a ogni accesso, cambio e uscita, e il primo dimenticato farebbe
  ricaricare la pagina all'infinito. Quello di Supabase è già leggibile dal browser, e la pagina è resa da quello.
- **Si va in home, non si ricarica.** Il dettaglio di un conto o di un viaggio dell'altro account direbbe «non trovato» a
  chi non ha sbagliato niente. E in home c'è il nome di chi è entrato.
- **Una scheda nascosta aspetta di essere guardata.** Se nel frattempo si torna all'account di prima, il movimento scritto
  a metà c'è ancora. L'avviso fra schede serve quindi solo a due finestre affiancate, che non «tornano» mai a vista.
- **L'avviso lo manda la pagina che si apre, non chi cambia account.** Così vale per l'accesso, per Google, per il cambio e
  per la prossima strada che verrà, senza che nessuna se ne ricordi.
- **Di chi è uscito e basta non ci si occupa**: una scheda senza sessione non può scrivere su nessuno.

### Trappole

- ⚠️ **Fra la decisione di andarsene e la pagina nuova passano secondi, con una rete lenta**, e la pagina vecchia risponde
  ancora: un «Salva» toccato lì finirebbe sull'account sbagliato. Tutta la pagina diventa `inert` nello stesso istante.
- **Eliminato un account si passa al prossimo restando nello stesso documento**, con in memoria i dati di chi non c'è più.
  La guardia ricorda di chi è il documento, e riparte da una pagina intera.
- ⚠️ **Una pagina `inert` che non se ne va è un'app bloccata.** La navigazione si può perdere: Esc, o il passo indietro
  di un pannello che si chiude. Si riprova dopo 10 secondi, e a ogni ritorno sulla scheda.
- **L'account può cambiare mentre la pagina arriva**, quando nessuno ascolta ancora: la guardia guarda anche appena
  montata. L'hanno trovato le due letture indipendenti, con le prove tutte verdi.
- ⚠️ **Il recupero della password aveva lo stesso difetto, fuori dai layout dell'app.** Aperto il link di un account ed
  entrati con un altro in una seconda scheda, il modulo rimasto lì cambiava la password del secondo e chiudeva tutte
  le sue sessioni: il segno del recupero era un `"1"`, buono per chiunque. Adesso porta l'id dell'account del link.
- **Il layout non aspetta la guardia**: sta in un `<Suspense>`, o lo scheletro arriverebbe dopo la lettura dell'utente.

### Come si prova

- `lib/active-user.test.ts`: il cookie lo scrive `@supabase/ssr` vero, intero e a pezzi. Se un aggiornamento ne cambia il
  formato cade qui; senza, la guardia non vedrebbe più niente e nessuno se ne accorgerebbe.
- `tests/e2e/scheda-indietro.spec.ts`: due schede vere nello stesso browser. Senza la guardia, il movimento è davvero
  sull'account che non era a schermo.
- **`serviceWorkers: "block"` non si può usare**: Serwist solleva un'eccezione, e ogni scenario cade per quella.
