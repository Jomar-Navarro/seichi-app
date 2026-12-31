---
paths:
  - "supabase/**"
  - "types/**"
  - "app/**/*.ts"
  - "app/**/impostazioni/**/page.tsx"
  - "app/**/layout.tsx"
  - "components/UI/TransactionForm.tsx"
  - "components/features/CategoryManager.tsx"
  - "components/features/GoalSheet.tsx"
  - "lib/account*.ts"
  - "lib/analytics.ts"
  - "lib/attachment-paths.ts"
  - "lib/budget.ts"
  - "lib/first-steps-server.ts"
  - "lib/investments.ts"
  - "lib/jobs.ts"
  - "lib/notifications.ts"
  - "lib/rate-limit.ts"
  - "lib/recurring.ts"
  - "lib/totals.ts"
  - "lib/transaction-utils.ts"
  - "lib/trips.ts"
  - "lib/export/**"
  - "lib/import/**"
  - "lib/supabase/**"
  - "components/UI/useClientRows.ts"
  - "tests/e2e/support/**"
---

# Lo schema: tabelle, funzioni, invarianti

Il riferimento per chi legge o scrive dati. Come si scrive una migration:
`database.md`; come si rilascia: `rilascio.md`. I tipi esatti stanno in
`types/database.ts` (generato, mai a mano); i client usano `AppDatabase`
(`types/database-app.ts`), i generati più ciò che il catalogo non dichiara. Qui c'è
ciò che i tipi non dicono. Storia: `docs/storia/schema-annotato`.

Colonne in inglese, id UUID (eccezione: `job_runs.id`), denaro `numeric(10,2)`. Ogni
tabella ha anche `created_at`.

## Le tabelle

```
profiles         id (= auth.users.id), currency (NULL = onboarding non finito), language
                 ('it'|'en'), theme, full_name, avatar_url — nessun default
categories       id, user_id, name, icon, color, type, target_amount, target_date
                 type: spesa | entrata | investimento | risparmio | abbonamento
accounts         id, user_id, name, type (solo icona ed etichetta), icon, color,
                 initial_balance, archived, trip_id (il conto collegato di un viaggio)
transactions     id, user_id, account_id, to_account_id, category_id, type, amount > 0
                 (senza segno), date (timestamp SENZA fuso), notes(255), investment_type,
                 recurring_rule_id, import_id, import_key, trip_expense_id
                 type: le cinque delle categorie + trasferimento + disinvestimento
recurring_rules  id, user_id, account_id, category_id, type, amount > 0, notes, frequency
                 (settimanale|mensile|annuale), start_date, next_run, end_date, active
budgets          id, user_id, category_id (NULL = globale, solo mensile), period, amount
                 (NULL = lapide), valid_from (sempre un confine di periodo)
notifications    id, user_id, type, payload jsonb (fatti, non frasi), dedup_key,
                 destination, read
imports          id, user_id, account_id (il conto del file), source, filename
attachments      id, user_id, transaction_id, storage_path, mime_type, size_bytes
job_runs         id (identity), job_name, run_at, step, status, details — RLS, zero policy
trips            id, user_id, name, start_date, end_date, currency (la proposta per una spesa),
                 pay_account_id, home_currency (quella del profilo quando è nato)
trip_people      id, user_id, trip_id, name (NULL solo su is_me), is_me, position
trip_expenses    id, user_id, trip_id, kind (spesa|rimborso|cambio), date, notes, category_id,
                 payer_id, payee_id, account_id, to_account_id, split (uguali|diverse),
                 original_amount + currency, amount (nella valuta del profilo)
trip_shares      (expense_id, person_id), trip_id, user_id, amount, original_amount
budget_plans     id, user_id, month O trip_id: il piano di un viaggio, o di un mese (#146)
budget_plan_rows id, plan_id, trip_id, user_id, side (soldi = il budget | voci = un limite), type,
                 category_id, label, amount, per_day, position
trip_tasks       id, user_id, trip_id, kind (ricordare|regalo), title, person, due_date, due_time, done,
                 alert (quanto prima, da `ALERTS`), time_zone (di chi scrive), alert_set_at,
                 position (NULL = mai messo in ordine: sta in fondo, da quello scritto prima),
                 leg (andata|ritorno, solo di un regalo; NULL = non detto)
trip_gift_alerts (trip_id, leg), user_id, due_date, due_time, alert (mai NULL), time_zone,
                 alert_set_at: l'avviso di un elenco di regali
gift_people      id, user_id, name (unico per utente, senza distinguere le maiuscole): a chi si fanno i
                 regali, per ogni viaggio. Non è trip_people, e un regalo ne tiene solo il nome
trip_stops       id, user_id, trip_id, place, start_date, end_date, lodging, arrival_mode (il mezzo;
                 NULL = non detto), arrival, notes, latitude + longitude (insieme o NULL = non è
                 sulla mappa), country, time_zone (del punto): l'ordine è quello delle date, non c'è una position
trip_sights      id, user_id, trip_id, stop_id, name, day (uno di quelli della tappa; NULL = da
                 decidere), visit_time (non mette in ordine), notes, seen, position (come trip_tasks),
                 latitude + longitude (insieme o NULL = non è sulla mappa)
trip_flights     id, user_id, trip_id, from_place + to_place, coi loro punti, paesi e fusi, departs_at +
                 arrives_at (timestamp SENZA fuso: le ore del posto), flight_number, notes: non è
                 legato a una tappa, e lo scalo non si scrive
rate_events      id, user_id, action (receipt|import|export|avatar|archive) — RLS, zero policy:
                 la scrive solo consume_rate_limit()
```

