# Viaggi, le tappe — #319

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Cosa chiede chi viaggia

Scesi dal treno la domanda è «dove dormo stasera, e a che indirizzo»; la sera prima, «dove
si va domani e come». Le tappe rispondono a questo. Non sono un'agenda: niente orari, niente
attività, niente prenotazioni.

### Le decisioni

Il mockup (telefono e computer, due temi) è stato approvato il 2026-12-23.

- **L'ingresso è una sezione nella pagina del viaggio** (la tavola B): la tappa di oggi e la
  prossima, con l'alloggio. L'altra proposta era una riga sola accanto a «Contanti» e «Con il
  gruppo», che costringeva a un tocco per sapere dove si dorme.
- **Una tappa si apre per essere letta.** «Modifica» la rende da scrivere nello stesso
  pannello. In viaggio serve l'indirizzo, e un modulo con la tastiera pronta è un modo di
  cambiarlo per sbaglio.
- **Il numero è la posizione** nell'ordine delle date. Nessuna colonna lo dice: sarebbe una
  seconda verità, e spostare una data vorrebbe dire riscrivere tutte le altre.
- **Il giorno in cui si parte vale la tappa d'arrivo**: le date si toccano (3–8, 8–13). Durante
  una gita in giornata vale la gita.
- **Una data fuori dal viaggio si segnala e non si vieta**: un volo parte il giorno prima.
- **Tappa e spesa non si legano.** «Registra la spesa dell'alloggio» apre la spesa con nome e
  data già scritti e basta: due righe collegate chiederebbero cosa succede all'una quando si
  elimina l'altra.
- **La spesa prende il giorno dell'arrivo, o oggi se la tappa deve cominciare.** I soldi escono
  quando si prenota, e una spesa nel futuro starebbe nel mese sbagliato fino ad allora.
- **Le date si propongono**, il primo pezzo di viaggio senza una tappa, e la frase sotto dice
  da dove vengono. Con il viaggio coperto non si propone niente: di solito manca una gita, e
  scelto il giorno la fine è lo stesso.
- **Google Maps è un link**, quello documentato che non chiede chiavi. Il nome del posto esce
  solo quando lo si tocca.

La mappa e il movimento delle tappe non sono in questo pezzo: la prima è la #320, il secondo la
#326. Il progetto di tutti e due è `docs/design/schede/viaggi-movimento.md`, approvato sul
prototipo il 2026-12-23. È nato in tre giri nello stesso giorno: sette momenti; poi un treno e un
aereo fra due tappe, chiesti da Jomar; poi il 3D, chiesto anche lui. Il mezzo si sceglie invece di
ricavarlo dal testo, che non lo dice sempre.

### Come è fatto

- `20261128_trip_stops`: si scrive diretta, con la RLS, come i promemoria. Non tocca i soldi.
  A viaggio chiuso la ferma `guard_closed_trip()`.
- `lib/trip-stops.ts`, funzioni pure: la tappa di oggi, le notti, le date da proporre, di
  quanto si esce dal viaggio, il link.
- `TripStopsSection` nella pagina del viaggio, `TripStopsClient` in `/viaggi/[id]/tappe`,
  `TripStopSheet` per leggerla e scriverla.
- Pezzi generici nuovi: `TextArea`, e per `CommandRow` il segno «↗» di ciò che porta fuori da
  Seichi e il testo che va a capo.

### Trovato collaudando

- Con la fine prima dell'inizio, il calendario di «Al» si apriva su un mese di giorni tutti
  spenti. Era già così nel viaggio nuovo: si apre sul primo giorno che si può scegliere.
- «Alloggio da decidere» sotto una gita in giornata, o una tappa già finita, chiedeva una cosa
  che non serve (`lodgingMissing()`).

### Trovato dalla revisione

- **Un doppio tocco su «Elimina» eliminava senza conferma.** Il pannello è ancorato in basso: al
  primo tocco la riga sparisce, il foglio si accorcia e il bottone rosso finisce sotto il dito.
  Era così anche per «Elimina viaggio», già in produzione, che porta via tutte le spese; e su
  un telefono vero un tocco solo può arrivare doppio (26a, #306). La correzione sta nel bottone
  rosso e in `ConfirmDialog` (`useArmed()`), quindi vale anche per conti, obiettivi, movimenti,
  categorie e ricorrenti. La seconda lettura ha trovato il gemello: la X di una ricevuta e la sua
  «Conferma» sono lo stesso bottone. E a sinistra il secondo tocco cadeva su «Annulla»: la
  domanda si richiudeva da sola, come se il comando non facesse niente (`ConfirmActions`).
- **Una riga di un viaggio chiuso ne poteva uscire** cambiando `trip_id`, con una richiesta scritta a
  mano: `guard_closed_trip()` leggeva solo la riga nuova. Era così anche per i promemoria.
- **La gita il giorno dell'arrivo** (Nara l'8, Kyoto 8–13) non era la tappa di oggi: finisce
  prima, quindi sta prima nell'ordine, e vinceva la città. E durante una gita la pagina del
  viaggio non diceva più dove si dorme: ora la seconda riga è la città di stasera.
- **Una tappa dopo il ritorno** (il viaggio si è accorciato) faceva proporre date fuori dal
  viaggio, con una frase falsa sotto.
- «Registra la spesa dell'alloggio» compariva anche su una gita, che un alloggio non ce l'ha.

### Collaudo

- `lib/trip-stops.test.ts`, con il viaggio della scheda.
- `supabase/tests/tappe.test.sql`: vincoli, privilegi, viaggio chiuso. Controprove senza RLS,
  senza la guardia e senza i vincoli.
- `tests/e2e/viaggi-tappe.spec.ts`: le controprove sono in testa al file, tutte viste rosse.
  Due al primo giro erano rosse per altro (l'orologio di Docker, e una rottura che ne copriva
  un'altra): rifatte una causa alla volta.
- **Una risposta persa si simula con un 500, non facendo cadere la rete**: con la rete giù Next
  mostra «Sei offline» e rimanda l'azione da solo, e il pannello non dà errore.
- **Lo stallo del database locale** («deadlock detected») non era dei test: per il ruolo `postgres`
  ogni `drop trigger` blocca tutte le tabelle di `auth`, dove gli altri worker stanno registrando un
  account. `localSql()` usa `supabase_admin`.
- **Un doppio tocco si prova controllando dove cade** (`doubleTap()`): se il pannello cambiasse
  forma, il punto finirebbe nel vuoto e lo scenario resterebbe verde.
- **Un doppio tocco su «Registra la spesa dell'alloggio» apriva due pannelli**, la spesa e «Nuovo
  movimento»: fra un pannello e il seguente la pagina è viva per 10-20 ms, e il secondo tocco cadeva
  sul «+» della barra. `beforeNextPanel()` ferma i tocchi finché si monta il pannello nuovo.
  Scartato un filtro dopo ogni chiusura, stesso punto entro 400 ms: mangiava la seconda di due X
  toccate in fretta, che è un gesto vero, e tre scenari sono caduti lì. Scartato anche il
  blocco per chi chiude e naviga: nessun pannello ridà i tocchi, e si perdeva il primo sulla pagina
  nuova (lo ha trovato `onboarding.spec.ts`, otto volte su otto).
- **`getByRole("dialog")` non conta un pannello inerte**: quello rimasto sotto si cerca con
  `[role=dialog]`. E due `click` di Playwright sono più lenti del suo `dblclick`: con i primi la
  controprova restava verde.
- La suite accanto a un altro lavoro pesante (qui i fotogrammi in 3D) ha dato tre cadute che da sola
  non dà: 245 su 245.
