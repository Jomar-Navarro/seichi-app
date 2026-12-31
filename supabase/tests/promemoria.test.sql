-- I promemoria di un viaggio (#312): chi li scrive, cosa ammettono, un viaggio chiuso.
begin;
create extension if not exists pgtap with schema extensions;
select plan(22);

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
create function pg_temp.voce(n int, v int, tipo text, titolo text, per text default null, entro date default null) returns void language sql as $$
	insert into public.trip_tasks (id, user_id, trip_id, kind, title, person, due_date)
	values (pg_temp.id('e000', n), auth.uid(), pg_temp.id('d000', v), tipo, titolo, per, entro)
$$;
create function pg_temp.vincolo(comando text, nome text, perche text) returns text language sql as $$
	select throws_ok(comando, '23514', format('new row for relation "trip_tasks" violates check constraint "trip_tasks_%s_check"', nome), perche)
$$;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;
select pg_temp.chi(1);
set local role authenticated;
select public.save_trip(pg_temp.id('d000', v), 'Viaggio ' || v, '2026-11-03', '2026-11-16', 'JPY', '[]'::jsonb) from generate_series(1, 2) v;

select lives_ok($$ select pg_temp.voce(1, 1, 'ricordare', 'Passaporto', null, '2026-11-01') $$, 'una cosa da ricordare, entro un giorno');
select lives_ok($$ select pg_temp.voce(2, 1, 'regalo', 'Tè verde', 'Marco') $$, 'un regalo, per qualcuno');
select lives_ok($$ select pg_temp.voce(3, 1, 'ricordare', 'Adattatore'), pg_temp.voce(4, 1, 'regalo', 'Dolci'), pg_temp.voce(5, 2, 'ricordare', 'Biglietti') $$,
	'il giorno e la persona sono facoltativi');
select is((select bool_or(done) from public.trip_tasks), false, 'nasce da fare');
update public.trip_tasks set done = true where id = pg_temp.id('e000', 1);
select is((select done from public.trip_tasks where id = pg_temp.id('e000', 1)), true, 'e si spunta');

select throws_ok($$ select pg_temp.voce(1, 1, 'ricordare', 'Due tocchi') $$, '23505',
	'duplicate key value violates unique constraint "trip_tasks_pkey"', 'lo stesso id non fa una seconda riga');
select pg_temp.vincolo($$ select pg_temp.voce(11, 1, 'altro', 'x') $$, 'kind', 'un elenco che non esiste');
select pg_temp.vincolo($$ select pg_temp.voce(12, 1, 'regalo', '  ') $$, 'title', 'una riga senza testo');
select pg_temp.vincolo($$ select pg_temp.voce(13, 1, 'ricordare', 'x', 'Marco') $$, 'person', 'una cosa da ricordare non è per qualcuno');
select pg_temp.vincolo($$ select pg_temp.voce(14, 1, 'regalo', 'x', ' ') $$, 'person', 'una persona senza nome');
select lives_ok($$ select pg_temp.voce(15, 1, 'regalo', 'Un regalo con un giorno', null, '2026-11-01') $$, 'anche un regalo può avere un giorno (#394)');

-- Un viaggio chiuso
select public.close_trip(pg_temp.id('d000', 1), true);
select throws_ok($$ select pg_temp.voce(16, 1, 'ricordare', 'x') $$, 'SR410', 'il viaggio è chiuso', 'chiuso, non si aggiunge');
select throws_ok($$ update public.trip_tasks set done = true where trip_id = pg_temp.id('d000', 1) $$, 'SR410', 'il viaggio è chiuso', 'non si spunta');
select throws_ok($$ delete from public.trip_tasks where id = pg_temp.id('e000', 2) $$, 'SR410', 'il viaggio è chiuso', 'non si toglie');
select lives_ok($$ delete from public.trip_tasks where id = pg_temp.id('e000', 5) $$, 'ma nell''altro sì');
select is((select count(*)::int from public.trip_tasks where id <= pg_temp.id('e000', 4)), 4, 'e si leggono tutti');

-- Il secondo utente
select pg_temp.chi(2);
select is((select count(*)::int from public.trip_tasks), 0, 'un altro utente non li vede');
select throws_ok($$ select pg_temp.voce(17, 2, 'ricordare', 'x') $$, '23503',
	'insert or update on table "trip_tasks" violates foreign key constraint "trip_tasks_trip_owner_fkey"', 'né scrive nel mio viaggio');
select throws_ok($$ insert into public.trip_tasks (user_id, trip_id, kind, title) values (pg_temp.id('a000', 1), pg_temp.id('d000', 2), 'ricordare', 'x') $$, '42501',
	'new row violates row-level security policy for table "trip_tasks"', 'nemmeno a mio nome');
select pg_temp.chi(1);

-- Le eliminazioni
select lives_ok($$ select public.delete_trip(pg_temp.id('d000', 1)) $$, 'un viaggio chiuso si elimina con i suoi promemoria');
select is((select count(*)::int from public.trip_tasks), 0, 'e non ne resta nessuno');
select pg_temp.voce(6, 2, 'ricordare', 'Adattatore');
select public.close_trip(pg_temp.id('d000', 2), true);
select lives_ok($$ select public.delete_current_user() $$, 'e l''account si elimina, anche con un viaggio chiuso');

reset role;
select * from finish();
rollback;