## Funzioni e viste

- `account_balances` (vista, `security_invoker`): il saldo di ogni conto.
- `dashboard_totals(bounds, account)`.
- `budgets_at()` e `set_budget()`.
- `generate_recurring_transactions()`: restituisce gli id delle regole saltate.
- `run_daily_jobs()`: la lancia pg_cron alle 03:00 UTC; ricorrenti, poi notifiche.
- `daily_job_health()`: la leggono l'app e il controllo esterno (`server.md`).
- `import_transactions()` (`security invoker`), con il tetto degli import: oltre,
  `SR429` con i secondi nel `detail`.
- `send_due_pushes()`: la lancia pg_cron ogni minuto (`notifiche-telefono.md`); `trip_zone_at()` e
  `due_trip_alerts()` le dicono quali promemoria.
- `consume_rate_limit(action)`: 0 e registra, o i secondi da aspettare.
- `delete_current_user(dry_run)`.
- `save_trip()`, `save_trip_expense()`, `delete_trip_expense()`, `close_trip()`,
  `delete_trip()`: l'unica via per scrivere un viaggio; `save_trip_plan_row()` il suo
  budget. `trip_positions` (vista, `security_invoker`): chi ha pagato, chi deve.
- `order_trip_tasks()` e `move_trip_stops()`: un ordine scelto trascinando, scritto tutto o niente.
  `arrange_trip_sights()` scrive l'ordine dei posti di una tappa, e il giorno di uno solo.

## Le invarianti che il database impone

L'app ci conta.

- **Destinazione** (`to_account_id`): obbligatoria su `trasferimento`, facoltativa su
  `risparmio` e `investimento`, vietata altrove, mai uguale all'origine. Un
  trasferimento non ha categoria; un `disinvestimento` usa una categoria di tipo
  `investimento`, presa in prestito.
- **Saldo**: lo aumentano solo `entrata` e `disinvestimento`; il trasferimento sposta
  denaro fra due conti.
- ⚠️ **`category_id` è in cascata**: eliminare una categoria cancella i suoi movimenti
  (ci poggia l'eliminazione di un obiettivo).
- **Le altre chiavi esterne**: `account_id` non ha azione (un conto si archivia, e si
  elimina solo a zero movimenti); `import_id` è in cascata (annulla l'import). Le
  chiavi composite `(account_id, user_id)`, `(category_id, user_id)` e
  `(transaction_id, user_id)` legano i dati al proprietario; sulle regole la categoria
  si annulla con `set null (category_id)`, che lascia `user_id`.
- **Viaggi**: tabelle, movimenti e conto collegato si scrivono solo dalle loro funzioni
  (`SR412`); chiuso solo da pari (`SR411`), e chiuso non si tocca (`SR410`); con un
  viaggio aperto la valuta del profilo non cambia (`SR413`). `move_trip_stops()` vuole tutte
  le tappe del viaggio, e si ferma se una non ha più i giorni che si vedevano, o ne manca una (`SR409`);
  lo stesso ordine mandato due volte passa, perché la prima risposta può essersi persa. Un posto sta in
  un giorno della sua tappa (`SR414`), e se la tappa si sposta la segue: un giorno che non c'è più torna NULL.
- **Deduplica**: `transactions` è unica su `(user_id, import_key)`, con i NULL
  distinti; `budgets` è unica con `NULLS NOT DISTINCT`.

**Debito deliberato**: `transactions.date` è senza fuso, e regge perché Supabase è in
UTC.
