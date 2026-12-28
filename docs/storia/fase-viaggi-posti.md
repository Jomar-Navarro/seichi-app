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
- **Spostata la tappa, i posti la seguono**; accorciata da un capo, restano nel loro giorno, che può avere un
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
- L'archivio dei dati porta i posti nel file del viaggio.

### Trovato lavorandoci

- **Lo scheletro dell'elenco copriva la pagina di una città**: `loading.tsx` stava in `tappe/`, che è il segmento
  padre. Ora l'elenco ha il suo gruppo, `tappe/(elenco)`.
- **Spostando a domani l'ultimo posto di oggi spariva il pannello** da cui lo si spostava: stava dentro la sezione
  che si svuotava.
- **Una riprova poteva togliere il giorno a un posto.** Salvato davvero, ma senza risposta, e messo in un giorno da
  un altro dispositivo: l'`upsert` lo riscriveva com'era nato.
- **Il sottotitolo dei pannelli si troncava** proprio sull'ora, a 320 punti e quasi a 414: ora va a capo.
- **Una gita senza alloggio aveva una riga vuota** nell'elenco delle tappe, sopra il conto dei posti.
- **Una prova del trascinamento passava anche senza la difesa**: guardava dove finiva il posto, che un altro
  controllo rimetteva a posto. Ora guarda ciò che si legge mentre lo si tiene.
- **`viaggi-senza-rete` cadeva circa una volta su due**, da prima: annotava una spesa già salvata mentre la home si
  caricava, e la home, giustamente, la toglieva.
