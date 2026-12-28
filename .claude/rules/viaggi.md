---
paths:
  - "app/(main)/viaggi/**"
  - "app/api/cambio/**"
  - "components/features/Trip*.tsx"
  - "components/features/Trips*.tsx"
  - "components/features/*Trips.tsx"
  - "components/features/useOpenMovement.ts"
  - "components/features/useTodayRate.ts"
  - "components/UI/StepSheet.tsx"
  - "lib/trips.ts"
  - "lib/trip-money.ts"
  - "lib/trip-here*.ts"
  - "lib/currency-*.ts"
  - "lib/today-rate*.ts"
  - "lib/trip-summary.ts"
  - "lib/plan.ts"
  - "lib/trip-stops.ts"
  - "lib/stops-*.ts"
  - "components/UI/stops-motion.ts"
  - "components/features/useStopsMotion.ts"
  - "components/UI/traveler.ts"
  - "supabase/migrations/*trips*.sql"
  - "supabase/migrations/*budget_plans*.sql"
  - "supabase/migrations/*trip_tasks*.sql"
  - "supabase/migrations/*trip_stop*.sql"
  - "supabase/migrations/*trip_order*.sql"
  - "supabase/tests/viaggi.test.sql"
  - "supabase/tests/piani.test.sql"
  - "supabase/tests/promemoria.test.sql"
  - "supabase/tests/tappe.test.sql"
  - "supabase/tests/ordine.test.sql"
  - "tests/e2e/viaggi*.spec.ts"
  - "tests/e2e/support/rates.ts"
---

# Viaggi

Storia: `docs/storia/fase-viaggi-nucleo`, `fase-viaggi-contanti`, `fase-viaggi-cambio-di-oggi`,
`fase-viaggi-riepilogo`, `issue-344-valuta-per-paese`, `fase-viaggi-budget`, `fase-viaggi-tappe`,
`fase-viaggi-movimento`, `fase-viaggi-ordine`, `fase-viaggi-senza-rete` e `fase-viaggi-al-giorno`. Il contratto sui soldi è
`docs/progetti/viaggi/modello.md`, le schermate `docs/design/schede/viaggi.md`. La mappa delle
tappe ha le sue regole in `mappa.md`, i voli in `voli.md`, i posti da vedere in `posti.md`, le spese
annotate senza rete in `pwa.md`.

## Le parole

Fissate come quelle del glossario di `CLAUDE.md`, che ha **Conto collegato**.

| parola | significa | dove si calcola |
|---|---|---|
| **Posizione** | sopra zero mi devono, sotto zero devo io. A schermo solo parole, «Ti devono», «Devi al gruppo»; mai «saldo» | `account_balances`, `trip_positions` |
| **La tua parte** | la mia quota delle spese del gruppo: l'unica che entra in Spese. L'importo intero è «Speso in tutto» | `save_trip_expense()` |
| **Puoi ancora spendere** | il mio budget − la mia parte, anche di ciò che hanno pagato altri. Mai «Disponibile», che è del mese | `allowance()` in `lib/plan.ts` |
| **Limite** | il tetto facoltativo di una categoria, in tutto o al giorno. Non è un `budget` dell'app | `save_trip_plan_row()` |

## I soldi

1. **La mia posizione è il saldo del conto collegato** (`accounts.trip_id`), quella
   degli altri viene da `trip_positions`. Mai ricalcolarla in una schermata. Perché:
   sono due calcoli indipendenti, e `viaggi.test.sql` prova che coincidono.
2. **La mia parte è una `spesa`, tutto il resto è un `trasferimento`.** Un rimborso non
   è un'entrata. Perché: Spese, Flusso, budget e Disponibile devono dire solo la mia
   parte.
3. **Si scrive solo dalle funzioni del database** (`save_trip`, `save_trip_expense`,
   `delete_trip_expense`, `close_trip`, `delete_trip`). Una guardia rifiuta il resto con
   `SR412`. Perché: spesa, quote e movimenti a metà lasciano un conto che non torna.
