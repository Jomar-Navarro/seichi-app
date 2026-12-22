-- ============================================================================
-- 20261127 — I promemoria di un viaggio: cose da ricordare, regali da portare (#312)
-- ============================================================================
-- Due elenchi da spuntare nella pagina del viaggio. Non sono soldi: non toccano conti,
-- spese né piani, e per questo l'app li scrive direttamente, senza una funzione.
--
-- Cosa fa, in ordine:
--   0. guardia: serve la `20261126` (la guardia dei viaggi chiusi);
--   1. `trip_tasks`, con RLS;
--   2. in un viaggio chiuso si leggono soltanto.
--
-- `delete_trip()` e `delete_current_user()` non cambiano: le righe se ne vanno in cascata
-- con il viaggio.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Quello nuovo, senza la tabella, non
-- aprirebbe più nessun viaggio.
--
-- Rieseguibile: `if not exists`, policy e trigger tolti per nome.
-- La controprova è `supabase/tests/promemoria.test.sql`.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Guardia
-- ----------------------------------------------------------------------------
do $$
begin
	if to_regprocedure('public.guard_closed_trip()') is null then
		raise exception 'STOP: manca la 20261126 (budget_plans): i promemoria usano la sua guardia dei viaggi chiusi.';
	end if;
end $$;


-- ----------------------------------------------------------------------------
-- 1. La tabella
-- ----------------------------------------------------------------------------
-- `person` è per chi è un regalo, e solo un regalo ce l'ha; `due_date` è entro quando va
-- fatta una cosa, e un regalo non ce l'ha. NULL vuol dire «non detto».
create table if not exists public.trip_tasks (
	id         uuid         not null default gen_random_uuid(),
	user_id    uuid         not null references auth.users (id) on delete cascade,
	trip_id    uuid         not null,
	kind       varchar(10)  not null,
	title      varchar(120) not null,
	person     varchar(50),
	due_date   date,
	done       boolean      not null default false,
	created_at timestamptz  not null default now(),
	constraint trip_tasks_pkey primary key (id),
	constraint trip_tasks_kind_check check (kind::text = any (array['ricordare', 'regalo']::text[])),
	constraint trip_tasks_title_check check (btrim(title) <> ''),
	constraint trip_tasks_person_check check (person is null or (kind = 'regalo' and btrim(person) <> '')),
	constraint trip_tasks_due_date_check check (due_date is null or kind = 'ricordare'),
	constraint trip_tasks_trip_owner_fkey foreign key (trip_id, user_id)
		references public.trips (id, user_id) on delete cascade
);
create index if not exists trip_tasks_trip_idx on public.trip_tasks (trip_id, created_at);
create index if not exists trip_tasks_user_idx on public.trip_tasks (user_id);

alter table public.trip_tasks enable row level security;
drop policy if exists trip_tasks_select_own on public.trip_tasks;
drop policy if exists trip_tasks_insert_own on public.trip_tasks;
drop policy if exists trip_tasks_update_own on public.trip_tasks;
drop policy if exists trip_tasks_delete_own on public.trip_tasks;
create policy trip_tasks_select_own on public.trip_tasks for select to authenticated using ((select auth.uid()) = user_id);
create policy trip_tasks_insert_own on public.trip_tasks for insert to authenticated with check ((select auth.uid()) = user_id);
create policy trip_tasks_update_own on public.trip_tasks for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy trip_tasks_delete_own on public.trip_tasks for delete to authenticated using ((select auth.uid()) = user_id);


-- ----------------------------------------------------------------------------
-- 2. Chiuso, si legge soltanto
-- ----------------------------------------------------------------------------
drop trigger if exists trip_tasks_guard_closed on public.trip_tasks;
create trigger trip_tasks_guard_closed before insert or update or delete on public.trip_tasks
	for each row execute function public.guard_closed_trip();
