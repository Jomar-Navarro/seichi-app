-- ============================================================================
-- 20261126 — I piani: il budget di un viaggio, e domani quello di un mese (#312)
-- ============================================================================
-- È il motore di Pianifica (#146, § 6), che arriva dal viaggio (#303). Un piano dice
-- quanti soldi ci sono e come si dividono; lo speso non sta qui, si calcola dalle spese
-- del viaggio alla lettura. Le tabelle reggono già il piano di un mese: la sua pagina
-- arriva con la #146, senza un'altra migration.
--
-- Cosa fa, in ordine:
--   0. guardia: serve la `20261125` (i viaggi);
--   1. `budget_plans` e `budget_plan_rows`, con RLS;
--   2. il piano di un viaggio chiuso si legge soltanto;
--   3. `save_trip_plan_row()`, l'unica porta dell'app per scrivere il piano di un viaggio;
--   4. `delete_current_user()` con le tabelle nuove.
--
-- `delete_trip()` non cambia: il piano se ne va in cascata con il viaggio.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Il codice di oggi non conosce le
-- tabelle nuove; quello nuovo, senza, non aprirebbe più nessun viaggio.
--
-- Rieseguibile: `if not exists`, policy e trigger tolti per nome, `or replace`.
-- La controprova è `supabase/tests/piani.test.sql`.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Guardia
-- ----------------------------------------------------------------------------
do $$
begin
	if not exists (select 1 from pg_constraint where conname = 'trips_id_user_key') then
		raise exception 'STOP: manca la 20261125 (trips): il piano di un viaggio ne usa la chiave composita.';
	end if;
end $$;


-- ----------------------------------------------------------------------------
-- 1. Le tabelle
-- ----------------------------------------------------------------------------
-- Un piano è di un mese OPPURE di un viaggio, e uno solo per ciascuno. I NULL sono
-- distinti: i piani di viaggio (senza mese) non si scontrano fra loro, né i mesi.
create table if not exists public.budget_plans (
	id         uuid        not null default gen_random_uuid(),
	user_id    uuid        not null references auth.users (id) on delete cascade,
	month      date,
	trip_id    uuid,
	created_at timestamptz not null default now(),
	constraint budget_plans_pkey primary key (id),
	constraint budget_plans_id_user_key unique (id, user_id),
	constraint budget_plans_id_trip_key unique (id, trip_id),
	constraint budget_plans_user_month_key unique (user_id, month),
	constraint budget_plans_trip_key unique (trip_id),
	constraint budget_plans_month_check check (month = date_trunc('month', month)::date),
	constraint budget_plans_target_check check (num_nonnulls(month, trip_id) = 1),
	constraint budget_plans_trip_owner_fkey foreign key (trip_id, user_id)
		references public.trips (id, user_id) on delete cascade
);

-- `side` è scritto e non dedotto dal tipo: i soldi messi in un viaggio non sono
-- un'`entrata`, che nell'app è un'altra cosa, e là `type` resta NULL.
-- `label` e `type` si scrivono sempre, anche con una categoria: sono la fotografia che
-- resta se la categoria viene eliminata, e la voce diventa libera invece di sparire.
-- `amount` può essere zero: «Regali, 0» è un promemoria legittimo.
-- `trip_id` è quello del piano, e serve a una cosa sola: rendere impossibile un «al
-- giorno» nel piano di un mese. Con la chiave composita non può dire un viaggio che il
-- piano non ha, e il CHECK pretende che ci sia.
create table if not exists public.budget_plan_rows (
	id          uuid          not null default gen_random_uuid(),
	plan_id     uuid          not null,
	trip_id     uuid,
	user_id     uuid          not null references auth.users (id) on delete cascade,
	side        varchar(10)   not null,
	type        varchar(20),
	category_id uuid,
	label       varchar(50)   not null,
	amount      numeric(10,2) not null,
	per_day     boolean       not null,
	position    integer       not null,
	created_at  timestamptz   not null default now(),
	constraint budget_plan_rows_pkey primary key (id),
	constraint budget_plan_rows_side_check check (
		case side
			when 'soldi' then type is null or type = 'entrata'
			when 'voci'  then type is not null and type::text = any (array['spesa', 'abbonamento', 'risparmio', 'investimento']::text[])
			else false
		end),
	constraint budget_plan_rows_category_check check (category_id is null or type is not null),
	constraint budget_plan_rows_label_check check (btrim(label) <> ''),
	constraint budget_plan_rows_amount_check check (amount >= 0),
	constraint budget_plan_rows_per_day_check check (not per_day or (side = 'voci' and trip_id is not null)),
	constraint budget_plan_rows_plan_owner_fkey foreign key (plan_id, user_id)
		references public.budget_plans (id, user_id) on delete cascade,
	constraint budget_plan_rows_plan_trip_fkey foreign key (plan_id, trip_id)
		references public.budget_plans (id, trip_id) on delete cascade,
	-- ⚠️ `set null` con la colonna: senza, annullerebbe anche `user_id` (#158).
	constraint budget_plan_rows_category_owner_fkey foreign key (category_id, user_id)
		references public.categories (id, user_id) on delete set null (category_id)
);
-- Una riga per categoria: con due, la stessa spesa conterebbe due volte nello speso.
create unique index if not exists budget_plan_rows_plan_category_key
	on public.budget_plan_rows (plan_id, category_id) where category_id is not null;
-- Il budget di un viaggio è una cifra sola; un mese può avere più entrate.
create unique index if not exists budget_plan_rows_trip_money_key
	on public.budget_plan_rows (trip_id) where side = 'soldi';
create index if not exists budget_plan_rows_plan_idx on public.budget_plan_rows (plan_id, position);
create index if not exists budget_plan_rows_category_idx on public.budget_plan_rows (category_id) where category_id is not null;
create index if not exists budget_plan_rows_user_idx on public.budget_plan_rows (user_id);

do $$
declare
	t text;
begin
	foreach t in array array['budget_plans', 'budget_plan_rows'] loop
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
-- 2. Chiuso, si legge soltanto
-- ----------------------------------------------------------------------------
-- Vale per il viaggio (`SR410`) e quindi per il suo piano. Le cascate passano
-- (`pg_trigger_depth() > 1`): eliminare il viaggio, o una categoria che il piano usa.
-- `delete_current_user()` apre la porta con `seichi.trip_write`, come per il resto.
-- La usano anche i promemoria (20261127), che non hanno un piano: là `v_plan` è NULL.
create or replace function public.guard_closed_trip()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
	v_plan uuid := case when tg_table_name = 'budget_plans'
		then (to_jsonb(coalesce(new, old)) ->> 'id')::uuid
		else (to_jsonb(coalesce(new, old)) ->> 'plan_id')::uuid end;
	v_trip uuid := (to_jsonb(coalesce(new, old)) ->> 'trip_id')::uuid;
begin
	if pg_trigger_depth() = 1 and auth.uid() is not null
	   and coalesce(current_setting('seichi.trip_write', true), '') <> 'on'
	   and exists (
		select 1 from public.accounts a
		where a.archived and a.trip_id in (v_trip, (select p.trip_id from public.budget_plans p where p.id = v_plan))
	) then
		raise exception 'il viaggio è chiuso' using errcode = 'SR410';
	end if;
	if tg_op = 'DELETE' then
		return old;
	end if;
	return new;
end $$;
revoke all on function public.guard_closed_trip() from public, anon, authenticated;

do $$
declare
	t text;
begin
	foreach t in array array['budget_plans', 'budget_plan_rows'] loop
		execute format('drop trigger if exists %I on public.%I', t || '_guard_closed', t);
		execute format('create trigger %I before insert or update or delete on public.%I for each row execute function public.guard_closed_trip()', t || '_guard_closed', t);
	end loop;
end $$;


-- ----------------------------------------------------------------------------
-- 3. La porta per scrivere il piano di un viaggio
-- ----------------------------------------------------------------------------
-- Il piano nasce con la prima riga: un piano vuoto non vuol dire niente. `p_id` lo
-- sceglie il client, una volta per apertura del pannello: un secondo tocco riscrive la
-- stessa riga. Il budget («soldi») è uno, e lo si trova dal piano: due dispositivi che lo
-- scrivono insieme non si scontrano, vince l'ultimo.
-- Nome e tipo di una voce con categoria li legge da lei, non dal client.
create or replace function public.save_trip_plan_row(
	p_trip_id     uuid,
	p_id          uuid,
	p_side        text,
	p_amount      numeric,
	p_per_day     boolean,
	p_category_id uuid,
	p_label       text
)
returns void
language plpgsql
set search_path = ''
as $$
declare
	v_uid   uuid := auth.uid();
	v_trip  public.trips;
	v_plan  uuid;
	v_label text := btrim(p_label);
begin
	if v_uid is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;
	-- Il blocco mette in fila due salvataggi, e questo con la chiusura del viaggio.
	select * into v_trip from public.trips t where t.id = p_trip_id for no key update;
	if not found or p_id is null or p_amount is null or p_side is null or p_side not in ('soldi', 'voci') then
		raise exception 'richiesta impossibile' using errcode = '22023';
	end if;

	insert into public.budget_plans (user_id, trip_id) values (v_uid, p_trip_id)
	on conflict (trip_id) do nothing;
	select p.id into v_plan from public.budget_plans p where p.trip_id = p_trip_id;

	if p_side = 'soldi' then
		update public.budget_plan_rows r set amount = p_amount
		where r.plan_id = v_plan and r.side = 'soldi';
		if not found then
			insert into public.budget_plan_rows (id, plan_id, trip_id, user_id, side, label, amount, per_day, position)
			values (p_id, v_plan, p_trip_id, v_uid, 'soldi', v_trip.name, p_amount, false, 0);
		end if;
		return;
	end if;

	if p_category_id is not null then
		select c.name into v_label from public.categories c where c.id = p_category_id and c.type = 'spesa';
	end if;
	if coalesce(v_label, '') = '' or p_per_day is null then
		raise exception 'voce impossibile' using errcode = '22023';
	end if;

	insert into public.budget_plan_rows as r
		(id, plan_id, trip_id, user_id, side, type, category_id, label, amount, per_day, position)
	values (p_id, v_plan, p_trip_id, v_uid, 'voci', 'spesa', p_category_id, left(v_label, 50), p_amount, p_per_day,
		(select coalesce(max(x.position), 0) + 1 from public.budget_plan_rows x where x.plan_id = v_plan))
	on conflict (id) do update
		set category_id = excluded.category_id, label = excluded.label, amount = excluded.amount, per_day = excluded.per_day
		where r.plan_id = v_plan and r.side = 'voci';
	if not found then
		raise exception 'la voce è di un altro piano' using errcode = '22023';
	end if;
end $$;
revoke all on function public.save_trip_plan_row(uuid, uuid, text, numeric, boolean, uuid, text) from public, anon;
grant execute on function public.save_trip_plan_row(uuid, uuid, text, numeric, boolean, uuid, text) to authenticated;


-- ----------------------------------------------------------------------------
-- 4. delete_current_user() — con i piani
-- ----------------------------------------------------------------------------
-- I piani prima dei viaggi e delle categorie, e portano via le loro righe. Il resto è
-- quello della 20261125.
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

	perform set_config('seichi.trip_write', 'on', true);   -- `guard_trip_write()`, `guard_closed_trip()`
	delete from public.notifications   where user_id = uid;
	delete from public.budgets         where user_id = uid;
	delete from public.budget_plans    where user_id = uid;   -- con le righe, prima di viaggi e categorie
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
