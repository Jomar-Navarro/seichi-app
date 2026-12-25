-- L'ordine di tappe e promemoria (#345): si salva tutto o niente, e solo il proprio.
begin;
create extension if not exists pgtap with schema extensions;
select plan(31);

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
create function pg_temp.voci(numeri int[]) returns uuid[] language sql immutable as $$
	select array_agg(pg_temp.id('e000', n) order by i) from unnest(numeri) with ordinality as x (n, i)
$$;
-- Gli elenchi come li legge l'app: chi non ha un posto in fondo, da quello scritto prima.
create function pg_temp.elenco(v int, tipo text) returns text language sql as $$
	select string_agg(title, ' ' order by position nulls last, created_at, id) from public.trip_tasks where trip_id = pg_temp.id('d000', v) and kind = tipo
$$;
create function pg_temp.giorni(v int) returns text language sql as $$
	select string_agg(place || ' ' || to_char(start_date, 'DD') || '-' || to_char(end_date, 'DD'), ', ' order by start_date, end_date, created_at, id)
	from public.trip_stops where trip_id = pg_temp.id('d000', v)
$$;
create function pg_temp.sposta(n int, da text, a text, era_da text, era_a text) returns jsonb language sql as $$
	select jsonb_build_object('id', pg_temp.id('f000', n), 'start_date', '2026-11-' || da, 'end_date', '2026-11-' || a,
		'was_start', '2026-11-' || era_da, 'was_end', '2026-11-' || era_a)
$$;
-- L'ordine come lo manda l'app: tutte le tappe del primo viaggio, anche le ferme.
create function pg_temp.riordina(variadic tappe jsonb[]) returns void language sql as $$
	select public.move_trip_stops(pg_temp.id('d000', 1), to_jsonb(tappe))
$$;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;
select pg_temp.chi(1);
set local role authenticated;
select public.save_trip(pg_temp.id('d000', v), 'Viaggio ' || v, '2026-11-03', '2026-11-16', 'JPY', '[]'::jsonb) from generate_series(1, 2) v;

-- I promemoria. `created_at` cresce a mano: in una transazione `now()` è sempre lo stesso.
insert into public.trip_tasks (id, user_id, trip_id, kind, title, created_at) values
	(pg_temp.id('e000', 1), auth.uid(), pg_temp.id('d000', 1), 'ricordare', 'A', '2026-10-01'),
	(pg_temp.id('e000', 2), auth.uid(), pg_temp.id('d000', 1), 'ricordare', 'B', '2026-10-02'),
	(pg_temp.id('e000', 3), auth.uid(), pg_temp.id('d000', 1), 'ricordare', 'C', '2026-10-03'),
	(pg_temp.id('e000', 4), auth.uid(), pg_temp.id('d000', 1), 'regalo', 'X', '2026-10-04'),
	(pg_temp.id('e000', 5), auth.uid(), pg_temp.id('d000', 1), 'regalo', 'Y', '2026-10-05');
select is((select count(position)::int from public.trip_tasks), 0, 'un promemoria nasce senza un posto');
select is(pg_temp.elenco(1, 'ricordare'), 'A B C', 'e si legge da quello scritto prima');
select lives_ok($$ select public.order_trip_tasks(pg_temp.voci('{3,1,2}')) $$, 'si mette in ordine');
select is(pg_temp.elenco(1, 'ricordare'), 'C A B', 'e resta così');
select is(pg_temp.elenco(1, 'regalo'), 'X Y', 'i regali non si muovono');
insert into public.trip_tasks (id, user_id, trip_id, kind, title, created_at)
	values (pg_temp.id('e000', 6), auth.uid(), pg_temp.id('d000', 1), 'ricordare', 'D', '2026-09-01');
select is(pg_temp.elenco(1, 'ricordare'), 'C A B D', 'uno nuovo va in fondo, anche se è stato scritto prima degli altri');
delete from public.trip_tasks where id = pg_temp.id('e000', 1);
select lives_ok($$ select public.order_trip_tasks(pg_temp.voci('{6,1,3,2}')) $$, 'uno tolto altrove non ferma gli altri');
select is(pg_temp.elenco(1, 'ricordare'), 'D C B', 'che stanno nell''ordine scelto');
select throws_ok($$ select public.order_trip_tasks('{}') $$, '22023', 'richiesta impossibile', 'un elenco vuoto non è un ordine');
select throws_ok($$ select public.order_trip_tasks(pg_temp.voci('{98,99}')) $$, '22023', 'richiesta impossibile', 'né uno di promemoria che non ci sono');

-- Le tappe
insert into public.trip_stops (id, user_id, trip_id, place, start_date, end_date) values
	(pg_temp.id('f000', 1), auth.uid(), pg_temp.id('d000', 1), 'Tokyo', '2026-11-03', '2026-11-08'),
	(pg_temp.id('f000', 2), auth.uid(), pg_temp.id('d000', 1), 'Kyoto', '2026-11-08', '2026-11-13'),
	(pg_temp.id('f000', 3), auth.uid(), pg_temp.id('d000', 1), 'Osaka', '2026-11-13', '2026-11-16');
select lives_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '03', '08', '03', '08'), pg_temp.sposta(3, '08', '11', '13', '16'), pg_temp.sposta(2, '11', '16', '08', '13')) $$,
	'due tappe si scambiano i giorni');
