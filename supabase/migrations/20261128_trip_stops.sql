-- ============================================================================
-- 20261128 — Le tappe di un viaggio (#319)
-- ============================================================================
-- Dove si è, da quando a quando, dove si dorme, come ci si arriva. Non sono soldi: non
-- toccano conti, spese né piani, e per questo l'app le scrive direttamente, come i
-- promemoria, senza una funzione.
--
-- Cosa fa, in ordine:
--   0. guardia: serve la `20261126` (la guardia dei viaggi chiusi);
--   1. `trip_stops`, con RLS;
--   2. in un viaggio chiuso si leggono soltanto, e non se ne può portare fuori nessuna:
--      vale anche per promemoria e piani, che usano la stessa guardia.
--
-- Cosa NON impone, di proposito:
--   - che le date stiano dentro il viaggio. Un volo parte il giorno prima, e accorciare il
--     viaggio non deve cancellare né spostare una tappa: l'app lo segnala e basta;
--   - che due tappe non si tocchino: il giorno in cui si parte è quello in cui si arriva;
--   - un ordine scritto a mano. È quello delle date: una `position` andrebbe tenuta
--     allineata a ogni modifica, e sbagliandola direbbe una cosa diversa dalle date.
--
-- `delete_trip()` e `delete_current_user()` non cambiano: le righe se ne vanno in cascata
-- con il viaggio.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Quello nuovo, senza la tabella, non
-- aprirebbe più nessun viaggio.
--
-- Rieseguibile: `if not exists`, policy e trigger tolti per nome.
-- La controprova è `supabase/tests/tappe.test.sql`.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Guardia
-- ----------------------------------------------------------------------------
do $$
begin
	if to_regprocedure('public.guard_closed_trip()') is null then
		raise exception 'STOP: manca la 20261126 (budget_plans): le tappe usano la sua guardia dei viaggi chiusi.';
	end if;
end $$;


-- ----------------------------------------------------------------------------
-- 1. La tabella
-- ----------------------------------------------------------------------------
-- NULL vuol dire «non detto»: l'alloggio si può decidere dopo. Il punto sulla mappa arriva
-- con la #320.
create table if not exists public.trip_stops (
	id         uuid         not null default gen_random_uuid(),
	user_id    uuid         not null references auth.users (id) on delete cascade,
	trip_id    uuid         not null,
	place      varchar(80)  not null,
	start_date date         not null,
	end_date   date         not null,
	lodging    varchar(120),
	arrival    varchar(120),
	notes      varchar(1000),
	created_at timestamptz  not null default now(),
	constraint trip_stops_pkey primary key (id),
	constraint trip_stops_place_check check (btrim(place) <> ''),
	constraint trip_stops_dates_check check (end_date >= start_date),
	constraint trip_stops_lodging_check check (lodging is null or btrim(lodging) <> ''),
	constraint trip_stops_arrival_check check (arrival is null or btrim(arrival) <> ''),
	constraint trip_stops_notes_check check (notes is null or btrim(notes) <> ''),
	constraint trip_stops_trip_owner_fkey foreign key (trip_id, user_id)
		references public.trips (id, user_id) on delete cascade
);
create index if not exists trip_stops_trip_idx on public.trip_stops (trip_id, start_date);
create index if not exists trip_stops_user_idx on public.trip_stops (user_id);

alter table public.trip_stops enable row level security;
drop policy if exists trip_stops_select_own on public.trip_stops;
drop policy if exists trip_stops_insert_own on public.trip_stops;
drop policy if exists trip_stops_update_own on public.trip_stops;
drop policy if exists trip_stops_delete_own on public.trip_stops;
create policy trip_stops_select_own on public.trip_stops for select to authenticated using ((select auth.uid()) = user_id);
create policy trip_stops_insert_own on public.trip_stops for insert to authenticated with check ((select auth.uid()) = user_id);
create policy trip_stops_update_own on public.trip_stops for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy trip_stops_delete_own on public.trip_stops for delete to authenticated using ((select auth.uid()) = user_id);


-- ----------------------------------------------------------------------------
-- 2. Chiuso, si legge soltanto
-- ----------------------------------------------------------------------------
-- La guardia della 20261126 leggeva solo la riga nuova: cambiando `trip_id` (o riscrivendo
-- con un upsert l'id di una riga di un viaggio chiuso) la riga ne usciva. Ora guarda sia da
-- dove viene sia dove va. Il resto è com'era: le cascate passano, `seichi.trip_write` pure.
create or replace function public.guard_closed_trip()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
	if pg_trigger_depth() = 1 and auth.uid() is not null
	   and coalesce(current_setting('seichi.trip_write', true), '') <> 'on'
	   and exists (
		select 1
		from unnest(array[to_jsonb(old), to_jsonb(new)]) as riga
		left join public.budget_plans p
			on p.id = (riga ->> case when tg_table_name = 'budget_plans' then 'id' else 'plan_id' end)::uuid
		join public.accounts a on a.trip_id in ((riga ->> 'trip_id')::uuid, p.trip_id)
		where a.archived
	) then
		raise exception 'il viaggio è chiuso' using errcode = 'SR410';
	end if;
	if tg_op = 'DELETE' then
		return old;
	end if;
	return new;
end $$;
revoke all on function public.guard_closed_trip() from public, anon, authenticated;

drop trigger if exists trip_stops_guard_closed on public.trip_stops;
create trigger trip_stops_guard_closed before insert or update or delete on public.trip_stops
	for each row execute function public.guard_closed_trip();
