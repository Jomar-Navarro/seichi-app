---
paths:
  - "components/features/TripFlight*.tsx"
  - "components/features/TripStopsList.tsx"
  - "components/features/TripStopsSection.tsx"
  - "lib/trip-flights*.ts"
  - "lib/flight-words*.ts"
  - "lib/clock-input*.ts"
  - "supabase/migrations/*trip_flights*.sql"
  - "supabase/tests/voli.test.sql"
  - "tests/e2e/viaggi-voli.spec.ts"
---

# I voli di un viaggio

Storia: `docs/storia/fase-viaggi-voli`. Le tappe e il resto del viaggio sono in `viaggi.md`, i voli sulla
mappa in `mappa.md`, le schermate in `docs/design/schede/viaggi.md`.

1. **Un volo non è legato a una tappa e non ha una posizione**: dove sta fra le tappe lo dicono le date
   (`flightsByGap()`, `roadOf()`). Mai un `stop_id`, mai un `sort` in una schermata. Perché: spostare o
   eliminare una tappa non deve perdere un volo, e quello del ritorno non ha una tappa d'arrivo.
2. **Lo scalo non si scrive, si ricava**: due voli di seguito, il secondo dallo stesso posto, a meno di 24
   ore (`layover()`). Non è una tappa: ha il suo conto. Chi esce a vedere la città scrive una tappa, e
   lo scalo sparisce da sé.
3. **Le ore sono quelle del posto, come sul biglietto**: stringhe senza fuso («2026-11-02T10:35»), mai
   `new Date(stringa)`. Due ore si sottraggono solo se sono dello stesso posto: la durata di un volo non
   si mostra, perché senza i fusi sarebbe falsa.
4. **Dove si è adesso lo dice `whereNow()`**, con l'ora del telefono (`useClientClock()`), e le schermate lo
   chiedono solo a lei: l'elenco, la pagina del viaggio e la mappa (`hereNow()`) devono dire lo stesso.
   `currentStop()` da sola non sa che si è ancora in aeroporto. Su un volo perso non si è mai.
5. **Un arrivo prima della partenza non è un errore**: passando il cambio di data succede. Lo è solo
   quando nessun fuso lo spiega (`flightTimesError()`, gli stessi limiti del database).
6. **Il giorno di arrivo si propone quando si è scritta l'ora** (`arrivalDay()`), e si vede nel campo prima
   di salvare. Da dove e quando parte il volo dopo si propone solo se è certo (`proposeFlight()`).
   Perché: un giorno indovinato in silenzio è un volo perso.
7. **`samePlace()` dice se due aeroporti sono della stessa città, `sameChoice()` se due voci sono la
   stessa.** Perché: Haneda e Narita fanno uno scalo, ma Kyoto e Osaka, a 43 km, sono due scelte.
8. ⚠️ **Fuori vanno solo il testo di «Da» e «A»**, alla ricerca dei posti, **e il numero del volo a Google,
   quando si tocca «Stato del volo»**: mai le ore, il viaggio, i posti insieme al numero.
