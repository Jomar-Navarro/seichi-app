---
paths:
  - "app/(main)/viaggi/*/tappe/**"
  - "components/features/TripSight*.tsx"
  - "components/features/TripToday.tsx"
  - "lib/trip-sights*.ts"
  - "supabase/migrations/*trip_sights*.sql"
  - "supabase/tests/posti.test.sql"
  - "tests/e2e/viaggi-posti.spec.ts"
---

# I posti da vedere in una tappa

Storia: `docs/storia/fase-viaggi-posti`. Il resto del viaggio è in `viaggi.md`, le schermate in
`docs/design/schede/viaggi.md`.

Un **posto** è ciò che si va a vedere dentro una tappa: un museo, un quartiere, un mercato. Non è una
tappa (dove si dorme, o si va in giornata), e non è una spesa. A schermo la sezione è «Da vedere».

1. **Il giorno di un posto è uno di quelli della sua tappa**, o NULL, «da decidere». Lo impone il
   database da tutti e due i lati: un giorno di fuori è `SR414`, e spostando la tappa i posti la
   seguono (`follow_stop_days()`). Perché: le date della tappa sono l'unica verità, e un posto in un giorno
   che non c'è non si vedrebbe da nessuna parte.
2. **Il giorno si legge con `sightDay()`**, mai da `sight.day`. Perché: una gita ha un giorno solo, e lì un
   posto senza giorno è comunque di quello.
3. **Il numero del giorno riparte da 1 in ogni tappa** (`stopDays()`), e il giorno in cui si cambia città è
   di tutte e due: l'ultimo di una, il primo dell'altra.
4. **L'ora è un'indicazione e non mette in ordine**: lo fa solo `position`. Perché: chi trascina un posto
   prima di un altro lo ha già deciso, e un ordine che cambia scrivendo un'ora lo contraddice.
5. **Giorno e ordine si scrivono insieme, con `arrange_trip_sights()`**: l'ordine di tutta la tappa, e il
   giorno solo di quello spostato. Perché: il giorno degli altri può essere cambiato altrove, e
   rimandarlo lo riporterebbe indietro.
6. **Si spunta solo fino a oggi** (`canTick()`): domani non si è ancora visto niente. A viaggio chiuso non si
   spunta più, e la casella torna un cerchietto.
7. **Un `SR414` rivalida la pagina** (`sightError()`). Perché: chi lo riceve guarda giorni che non ci sono
   più, e l'errore gli dice di scegliere fra quelli di adesso.
8. **Un pannello aperto da un gruppo che può svuotarsi sta fuori da quel gruppo** (`TripToday`). Perché:
   spostato a domani l'ultimo posto di oggi, la sezione se ne va, e portava via il pannello.
9. **Lo scheletro dell'elenco delle tappe sta in `tappe/(elenco)`**, non in `tappe/`. Perché: da lì
   coprirebbe anche la pagina di una città (`movimento.md` 21).
10. **Un posto scritto di getto e rifiutato si riprova con lo stesso id**, e l'inserimento non riscrive una
    riga che c'è già (`ignoreDuplicates`). Perché: se era stato salvato e intanto ha preso un giorno, la
    riprova glielo toglierebbe.