4. **Gli id li sceglie il client, una volta per apertura del pannello** (`newUuid()`).
   Perché: un secondo tocco, o la rete che cade dopo aver salvato, riscrive la stessa riga.
5. **La divisione esiste due volte**, in SQL (la fonte) e in `divideExpense()` (l'anteprima):
   si cambiano insieme, e i due file di prove hanno gli stessi casi.
6. **Una valuta estera si scrive col codice** (`formatOriginal()`), mai col simbolo.
   Perché: «¥» è lo yen e lo yuan. `TRIP_CURRENCIES` non è `CURRENCIES`. Si sceglie da
   `TripCurrencyPicker`, che va anche senza rete: niente import dinamici né richieste. Dall'elenco
   (`lib/currency-countries.ts`) non se ne tolgono, o una spesa già scritta non si corregge più.
7. **Chiuso è il conto collegato archiviato**, non una colonna. Si chiude solo con tutte
   le posizioni a zero, e chiuso si legge soltanto.

8. **I contanti rimasti si sommano, non si salvano** (`cashLeft()`): i cambi arrivati in un
   conto meno le spese pagate da lì. Il cambio non si chiede mai: è `original_amount /
   amount`. Perché: quello ufficiale non è ciò che si è pagato, e una copia divergerebbe.
9. **Una voce letta per il suo cambio guarda `kind`**: il conto di una spesa è `account_id`,
   quello che un `cambio` ha riempito è `to_account_id`. Possono essere lo stesso conto: euro
   in contanti dati per yen in contanti.
10. **La valuta proposta e quelle a un tocco vengono da `currenciesInPlay()`**, mai da un
    rimborso, e «l'ultima» da `lastEntry()`. Perché: un rimborso è nella mia valuta ovunque, e un
    albergo col giorno del check-in resterebbe il primo fino ad allora.
11. **Il cambio di oggi è l'ultimo gradino**, in `proposeAmount()` e nel vetro (`lastRate()`): si
    chiede solo se niente di segnato dà un cambio, non si salva, e ciò che si scrive a mano vince
    anche se arriva dopo. Perché: è un cambio di riferimento, non ciò che si è pagato.
12. ⚠️ **Al servizio dei cambi vanno due valute dei nostri elenchi e un giorno, dal server**: mai un
    importo, il viaggio, l'indirizzo di chi chiede. Una richiesta diversa entra in
    `viaggi-cambio.spec.ts`, che la legge intera, e nell'inventario dei dati (#135).

## Il budget

1. **Lo speso di un viaggio è la mia parte** (`trip_positions.owed`), mai ciò che ho pagato.
   Perché: i soldi anticipati per il gruppo tornano, e il budget è di una persona sola.
2. **I calcoli stanno in `lib/plan.ts`** e nessun risultato si salva. «Al giorno» conta oggi
   compreso e si arrotonda per difetto, o la somma dei giorni supera il budget. **Nella valuta del
   posto** (`lib/trip-here.ts`) è un'indicazione: nessun altro numero parte da lì.
3. **Le barre delle categorie hanno una scala sola, in euro** (`spendingScale()`); il limite è
   una tacca. Perché: con due scale, due spese uguali avevano barre diverse.
4. **Budget e limiti si scrivono con `save_trip_plan_row()`**; i promemoria direttamente, con
   la RLS. A viaggio chiuso li ferma `guard_closed_trip()`.

## Le tappe

1. **Il numero di una tappa è la sua posizione** nell'ordine di `loadTrip` (inizio, fine,
   creazione). Mai una colonna, mai un `sort` in una schermata. Perché: le date sono l'unica
   verità, e spostarne una deve bastare.
2. **La tappa di oggi la dice `currentStop()`**, e coi voli `whereNow()` (`voli.md`): il giorno in cui si parte vale già quella
   d'arrivo, e una gita in giornata vince sulla città. Perché: le date si toccano, e due tappe
   risponderebbero entrambe «oggi».
