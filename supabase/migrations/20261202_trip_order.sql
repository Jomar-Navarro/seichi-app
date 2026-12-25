-- ============================================================================
-- 20261202 — Mettere in ordine le tappe e i promemoria (#345)
-- ============================================================================
-- Due funzioni che salvano un ordine scelto trascinando, tutto o niente.
--
-- Cosa fa, in ordine:
--   0. guardia: servono i promemoria e le tappe;
--   1. `trip_tasks.position`: dove sta una cosa da ricordare, o un regalo;
--   2. `order_trip_tasks()`: scrive l'ordine di un elenco;
--   3. `move_trip_stops()`: cambia i giorni di più tappe insieme.
--
-- Le tappe NON prendono una posizione: il loro ordine è quello delle date, e spostarne una
-- vuol dire cambiarle i giorni. Una colonna accanto alle date sarebbe una seconda verità.
--
-- Tutte e due girano coi privilegi di chi le chiama: la RLS decide le righe, e la guardia dei
-- viaggi chiusi le ferma con `SR410`.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Quello nuovo ordina i promemoria per
-- `position`, e senza la colonna non aprirebbe più nessun viaggio; quello vecchio non la guarda.
--
-- Rieseguibile: `if not exists`, `create or replace`.
-- La controprova è `supabase/tests/ordine.test.sql`.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Guardia
-- ----------------------------------------------------------------------------
do $$
begin
	if to_regclass('public.trip_tasks') is null then
		raise exception 'STOP: manca la 20261127 (trip_tasks).';
	end if;
	if to_regclass('public.trip_stops') is null then
		raise exception 'STOP: manca la 20261128 (trip_stops).';
	end if;
end $$;


-- ----------------------------------------------------------------------------
-- 1. Il posto di un promemoria
-- ----------------------------------------------------------------------------
-- NULL vuol dire «mai messo in ordine»: si legge in fondo, da quello scritto prima. Così uno
-- nuovo va dopo quelli già sistemati, senza che chi lo scrive debba saperne il posto.
alter table public.trip_tasks add column if not exists position integer;
comment on column public.trip_tasks.position is 'Il posto nel suo elenco, scelto trascinando. NULL = mai messo in ordine: sta in fondo, da quello scritto prima.';


-- ----------------------------------------------------------------------------
-- 2. order_trip_tasks() — l'ordine di un elenco
-- ----------------------------------------------------------------------------
-- Uno tolto intanto da un altro dispositivo si salta: gli altri restano nell'ordine scelto.
create or replace function public.order_trip_tasks(p_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
	if auth.uid() is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;
	update public.trip_tasks t set position = o.place
	from unnest(p_ids) with ordinality as o (id, place)
	where t.id = o.id;
	if not found then
		raise exception 'richiesta impossibile' using errcode = '22023';
	end if;
end $$;
revoke all on function public.order_trip_tasks(uuid[]) from public, anon;
grant execute on function public.order_trip_tasks(uuid[]) to authenticated;


-- ----------------------------------------------------------------------------
-- 3. move_trip_stops() — i giorni di più tappe insieme
-- ----------------------------------------------------------------------------
-- `p_stops` sono TUTTE le tappe del viaggio, anche le ferme: di ognuna l'id, i giorni nuovi e quelli
-- che si vedevano (`was_start`, `was_end`). I giorni di una si calcolano da quelli delle altre: se
-- intanto una è cambiata, è stata aggiunta o non c'è più, il calcolo è sbagliato per tutte e non si
-- scrive niente.
--
-- Una tappa può avere già i giorni nuovi: è lo stesso ordine mandato due volte, perché la prima
-- risposta si è persa per strada.
create or replace function public.move_trip_stops(p_trip_id uuid, p_stops jsonb)
returns void
language plpgsql
set search_path = ''
as $$
declare
	v_moved int;
begin
	if auth.uid() is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;
	update public.trip_stops s set start_date = n.start_date, end_date = n.end_date
	from jsonb_to_recordset(p_stops) as n (id uuid, start_date date, end_date date, was_start date, was_end date)
	where s.id = n.id and s.trip_id = p_trip_id
		and ((s.start_date = n.was_start and s.end_date = n.was_end) or (s.start_date = n.start_date and s.end_date = n.end_date));
	get diagnostics v_moved = row_count;
	if v_moved = 0 or v_moved <> jsonb_array_length(p_stops)
		or v_moved <> (select count(*) from public.trip_stops where trip_id = p_trip_id) then
		raise exception 'le tappe sono cambiate' using errcode = 'SR409';
	end if;
end $$;
revoke all on function public.move_trip_stops(uuid, jsonb) from public, anon;
grant execute on function public.move_trip_stops(uuid, jsonb) to authenticated;
