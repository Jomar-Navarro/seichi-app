# #351 — annotare senza rete anche fuori dai viaggi

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva

Con la #309 (`fase-viaggi-senza-rete`) si annotava solo con un viaggio aperto, e la riga «1 spesa da confermare»
stava solo nella sua pagina. Riaprendo l'app si arriva in home: lì niente ricordava ciò che era rimasto sul
telefono. Jomar ha chiesto la riga in home e la stessa cosa per le spese di tutti i giorni.

### Cosa è stato deciso, e perché

- **Si dice dove va la spesa mentre la si scrive**, non dopo: a casa, giorni più tardi, un «12,50» senza nota non
  dice più se era del gruppo. Il selettore c'è solo con un viaggio aperto, e nei suoi giorni parte da «Nel viaggio».
- **Fuori dal viaggio c'è solo la valuta dei conti.** Un movimento non ha una valuta sua, e Seichi non converte.
- **Un segno per ciò che sta fuori, niente per ciò che sta nel viaggio** (`outside`): le annotazioni già sui
  telefoni erano tutte di un viaggio, e restano valide senza toccarle.
- **La conferma è «Nuovo movimento», non un pannello nuovo.** Ci sono già categoria, conto, data e ricevute.
- **Niente «Ripeti» alla conferma**: `create_recurring_rule()` non prende l'id dell'annotazione, e una conferma
  ripetuta farebbe due regole.
- **Senza rete solo spese.** Un'entrata si annota lo stesso e si cambia tipo alla conferma: un selettore in più alla
  cassa costerebbe a tutte le altre.
- **La spesa di un viaggio nel frattempo chiuso si salva come movimento**, invece di restare sul telefono finché
  il viaggio non si riapre. Era scritta in yen: l'importo in euro si chiede, e resta scritto quanto c'era.
- **L'annotazione ora dice di quale viaggio è** (`trip`), e la home la porta lì. Quelle di prima non lo dicono, e
  vanno in quello in corso. Con due viaggi aperti la propone ancora la pagina di entrambi: se senza rete ne è stato
  scelto uno per l'altro, si apre quello giusto. Quella di un viaggio chiuso non la propone nessuno, solo la home:
  finirebbe nei conti di un altro gruppo.

### Trappole

- **`saveTransaction()` non prendeva un id.** Ora con l'id dell'annotazione fa un `upsert`: una risposta persa e una
  seconda conferma riscrivono la stessa riga. Quella di un altro utente la rifiuta la RLS.
- **La home legge gli ultimi cinque movimenti**, e tanto basta a togliere dal telefono l'annotazione la cui
  risposta si è persa. Se il movimento è più indietro la si ripropone, e salvarla di nuovo riscrive lo stesso.
- **Lo stesso id non basta fra un viaggio e i movimenti**: il movimento di una spesa di viaggio ha un id suo. Salvata
  nel viaggio con la risposta persa, e riproposta a viaggio chiuso, la spesa si sarebbe contata due volte; e così
  al contrario. Chi conferma guarda prima dall'altra parte, lo dice, e lascia solo eliminare l'annotazione.
- **«In corso» non è «partito per ultimo»**: un fine settimana finito e mai chiuso vinceva sul viaggio lungo in
  cui si era (`currentTrip()`).
- **Dalla home il viaggio si apre con `?spesa=<id dell'annotazione>`.** Il server non la conosce, perché sta solo sul
  telefono: la pagina la cerca dopo l'idratazione.
- **Il selettore spingeva lo zero sotto il bottone** su un telefono alto 667. Sotto i 740 px l'etichetta «Nota» passa
  nel segnaposto e gli spazi si stringono. L'altezza si legge all'apertura e basta: con la tastiera del telefono
  aperta lo schermo si abbassa, e il campo si sposterebbe mentre ci si scrive.
- **Il segnalibro vecchio non dice i giorni del viaggio**: si scarta, e la home lo riscrive alla prima apertura.

### Collaudo

- `lib/offline-notes.test.ts`: il segnalibro vecchio, le date del viaggio, dove si conferma ogni annotazione.
- `tests/e2e/senza-rete.spec.ts` e `viaggi-senza-rete.spec.ts`; ciò che hanno in comune sta in `support/offline.ts`.
  Le controprove sono in testa ai file.