select is(pg_temp.giorni(1), 'Tokyo 03-08, Osaka 08-11, Kyoto 11-16', 'e le altre restano dove sono');
select lives_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '03', '08', '03', '08'), pg_temp.sposta(3, '08', '11', '13', '16'), pg_temp.sposta(2, '11', '16', '08', '13')) $$,
	'lo stesso ordine, mandato di nuovo perché la risposta si è persa, va bene');
select is(pg_temp.giorni(1), 'Tokyo 03-08, Osaka 08-11, Kyoto 11-16', 'e non sposta niente un''altra volta');
select throws_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '11', '16', '03', '08'), pg_temp.sposta(3, '03', '06', '13', '16'), pg_temp.sposta(2, '06', '11', '11', '16')) $$,
	'SR409', 'le tappe sono cambiate', 'se una ha già altri giorni non si sposta niente');
select throws_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '03', '09', '03', '09'), pg_temp.sposta(2, '09', '14', '11', '16'), pg_temp.sposta(3, '14', '17', '08', '11')) $$,
	'SR409', 'le tappe sono cambiate', 'nemmeno se è una che resta ferma');
select throws_ok($$ select pg_temp.riordina(pg_temp.sposta(2, '08', '13', '11', '16'), pg_temp.sposta(3, '13', '16', '08', '11')) $$,
	'SR409', 'le tappe sono cambiate', 'né se ce n''è una che non si vedeva');
select throws_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '03', '08', '03', '08'), pg_temp.sposta(2, '08', '13', '11', '16'), pg_temp.sposta(3, '13', '16', '08', '11'), pg_temp.sposta(9, '16', '17', '16', '17')) $$,
	'SR409', 'le tappe sono cambiate', 'o se una non c''è più');
select throws_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '03', '08', '03', '08'), pg_temp.sposta(2, '08', '13', '11', '16'), pg_temp.sposta(3, '13', '16', '08', '11'), pg_temp.sposta(3, '14', '17', '08', '11')) $$,
	'SR409', 'le tappe sono cambiate', 'la stessa due volte non è un ordine');
select throws_ok($$ select public.move_trip_stops(pg_temp.id('d000', 2), '[]') $$, 'SR409', 'le tappe sono cambiate', 'nemmeno un elenco vuoto, in un viaggio senza tappe');
select throws_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '09', '08', '03', '08'), pg_temp.sposta(2, '11', '16', '11', '16'), pg_temp.sposta(3, '08', '11', '08', '11')) $$, '23514',
	'new row for relation "trip_stops" violates check constraint "trip_stops_dates_check"', 'e una tappa non finisce prima di cominciare');
select is(pg_temp.giorni(1), 'Tokyo 03-08, Osaka 08-11, Kyoto 11-16', 'dopo ogni rifiuto i giorni sono quelli di prima');

-- Il secondo utente
select pg_temp.chi(2);
select throws_ok($$ select public.order_trip_tasks(pg_temp.voci('{2,3}')) $$, '22023', 'richiesta impossibile', 'un altro utente non riordina i miei promemoria');
select throws_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '03', '08', '03', '08'), pg_temp.sposta(2, '08', '13', '11', '16'), pg_temp.sposta(3, '13', '16', '08', '11')) $$, 'SR409', 'le tappe sono cambiate', 'né sposta le mie tappe');
select set_config('request.jwt.claims', '', true);
select throws_ok($$ select public.order_trip_tasks(pg_temp.voci('{2,3}')) $$, '28000', 'not authenticated', 'senza un utente i promemoria non si riordinano');
select throws_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '03', '08', '03', '08'), pg_temp.sposta(2, '08', '13', '11', '16'), pg_temp.sposta(3, '13', '16', '08', '11')) $$, '28000', 'not authenticated', 'né le tappe');
select pg_temp.chi(1);
select is(pg_temp.elenco(1, 'ricordare') || ' / ' || pg_temp.giorni(1), 'D C B / Tokyo 03-08, Osaka 08-11, Kyoto 11-16', 'ed è tutto com''era');

-- Un viaggio chiuso
insert into public.trip_tasks (id, user_id, trip_id, kind, title) values
	(pg_temp.id('e000', 7), auth.uid(), pg_temp.id('d000', 2), 'ricordare', 'E'), (pg_temp.id('e000', 8), auth.uid(), pg_temp.id('d000', 2), 'ricordare', 'F');
select public.close_trip(pg_temp.id('d000', 1), true);
select throws_ok($$ select public.order_trip_tasks(pg_temp.voci('{2,3}')) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, i promemoria non si riordinano');
select throws_ok($$ select pg_temp.riordina(pg_temp.sposta(1, '03', '08', '03', '08'), pg_temp.sposta(2, '08', '13', '11', '16'), pg_temp.sposta(3, '13', '16', '08', '11')) $$, 'SR410', 'il viaggio è chiuso', 'e le tappe non si spostano');
select lives_ok($$ select public.order_trip_tasks(pg_temp.voci('{8,7}')) $$, 'in quello aperto sì');
select is(pg_temp.elenco(2, 'ricordare'), 'F E', 'e l''ordine è quello scelto');

reset role;
select * from finish();
rollback;