3. **Una data fuori dal viaggio si segnala, non si rifiuta** (`outsideTrip()`), né nel modulo né
   nella action.
4. **Il movimento delle tappe e della mappa segue `docs/design/schede/viaggi-movimento.md`**, misure
   comprese. Il cambio di città è l'unica cosa dell'app che parte senza un gesto (D29): una volta, e
   le parole sono giuste già prima che finisca. Perché: l'indirizzo dove si dorme non aspetta.
5. **Tappa e spesa non si legano.** Una spesa aperta da una tappa riceve un `draft` e non salva
   da sola.
6. **L'elenco è uno solo, `TripStopsList`**, per la pagina e per il suo scheletro: chi aggiunge un
   pezzo a una riga gli dà il suo `data-stop-part`. Perché: `stops-motion.ts` muove i pezzi per nome,
   e uno senza nome compare di colpo. Dal viaggio all'elenco volano gli elementi veri, non le copie di
   `journey-motion.ts`: lo scheletro ha già le tappe (`tripPreview`).
7. **Il mezzo non si ricava dal testo**: NULL vuol dire «non detto».
8. **Riordinarle è cambiarne i giorni** (`orderStops()`): ognuna tiene le sue notti, una gita va con la
   sua città, e si scrive tutto o niente (`move_trip_stops()`). Perché: a metà, due tappe avrebbero
   gli stessi giorni.

## Il resto dell'app

1. **Un lettore nuovo di `accounts` decide se vuole il conto di un viaggio**
   (`isOwnAccount()`, `activeAccounts()`): non si propone, non si conta, non si guarda.
   Resta nel saldo complessivo.
2. **Un elenco di movimenti su tutti i conti nasconde il gemello** (`hideTripTwins`), o
   una cena pagata da me compare due volte.
3. **Il tocco su un movimento passa da `useOpenMovement()`**, mai da `openEditModal()`: un
   movimento di viaggio è metà di una spesa, e si cambia da lei.

## Le schermate

La pagina risponde prima di tutto a «quanto posso ancora spendere»: ciò che serve ogni tanto
sta in un pannello o in fondo.

1. **La direzione la dicono le parole** («Devi al gruppo», «Ti devono»): cifra neutra,
   in valore assoluto, senza segno.
2. **La data di una voce passa da `sameDayInstant()`** scrivendo e da `dbInstant()`
   rileggendo. Perché: le liste leggono il giorno in UTC, e in Giappone le 8 del mattino
   sono ancora ieri.
3. **Un pannello aperto dall'indirizzo si monta dopo l'idratazione** (`useHydrated()`), o
   nasce `inert` e nessun tocco gli arriva. Vale per ogni parametro che apre un pannello.
4. **Non si chiede un conto, si chiede «Carta» o «Contanti»** (`useTripPay()`). Il conto resta
   scritto sotto, con «Cambia»; quello dei contanti nasce da solo. ⚠️ Cambiando modo si torna
   al conto della voce, mai alla proposta. Perché: un tocco di troppo spostava la spesa.
5. **Da soli (`people.length === 1`) il gruppo sparisce**, e ciò che dipende da lui va forzato,
   non solo nascosto. Perché: una divisione rimasta sotto bloccava «Salva» in silenzio.
6. **Promemoria e regali** hanno le loro regole in `promemoria.md`.
7. **Il riepilogo per il gruppo (`tripSummary()`) lo legge chi non ha Seichi**: mai «Tu», mai
   l'indirizzo email. Una voce nuova che muove le posizioni si elenca anche lì. Perché: parte e
   pagato da soli non spiegano più «Per pareggiare».
8. **Un tocco, una sola richiesta al telefono** (`navigator.share()` o gli appunti), e nessun
   `await` prima. Perché: la prima consuma il permesso del tocco, e Safari rifiuta la seconda.
