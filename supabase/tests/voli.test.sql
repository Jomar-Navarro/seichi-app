-- I voli di un viaggio (#340): chi li scrive, cosa ammettono, un viaggio chiuso.
--
-- Controprove (rompere la migration, ricostruire, e la prova indicata deve cadere):
--   - togliere `trip_flights_times_check`           → «27 ore prima», «un minuto oltre», le tre «infinito»;
--   - togliere `isfinite(departs_at)`               → «partenza e arrivo infiniti», nei due versi;
--   - scrivere `arrives_at >= departs_at`           → «arriva prima di partire», «26 ore prima»;
--   - `timestamptz` al posto di `timestamp`         → «le ore sono senza fuso»;
--   - togliere `from_point_check` / `to_point_check`       → «mezzo punto» di quel capo;
--   - togliere `from_country_check` / `to_country_check`   → «un paese senza punto» di quel capo;
--   - togliere il trigger `trip_flights_guard_closed`      → le cinque «chiuso, ...»;
--   - `disable row level security`                  → tutto «Il secondo utente», tranne la FK;
--   - la FK su `(trip_id)` soltanto                 → «né scrive nel mio viaggio»;
--   - `grant select ... to anon`                    → «anon non ha privilegi».
begin;
create extension if not exists pgtap with schema extensions;
select plan(44);

insert into auth.users (id, email) values
	('00000000-0000-4000-a000-000000000001', 'uno@pgtap.seichi.test'),
	('00000000-0000-4000-a000-000000000002', 'due@pgtap.seichi.test');
update public.profiles set currency = 'EUR'
where id in ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002');

create function pg_temp.chi(n int) returns void language sql as $$
	select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.id(gruppo text, n int) returns uuid language sql immutable as $$
	select ('00000000-0000-4000-' || gruppo || '-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.volo(n int, v int, da text, a text, parte timestamp, arriva timestamp, numero text default null, note text default null)
returns void language sql as $$
	insert into public.trip_flights (id, user_id, trip_id, from_place, to_place, departs_at, arrives_at, flight_number, notes)
	values (pg_temp.id('f000', n), auth.uid(), pg_temp.id('d000', v), da, a, parte, arriva, numero, note)
$$;
-- Un volo qualunque, per provare un vincolo alla volta.
create function pg_temp.prova(n int, da text default 'Roma', a text default 'Helsinki', arriva timestamp default '2026-11-02 14:55', numero text default null, note text default null)
returns void language sql as $$
	select pg_temp.volo(n, 1, da, a, '2026-11-02 10:35', arriva, numero, note)
$$;
create function pg_temp.vincolo(comando text, nome text, perche text) returns text language sql as $$
	select throws_ok(comando, '23514', format('new row for relation "trip_flights" violates check constraint "trip_flights_%s_check"', nome), perche)
$$;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;

-- Lo schema, prima di cambiare ruolo
select col_type_is('public', 'trip_flights', 'departs_at', 'timestamp without time zone', 'le ore sono senza fuso: la partenza');
select col_type_is('public', 'trip_flights', 'arrives_at', 'timestamp without time zone', 'le ore sono senza fuso: l''arrivo');
select ok(not has_table_privilege('anon', 'public.trip_flights', 'select, insert, update, delete, truncate, references, trigger'), 'anon non ha privilegi');

select pg_temp.chi(1);
set local role authenticated;
select public.save_trip(pg_temp.id('d000', v), 'Viaggio ' || v, '2026-11-03', '2026-11-16', 'JPY', '[]'::jsonb) from generate_series(1, 2) v;

select lives_ok($$ select pg_temp.volo(1, 1, 'Roma', 'Helsinki', '2026-11-02 10:35', '2026-11-02 14:55', 'AY1762', 'Il posto al finestrino') $$, 'un volo');
select lives_ok($$ select pg_temp.volo(2, 1, 'Helsinki', 'Tokyo', '2026-11-02 17:30', '2026-11-03 13:40', 'AY73') $$, 'e il seguente, che arriva il giorno dopo');
select lives_ok($$ select pg_temp.volo(3, 2, 'Osaka', 'Helsinki', '2026-11-16 10:50', '2026-11-16 17:20') $$, 'senza numero né note, in un altro viaggio');

select throws_ok($$ select pg_temp.volo(1, 1, 'Roma', 'Helsinki', '2026-11-02 10:35', '2026-11-02 14:55') $$, '23505',
	'duplicate key value violates unique constraint "trip_flights_pkey"', 'lo stesso id non fa una seconda riga');
select pg_temp.vincolo($$ select pg_temp.prova(11, '  ') $$, 'from_place', 'senza il posto di partenza');
select pg_temp.vincolo($$ select pg_temp.prova(12, 'Roma', ' ') $$, 'to_place', 'senza il posto d''arrivo');
select pg_temp.vincolo($$ select pg_temp.prova(13, numero => ' ') $$, 'flight_number', 'un numero vuoto');
select pg_temp.vincolo($$ select pg_temp.prova(14, note => ' ') $$, 'notes', 'una nota vuota');
select throws_ok($$ select pg_temp.prova(15, numero => 'AY123456789') $$, '22001',
	'value too long for type character varying(10)', 'un numero di undici caratteri');

-- Le ore
select lives_ok($$ select pg_temp.prova(21, arriva => '2026-11-02 08:00') $$, 'arriva prima di partire, sull''orologio: il cambio di data');
select lives_ok($$ select pg_temp.prova(22, arriva => '2026-11-01 08:35') $$, '26 ore prima è il limite');
select pg_temp.vincolo($$ select pg_temp.prova(23, arriva => '2026-11-01 07:35') $$, 'times', '27 ore prima no');
select lives_ok($$ select pg_temp.prova(24, arriva => '2026-11-04 08:35') $$, '46 ore dopo è il limite');
select pg_temp.vincolo($$ select pg_temp.prova(25, arriva => '2026-11-04 08:36') $$, 'times', 'un minuto oltre no');
select pg_temp.vincolo($$ select pg_temp.volo(26, 1, 'Roma', 'Helsinki', 'infinity', 'infinity') $$, 'times', 'partenza e arrivo infiniti, in avanti');
select pg_temp.vincolo($$ select pg_temp.volo(27, 1, 'Roma', 'Helsinki', '-infinity', '-infinity') $$, 'times', 'partenza e arrivo infiniti, indietro');
select pg_temp.vincolo($$ select pg_temp.prova(28, arriva => 'infinity') $$, 'times', 'un arrivo infinito da sé');
delete from public.trip_flights where id in (pg_temp.id('f000', 21), pg_temp.id('f000', 22), pg_temp.id('f000', 24));

-- I due punti: tutto o niente, dentro il mondo, col paese solo se c'è
select results_eq($$ update public.trip_flights set from_latitude = 41.800278, from_longitude = 12.238889, from_country = 'IT',
		to_latitude = 60.317222, to_longitude = 24.963333, to_country = 'FI' where id = pg_temp.id('f000', 1)
	returning from_latitude, from_longitude, from_country::text, to_latitude, to_longitude, to_country::text $$,
	$$ values (41.80028, 12.23889, 'IT', 60.31722, 24.96333, 'FI') $$, 'i due punti coi loro paesi, al metro');
select lives_ok($$ update public.trip_flights set from_latitude = -90, from_longitude = -180, to_latitude = 90, to_longitude = 180
	where id = pg_temp.id('f000', 2) $$, 'gli estremi, e senza paese');
select pg_temp.vincolo($$ update public.trip_flights set from_latitude = 35 where id = pg_temp.id('f000', 3) $$, 'from_point', 'mezzo punto alla partenza');
select pg_temp.vincolo($$ update public.trip_flights set to_longitude = 135 where id = pg_temp.id('f000', 3) $$, 'to_point', 'mezzo punto all''arrivo');
select pg_temp.vincolo($$ update public.trip_flights set from_latitude = 90.1, from_longitude = 0 where id = pg_temp.id('f000', 3) $$, 'from_point', 'oltre il polo');
select pg_temp.vincolo($$ update public.trip_flights set to_latitude = 0, to_longitude = -180.1 where id = pg_temp.id('f000', 3) $$, 'to_point', 'oltre il giro del mondo');
select pg_temp.vincolo($$ update public.trip_flights set from_country = 'it' where id = pg_temp.id('f000', 1) $$, 'from_country', 'una sigla scritta male');
select pg_temp.vincolo($$ update public.trip_flights set from_country = 'JP' where id = pg_temp.id('f000', 3) $$, 'from_country', 'un paese senza punto alla partenza');
select pg_temp.vincolo($$ update public.trip_flights set to_country = 'FI' where id = pg_temp.id('f000', 3) $$, 'to_country', 'un paese senza punto all''arrivo');

-- Il secondo utente
select pg_temp.chi(2);
select is((select count(*)::int from public.trip_flights), 0, 'un altro utente non li vede');
select throws_ok($$ select pg_temp.volo(31, 2, 'x', 'y', '2026-11-03 10:00', '2026-11-03 11:00') $$, '23503',
	'insert or update on table "trip_flights" violates foreign key constraint "trip_flights_trip_owner_fkey"', 'né scrive nel mio viaggio');
select throws_ok($$ insert into public.trip_flights (user_id, trip_id, from_place, to_place, departs_at, arrives_at)
	values (pg_temp.id('a000', 1), pg_temp.id('d000', 2), 'x', 'y', '2026-11-03 10:00', '2026-11-03 11:00') $$, '42501',
	'new row violates row-level security policy for table "trip_flights"', 'nemmeno a mio nome');
with cambiati as (update public.trip_flights set from_place = 'x' where id = pg_temp.id('f000', 3) returning 1)
select is((select count(*)::int from cambiati), 0, 'non ne cambia');
with tolti as (delete from public.trip_flights where id = pg_temp.id('f000', 3) returning 1)
select is((select count(*)::int from tolti), 0, 'e non ne toglie');
select pg_temp.chi(1);
select results_eq($$ select from_place::text from public.trip_flights where id = pg_temp.id('f000', 3) $$, $$ values ('Osaka') $$, 'il volo è com''era');

-- Un viaggio chiuso
select public.close_trip(pg_temp.id('d000', 1), true);
select throws_ok($$ select pg_temp.prova(32) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, non si aggiunge');
select throws_ok($$ update public.trip_flights set from_place = 'x' where id = pg_temp.id('f000', 1) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, non si corregge');
select throws_ok($$ delete from public.trip_flights where id = pg_temp.id('f000', 2) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, non si toglie');
select throws_ok($$ update public.trip_flights set trip_id = pg_temp.id('d000', 2) where id = pg_temp.id('f000', 1) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, non si porta in un viaggio aperto');
select throws_ok($$ update public.trip_flights set trip_id = pg_temp.id('d000', 1) where id = pg_temp.id('f000', 3) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, né ci si porta dentro');
select lives_ok($$ update public.trip_flights set flight_number = 'AY68' where id = pg_temp.id('f000', 3) $$, 'ma nell''altro sì');

-- Le eliminazioni
select lives_ok($$ select public.delete_trip(pg_temp.id('d000', 1)) $$, 'un viaggio chiuso si elimina con i suoi voli');
select is((select string_agg(flight_number, ',') from public.trip_flights), 'AY68', 'e resta solo quello dell''altro');
select public.close_trip(pg_temp.id('d000', 2), true);
select lives_ok($$ select public.delete_current_user() $$, 'e l''account si elimina, anche con un viaggio chiuso');

reset role;
select * from finish();
rollback;
