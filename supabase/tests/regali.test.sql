-- Regali per l'andata e per il ritorno, e a chi si fanno (#372): cosa ammettono, di chi sono.
begin;
create extension if not exists pgtap with schema extensions;
select plan(24);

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
create function pg_temp.voce(n int, v int, tipo text, verso text default null, per text default null) returns void language sql as $$
	insert into public.trip_tasks (id, user_id, trip_id, kind, title, leg, person)
	values (pg_temp.id('e000', n), auth.uid(), pg_temp.id('d000', v), tipo, 'Voce ' || n, verso, per)
$$;
create function pg_temp.persona(n int, nome text) returns void language sql as $$
	insert into public.gift_people (id, user_id, name) values (pg_temp.id('b000', n), auth.uid(), nome)
$$;
create function pg_temp.persone() returns text language sql as $$
	select string_agg(name, ' ' order by id) from public.gift_people
$$;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;
select pg_temp.chi(1);
set local role authenticated;
select public.save_trip(pg_temp.id('d000', v), 'Viaggio ' || v, '2026-11-03', '2026-11-16', 'JPY', '[]'::jsonb) from generate_series(1, 2) v;

-- Il verso
select lives_ok($$ select pg_temp.voce(1, 1, 'regalo', 'andata', 'Yuki'), pg_temp.voce(2, 1, 'regalo', 'ritorno', 'Ada'), pg_temp.voce(3, 2, 'regalo', 'andata') $$,
	'un regalo si porta, o si riporta');
select lives_ok($$ select pg_temp.voce(4, 1, 'regalo'), pg_temp.voce(5, 1, 'ricordare') $$, 'o non lo dice');
select is((select count(leg)::int from public.trip_tasks where id in (pg_temp.id('e000', 4), pg_temp.id('e000', 5))), 0, 'e nessuno lo decide per lui');
select throws_ok($$ select pg_temp.voce(6, 1, 'ricordare', 'andata') $$, '23514',
	'new row for relation "trip_tasks" violates check constraint "trip_tasks_leg_check"', 'una cosa da ricordare non ha un verso');
select throws_ok($$ select pg_temp.voce(7, 1, 'regalo', 'altrove') $$, '23514',
	'new row for relation "trip_tasks" violates check constraint "trip_tasks_leg_check"', 'né un regalo ne ha un terzo');
update public.trip_tasks set done = true where id = pg_temp.id('e000', 1);
select lives_ok($$ update public.trip_tasks set leg = 'ritorno' where id = pg_temp.id('e000', 1) $$, 'dall''andata passa al ritorno');
select is((select leg || ' ' || done from public.trip_tasks where id = pg_temp.id('e000', 1)), 'ritorno true', 'e la spunta resta');

-- Le persone
select lives_ok($$ select pg_temp.persona(1, 'Yuki'), pg_temp.persona(2, 'Nonna Rosa'), pg_temp.persona(3, 'Ada') $$, 'le persone si aggiungono');
select throws_ok($$ select pg_temp.persona(4, 'YUKI') $$, '23505',
	'duplicate key value violates unique constraint "gift_people_user_name_key"', 'la stessa non due volte, comunque la si scriva');
select throws_ok($$ select pg_temp.persona(5, '') $$, '23514',
	'new row for relation "gift_people" violates check constraint "gift_people_name_check"', 'una persona ha un nome');
select throws_ok($$ select pg_temp.persona(6, 'Yuki ') $$, '23514',
	'new row for relation "gift_people" violates check constraint "gift_people_name_check"', 'senza spazi attorno, o sarebbe un''altra Yuki');
select lives_ok($$ delete from public.gift_people where id = pg_temp.id('b000', 3) $$, 'e si tolgono');
select is(pg_temp.persone(), 'Yuki Nonna Rosa', 'una alla volta');
select is((select person from public.trip_tasks where id = pg_temp.id('e000', 2))::text, 'Ada', 'ma i suoi regali tengono il nome');

-- Il secondo utente
select pg_temp.chi(2);
select is(pg_temp.persone(), null, 'un altro utente non vede le mie persone');
select throws_ok($$ insert into public.gift_people (user_id, name) values (pg_temp.id('a000', 1), 'Marco') $$, '42501',
	'new row violates row-level security policy for table "gift_people"', 'né me ne aggiunge');
select lives_ok($$ select pg_temp.persona(7, 'Yuki') $$, 'la sua Yuki è un''altra');
update public.gift_people set name = 'Presa' where id = pg_temp.id('b000', 1);
delete from public.gift_people where id = pg_temp.id('b000', 2);
select is(pg_temp.persone(), 'Yuki', 'e ha solo lei');
select pg_temp.chi(1);
select is(pg_temp.persone(), 'Yuki Nonna Rosa', 'le mie non le ha toccate');

-- Un viaggio chiuso
select public.close_trip(pg_temp.id('d000', 1), true);
select throws_ok($$ update public.trip_tasks set leg = 'andata' where id = pg_temp.id('e000', 4) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, un regalo resta dov''è');
select lives_ok($$ update public.trip_tasks set leg = 'ritorno' where id = pg_temp.id('e000', 3) $$, 'nell''altro si sposta');
select lives_ok($$ select pg_temp.persona(8, 'Giulia') $$, 'e le persone, che non sono di un viaggio, si aggiungono ancora');

-- L'account eliminato
select lives_ok($$ select public.delete_current_user() $$, 'l''account si elimina');
reset role;
select is((select string_agg(user_id::text, ' ') from public.gift_people), pg_temp.id('a000', 2)::text, 'con le sue persone, e solo le sue');

select * from finish();
rollback;
