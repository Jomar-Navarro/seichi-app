---
paths:
  - "app/(main)/viaggi/**"
  - "components/features/TripTask*.tsx"
  - "components/features/TripReminders*.tsx"
  - "components/features/TripGift*.tsx"
  - "components/features/TripAlert*.tsx"
  - "lib/trip-alert*.ts"
  - "lib/place-zone.ts"
  - "components/features/GiftPeople*.tsx"
  - "components/features/useInstantChange.ts"
  - "supabase/migrations/*trip_tasks*.sql"
  - "supabase/migrations/*trip_gifts*.sql"
  - "supabase/migrations/*trip_alerts*.sql"
  - "supabase/tests/promemoria*.test.sql"
  - "supabase/tests/regali.test.sql"
  - "tests/e2e/viaggi-budget.spec.ts"
  - "tests/e2e/viaggi-regali.spec.ts"
  - "tests/e2e/viaggi-avvisi.spec.ts"
---

# Promemoria e regali di un viaggio

Storia: `docs/storia/fase-viaggi-budget` (i promemoria), `fase-viaggi-ordine` (trascinarli),
`fase-viaggi-regali`, `issue-394-promemoria-avvisi`. Il resto del viaggio è in `viaggi.md`, le schermate in
`docs/design/schede/viaggi.md`.

1. **In quale elenco sta una cosa lo dice `taskList()`** (`lib/trips.ts`): da ricordare, da smistare,
   andata, ritorno. Mai un confronto su `kind` o su `leg` in una schermata. Perché: i conteggi della
   pagina del viaggio e la pagina dei promemoria devono contare le stesse righe.
2. **`leg` NULL vuol dire «non detto»**, e il regalo sta in «Da smistare» finché non lo si tocca. Mai un
   verso proposto o dedotto, né nella migration né a schermo.
3. **Un regalo che cambia verso va in fondo alla sezione nuova**: a `sortTripGift()` e a `saveTripTask()`
   si passa `after`, gli id che là ci sono già. Perché: la sua `position` è di un altro elenco, e senza
   `after` finirebbe in un punto a caso.
   - Da un elenco si scrive solo il campo che cambia, con `update` e il conto delle righe; l'`upsert` è di
     chi scrive o corregge. Perché: un regalo tolto altrove tornava.
4. **`gift_people` non è `trip_people`**: la prima è un elenco dell'account da cui scegliere un nome, la
   seconda sono le persone che dividono le spese. Il regalo tiene il **testo** del nome
   (`trip_tasks.person`), non un id. Perché: togliere una persona dall'elenco non deve cambiare i regali
   già scritti.
5. **Due nomi si confrontano con `samePerson()`**, che ignora le maiuscole come l'indice del database.
6. **Un nome scritto e non confermato vale**: chi salva passa da `settle()`. Perché: chi scrive «Ada» e
   tocca «Salva» crede di averla messa. Toccare un nome dopo lo annulla (`pick()`): vince l'ultima scelta.
7. **Scegliere un nome non toglie il fuoco dal campo** (`onMouseDown` con `preventDefault`). Perché: la
   tastiera del telefono scende, e Invio non aggiunge più.
8. **Ciò che si scrive di getto e il server rifiuta resta a schermo, tutto**, con «Riprova» e gli stessi
   id (`useTaskActions()`, `useGiftPeople()`). L'errore vive in chi resta montato, mai nel gruppo che può
   svuotarsi.

## Gli avvisi

La consegna è in `notifiche-telefono.md`.

1. **Giorno e ora sono quelli del posto in cui si sarà, salvati senza fuso.** L'istante lo ricava il
   database a ogni giro (`trip_zone_at()`). Mai un istante nel database, mai un `Date` con il fuso di chi
   scrive. Perché: spostando una tappa resterebbe l'ora di prima.
2. **`placeAt()` e `alertClock()` (`lib/trip-alerts.ts`) sono la copia di `trip_zone_at()` e
   `due_trip_alerts()`**: si cambiano insieme, e i due file di prove hanno gli stessi casi. Perché: il
   pannello direbbe un'ora, e l'avviso ne avrebbe un'altra.
3. **Chi scrive il punto di una tappa o di un aeroporto scrive anche il suo fuso** (`placeZone()`, solo
   server). Mai chiesto a un servizio. Perché: gli si direbbe dove si va.
4. **Una riga che cambia giorno, ora, avviso o spunta riparte da adesso** (`mark_alert_set()`): un momento
   già passato non avvisa. Una colonna nuova che sposta l'avviso entra in quel trigger.
5. **Un elenco di regali ha le stesse scelte di un regalo solo** (data, ora, anticipo): ciò che aggiungi a
   `trip_tasks` e a `TripTaskSheet` va anche in `trip_gift_alerts` e `TripGiftAlertSheet`. Perché: l'anticipo
   era arrivato in produzione da una parte sola.
6. **Una frase su un avviso dice che è un avviso, e i regali sono «da portare» o «da riportare»**: mai
   «arriva» senza soggetto, mai «ti manca». Perché: sembravano pacchi, e regali da ricevere.
7. **Un pannello che mette un avviso porta `AlertNote`**, che dice quando arriva o perché no. Perché: con
   le notifiche spente si crederebbe di averlo messo.
8. **L'avviso porta alla riga o all'elenco** (`?riga=`, `?elenco=`), che si accende quando si vede: dietro
   il velo del PIN aspetta.
