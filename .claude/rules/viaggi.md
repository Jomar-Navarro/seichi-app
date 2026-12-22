---
paths:
  - "app/(main)/viaggi/**"
  - "components/features/Trip*.tsx"
  - "components/features/Trips*.tsx"
  - "components/features/*Trips.tsx"
  - "components/features/useOpenMovement.ts"
  - "components/UI/StepSheet.tsx"
  - "lib/trips.ts"
  - "lib/trip-money.ts"
  - "supabase/migrations/*trips*.sql"
  - "supabase/tests/viaggi.test.sql"
  - "tests/e2e/viaggi*.spec.ts"
---

# Viaggi

Storia: `docs/storia/fase-viaggi-nucleo` e `fase-viaggi-contanti`. Il contratto sui soldi è
`docs/progetti/viaggi/modello.md`, le schermate `docs/design/schede/viaggi.md`.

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
   Perché: «¥» è lo yen e lo yuan. `TRIP_CURRENCIES` non è `CURRENCIES`.
7. **Chiuso è il conto collegato archiviato**, non una colonna. Si chiude solo con tutte
   le posizioni a zero, e chiuso si legge soltanto.

8. **I contanti rimasti si sommano, non si salvano** (`cashLeft()`): i cambi arrivati in un
   conto meno le spese pagate da lì. Il cambio non si chiede mai: è `original_amount /
   amount`. Perché: quello ufficiale non è ciò che si è pagato, e una copia divergerebbe.
9. **Una voce letta per il suo cambio guarda `kind`**: il conto di una spesa è `account_id`,
   quello che un `cambio` ha riempito è `to_account_id`.

## Il resto dell'app

1. **Un lettore nuovo di `accounts` decide se vuole il conto di un viaggio**
   (`isOwnAccount()`, `activeAccounts()`): non si propone, non si conta, non si guarda.
   Resta nel saldo complessivo.
2. **Un elenco di movimenti su tutti i conti nasconde il gemello** (`hideTripTwins`), o
   una cena pagata da me compare due volte.
3. **Il tocco su un movimento passa da `useOpenMovement()`**, mai da `openEditModal()`: un
   movimento di viaggio è metà di una spesa, e si cambia da lei.

## Le schermate

1. **La direzione la dicono le parole** («Devi al gruppo», «Ti devono»): cifra neutra,
   in valore assoluto, senza segno.
2. **La data di una voce passa da `sameDayInstant()`** scrivendo e da `dbInstant()`
   rileggendo. Perché: le liste leggono il giorno in UTC, e in Giappone le 8 del mattino
   sono ancora ieri.
3. **Un pannello aperto dall'indirizzo si monta dopo l'idratazione** (`useHydrated()`), o
   nasce `inert` e nessun tocco gli arriva. Vale per ogni parametro che apre un pannello.
