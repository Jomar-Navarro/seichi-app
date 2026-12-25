# Viaggi, riordinare trascinando — #345

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva (2026-12-24)

Jomar: «nella tappe volevo un drag e drop per riordinarle magari che è più facile invece di cambiare ogni
singola tappa», e lo stesso per le cose da ricordare e i regali. Per scambiare due tappe si correggevano a
mano le date di tutte e due, e una cosa da ricordare restava dov'era nata.

### Le decisioni

- **Le notti restano, si spostano i giorni.** È ciò che si vuole scambiando due città: cinque notti a Kyoto
  sono cinque anche dopo.
- **L'ordine delle tappe resta quello delle date.** Una colonna accanto sarebbe una seconda verità: qui
  riordinare vuol dire scrivere giorni nuovi.
- **I giorni liberi non seguono una tappa.** Due giorni senza niente fra la seconda e la terza restano fra
  la seconda e la terza, qualunque esse siano.
- **Una gita va con la città in cui si dorme**, e non ha una maniglia sua. Chi comincia il giorno in cui
  l'altra finisce invece sta per conto suo: è una sosta lungo la strada.
- **Un pannello, non una modalità dell'elenco.** Lì le righe si aprono col tocco e in mezzo ci sono i voli,
  che non si spostano perché hanno il giorno del biglietto.
- **Il pannello dice cosa può non valere più**: l'alloggio e come si arriva sono parole di chi viaggia.
- **Le tappe si salvano con un tocco, i promemoria da soli.** Spostare una tappa ne cambia altre, e prima di
  confermare si vuole vedere come viene; una cosa da ricordare non cambia che il suo posto.
- **Un promemoria ha un posto suo** (`position`), NULL finché non lo si sposta: così uno nuovo va in fondo.
- **Nessuna libreria.** Le righe sono poche, e il movimento è quello dell'app.
- **Un limite che resta: due soste senza notti che finiscono lo stesso giorno.** Le date non dicono quale viene
  prima. Riaprendo decide chi è stata scritta prima, e una può diventare la gita dell'altra, senza una
  maniglia sua. Per distinguerle ci vorrebbe la colonna scartata qui sopra.

### Come è fatto

- `20261202_trip_order`: `position` sui promemoria; `order_trip_tasks()` e `move_trip_stops()`, coi privilegi
  di chi le chiama. La seconda riceve tutte le tappe del viaggio, anche le ferme, coi giorni che si vedevano:
  se intanto una è cambiata altrove, è stata aggiunta o non c'è più, il calcolo è sbagliato per tutte e non si
  scrive niente (`SR409`). Accetta anche chi ha già i giorni nuovi, cioè lo stesso ordine mandato due volte: la
  prima risposta può essersi persa per strada, e chi riprova non deve leggere che le tappe sono cambiate.
- `lib/stops-order.ts` calcola i giorni nuovi, `lib/reorder.ts` dove cade una riga: funzioni pure.
- `useSortable`, `SortRow` e `SortGrip` servono alle tappe, alle cose da ricordare e ai regali. Mentre si
  trascina le righe restano ferme nel DOM e si spostano con `translate`; l'ordine vero cambia al rilascio.

### Trovato lavorandoci

- **La nota sotto l'elenco compare al rilascio.** Durante il gesto allungherebbe il foglio, che dal fondo
  cresce verso l'alto, e l'elenco si sposterebbe sotto il dito. Anche al rilascio l'elenco saltava su di
  colpo: ora il foglio scivola insieme alle righe.
- **L'ultimo posto finiva dietro la barra in basso.** L'elenco smetteva di scorrere appena la riga presa
  aveva l'ultimo posto, e sul telefono quel posto non si vedeva. L'ha trovato la prova col dito su 24 righe.
- **Rimettendo una tappa al suo posto i giorni non tornavano**, con due tappe accavallate: si ricalcolava dal
  risultato di prima, che le aveva già separate. Ora si tiene solo l'ordine scelto, e si parte sempre dalle
  tappe com'erano all'apertura.

- **Una tappa aggiunta altrove passava inosservata.** Si mandavano, e si controllavano, solo le tappe mosse:
  con una gita aggiunta da un altro dispositivo, o una città ferma allungata, si salvavano giorni calcolati
  senza di lei. L'ha trovato la lettura indipendente, prima del merge.
- **La nota taceva di chi resta fermo.** Scambiando Tokyo e Kyoto a Osaka si arriva da un'altra città, anche
  se i suoi giorni sono gli stessi: ora la nomina, se c'è scritto come ci si arriva.

### Collaudo

- `lib/stops-order.test.ts` e `lib/reorder.test.ts`; `ordine.test.sql` (pgTAP, 31 prove: i rifiuti, il secondo
  utente, il viaggio chiuso), con quattro difese tolte una alla volta.
- `viaggi-ordine.spec.ts`: col mouse, col dito e con le frecce, un gesto interrotto, due salvataggi che
  falliscono, il viaggio chiuso, e la riga che non salta quando la si lascia. Controprove o1–o10.
- Le schermate vere confrontate con le tavole, telefono e computer, scuro e chiaro.
