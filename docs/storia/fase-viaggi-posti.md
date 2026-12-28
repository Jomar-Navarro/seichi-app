# Viaggi, cosa vedere in una tappa, giorno per giorno — #378

> Storia del progetto. Le regole che ne discendono stanno in `CLAUDE.md` e in `.claude/rules/`; qui c'è il perché.
> Date e stati («da fare», «non ancora», «oggi») sono quelli del giorno in cui furono scritti: la verità di adesso è nel codice e nelle regole.

### Da dove arriva (2026-12-28)

Le tappe dicono in quale città si è e dove si dorme. Dentro una tappa di cinque notti restava un buco: i posti da
visitare si scrivevano nelle note, o altrove. Jomar ha chiesto di poterli segnare lì dentro, e di dividerli per i
giorni che si passano in quella città.

### Le decisioni

- **Un posto non è una tappa.** Una tappa ha notti, un alloggio, un mezzo, e un numero sulla strada del
  viaggio. Dieci musei fra le tappe avrebbero spostato tutti i numeri.
- **Prima si scrivono, poi si decide il giorno.** Un posto nasce «da decidere», e metterlo in un giorno è un
  tocco. Prima di partire l'elenco c'è, il programma no.
- **I giorni si contano dentro la città**: il numero riparte da 1 a ogni tappa, con la data accanto. Il giorno
  in cui ci si sposta è di tutte e due.
- **L'ora è facoltativa e non mette in ordine.** Serve per un biglietto a orario. L'ordine è quello scelto
  trascinando.
- **Spostata la tappa, i posti la seguono**; allungata o accorciata, restano nel loro giorno, che può avere un
  biglietto. Un giorno che non c'è più non butta il posto: torna da decidere. Lo fa il database, perché le
  tappe si spostano anche riordinandole.
- **Eliminata la tappa, i posti se ne vanno**, e la riga che elimina lo dice prima.
- **La spunta c'è solo fino a oggi.** Domani non si è ancora visto niente.
- **La mappa dei posti è un pezzo a parte**, dopo questo.

### Il prototipo, quattro volte

La forma si è decisa su un prototipo da toccare, non su tavole ferme: Jomar ha chiesto di poterlo usare per capire
se era ciò che aveva in mente.

- La seconda versione ha preso le date e il numero del giorno; la terza il riferimento che lui ha indicato, Stippl.
- Era corretta, e sembrava generata: ogni giorno una card col suo titolo, un conteggio e un bottone. La quarta,
  approvata, ha tolto le card: la pagina è la stessa strada delle tappe, un giorno alla volta, coi posti come
  cerchietti lungo la fila di punti.

### Come è fatto

- `20261204_trip_sights`: la tabella, con RLS e la guardia dei viaggi chiusi; il giorno controllato da tutti e due
  i lati (`guard_sight_day()`, `follow_stop_days()`); `arrange_trip_sights()`. Va rilasciata **prima** del codice,
  che legge i posti insieme al viaggio.
- `lib/trip-sights.ts` ha i calcoli; `TripSightsClient` la pagina, `TripSightDay`, `TripSightSheet` e
  `TripSightsOrder` i pannelli, `TripToday` la sezione nella pagina del viaggio.
- `useSortable` ha una riga sopra cui non si va: in «Riordina» i giorni sono righe dell'elenco, e sopra il primo
  non c'è niente.
- Il campo dell'ora dei voli è diventato `TimeField`, lo stesso per i posti.
- L'elenco delle tappe ha un gruppo di rotte suo, `tappe/(elenco)`: il suo scheletro, in `tappe/`, coprirebbe
  anche la pagina di una città.
- In «Oggi a …» il pannello di un posto sta fuori dalla sezione: spostando a domani l'ultimo, la sezione se ne va.
- Un posto mandato due volte non si riscrive: salvato davvero ma senza risposta, e messo intanto in un giorno da
  un altro dispositivo, la riprova glielo toglierebbe.

### Trovato lavorandoci

- **Il sottotitolo dei pannelli si troncava** proprio sull'ora, a 320 punti e quasi a 414: ora va a capo.
- **Una gita senza alloggio aveva una riga vuota** nell'elenco delle tappe, sopra il conto dei posti.
- **Una prova del trascinamento passava anche senza la difesa**: guardava dove finiva il posto, che un altro
  controllo rimetteva a posto. Ora guarda ciò che si legge mentre lo si tiene.
- **`viaggi-senza-rete` cadeva circa una volta su due**, da prima: annotava una spesa già salvata mentre la home si
  caricava, e la home, giustamente, la toglieva.

### Trovato dalla revisione

- **La spunta seguiva un posto mandato a domani**: la casella lì non c'è, e la pagina diceva «1 visto su 3» senza
  dire quale né lasciarlo correggere.
- **«Si torna a casa» poteva essere falso**: con una gita il giorno della partenza la strada portava alla gita, e
  da una tappa dentro un'altra il viaggio sembrava finito.
- **Accorciando una tappa da tutti e due i capi i posti slittavano**, e un biglietto cambiava giorno in silenzio.
- **Due scritture insieme lasciavano un posto in un giorno che non c'è**, contato e invisibile. Provato con due
  sessioni vere sul database locale, col blocco e senza: pgTAP ne ha una sola.
- **Dalla mappa a tutto schermo «Da vedere» aspettava un secondo**, e lasciava nella cronologia una voce di troppo.
- **Un rifiuto in «Oggi a …» poteva non dirlo nessuno**: l'avviso stava nella sezione che se ne va.
- **«Si torna a casa» diceva il falso anche pianificando**: con la sola prima tappa scritta, il viaggio finiva lì.
- **Tolti altrove un posto o la sua tappa, si riprovava per sempre**: l'errore era generico e la pagina restava
  quella di prima. Ora si aggiorna, e dice che cosa non c'è più.
- **Una pagina rimasta indietro spuntava un posto mandato a domani**, e una gita spostata teneva le spunte di chi
  non aveva un giorno. In una gita il giorno ora c'è sempre: lo mette il database, e l'app non fa eccezioni.
- **Cambiato giorno dal pannello, la tastiera ricominciava dall'inizio della pagina**: la riga da cui si era aperto
  rinasce altrove. Ora il fuoco va a quella.
- **Nei giorni di volo «Oggi a …» finiva in fondo**, sotto «Aggiungi spesa», e dalla strada lo scheletro della città
  dopo non sapeva dove si andava.

### Collaudo

- `supabase/tests/posti.test.sql` (62 prove) e `lib/trip-sights.test.ts`.
- `tests/e2e/viaggi-posti.spec.ts`, undici scenari, con le controprove p1–p19 tutte viste rosse; uno in più in
  `viaggi-mappa`, p49. Il primo tentativo di p13 restava verde: nel giorno in cui si cambia città c'era ancora
  un'altra sezione a dirlo, e poi la copia del pannello che esce aveva lo stesso testo.
- Le schermate vere confrontate col prototipo, telefono e computer, scuro e chiaro.
