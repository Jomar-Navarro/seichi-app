-- ============================================================================
-- 20261125 — Viaggi: le spese di gruppo (#305, parte di #303)
-- ============================================================================
-- Il contratto è `docs/progetti/viaggi/modello.md`: qui c'è come lo si impone.
--
-- Ogni viaggio ha un conto collegato, e il suo saldo è la MIA posizione verso il
-- gruppo. La mia parte di una spesa è una `spesa`, tutto il resto è un
-- `trasferimento`, che non entra in Spese, Flusso, budget e Disponibile.
--
-- Cosa fa, in ordine:
--   0. guardia: serve la `20261118` (le chiavi composite verso `categories`);
--   1. `trips`, `trip_people`, `trip_expenses`, `trip_shares`, con RLS;
--   2. `accounts.trip_id` e `transactions.trip_expense_id`;
--   3. i trigger: sul conto di un viaggio niente di estraneo, e un viaggio si scrive solo
--      dalle funzioni del punto 6; categorie, ricevute e valuta del profilo comprese;
--   4. `account_balances` con `trip_id` in coda;
--   5. `trip_positions`: chi è sopra e chi è sotto, calcolato alla lettura;
--   6. `save_trip()`, `save_trip_expense()`, `close_trip()`, `delete_trip()`,
--      `delete_trip_expense()`;
--   7. `trip_transfer_has_twin()`, per la lista su tutti i conti;
--   8. `delete_current_user()` con le tabelle nuove.
--
-- ⚠️ Un viaggio con delle spese si elimina con `delete_trip()`, non con un `delete` su
-- `trips`: persone, conto e spese si tengono a vicenda, e l'esito di tre cascate
-- dipenderebbe da quale trigger scatta prima (provato: fallisce sulle quote). La
-- chiave di `trip_expenses` verso `trips` è `no action` apposta: il `delete` diretto
-- si ferma lì, con un errore che nomina la causa.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Il codice di oggi non conosce le
-- tabelle nuove e continua a funzionare; quello nuovo, senza, risponderebbe 404.
--
-- Rieseguibile: `if not exists`, vincoli tolti per nome e rimessi, `or replace`.
-- La controprova è `supabase/tests/viaggi.test.sql`.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Guardia
-- ----------------------------------------------------------------------------
do $$
begin
	if not exists (select 1 from pg_constraint where conname = 'transactions_category_owner_fkey') then
		raise exception 'STOP: manca la 20261118 (categories_owner_fkeys): questo file ne usa le chiavi composite.';
	end if;
	-- Il § 8 ridefinisce `delete_current_user()` senza i piani: rieseguito dopo, tornerebbe in
	-- vigore una versione superata, e i piani se ne andrebbero solo per caso, in cascata.
	if exists (select 1 from information_schema.tables where table_schema = 'public' and table_name = 'budget_plans') then
		raise exception 'STOP: la 20261126 è già stata eseguita. Questo file ridefinisce delete_current_user() SENZA i piani. Su un database allineato non ha nulla da fare.';
	end if;
end $$;


-- ----------------------------------------------------------------------------
-- 1. Le tabelle
-- ----------------------------------------------------------------------------
-- `currency` è solo la prima proposta per una spesa: la valuta vera sta sulla voce.
-- `pay_account_id` è il conto scelto creando il viaggio, proposto per la prima spesa.
-- `home_currency` è la valuta del profilo quando il viaggio è nato: gli importi delle sue
-- voci sono convertiti in quella, e chiuso il viaggio il profilo può cambiarla.
-- «Chiuso» non è una colonna: è il conto collegato archiviato (`close_trip()`).
create table if not exists public.trips (
	id             uuid        not null default gen_random_uuid(),
	user_id        uuid        not null references auth.users (id) on delete cascade,
	name           varchar(50) not null,
	start_date     date        not null,
	end_date       date,
	currency       varchar(3)  not null,
	home_currency  varchar(3)  not null,
	pay_account_id uuid,
	created_at     timestamptz not null default now(),
	constraint trips_pkey primary key (id),
	constraint trips_id_user_key unique (id, user_id),
	constraint trips_name_check check (btrim(name) <> ''),
	constraint trips_dates_check check (end_date is null or end_date >= start_date),
	constraint trips_currency_check check (currency ~ '^[A-Z]{3}$'),
	-- ⚠️ `set null` con la colonna: senza, annullerebbe anche `user_id` (#158).
	constraint trips_pay_account_owner_fkey foreign key (pay_account_id, user_id)
		references public.accounts (id, user_id) on delete set null (pay_account_id)
);
create index if not exists trips_user_id_idx on public.trips (user_id);
create index if not exists trips_pay_account_idx on public.trips (pay_account_id) where pay_account_id is not null;

-- La riga «io» non ha un nome: lo dice l'app, nella lingua di adesso.
create table if not exists public.trip_people (
	id         uuid        not null default gen_random_uuid(),
	user_id    uuid        not null references auth.users (id) on delete cascade,
	trip_id    uuid        not null,
	name       varchar(50),
	is_me      boolean     not null,
	position   integer     not null,
	created_at timestamptz not null default now(),
	constraint trip_people_pkey primary key (id),
	constraint trip_people_id_trip_user_key unique (id, trip_id, user_id),
	constraint trip_people_name_check check (is_me = (name is null) and btrim(name) <> ''),
	constraint trip_people_trip_owner_fkey foreign key (trip_id, user_id)
		references public.trips (id, user_id) on delete cascade
);
create unique index if not exists trip_people_one_me_idx on public.trip_people (trip_id) where is_me;
create index if not exists trip_people_trip_idx on public.trip_people (trip_id, user_id);
create index if not exists trip_people_user_idx on public.trip_people (user_id);

-- Le voci del viaggio. `amount` è nella valuta del profilo ed è quello che conta;
-- il cambio non si salva, è sempre `original_amount / amount`.
-- `date` è senza fuso come `transactions.date`: i movimenti la ricevono tale e quale.
-- Le chiavi verso le persone portano anche `trip_id`: pagante di un altro viaggio
-- non è un errore da controllare, è una riga che non si può scrivere.
create table if not exists public.trip_expenses (
	id              uuid          not null default gen_random_uuid(),
	user_id         uuid          not null references auth.users (id) on delete cascade,
	trip_id         uuid          not null,
	kind            varchar(10)   not null,
	date            timestamp     not null,
	notes           varchar(255),
	category_id     uuid,
	payer_id        uuid          not null,
	payee_id        uuid,
	account_id      uuid,
	to_account_id   uuid,
	split           varchar(10),
	original_amount numeric(14,2) not null,
	currency        varchar(3)    not null,
	amount          numeric(10,2) not null,
	created_at      timestamptz   not null default now(),
	constraint trip_expenses_pkey primary key (id),
	constraint trip_expenses_id_user_key unique (id, user_id),
	constraint trip_expenses_id_trip_user_key unique (id, trip_id, user_id),
	constraint trip_expenses_kind_check check (kind::text = any (array['spesa', 'rimborso', 'cambio']::text[])),
	constraint trip_expenses_amounts_check check (amount > 0 and original_amount > 0),
	constraint trip_expenses_currency_check check (currency ~ '^[A-Z]{3}$'),
	constraint trip_expenses_split_check check (
		case when kind = 'spesa' then split is not null and split::text = any (array['uguali', 'diverse']::text[])
		     else split is null end),
	constraint trip_expenses_payee_check check (
		(kind = 'rimborso') = (payee_id is not null) and payee_id is distinct from payer_id),
	constraint trip_expenses_category_check check (kind = 'spesa' or category_id is null),
	constraint trip_expenses_accounts_check check (
		case kind
			when 'spesa'  then to_account_id is null
			when 'cambio' then account_id is not null and to_account_id is not null
			else account_id is null or to_account_id is null
		end),
	constraint trip_expenses_trip_owner_fkey foreign key (trip_id, user_id)
		references public.trips (id, user_id),
	constraint trip_expenses_payer_fkey foreign key (payer_id, trip_id, user_id)
		references public.trip_people (id, trip_id, user_id),
	constraint trip_expenses_payee_fkey foreign key (payee_id, trip_id, user_id)
		references public.trip_people (id, trip_id, user_id),
	constraint trip_expenses_category_owner_fkey foreign key (category_id, user_id)
		references public.categories (id, user_id) on delete set null (category_id),
	constraint trip_expenses_account_owner_fkey foreign key (account_id, user_id)
		references public.accounts (id, user_id),
	constraint trip_expenses_to_account_owner_fkey foreign key (to_account_id, user_id)
		references public.accounts (id, user_id)
);
create index if not exists trip_expenses_trip_date_idx on public.trip_expenses (trip_id, date desc, id);
create index if not exists trip_expenses_user_idx on public.trip_expenses (user_id);
create index if not exists trip_expenses_payer_idx on public.trip_expenses (payer_id);
create index if not exists trip_expenses_payee_idx on public.trip_expenses (payee_id) where payee_id is not null;
create index if not exists trip_expenses_category_idx on public.trip_expenses (category_id) where category_id is not null;
create index if not exists trip_expenses_account_idx on public.trip_expenses (account_id) where account_id is not null;
create index if not exists trip_expenses_to_account_idx on public.trip_expenses (to_account_id) where to_account_id is not null;

-- Chi ha partecipato, e per quanto. `amount` può essere zero: un centesimo diviso in
-- tre lascia due parti vuote, e chi le ha resta comunque un partecipante.
create table if not exists public.trip_shares (
	expense_id      uuid          not null,
	person_id       uuid          not null,
	trip_id         uuid          not null,
	user_id         uuid          not null references auth.users (id) on delete cascade,
	amount          numeric(10,2) not null,
	original_amount numeric(14,2),
	constraint trip_shares_pkey primary key (expense_id, person_id),
	constraint trip_shares_amounts_check check (amount >= 0 and (original_amount is null or original_amount > 0)),
	constraint trip_shares_expense_fkey foreign key (expense_id, trip_id, user_id)
		references public.trip_expenses (id, trip_id, user_id) on delete cascade,
	constraint trip_shares_person_fkey foreign key (person_id, trip_id, user_id)
		references public.trip_people (id, trip_id, user_id)
);
create index if not exists trip_shares_person_idx on public.trip_shares (person_id);
create index if not exists trip_shares_user_idx on public.trip_shares (user_id);

do $$
declare
	t text;
begin
	foreach t in array array['trips', 'trip_people', 'trip_expenses', 'trip_shares'] loop
		execute format('alter table public.%I enable row level security', t);
		execute format('drop policy if exists %I on public.%I', t || '_select_own', t);
		execute format('drop policy if exists %I on public.%I', t || '_insert_own', t);
		execute format('drop policy if exists %I on public.%I', t || '_update_own', t);
		execute format('drop policy if exists %I on public.%I', t || '_delete_own', t);
		execute format('create policy %I on public.%I for select to authenticated using ((select auth.uid()) = user_id)', t || '_select_own', t);
		execute format('create policy %I on public.%I for insert to authenticated with check ((select auth.uid()) = user_id)', t || '_insert_own', t);
		execute format('create policy %I on public.%I for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id)', t || '_update_own', t);
		execute format('create policy %I on public.%I for delete to authenticated using ((select auth.uid()) = user_id)', t || '_delete_own', t);
	end loop;
end $$;


-- ----------------------------------------------------------------------------
-- 2. Il legame con conti e movimenti
-- ----------------------------------------------------------------------------
-- Sta su `accounts` e non su `trips`: chi legge i conti ha già la riga davanti.
alter table public.accounts add column if not exists trip_id uuid;
alter table public.accounts drop constraint if exists accounts_trip_owner_fkey;
alter table public.accounts add constraint accounts_trip_owner_fkey
	foreign key (trip_id, user_id) references public.trips (id, user_id) on delete cascade;
create unique index if not exists accounts_trip_id_key on public.accounts (trip_id);

-- Un movimento per tipo: una spesa produce al massimo un trasferimento e una spesa.
-- I NULL sono distinti, quindi i movimenti normali non si toccano.
alter table public.transactions add column if not exists trip_expense_id uuid;
alter table public.transactions drop constraint if exists transactions_trip_expense_owner_fkey;
alter table public.transactions add constraint transactions_trip_expense_owner_fkey
	foreign key (trip_expense_id, user_id) references public.trip_expenses (id, user_id) on delete cascade;
alter table public.transactions drop constraint if exists transactions_trip_type_check;
alter table public.transactions add constraint transactions_trip_type_check
	check (trip_expense_id is null or type::text = any (array['spesa', 'trasferimento']::text[]));
create unique index if not exists transactions_trip_expense_type_key on public.transactions (trip_expense_id, type);


-- ----------------------------------------------------------------------------
-- 3. Sul conto di un viaggio scrivono solo le spese del viaggio
-- ----------------------------------------------------------------------------
-- Le action rifiutano già, con una frase. Questo copre ciò che le salta: una POST
-- diretta all'API, l'import, il job delle ricorrenti. Un solo movimento estraneo e il
-- saldo del conto non è più la posizione verso il gruppo.
create or replace function public.guard_trip_account()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	-- `to_jsonb` perché la stessa funzione serve due tabelle, e `recurring_rules` non ha
	-- queste due colonne: `new.trip_expense_id` là sarebbe un errore.
	if to_jsonb(new) ->> 'trip_expense_id' is null and exists (
		select 1 from public.accounts a
		where a.id in (new.account_id, (to_jsonb(new) ->> 'to_account_id')::uuid) and a.trip_id is not null
	) then
		raise exception 'il conto di un viaggio si muove solo dalle sue spese' using errcode = 'SR412';
	end if;
	return new;
end $$;
revoke all on function public.guard_trip_account() from public, anon, authenticated;

drop trigger if exists transactions_guard_trip_account on public.transactions;
create trigger transactions_guard_trip_account
	before insert or update of account_id, to_account_id, trip_expense_id on public.transactions
	for each row execute function public.guard_trip_account();

-- Una regola su quel conto verrebbe saltata ogni notte dal trigger qui sopra: meglio
-- non farla nascere.
drop trigger if exists recurring_rules_guard_trip_account on public.recurring_rules;
create trigger recurring_rules_guard_trip_account
	before insert or update of account_id on public.recurring_rules
	for each row execute function public.guard_trip_account();

-- Un viaggio si scrive solo dalle funzioni del § 6, che aprono la porta con
-- `seichi.trip_write` per la loro transazione. PostgREST non sa impostarla: una scrittura
-- diretta su una quota, su un movimento di viaggio o sullo stato del conto collegato
-- passerebbe la RLS e romperebbe le invarianti senza un errore (revisione della #305).
-- ⚠️ `pg_trigger_depth() > 1` lascia passare le cascate: eliminare un utente, o una spesa
-- con i suoi movimenti. Senza utente (la console) si passa: lì sa che cosa sta facendo.
create or replace function public.guard_trip_write()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if pg_trigger_depth() = 1 and auth.uid() is not null
	   and coalesce(current_setting('seichi.trip_write', true), '') <> 'on' then
		raise exception 'un viaggio si scrive solo dalle sue funzioni' using errcode = 'SR412';
	end if;
	if tg_op = 'DELETE' then
		return old;
	end if;
	return new;
end $$;
revoke all on function public.guard_trip_write() from public, anon, authenticated;

do $$
declare
	t text;
begin
	foreach t in array array['trips', 'trip_people', 'trip_expenses', 'trip_shares'] loop
		execute format('drop trigger if exists %I on public.%I', t || '_guard_write', t);
		execute format('create trigger %I before insert or update or delete on public.%I for each row execute function public.guard_trip_write()', t || '_guard_write', t);
	end loop;
end $$;

-- Con la condizione nel trigger, un movimento e un conto normali non pagano niente.
drop trigger if exists transactions_guard_trip_insert on public.transactions;
create trigger transactions_guard_trip_insert before insert on public.transactions
	for each row when (new.trip_expense_id is not null) execute function public.guard_trip_write();
drop trigger if exists transactions_guard_trip_update on public.transactions;
create trigger transactions_guard_trip_update before update on public.transactions
	for each row when (old.trip_expense_id is not null or new.trip_expense_id is not null) execute function public.guard_trip_write();
drop trigger if exists transactions_guard_trip_delete on public.transactions;
create trigger transactions_guard_trip_delete before delete on public.transactions
	for each row when (old.trip_expense_id is not null) execute function public.guard_trip_write();
drop trigger if exists accounts_guard_trip_insert on public.accounts;
create trigger accounts_guard_trip_insert before insert on public.accounts
	for each row when (new.trip_id is not null) execute function public.guard_trip_write();
drop trigger if exists accounts_guard_trip_update on public.accounts;
create trigger accounts_guard_trip_update before update on public.accounts
	for each row when (old.trip_id is not null or new.trip_id is not null) execute function public.guard_trip_write();
drop trigger if exists accounts_guard_trip_delete on public.accounts;
create trigger accounts_guard_trip_delete before delete on public.accounts
	for each row when (old.trip_id is not null) execute function public.guard_trip_write();

-- Eliminare una categoria cancella i suoi movimenti, in cascata. Quelli di un viaggio no:
-- sparirebbe la mia parte e resterebbe la spesa, e il conto non direbbe più la mia
-- posizione. Restano, senza categoria, come la voce del viaggio.
create or replace function public.keep_trip_movements()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	update public.transactions t set category_id = null
	where t.category_id = old.id and t.trip_expense_id is not null;
	return old;
end $$;
revoke all on function public.keep_trip_movements() from public, anon, authenticated;
drop trigger if exists categories_keep_trip_movements on public.categories;
create trigger categories_keep_trip_movements before delete on public.categories
	for each row execute function public.keep_trip_movements();

-- Una ricevuta su un movimento di viaggio resterebbe orfana nello Storage: il movimento
-- nasce e sparisce con la sua spesa, e nessuno raccoglierebbe il file (#120).
create or replace function public.guard_trip_attachment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if exists (select 1 from public.transactions t where t.id = new.transaction_id and t.trip_expense_id is not null) then
		raise exception 'un movimento di viaggio non ha ricevute' using errcode = 'SR412';
	end if;
	return new;
end $$;
revoke all on function public.guard_trip_attachment() from public, anon, authenticated;
drop trigger if exists attachments_guard_trip on public.attachments;
create trigger attachments_guard_trip before insert on public.attachments
	for each row execute function public.guard_trip_attachment();

-- Con un viaggio aperto la valuta del profilo non cambia, da qualunque porta: gli importi
-- del viaggio sono già convertiti in quella.
create or replace function public.guard_trip_currency()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if exists (select 1 from public.accounts a where a.user_id = new.id and a.trip_id is not null and not a.archived) then
		raise exception 'c''è un viaggio aperto in un''altra valuta' using errcode = 'SR413';
	end if;
	return new;
end $$;
revoke all on function public.guard_trip_currency() from public, anon, authenticated;
drop trigger if exists profiles_guard_trip_currency on public.profiles;
create trigger profiles_guard_trip_currency before update of currency on public.profiles
	for each row when (old.currency is distinct from new.currency) execute function public.guard_trip_currency();


-- ----------------------------------------------------------------------------
-- 4. account_balances, con trip_id in coda
-- ----------------------------------------------------------------------------
create or replace view public.account_balances
with (security_invoker = true) as
with movimenti as (
	select t.account_id as acct,
	       case when t.type::text = any (array['entrata', 'disinvestimento']::text[]) then t.amount else -t.amount end as delta
	from public.transactions t
	union all
	select t.to_account_id as acct, t.amount as delta
	from public.transactions t
	where t.to_account_id is not null
)
select a.id, a.user_id, a.name, a.type, a.icon, a.color, a.initial_balance, a.archived, a.created_at,
       (a.initial_balance + coalesce(sum(m.delta), 0::numeric))::numeric(12,2) as balance,
       a.trip_id
from public.accounts a
left join movimenti m on m.acct = a.id
group by a.id;


-- ----------------------------------------------------------------------------
-- 5. Le posizioni
-- ----------------------------------------------------------------------------
-- `balance` sopra zero: al gruppo quella persona ha dato più di quanto le toccasse.
-- Per la riga «io» deve coincidere con il saldo del conto collegato: sono due calcoli
-- indipendenti, e la prova pgTAP li confronta.
create or replace view public.trip_positions
with (security_invoker = true) as
select p.trip_id, p.user_id, p.id as person_id, p.name, p.is_me, p.position,
       coalesce(paid.tot, 0)::numeric(12,2)  as paid,
       coalesce(owed.tot, 0)::numeric(12,2)  as owed,
       (coalesce(paid.tot, 0) - coalesce(owed.tot, 0) + coalesce(sent.tot, 0) - coalesce(got.tot, 0))::numeric(12,2) as balance
from public.trip_people p
left join lateral (select sum(e.amount) as tot from public.trip_expenses e where e.payer_id = p.id and e.kind = 'spesa') paid on true
left join lateral (select sum(s.amount) as tot from public.trip_shares s where s.person_id = p.id) owed on true
left join lateral (select sum(e.amount) as tot from public.trip_expenses e where e.payer_id = p.id and e.kind = 'rimborso') sent on true
left join lateral (select sum(e.amount) as tot from public.trip_expenses e where e.payee_id = p.id and e.kind = 'rimborso') got on true;


-- ----------------------------------------------------------------------------
-- 6. Le porte per scrivere
-- ----------------------------------------------------------------------------
-- Tutte `security invoker`: girano sotto la RLS di chi chiama.
-- Codici per l'app: SR410 viaggio chiuso, SR411 non siete pari, SR412 conto di un
-- viaggio, SR413 viaggio in un'altra valuta, 22023 richiesta che l'app non avrebbe
-- dovuto mandare.
--
-- ⚠️ Gli id li manda il client, e sono la difesa dal doppio tocco: la seconda
-- chiamata con lo stesso id riscrive la stessa riga invece di crearne un'altra.

-- Crea o modifica un viaggio: la riga, i partecipanti, il conto collegato e, solo alla
-- nascita, il conto nuovo da cui si paga. `p_people` sono gli altri, in ordine:
-- [{"id": …, "name": …}]. Chi manca dall'elenco si toglie, e se ha già delle spese lo
-- ferma la chiave esterna (23503).
create or replace function public.save_trip(
	p_trip_id        uuid,
	p_name           text,
	p_start_date     date,
	p_end_date       date,
	p_currency       text,
	p_people         jsonb,
	p_pay_account_id uuid default null,
	p_new_account    jsonb default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
	uid   uuid := auth.uid();
	v_new  boolean;
	v_pay  uuid := p_pay_account_id;
	v_home text;
begin
	if uid is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;
	if p_trip_id is null or jsonb_typeof(p_people) is distinct from 'array' then
		raise exception 'viaggio incompleto' using errcode = '22023';
	end if;

	perform 1 from public.trips t where t.id = p_trip_id for no key update;
	v_new := not found;

	if exists (select 1 from public.accounts a where a.trip_id = p_trip_id and a.archived) then
		raise exception 'il viaggio è chiuso' using errcode = 'SR410';
	end if;

	perform set_config('seichi.trip_write', 'on', true);
	if v_new and p_new_account is not null then
		v_pay := (p_new_account ->> 'id')::uuid;
		insert into public.accounts (id, user_id, name, type, icon, color)
		values (v_pay, uid, btrim(p_new_account ->> 'name'), p_new_account ->> 'type',
		        p_new_account ->> 'icon', p_new_account ->> 'color')
		on conflict (id) do nothing;   -- due primi salvataggi insieme: il secondo trova il conto
	end if;
	if exists (select 1 from public.accounts a where a.id = v_pay and a.trip_id is not null) then
		raise exception 'non si paga dal conto di un viaggio' using errcode = 'SR412';
	end if;

	select pr.currency into v_home from public.profiles pr where pr.id = uid;
	if v_home is null then
		raise exception 'profilo senza valuta' using errcode = '22023';
	end if;
	insert into public.trips as t (id, user_id, name, start_date, end_date, currency, home_currency, pay_account_id)
	values (p_trip_id, uid, btrim(p_name), p_start_date, p_end_date, p_currency, v_home, v_pay)
	on conflict (id) do update
		set name = excluded.name, start_date = excluded.start_date, end_date = excluded.end_date,
		    currency = excluded.currency, pay_account_id = coalesce(excluded.pay_account_id, t.pay_account_id);

	insert into public.trip_people (user_id, trip_id, name, is_me, position)
	values (uid, p_trip_id, null, true, 0)
	on conflict (trip_id) where is_me do nothing;

	delete from public.trip_people p
	where p.trip_id = p_trip_id and not p.is_me
	  and not exists (select 1 from jsonb_array_elements(p_people) x where (x ->> 'id')::uuid = p.id);

	insert into public.trip_people as p (id, user_id, trip_id, name, is_me, position)
	select (x.v ->> 'id')::uuid, uid, p_trip_id, btrim(x.v ->> 'name'), false, x.n::integer
	from jsonb_array_elements(p_people) with ordinality as x(v, n)
	on conflict (id) do update set name = excluded.name, position = excluded.position
		where p.trip_id = excluded.trip_id and not p.is_me;

	insert into public.accounts as a (user_id, trip_id, name, icon)
	values (uid, p_trip_id, btrim(p_name), 'plane')
	on conflict (trip_id) do update set name = excluded.name;
	perform set_config('seichi.trip_write', '', true);
end $$;

-- Una voce del viaggio (spesa, rimborso, cambio) con le quote e i movimenti che ne
-- nascono, in una transazione sola. Fa anche la modifica: ricalcola e sostituisce.
-- `p_shares`: [{"person_id": …, "original_amount": …}]; l'importo solo con
-- `p_split = 'diverse'`.
--
-- ⚠️ La divisione è scritta anche in `lib/trips.ts`, per l'anteprima. La fonte è questa;
-- i casi comuni stanno in `viaggi.test.sql` e in `lib/trips.test.ts`, con le stesse cifre.
create or replace function public.save_trip_expense(
	p_expense_id      uuid,
	p_trip_id         uuid,
	p_kind            text,
	p_date            timestamp,
	p_payer_id        uuid,
	p_original_amount numeric,
	p_currency        text,
	p_amount          numeric,
	p_split           text  default null,
	p_shares          jsonb default '[]'::jsonb,
	p_payee_id        uuid  default null,
	p_account_id      uuid  default null,
	p_to_account_id   uuid  default null,
	p_category_id     uuid  default null,
	p_notes           text  default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
	uid        uuid := auth.uid();
	v_home     text;           -- la valuta del profilo
	v_scale    numeric;        -- unità minori in un'unità: 100, o 1 per lo yen
	v_units    numeric;        -- l'importo in unità minori
	v_group    uuid;           -- il conto collegato
	v_closed   boolean;
	v_me       uuid;
	v_mine     numeric := 0;   -- la mia parte
	v_n        integer := 0;
	v_original numeric;
	v_notes    text := nullif(btrim(p_notes), '');
	v_from     uuid;           -- il trasferimento, se nasce
	v_to       uuid;
	v_spend    uuid;           -- da dove esce la mia parte, se ce n'è una
begin
	if uid is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;
	if p_expense_id is null or jsonb_typeof(p_shares) is distinct from 'array' then
		raise exception 'voce incompleta' using errcode = '22023';
	end if;

	-- Il lock sul viaggio mette in fila due salvataggi, e un salvataggio con la chiusura.
	perform 1 from public.trips t where t.id = p_trip_id for no key update;
	if not found then
		raise exception 'viaggio inesistente' using errcode = '22023';
	end if;
	select a.id, a.archived into strict v_group, v_closed from public.accounts a where a.trip_id = p_trip_id;
	if v_closed then
		raise exception 'il viaggio è chiuso' using errcode = 'SR410';
	end if;
	select p.id into strict v_me from public.trip_people p where p.trip_id = p_trip_id and p.is_me;

	if exists (select 1 from public.trip_expenses e where e.id = p_expense_id and (e.trip_id <> p_trip_id or e.kind <> p_kind)) then
		raise exception 'una voce non cambia viaggio né specie' using errcode = '22023';
	end if;

	select pr.currency into v_home from public.profiles pr where pr.id = uid;
	if v_home is null then
		raise exception 'profilo senza valuta' using errcode = '22023';
	end if;
	v_scale := case when v_home = 'JPY' then 1 else 100 end;
	v_units := p_amount * v_scale;
	if v_units is null or v_units <> trunc(v_units) or p_original_amount <> round(p_original_amount, 2) then
		raise exception 'importo con troppi decimali' using errcode = '22023';
	end if;
	if p_currency = v_home and p_original_amount <> p_amount then
		raise exception 'stessa valuta, due importi diversi' using errcode = '22023';
	end if;

	if exists (select 1 from public.accounts a where a.id in (p_account_id, p_to_account_id) and a.trip_id is not null) then
		raise exception 'non si paga dal conto di un viaggio' using errcode = 'SR412';
	end if;
	if p_category_id is not null and not exists (
		select 1 from public.categories c where c.id = p_category_id and c.user_id = uid and c.type = 'spesa'
	) then
		raise exception 'categoria non di spesa' using errcode = '22023';
	end if;
	-- I conti ci sono quando sono i miei soldi a muoversi, e solo allora.
	if (p_kind = 'spesa' and (p_account_id is not null) <> (p_payer_id = v_me))
	   or (p_kind = 'rimborso' and ((p_account_id is not null) <> (p_payer_id = v_me)
	                             or (p_to_account_id is not null) <> (p_payee_id = v_me)))
	   or (p_kind = 'cambio' and p_payer_id <> v_me) then
		raise exception 'il conto non corrisponde a chi paga' using errcode = '22023';
	end if;

	perform set_config('seichi.trip_write', 'on', true);
	insert into public.trip_expenses as e
		(id, user_id, trip_id, kind, date, notes, category_id, payer_id, payee_id,
		 account_id, to_account_id, split, original_amount, currency, amount)
	values
		(p_expense_id, uid, p_trip_id, p_kind, p_date, v_notes, p_category_id, p_payer_id, p_payee_id,
		 p_account_id, p_to_account_id, p_split, p_original_amount, p_currency, p_amount)
	on conflict (id) do update
		set date = excluded.date, notes = excluded.notes, category_id = excluded.category_id,
		    payer_id = excluded.payer_id, payee_id = excluded.payee_id, account_id = excluded.account_id,
		    to_account_id = excluded.to_account_id, split = excluded.split,
		    original_amount = excluded.original_amount, currency = excluded.currency, amount = excluded.amount;

	-- Le quote. Interi, mai frazioni: il quoziente a tutti, e un'unità a testa di ciò che
	-- avanza, prima a chi ha pagato e poi nell'ordine dei partecipanti.
	delete from public.trip_shares s where s.expense_id = p_expense_id;
	if p_kind = 'spesa' then
		select count(*), sum((x ->> 'original_amount')::numeric)
		into v_n, v_original
		from jsonb_array_elements(p_shares) x;
		if v_n = 0 then
			raise exception 'nessun partecipante' using errcode = '22023';
		end if;
		if p_split = 'diverse' and (v_original is distinct from p_original_amount
			or exists (select 1 from jsonb_array_elements(p_shares) x
			           where (x ->> 'original_amount')::numeric is null
			              or (x ->> 'original_amount')::numeric <> round((x ->> 'original_amount')::numeric, 2))) then
			raise exception 'le parti non sommano all''importo' using errcode = '22023';
		end if;

		with parti as (
			select p.id,
			       case when p_split = 'diverse' then (x ->> 'original_amount')::numeric end as orig,
			       row_number() over (order by (p.id = p_payer_id) desc, p.position, p.id) as k
			from jsonb_array_elements(p_shares) x
			join public.trip_people p on p.id = (x ->> 'person_id')::uuid and p.trip_id = p_trip_id
		), basi as (
			select id, orig, k,
			       case when p_split = 'diverse' then div(v_units * orig * 100, p_original_amount * 100)
			            else div(v_units, v_n) end as base
			from parti
		)
		insert into public.trip_shares (expense_id, person_id, trip_id, user_id, amount, original_amount)
		select p_expense_id, id, p_trip_id, uid,
		       (base + case when k <= v_units - sum(base) over () then 1 else 0 end) / v_scale, orig
		from basi;
		get diagnostics v_n = row_count;
		if v_n <> jsonb_array_length(p_shares) then
			raise exception 'partecipante di un altro viaggio' using errcode = '22023';
		end if;
		select s.amount into v_mine from public.trip_shares s where s.expense_id = p_expense_id and s.person_id = v_me;
		v_mine := coalesce(v_mine, 0);
	end if;

	-- I movimenti: la tabella del § 2 del modello, riga per riga.
	if p_kind = 'spesa' then
		if p_payer_id = v_me and v_mine < p_amount then
			v_from := p_account_id;
			v_to := v_group;
		end if;
		if v_mine > 0 then
			v_spend := case when p_payer_id = v_me and v_mine = p_amount then p_account_id else v_group end;
		end if;
	elsif p_kind = 'rimborso' then
		if p_payer_id = v_me then
			v_from := p_account_id;
			v_to := v_group;
		elsif p_payee_id = v_me then
			v_from := v_group;
			v_to := p_to_account_id;
		end if;
	elsif p_account_id <> p_to_account_id then
		v_from := p_account_id;
		v_to := p_to_account_id;
	end if;

	-- `on conflict` e non «cancella e riscrivi»: il movimento resta la stessa riga.
	delete from public.transactions t
	where t.trip_expense_id = p_expense_id
	  and ((t.type = 'trasferimento' and v_from is null) or (t.type = 'spesa' and v_spend is null));
	if v_from is not null then
		insert into public.transactions (user_id, trip_expense_id, type, amount, account_id, to_account_id, date, notes)
		values (uid, p_expense_id, 'trasferimento', p_amount, v_from, v_to, p_date, v_notes)
		on conflict (trip_expense_id, type) do update
			set amount = excluded.amount, account_id = excluded.account_id, to_account_id = excluded.to_account_id,
			    date = excluded.date, notes = excluded.notes;
	end if;
	if v_spend is not null then
		insert into public.transactions (user_id, trip_expense_id, type, amount, account_id, category_id, date, notes)
		values (uid, p_expense_id, 'spesa', v_mine, v_spend, p_category_id, p_date, v_notes)
		on conflict (trip_expense_id, type) do update
			set amount = excluded.amount, account_id = excluded.account_id, category_id = excluded.category_id,
			    date = excluded.date, notes = excluded.notes;
	end if;
	perform set_config('seichi.trip_write', '', true);
end $$;

-- Elimina una voce, con le quote e i movimenti. Anche qui il lock e il controllo: un
-- secondo dispositivo rimasto indietro toglierebbe una spesa a un viaggio già chiuso.
create or replace function public.delete_trip_expense(p_expense_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
	v_trip uuid;
begin
	if auth.uid() is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;
	select e.trip_id into v_trip from public.trip_expenses e where e.id = p_expense_id;
	if not found then
		return;   -- il secondo tocco trova il lavoro già fatto
	end if;
	perform 1 from public.trips t where t.id = v_trip for no key update;
	if exists (select 1 from public.accounts a where a.trip_id = v_trip and a.archived) then
		raise exception 'il viaggio è chiuso' using errcode = 'SR410';
	end if;
	perform set_config('seichi.trip_write', 'on', true);
	delete from public.trip_expenses e where e.id = p_expense_id;
	perform set_config('seichi.trip_write', '', true);
end $$;

-- Chiude o riapre. Si chiude solo da pari, anche fra gli altri. Lo stato È
-- `accounts.archived` del conto collegato: una copia su `trips` divergerebbe.
create or replace function public.close_trip(p_trip_id uuid, p_closed boolean)
returns void
language plpgsql
set search_path = ''
as $$
begin
	if auth.uid() is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;
	perform 1 from public.trips t where t.id = p_trip_id for no key update;
	if not found or p_closed is null then
		raise exception 'viaggio inesistente' using errcode = '22023';
	end if;
	if p_closed and exists (select 1 from public.trip_positions p where p.trip_id = p_trip_id and p.balance <> 0) then
		raise exception 'non siete ancora pari' using errcode = 'SR411';
	end if;
	if not p_closed and exists (
		select 1 from public.trips t join public.profiles pr on pr.id = t.user_id
		where t.id = p_trip_id and pr.currency is distinct from t.home_currency
	) then
		raise exception 'il viaggio è in un''altra valuta' using errcode = 'SR413';
	end if;
	perform set_config('seichi.trip_write', 'on', true);
	update public.accounts a set archived = p_closed where a.trip_id = p_trip_id;
	perform set_config('seichi.trip_write', '', true);
end $$;

-- Prima le spese, che portano via quote e movimenti; poi il viaggio, che porta via
-- persone e conto. Un viaggio che non c'è (o di un altro) non è un errore: il secondo
-- tocco trova il lavoro già fatto.
create or replace function public.delete_trip(p_trip_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
	if auth.uid() is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;
	perform 1 from public.trips t where t.id = p_trip_id for update;
	perform set_config('seichi.trip_write', 'on', true);
	delete from public.trip_expenses e where e.trip_id = p_trip_id;
	delete from public.trips t where t.id = p_trip_id;
	perform set_config('seichi.trip_write', '', true);
end $$;


-- ----------------------------------------------------------------------------
-- 7. La lista su tutti i conti
-- ----------------------------------------------------------------------------
-- Una spesa di gruppo pagata da me scrive due movimenti. Senza un conto davanti la
-- lista mostra solo la mia parte (deciso il 2026-12-22): questo dice se un movimento è
-- il trasferimento che ha già accanto la sua spesa. È un campo calcolato di PostgREST,
-- e quindi si filtra nella query: filtrato dopo, la paginazione conterebbe righe che
-- non si vedono. Se non partecipo la spesa non c'è, e il trasferimento resta visibile.
create or replace function public.trip_transfer_has_twin(t public.transactions)
returns boolean
language sql
stable
set search_path = ''
as $$
	select t.trip_expense_id is not null and t.type = 'trasferimento' and exists (
		select 1 from public.transactions s where s.trip_expense_id = t.trip_expense_id and s.type = 'spesa'
	)
$$;

revoke all on function public.save_trip(uuid, text, date, date, text, jsonb, uuid, jsonb) from public, anon;
revoke all on function public.save_trip_expense(uuid, uuid, text, timestamp, uuid, numeric, text, numeric, text, jsonb, uuid, uuid, uuid, uuid, text) from public, anon;
revoke all on function public.close_trip(uuid, boolean) from public, anon;
revoke all on function public.delete_trip(uuid) from public, anon;
revoke all on function public.delete_trip_expense(uuid) from public, anon;
revoke all on function public.trip_transfer_has_twin(public.transactions) from public, anon;
grant execute on function public.save_trip(uuid, text, date, date, text, jsonb, uuid, jsonb) to authenticated;
grant execute on function public.save_trip_expense(uuid, uuid, text, timestamp, uuid, numeric, text, numeric, text, jsonb, uuid, uuid, uuid, uuid, text) to authenticated;
grant execute on function public.close_trip(uuid, boolean) to authenticated;
grant execute on function public.delete_trip(uuid) to authenticated;
grant execute on function public.delete_trip_expense(uuid) to authenticated;
grant execute on function public.trip_transfer_has_twin(public.transactions) to authenticated;


-- ----------------------------------------------------------------------------
-- 8. delete_current_user() — con i viaggi
-- ----------------------------------------------------------------------------
-- Prima i movimenti (stanno sul conto collegato e puntano alle spese), poi le spese
-- (puntano a persone, conti e categorie; portano via le quote), poi i conti, poi i
-- viaggi, che portano via le persone.
create or replace function public.delete_current_user(dry_run boolean default false)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	uid uuid := auth.uid();
begin
	if uid is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;

	-- dry_run: prova a vuoto che deleteAccount() esegue PRIMA di cancellare i
	-- file, che è irreversibile.
	if dry_run then
		return;
	end if;

	-- ⚠️ I file dello Storage NON si cancellano da qui: Supabase blocca il
	-- DELETE diretto su storage.objects. Ci pensa deleteAccount() lato app —
	-- avatar E ricevute, queste ultime dalla Fase 22.

	perform set_config('seichi.trip_write', 'on', true);   -- `guard_trip_write()`
	delete from public.notifications   where user_id = uid;
	delete from public.budgets         where user_id = uid;
	delete from public.attachments     where user_id = uid;   -- prima di transactions
	delete from public.transactions    where user_id = uid;
	delete from public.trip_shares     where user_id = uid;
	delete from public.trip_expenses   where user_id = uid;   -- dopo transactions, prima dei conti
	delete from public.recurring_rules where user_id = uid;
	delete from public.imports         where user_id = uid;   -- dopo transactions
	delete from public.accounts        where user_id = uid;   -- dopo le quattro sopra
	delete from public.trips           where user_id = uid;   -- con le persone
	delete from public.categories      where user_id = uid;
	delete from public.profiles        where id      = uid;

	delete from auth.users where id = uid;
end;
$$;
revoke all     on function public.delete_current_user(boolean) from public, anon;
grant  execute on function public.delete_current_user(boolean) to authenticated;
