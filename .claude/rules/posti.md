---
paths:
  - "app/(main)/viaggi/*/tappe/**"
  - "components/features/TripSight*.tsx"
  - "components/features/TripToday.tsx"
  - "lib/trip-sights*.ts"
  - "supabase/migrations/*trip_sight*.sql"
  - "supabase/tests/posti.test.sql"
  - "tests/e2e/viaggi-posti*.spec.ts"
---

# I posti da vedere in una tappa

Storia: `docs/storia/fase-viaggi-posti`, e `fase-viaggi-posti-mappa`. Il resto del viaggio è in `viaggi.md`, dove
stanno sulla mappa in `mappa.md`, le schermate in `docs/design/schede/viaggi.md`.

Un **posto** è ciò che si va a vedere dentro una tappa: un museo, un quartiere, un mercato. Non è una
tappa (dove si dorme, o si va in giornata), e non è una spesa. A schermo la sezione è «Da vedere».

1. **Il giorno di un posto è uno di quelli della sua tappa**, o NULL, «da decidere». Lo impone il
   database da tutti e due i lati: un giorno di fuori è `SR414`, e spostando la tappa i posti la
   seguono (`follow_stop_days()`). Perché: le date della tappa sono l'unica verità, e un posto in un giorno
   che non c'è non si vedrebbe da nessuna parte.
   - Spostata vuol dire le stesse notti, o giorni tutti nuovi. Allungata o accorciata, i posti restano nel
     loro giorno: può esserci un biglietto.
   - Chi scrive un giorno blocca prima la tappa (`for share`), poi i posti. Perché: due scritture insieme si
     vedevano a vicenda com'erano prima, e passavano tutte e due.
2. **In una gita un posto ha sempre un giorno, il suo**: lo mette il database, chiunque lo scriva. Perché: lì
   non c'è «Da decidere», e uno senza giorno si vedrebbe solo grazie a un'eccezione in ogni schermata.
3. **Il numero del giorno riparte da 1 in ogni tappa** (`stopDays()`), e il giorno in cui si cambia città è
   di tutte e due: l'ultimo di una, il primo dell'altra.
4. **L'ora è un'indicazione e non mette in ordine**: lo fa solo `position`. Perché: chi trascina un posto
   prima di un altro lo ha già deciso, e un ordine che cambia scrivendo un'ora lo contraddice.
5. **Giorno e ordine si scrivono insieme, con `arrange_trip_sights()`**: l'ordine di tutta la tappa, e il
   giorno solo di quello spostato. Perché: il giorno degli altri può essere cambiato altrove, e
   rimandarlo lo riporterebbe indietro.
6. **Si spunta solo fino a oggi** (`canTick()`): domani non si è ancora visto niente. A viaggio chiuso non si
   spunta più, e la casella torna un cerchietto. Un posto mandato a domani, o rimesso da decidere, perde la
   spunta, a schermo e nel database. Perché: la casella lì non c'è, e non si potrebbe più togliere. Per lo
   stesso motivo il server spunta solo ciò che è entro l'oggi di chi scrive.
7. **Un rifiuto che viene da un altro dispositivo rivalida la pagina** (`sightError()`, `updateSight()`): i
   giorni della tappa cambiati, il posto o la tappa tolti. Perché: chi lo riceve guarda ciò che non c'è più,
   e riproverebbe per sempre.
8. **Un pannello aperto da un gruppo che può svuotarsi sta fuori da quel gruppo** (`TripToday`), e così ciò
   che non si è salvato. Perché: spostato a domani l'ultimo posto di oggi, la sezione se ne va. Il fuoco torna
   alla riga nuova con `useFocusBack()`: quella da cui si era aperto non c'è più.
9. **La città dopo è quella in cui si dorme lasciando questa** (`stopAfter()`), mai la riga che segue. Perché:
   può esserci in mezzo una gita, e due tappe possono sovrapporsi. E a casa si torna quando finisce il
   viaggio, non dopo l'ultima tappa scritta: «Si torna a casa» era falso.
10. **Lo scheletro dell'elenco delle tappe sta in `tappe/(elenco)`**, non in `tappe/`. Perché: da lì
   coprirebbe anche la pagina di una città (`movimento.md` 21).
11. **Un posto scritto di getto e rifiutato si riprova con lo stesso id**, e l'inserimento non riscrive una
    riga che c'è già (`ignoreDuplicates`). Perché: se era stato salvato e intanto ha preso un giorno, la
    riprova glielo toglierebbe.
12. **Il conto di una città è quello di tutti i suoi posti**, nell'elenco e nel pannello della mappa; quanti
    siano sulla mappa lo dice solo la città, «4 posti su 6». Perché: accanto a «6 posti da vedere» c'era «Da
    vedere · 4 posti».
