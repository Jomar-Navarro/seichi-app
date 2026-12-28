-- ============================================================================
-- 20261204 — I posti da vedere in una tappa, giorno per giorno (#378)
-- ============================================================================
-- Un museo, un quartiere, un mercato: dentro una tappa, in uno dei suoi giorni o ancora senza.
-- Non sono soldi e non sono tappe: non toccano conti, spese, notti né strada.
--
-- Cosa fa, in ordine:
--   0. guardia: serve la `20261202` (l'ordine delle tappe);
--   1. `trip_sights`, con RLS, legata alla tappa;
--   2. in un viaggio chiuso si leggono soltanto;
--   3. il giorno di un posto è uno dei giorni della sua tappa, da tutti e due i lati: un posto non
--      ne prende uno fuori (`SR414`), e spostando la tappa i suoi posti la seguono;
--   4. `arrange_trip_sights()`: il giorno di un posto e l'ordine di tutti, insieme.
--
-- `move_trip_stops()`, `delete_trip()` e `delete_current_user()` non cambiano: i giorni li sposta un
-- trigger della tappa, e le righe se ne vanno in cascata con lei.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Quello nuovo, senza la tabella, non aprirebbe più
-- nessun viaggio; quello vecchio non la guarda.
--
-- Rieseguibile: `if not exists`, `create or replace`, policy e trigger tolti per nome.
-- La controprova è `supabase/tests/posti.test.sql`.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Guardia
-- ----------------------------------------------------------------------------
do $$
begin
	if to_regprocedure('public.move_trip_stops(uuid, jsonb)') is null then
		raise exception 'STOP: manca la 20261202 (trip_order): i posti seguono le tappe che lei sposta.';
	end if;
end $$;


-- ----------------------------------------------------------------------------
-- 1. La tabella
-- ----------------------------------------------------------------------------
-- `trip_id` è quello della tappa, e lo garantisce la chiave: serve a leggere i posti di un viaggio
-- con una richiesta sola, e alla guardia dei viaggi chiusi.
do $$
begin
	if not exists (select 1 from pg_constraint where conname = 'trip_stops_id_trip_user_key') then
		alter table public.trip_stops add constraint trip_stops_id_trip_user_key unique (id, trip_id, user_id);
	end if;
end $$;

create table if not exists public.trip_sights (
	id         uuid         not null default gen_random_uuid(),
	user_id    uuid         not null references auth.users (id) on delete cascade,
	trip_id    uuid         not null,
	stop_id    uuid         not null,
	name       varchar(120) not null,
	day        date,
	visit_time time(0),
	notes      varchar(1000),
	seen       boolean      not null default false,
	position   integer,
	created_at timestamptz  not null default now(),
	constraint trip_sights_pkey primary key (id),
	constraint trip_sights_name_check check (btrim(name) <> ''),
	constraint trip_sights_notes_check check (notes is null or btrim(notes) <> ''),
	constraint trip_sights_stop_owner_fkey foreign key (stop_id, trip_id, user_id)
		references public.trip_stops (id, trip_id, user_id) on update cascade on delete cascade
);
comment on column public.trip_sights.day is 'Il giorno in cui ci si va, uno di quelli della tappa. NULL = da decidere.';
comment on column public.trip_sights.visit_time is 'A che ora, l''ora del posto. NULL = non detta. Non mette in ordine: lo fa position.';
comment on column public.trip_sights.position is 'Il posto fra quelli della tappa. NULL = mai messo in ordine: sta in fondo, da quello scritto prima.';
create index if not exists trip_sights_trip_idx on public.trip_sights (trip_id);
create index if not exists trip_sights_stop_idx on public.trip_sights (stop_id);
create index if not exists trip_sights_user_idx on public.trip_sights (user_id);

alter table public.trip_sights enable row level security;
drop policy if exists trip_sights_select_own on public.trip_sights;
drop policy if exists trip_sights_insert_own on public.trip_sights;
drop policy if exists trip_sights_update_own on public.trip_sights;
drop policy if exists trip_sights_delete_own on public.trip_sights;
create policy trip_sights_select_own on public.trip_sights for select to authenticated using ((select auth.uid()) = user_id);
create policy trip_sights_insert_own on public.trip_sights for insert to authenticated with check ((select auth.uid()) = user_id);
create policy trip_sights_update_own on public.trip_sights for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy trip_sights_delete_own on public.trip_sights for delete to authenticated using ((select auth.uid()) = user_id);


-- ----------------------------------------------------------------------------
-- 2. Chiuso, si legge soltanto
-- ----------------------------------------------------------------------------
drop trigger if exists trip_sights_guard_closed on public.trip_sights;
create trigger trip_sights_guard_closed before insert or update or delete on public.trip_sights
	for each row execute function public.guard_closed_trip();


-- ----------------------------------------------------------------------------
-- 3. Il giorno è della tappa
-- ----------------------------------------------------------------------------
-- Dal lato del posto: chi scrive da una pagina rimasta indietro sceglie un giorno che non c'è più.
-- `for share`: se la tappa sta cambiando i giorni in quel momento, prima finisce lei. Senza, passano
-- tutti e due, e resta un posto in un giorno che non c'è.
-- Una gita ha un giorno solo: un posto senza prende quello. Una tappa che non c'è la ferma la chiave.
create or replace function public.guard_sight_day()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
	v_start date;
	v_end date;
begin
	select start_date, end_date into v_start, v_end from public.trip_stops where id = new.stop_id for share;
	if v_start = v_end then
		new.day := coalesce(new.day, v_start);
	end if;
	if new.day not between v_start and v_end then
		raise exception 'il giorno non è della tappa' using errcode = 'SR414';
	end if;
	return new;
end $$;
revoke all on function public.guard_sight_day() from public, anon, authenticated;

drop trigger if exists trip_sights_guard_day on public.trip_sights;
create trigger trip_sights_guard_day before insert or update of day, stop_id on public.trip_sights
	for each row execute function public.guard_sight_day();

-- Dal lato della tappa, comunque le cambino i giorni. Se si sposta (le stesse notti, o giorni tutti
-- nuovi) i posti si spostano con lei; se si allunga o si accorcia restano nel loro giorno, che può
-- avere un biglietto. Un giorno che non c'è più torna da decidere: il posto non si perde. Se diventa
-- una gita, sono tutti di quel giorno.
-- La spunta resta solo in un giorno che c'è già stato: `current_date` è in UTC, e da qualche parte è
-- già domani.
create or replace function public.follow_stop_days()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
	v_moved boolean := new.end_date - new.start_date = old.end_date - old.start_date or new.start_date > old.end_date or new.end_date < old.start_date;
	v_shift int := case when v_moved then new.start_date - old.start_date else 0 end;
	v_only date := case when new.start_date = new.end_date then new.start_date end;
begin
	update public.trip_sights s
	set day = d.day, seen = s.seen and coalesce(d.day <= current_date + 1, false)
	from (
		select id, case when day + v_shift between new.start_date and new.end_date then day + v_shift else v_only end as day
		from public.trip_sights where stop_id = new.id
	) d
	where s.id = d.id;
	return null;
end $$;
revoke all on function public.follow_stop_days() from public, anon, authenticated;

drop trigger if exists trip_stops_move_sights on public.trip_stops;
create trigger trip_stops_move_sights after update of start_date, end_date on public.trip_stops
	for each row when (old.start_date <> new.start_date or old.end_date <> new.end_date)
	execute function public.follow_stop_days();


-- ----------------------------------------------------------------------------
-- 4. arrange_trip_sights() — un posto cambia giorno, o posto
-- ----------------------------------------------------------------------------
-- `p_ids` sono i posti della tappa nell'ordine in cui si vedranno. Il giorno cambia solo a
-- `p_moved`: quello degli altri può essere cambiato altrove, e chi manda la lista non lo sa. Uno
-- tolto intanto si salta; se è proprio quello da spostare, non si sposta niente.
-- Mandato a domani, o fra quelli da decidere, non è più visto: la sua casella non c'è, e la spunta
-- non si potrebbe togliere. `p_today` è il giorno di chi scrive, che il database non sa.
create or replace function public.arrange_trip_sights(p_stop_id uuid, p_ids uuid[], p_moved uuid, p_day date, p_today date)
returns void
language plpgsql
set search_path = ''
as $$
begin
	if auth.uid() is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;
	-- Prima la tappa e poi i posti, come fa lei quando cambia i giorni: al contrario si aspetterebbero a vicenda.
	perform 1 from public.trip_stops where id = p_stop_id for share;
	update public.trip_sights set day = p_day, seen = seen and coalesce(p_day <= p_today, false)
	where id = p_moved and stop_id = p_stop_id;
	if not found or p_moved <> all (p_ids) then
		raise exception 'richiesta impossibile' using errcode = '22023';
	end if;
	update public.trip_sights s set position = o.place
	from unnest(p_ids) with ordinality as o (id, place)
	where s.id = o.id and s.stop_id = p_stop_id;
end $$;
revoke all on function public.arrange_trip_sights(uuid, uuid[], uuid, date, date) from public, anon;
grant execute on function public.arrange_trip_sights(uuid, uuid[], uuid, date, date) to authenticated;
