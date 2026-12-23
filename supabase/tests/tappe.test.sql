-- Le tappe di un viaggio (#319): chi le scrive, cosa ammettono, un viaggio chiuso, i soldi fermi.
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
create function pg_temp.tappa(n int, v int, posto text, dal date, al date, letto text default null, arrivo text default null, note text default null)
returns void language sql as $$
	insert into public.trip_stops (id, user_id, trip_id, place, start_date, end_date, lodging, arrival, notes)
	values (pg_temp.id('e000', n), auth.uid(), pg_temp.id('d000', v), posto, dal, al, letto, arrivo, note)
$$;
create function pg_temp.vincolo(comando text, nome text, perche text) returns text language sql as $$
	select throws_ok(comando, '23514', format('new row for relation "trip_stops" violates check constraint "trip_stops_%s_check"', nome), perche)
$$;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;
select pg_temp.chi(1);
set local role authenticated;
select public.save_trip(pg_temp.id('d000', v), 'Viaggio ' || v, '2026-11-03', '2026-11-16', 'JPY', '[]'::jsonb) from generate_series(1, 2) v;
create temp table prima as select id, balance from public.account_balances;

select lives_ok($$ select pg_temp.tappa(1, 1, 'Tokyo', '2026-11-03', '2026-11-08', 'Appartamento a Ueno', null, 'Le chiavi dopo le 15') $$, 'una tappa');
select lives_ok($$ select pg_temp.tappa(2, 1, 'Kyoto', '2026-11-08', '2026-11-13', null, 'In treno') $$, 'la seconda comincia il giorno in cui finisce la prima');
select lives_ok($$ select pg_temp.tappa(3, 1, 'Nara', '2026-11-10', '2026-11-10') $$, 'una giornata sola, e dentro un''altra tappa');
select lives_ok($$ select pg_temp.tappa(4, 1, 'In volo', '2026-11-02', '2026-11-03'), pg_temp.tappa(5, 1, 'Osaka', '2026-11-13', '2026-11-18') $$,
	'fuori dalle date del viaggio si può');
select lives_ok($$ select pg_temp.tappa(6, 2, 'Lisbona', '2026-11-03', '2026-11-05') $$, 'e in un altro viaggio');
select results_eq(
	$$ select place::text from public.trip_stops where trip_id = pg_temp.id('d000', 1) order by start_date, end_date, created_at, id $$,
	$$ values ('In volo'), ('Tokyo'), ('Kyoto'), ('Nara'), ('Osaka') $$,
	'l''ordine è quello delle date');

select throws_ok($$ select pg_temp.tappa(1, 1, 'Due tocchi', '2026-11-03', '2026-11-04') $$, '23505',
	'duplicate key value violates unique constraint "trip_stops_pkey"', 'lo stesso id non fa una seconda riga');
select pg_temp.vincolo($$ select pg_temp.tappa(11, 1, '  ', '2026-11-03', '2026-11-04') $$, 'place', 'una tappa senza posto');
select pg_temp.vincolo($$ select pg_temp.tappa(12, 1, 'x', '2026-11-04', '2026-11-03') $$, 'dates', 'finisce prima di cominciare');
select pg_temp.vincolo($$ select pg_temp.tappa(13, 1, 'x', '2026-11-03', '2026-11-04', ' ') $$, 'lodging', 'un alloggio vuoto');
select pg_temp.vincolo($$ select pg_temp.tappa(14, 1, 'x', '2026-11-03', '2026-11-04', null, ' ') $$, 'arrival', 'un arrivo vuoto');
select pg_temp.vincolo($$ select pg_temp.tappa(15, 1, 'x', '2026-11-03', '2026-11-04', null, null, ' ') $$, 'notes', 'una nota vuota');

-- Il mezzo (#326): non detto, uno dell'elenco, o niente
select is((select arrival_mode from public.trip_stops where id = pg_temp.id('e000', 2)), null, 'senza dirlo, il mezzo non c''è');
with nuove as (
	insert into public.trip_stops (user_id, trip_id, place, start_date, end_date, arrival_mode)
	select auth.uid(), pg_temp.id('d000', 1), 'mezzo', '2026-11-03', '2026-11-04', m
	from unnest(array['treno', 'aereo', 'autobus', 'auto', 'traghetto', 'piedi']) m
	returning 1
) select is((select count(*)::int from nuove), 6, 'i sei mezzi');
delete from public.trip_stops where place = 'mezzo';
select results_eq($$ update public.trip_stops set arrival_mode = 'traghetto' where id = pg_temp.id('e000', 2) returning arrival_mode::text, arrival::text $$,
	$$ values ('traghetto', 'In treno') $$, 'il testo accanto resta quello scritto');
select pg_temp.vincolo($$ update public.trip_stops set arrival_mode = 'astronave' where id = pg_temp.id('e000', 2) $$, 'arrival_mode', 'un mezzo che non c''è');

-- Il punto sulla mappa (#320): tutto o niente, dentro il mondo, col paese solo se c'è
select results_eq($$ select latitude, longitude, country::text from public.trip_stops where id = pg_temp.id('e000', 2) $$,
	$$ values (null::numeric, null::numeric, null::text) $$, 'senza dirlo, la tappa non è sulla mappa');
select results_eq($$ update public.trip_stops set latitude = 35.021074, longitude = 135.753853, country = 'JP' where id = pg_temp.id('e000', 2)
	returning latitude, longitude, country::text $$, $$ values (35.02107, 135.75385, 'JP') $$, 'un punto col suo paese, al metro');
select lives_ok($$ update public.trip_stops set latitude = -90, longitude = -180, country = null where id = pg_temp.id('e000', 3) $$, 'gli estremi, e senza paese');
select lives_ok($$ update public.trip_stops set latitude = null, longitude = null where id = pg_temp.id('e000', 3) $$, 'e un punto si toglie');
select pg_temp.vincolo($$ update public.trip_stops set latitude = 35 where id = pg_temp.id('e000', 3) $$, 'point', 'la latitudine da sola');
select pg_temp.vincolo($$ update public.trip_stops set longitude = 135 where id = pg_temp.id('e000', 3) $$, 'point', 'la longitudine da sola');
select pg_temp.vincolo($$ update public.trip_stops set latitude = 90.1, longitude = 0 where id = pg_temp.id('e000', 3) $$, 'point', 'oltre il polo');
select pg_temp.vincolo($$ update public.trip_stops set latitude = 0, longitude = -180.1 where id = pg_temp.id('e000', 3) $$, 'point', 'oltre il giro del mondo');
select pg_temp.vincolo($$ update public.trip_stops set country = 'jp' where id = pg_temp.id('e000', 2) $$, 'country', 'una sigla scritta male');
select pg_temp.vincolo($$ update public.trip_stops set country = 'JP' where id = pg_temp.id('e000', 3) $$, 'country', 'un paese senza un punto');
select pg_temp.vincolo($$ update public.trip_stops set latitude = null, longitude = null where id = pg_temp.id('e000', 2) $$, 'country', 'né si toglie il punto lasciando il paese');

-- Accorciare il viaggio non tocca le tappe
select lives_ok($$ select public.save_trip(pg_temp.id('d000', 1), 'Viaggio 1', '2026-11-05', '2026-11-09', 'JPY', '[]'::jsonb) $$, 'il viaggio si accorcia');
select results_eq(
	$$ select place::text, start_date, end_date from public.trip_stops where trip_id = pg_temp.id('d000', 1) order by start_date, end_date $$,
	$$ values ('In volo', '2026-11-02'::date, '2026-11-03'::date), ('Tokyo', '2026-11-03'::date, '2026-11-08'::date), ('Kyoto', '2026-11-08'::date, '2026-11-13'::date),
		('Nara', '2026-11-10'::date, '2026-11-10'::date), ('Osaka', '2026-11-13'::date, '2026-11-18'::date) $$,
	'e le tappe restano tutte, con le loro date');

-- I soldi non si muovono
select results_eq($$ select id, balance from public.account_balances order by id $$, $$ select id, balance from prima order by id $$, 'nessun saldo si è mosso');
select is((select count(*)::int from public.transactions), 0, 'e nessun movimento è nato');

-- Un viaggio chiuso
select public.close_trip(pg_temp.id('d000', 1), true);
select throws_ok($$ select pg_temp.tappa(16, 1, 'x', '2026-11-03', '2026-11-04') $$, 'SR410', 'il viaggio è chiuso', 'chiuso, non si aggiunge');
select throws_ok($$ update public.trip_stops set place = 'x' where id = pg_temp.id('e000', 1) $$, 'SR410', 'il viaggio è chiuso', 'non si corregge');
select throws_ok($$ delete from public.trip_stops where id = pg_temp.id('e000', 2) $$, 'SR410', 'il viaggio è chiuso', 'non si toglie');
select throws_ok($$ update public.trip_stops set trip_id = pg_temp.id('d000', 2) where id = pg_temp.id('e000', 1) $$, 'SR410', 'il viaggio è chiuso', 'non si porta in un viaggio aperto');
select throws_ok($$ update public.trip_stops set trip_id = pg_temp.id('d000', 1) where id = pg_temp.id('e000', 6) $$, 'SR410', 'il viaggio è chiuso', 'né da un viaggio aperto si porta dentro');
select lives_ok($$ update public.trip_stops set place = 'Porto' where id = pg_temp.id('e000', 6) $$, 'ma nell''altro sì');

-- Il secondo utente
select pg_temp.chi(2);
select is((select count(*)::int from public.trip_stops), 0, 'un altro utente non le vede');
select throws_ok($$ select pg_temp.tappa(17, 2, 'x', '2026-11-03', '2026-11-04') $$, '23503',
	'insert or update on table "trip_stops" violates foreign key constraint "trip_stops_trip_owner_fkey"', 'né scrive nel mio viaggio');
select throws_ok($$ insert into public.trip_stops (user_id, trip_id, place, start_date, end_date) values (pg_temp.id('a000', 1), pg_temp.id('d000', 2), 'x', '2026-11-03', '2026-11-04') $$, '42501',
	'new row violates row-level security policy for table "trip_stops"', 'nemmeno a mio nome');
with tolte as (delete from public.trip_stops where id = pg_temp.id('e000', 6) returning 1)
select is((select count(*)::int from tolte), 0, 'e non ne toglie');
select pg_temp.chi(1);

-- Le eliminazioni
select lives_ok($$ select public.delete_trip(pg_temp.id('d000', 1)) $$, 'un viaggio chiuso si elimina con le sue tappe');
select is((select string_agg(place, ',') from public.trip_stops), 'Porto', 'e resta solo quella dell''altro');
select public.close_trip(pg_temp.id('d000', 2), true);
select lives_ok($$ select public.delete_current_user() $$, 'e l''account si elimina, anche con un viaggio chiuso');

reset role;
select * from finish();
rollback;
