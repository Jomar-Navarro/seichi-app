-- ============================================================================
-- 20261201 — I voli di un viaggio (#340)
-- ============================================================================
-- Da dove a dove, quando si parte e quando si arriva, col numero del volo. Gli scali non
-- si scrivono: si ricavano da due voli di seguito. Non sono soldi, e l'app li scrive
-- direttamente, come le tappe.
--
-- Cosa fa, in ordine:
--   0. guardia: servono la guardia dei viaggi chiusi e le tappe;
--   1. `trip_flights`, con RLS;
--   2. in un viaggio chiuso si leggono soltanto, e non se ne può portare fuori nessuno.
--
-- Un volo NON è legato a una tappa: il suo posto fra le tappe lo dicono le date. Spostare o
-- eliminare una tappa non deve perdere un volo, e quello del ritorno non ha una tappa
-- d'arrivo. Per questo non ci sono né `stop_id` né `position`.
--
-- Le ore sono quelle del posto, come sul biglietto: `timestamp` SENZA fuso. Con
-- `timestamptz` il database le sposterebbe nel fuso di chi legge.
--
-- `delete_trip()` e `delete_current_user()` non cambiano: le righe se ne vanno in cascata
-- con il viaggio.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Quello nuovo, senza la tabella, non
-- aprirebbe più nessun viaggio; quello vecchio non la guarda.
--
-- Rieseguibile: `if not exists`, policy e trigger tolti per nome.
-- La controprova è `supabase/tests/voli.test.sql`.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Guardia
-- ----------------------------------------------------------------------------
do $$
begin
	if to_regprocedure('public.guard_closed_trip()') is null then
		raise exception 'STOP: manca la 20261126 (budget_plans): i voli usano la sua guardia dei viaggi chiusi.';
	end if;
	-- La 20261128 ha corretto la guardia, che ora guarda anche da dove viene la riga.
	if to_regclass('public.trip_stops') is null then
		raise exception 'STOP: manca la 20261128 (trip_stops).';
	end if;
end $$;


-- ----------------------------------------------------------------------------
-- 1. La tabella
-- ----------------------------------------------------------------------------
-- Il punto e il paese di ogni capo seguono le regole di `trip_stops` (20261130): NULL vuol
-- dire «non è sulla mappa».
--
-- Le ore: l'arrivo sta fra 26 ore prima e 46 ore dopo la partenza, sull'orologio. Gli orologi
-- del mondo distano fino a 26 ore (da UTC−12 a UTC+14) e nessun volo di linea ne dura 20; un
-- arrivo che sull'orologio viene prima della partenza è normale, passando il cambio di data.
create table if not exists public.trip_flights (
	id             uuid         not null default gen_random_uuid(),
	user_id        uuid         not null references auth.users (id) on delete cascade,
	trip_id        uuid         not null,
	from_place     varchar(80)  not null,
	from_latitude  numeric(7, 5),
	from_longitude numeric(8, 5),
	from_country   varchar(2),
	to_place       varchar(80)  not null,
	to_latitude    numeric(7, 5),
	to_longitude   numeric(8, 5),
	to_country     varchar(2),
	departs_at     timestamp    not null,
	arrives_at     timestamp    not null,
	flight_number  varchar(10),
	notes          varchar(1000),
	created_at     timestamptz  not null default now(),
	constraint trip_flights_pkey primary key (id),
	constraint trip_flights_from_place_check check (btrim(from_place) <> ''),
	constraint trip_flights_to_place_check check (btrim(to_place) <> ''),
	constraint trip_flights_flight_number_check check (flight_number is null or btrim(flight_number) <> ''),
	constraint trip_flights_notes_check check (notes is null or btrim(notes) <> ''),
	constraint trip_flights_from_point_check check (
		(from_latitude is null) = (from_longitude is null)
		and (from_latitude is null or from_latitude between -90 and 90)
		and (from_longitude is null or from_longitude between -180 and 180)
	),
	constraint trip_flights_from_country_check
		check (from_country is null or (from_country ~ '^[A-Z]{2}$' and from_latitude is not null)),
	constraint trip_flights_to_point_check check (
		(to_latitude is null) = (to_longitude is null)
		and (to_latitude is null or to_latitude between -90 and 90)
		and (to_longitude is null or to_longitude between -180 and 180)
	),
	constraint trip_flights_to_country_check
		check (to_country is null or (to_country ~ '^[A-Z]{2}$' and to_latitude is not null)),
	-- isfinite: con partenza «infinity» anche i due limiti sono infiniti, e un arrivo infinito
	-- passerebbe. Con la partenza finita i limiti lo sono, e l'arrivo segue.
	constraint trip_flights_times_check
		check (isfinite(departs_at) and arrives_at between departs_at - interval '26 hours' and departs_at + interval '46 hours'),
	constraint trip_flights_trip_owner_fkey foreign key (trip_id, user_id)
		references public.trips (id, user_id) on delete cascade
);
create index if not exists trip_flights_trip_idx on public.trip_flights (trip_id, departs_at);
create index if not exists trip_flights_user_idx on public.trip_flights (user_id);

alter table public.trip_flights enable row level security;
drop policy if exists trip_flights_select_own on public.trip_flights;
drop policy if exists trip_flights_insert_own on public.trip_flights;
drop policy if exists trip_flights_update_own on public.trip_flights;
drop policy if exists trip_flights_delete_own on public.trip_flights;
create policy trip_flights_select_own on public.trip_flights for select to authenticated using ((select auth.uid()) = user_id);
create policy trip_flights_insert_own on public.trip_flights for insert to authenticated with check ((select auth.uid()) = user_id);
create policy trip_flights_update_own on public.trip_flights for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy trip_flights_delete_own on public.trip_flights for delete to authenticated using ((select auth.uid()) = user_id);

comment on table public.trip_flights is 'I voli di un viaggio. Non sono legati a una tappa: il loro posto fra le tappe lo dicono le date.';
comment on column public.trip_flights.departs_at is 'L''ora di partenza sull''orologio del posto di partenza, come sul biglietto: senza fuso.';
comment on column public.trip_flights.arrives_at is 'L''ora d''arrivo sull''orologio del posto d''arrivo, senza fuso. Può venire prima della partenza (cambio di data).';


-- ----------------------------------------------------------------------------
-- 2. Chiuso, si legge soltanto
-- ----------------------------------------------------------------------------
drop trigger if exists trip_flights_guard_closed on public.trip_flights;
create trigger trip_flights_guard_closed before insert or update or delete on public.trip_flights
	for each row execute function public.guard_closed_trip();
