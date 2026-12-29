-- I posti da vedere in una tappa (#378): chi li scrive, i loro giorni, l'ordine, un viaggio chiuso.
begin;
create extension if not exists pgtap with schema extensions;
select plan(71);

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
create function pg_temp.tappa(n int, v int, posto text, dal text, al text) returns void language sql as $$
	insert into public.trip_stops (id, user_id, trip_id, place, start_date, end_date)
	values (pg_temp.id('e000', n), auth.uid(), pg_temp.id('d000', v), posto, ('2026-11-' || dal)::date, ('2026-11-' || al)::date)
$$;
-- `created_at` cresce a mano: in una transazione `now()` è sempre lo stesso.
create function pg_temp.posto(n int, tappa int, v int, nome text, giorno text default null, ora time default null, nota text default null) returns void language sql as $$
	insert into public.trip_sights (id, user_id, trip_id, stop_id, name, day, visit_time, notes, created_at)
	values (pg_temp.id('f000', n), auth.uid(), pg_temp.id('d000', v), pg_temp.id('e000', tappa), nome, ('2026-11-' || giorno)::date, ora, nota, '2026-10-01'::timestamptz + n * interval '1 minute')
$$;
create function pg_temp.giorni(n int, dal text, al text) returns void language sql as $$
	update public.trip_stops set start_date = ('2026-11-' || dal)::date, end_date = ('2026-11-' || al)::date where id = pg_temp.id('e000', n)
$$;
-- I posti di una tappa come li legge l'app, col loro giorno: chi non ha un posto suo in fondo.
create function pg_temp.elenco(tappa int) returns text language sql as $$
	select string_agg(name || ' ' || coalesce(to_char(day, 'DD'), '?'), ', ' order by position nulls last, created_at, id)
	from public.trip_sights where stop_id = pg_temp.id('e000', tappa)
$$;
create function pg_temp.disponi(tappa int, numeri int[], mosso int, giorno text) returns void language sql as $$
	select public.arrange_trip_sights(pg_temp.id('e000', tappa), (select array_agg(pg_temp.id('f000', n) order by i) from unnest(numeri) with ordinality as x (n, i)),
		pg_temp.id('f000', mosso), ('2026-11-' || giorno)::date, '2026-11-04')
$$;
-- Quelli già visti di una tappa.
create function pg_temp.visti(tappa int) returns text language sql as $$
	select coalesce(string_agg(name, ', ' order by name), 'nessuno') from public.trip_sights where stop_id = pg_temp.id('e000', tappa) and seen
$$;
create function pg_temp.vincolo(comando text, nome text, perche text) returns text language sql as $$
	select throws_ok(comando, '23514', format('new row for relation "trip_sights" violates check constraint "trip_sights_%s_check"', nome), perche)
$$;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;
select pg_temp.chi(1);
set local role authenticated;
select public.save_trip(pg_temp.id('d000', v), 'Viaggio ' || v, '2026-11-03', '2026-11-16', 'JPY', '[]'::jsonb) from generate_series(1, 2) v;
select pg_temp.tappa(1, 1, 'Tokyo', '03', '08'), pg_temp.tappa(2, 1, 'Kyoto', '08', '13'), pg_temp.tappa(3, 1, 'Nara', '10', '10'), pg_temp.tappa(4, 2, 'Lisbona', '03', '05');

-- Un posto
select lives_ok($$ select pg_temp.posto(1, 1, 1, 'Torre di Tokyo') $$, 'un posto senza un giorno');
select results_eq($$ select day, visit_time, notes::text, seen, position from public.trip_sights where id = pg_temp.id('f000', 1) $$,
	$$ values (null::date, null::time, null::text, false, null::int) $$, 'niente di ciò che non si è detto');
select lives_ok($$ select pg_temp.posto(2, 1, 1, 'Museo Ghibli', '04', '10:00', 'I biglietti si prendono prima') $$, 'un posto col giorno, l''ora e una nota');
select lives_ok($$ select pg_temp.posto(3, 1, 1, 'Shibuya', '03'), pg_temp.posto(4, 1, 1, 'Ginza', '08') $$, 'il primo giorno e l''ultimo sono della tappa');
select lives_ok($$ select pg_temp.posto(5, 2, 1, 'Gion', '08') $$, 'il giorno in cui si cambia città è di tutte e due');
select throws_ok($$ select pg_temp.posto(11, 1, 1, 'x', '09') $$, 'SR414', 'il giorno non è della tappa', 'il giorno dopo no');
select throws_ok($$ select pg_temp.posto(12, 1, 1, 'x', '02') $$, 'SR414', 'il giorno non è della tappa', 'né quello prima');
select throws_ok($$ update public.trip_sights set day = '2026-11-09' where id = pg_temp.id('f000', 1) $$, 'SR414', 'il giorno non è della tappa', 'nemmeno cambiandolo');
select pg_temp.vincolo($$ select pg_temp.posto(13, 1, 1, '  ') $$, 'name', 'un posto senza nome');
select pg_temp.vincolo($$ select pg_temp.posto(14, 1, 1, 'x', null, null, ' ') $$, 'notes', 'una nota vuota');
select throws_ok($$ select pg_temp.posto(15, 4, 1, 'x') $$, '23503',
	'insert or update on table "trip_sights" violates foreign key constraint "trip_sights_stop_owner_fkey"', 'una tappa di un altro viaggio');

-- Il punto sulla mappa: tutto o niente, dentro il mondo
select results_eq($$ select latitude, longitude from public.trip_sights where id = pg_temp.id('f000', 2) $$, $$ values (null::numeric, null::numeric) $$, 'senza un punto, finché non lo si sceglie');
select results_eq($$ update public.trip_sights set latitude = 35.696252, longitude = 139.570451 where id = pg_temp.id('f000', 2) returning latitude, longitude $$,
	$$ values (35.69625, 139.57045) $$, 'un punto, al metro');
select is((select day from public.trip_sights where id = pg_temp.id('f000', 2)), '2026-11-04'::date, 'e il suo giorno resta');
select lives_ok($$ update public.trip_sights set latitude = -90, longitude = 180 where id = pg_temp.id('f000', 3) $$, 'gli estremi');
select lives_ok($$ update public.trip_sights set latitude = null, longitude = null where id = pg_temp.id('f000', 3) $$, 'e un punto si toglie');
select pg_temp.vincolo($$ update public.trip_sights set latitude = 35 where id = pg_temp.id('f000', 3) $$, 'point', 'la latitudine da sola');
select pg_temp.vincolo($$ update public.trip_sights set longitude = 139 where id = pg_temp.id('f000', 3) $$, 'point', 'la longitudine da sola');
select pg_temp.vincolo($$ update public.trip_sights set latitude = 90.1, longitude = 0 where id = pg_temp.id('f000', 3) $$, 'point', 'oltre il polo');
select pg_temp.vincolo($$ update public.trip_sights set latitude = 0, longitude = -180.1 where id = pg_temp.id('f000', 3) $$, 'point', 'oltre il giro del mondo');

-- L'ordine e il giorno
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Museo Ghibli 04, Shibuya 03, Ginza 08', 'si leggono da quello scritto prima');
select lives_ok($$ select pg_temp.disponi(1, '{3,1,2,4}', 1, '03') $$, 'uno prende un giorno e un posto');
select is(pg_temp.elenco(1), 'Shibuya 03, Torre di Tokyo 03, Museo Ghibli 04, Ginza 08', 'e gli altri tengono il loro giorno');
select pg_temp.posto(6, 1, 1, 'Akihabara', '03');
select is(pg_temp.elenco(1), 'Shibuya 03, Torre di Tokyo 03, Museo Ghibli 04, Ginza 08, Akihabara 03', 'uno nuovo va in fondo');
delete from public.trip_sights where id = pg_temp.id('f000', 4);
select lives_ok($$ select pg_temp.disponi(1, '{1,3,6,2,4}', 1, null) $$, 'uno tolto altrove non ferma gli altri, e un posto torna da decidere');
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 03, Akihabara 03, Museo Ghibli 04', 'nell''ordine scelto');
select throws_ok($$ select pg_temp.disponi(1, '{4,3}', 4, '03') $$, '22023', 'richiesta impossibile', 'ma se è tolto proprio quello non si sposta niente');
select throws_ok($$ select pg_temp.disponi(1, '{3,6}', 2, '03') $$, '22023', 'richiesta impossibile', 'né se manca dal suo elenco');
select throws_ok($$ select pg_temp.disponi(2, '{1}', 1, '08') $$, '22023', 'richiesta impossibile', 'né in un''altra tappa');
select throws_ok($$ select pg_temp.disponi(1, '{3,1}', 1, '09') $$, 'SR414', 'il giorno non è della tappa', 'né in un giorno che non è suo');
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 03, Akihabara 03, Museo Ghibli 04', 'e tutto resta com''era');

-- Ciò che si è visto: oggi è il 4
update public.trip_sights set seen = true where id = pg_temp.id('f000', 3);
select pg_temp.disponi(1, '{1,6,3,2}', 3, '03');
select is(pg_temp.visti(1), 'Shibuya', 'cambiando solo ordine resta visto');
select pg_temp.disponi(1, '{1,6,2,3}', 3, '04');
select is(pg_temp.visti(1), 'Shibuya', 'e anche in un giorno fino a oggi');
select pg_temp.disponi(1, '{1,6,2,3}', 3, '05');
select is(pg_temp.visti(1), 'nessuno', 'mandato a domani non lo è più');
update public.trip_sights set seen = true where id = pg_temp.id('f000', 3);
select pg_temp.disponi(1, '{3,1,6,2}', 3, null);
select is(pg_temp.visti(1), 'nessuno', 'né fra quelli da decidere');
select pg_temp.disponi(1, '{1,3,6,2,4}', 3, '03');

-- I giorni della tappa
select lives_ok($$ select pg_temp.giorni(1, '05', '10') $$, 'la tappa si sposta di due giorni');
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 05, Akihabara 05, Museo Ghibli 06', 'e i suoi posti con lei');
select is(pg_temp.elenco(2), 'Gion 08', 'quelli delle altre no');
select pg_temp.giorni(1, '04', '10');
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 05, Akihabara 05, Museo Ghibli 06', 'arrivando prima, ognuno resta nel suo giorno');
select pg_temp.giorni(1, '04', '05');
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 05, Akihabara 05, Museo Ghibli ?', 'accorciandola, un giorno che non c''è più torna da decidere');
select pg_temp.giorni(1, '04', '09');
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 05, Akihabara 05, Museo Ghibli ?', 'e allungandola ci resta');
select public.move_trip_stops(pg_temp.id('d000', 1), (
	select jsonb_agg(jsonb_build_object('id', id, 'was_start', start_date, 'was_end', end_date, 'start_date', start_date + 1, 'end_date', end_date + 1)) from public.trip_stops where trip_id = pg_temp.id('d000', 1)
));
select is(pg_temp.elenco(1) || ' | ' || pg_temp.elenco(2), 'Torre di Tokyo ?, Shibuya 06, Akihabara 06, Museo Ghibli ? | Gion 09', 'riordinando le tappe, ogni posto va con la sua');
-- Da tutti e due i capi: spostata o no lo dicono le notti, e i giorni che restano.
select pg_temp.giorni(1, '06', '09');
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 06, Akihabara 06, Museo Ghibli ?', 'più corta da tutti e due i capi, ognuno resta nel suo giorno');
select pg_temp.giorni(1, '14', '16');
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 14, Akihabara 14, Museo Ghibli ?', 'tutta in altri giorni, e più corta, si sposta coi suoi posti');
select pg_temp.giorni(1, '05', '10');
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 05, Akihabara 05, Museo Ghibli ?', 'anche tornando indietro');
select pg_temp.disponi(1, '{1,3,6,2}', 3, '06'), pg_temp.disponi(1, '{1,3,6,2}', 6, '06');
-- Spostandola in avanti, ciò che deve ancora venire non è visto.
update public.trip_sights set seen = true where id = pg_temp.id('f000', 3);
update public.trip_stops set start_date = start_date + 1, end_date = end_date + 1 where id = pg_temp.id('e000', 1);
select is(pg_temp.visti(1), 'Shibuya', 'spostando la tappa nel passato resta visto');
update public.trip_stops set start_date = current_date + 30, end_date = current_date + 35 where id = pg_temp.id('e000', 1);
select is(pg_temp.visti(1), 'nessuno', 'spostandola in avanti no');
select pg_temp.giorni(1, '05', '10');
update public.trip_stops set place = 'Edo' where id = pg_temp.id('e000', 1);
select is(pg_temp.elenco(1), 'Torre di Tokyo ?, Shibuya 06, Akihabara 06, Museo Ghibli ?', 'cambiarle nome non sposta niente');

-- Una gita, che adesso è dell'11: ha un giorno solo, e non c'è niente da decidere
select lives_ok($$ select pg_temp.posto(8, 3, 1, 'Cervi'), pg_temp.posto(9, 3, 1, 'Todaiji', '11') $$, 'un posto in una gita');
select is(pg_temp.elenco(3), 'Cervi 11, Todaiji 11', 'prende il suo giorno');
select pg_temp.disponi(3, '{9,8}', 8, null);
select is(pg_temp.elenco(3), 'Todaiji 11, Cervi 11', 'e non torna da decidere');
select pg_temp.giorni(3, '11', '13');
select pg_temp.disponi(3, '{9,8}', 8, null);
select is(pg_temp.elenco(3), 'Todaiji 11, Cervi ?', 'con delle notti sì');
select pg_temp.disponi(3, '{9,8}', 9, '13');
select pg_temp.giorni(3, '12', '12');
select is(pg_temp.elenco(3), 'Todaiji 12, Cervi 12', 'una tappa che diventa una gita li porta tutti in quel giorno');
update public.trip_sights set seen = true where stop_id = pg_temp.id('e000', 3);
update public.trip_stops set start_date = current_date + 30, end_date = current_date + 30 where id = pg_temp.id('e000', 3);
select is(pg_temp.visti(3), 'nessuno', 'spostata in avanti, non se n''è visto nessuno');
select throws_ok($$ select pg_temp.posto(18, 99, 1, 'x', '05') $$, '23503',
	'insert or update on table "trip_sights" violates foreign key constraint "trip_sights_stop_owner_fkey"', 'una tappa tolta altrove, anche con un giorno');
delete from public.trip_sights where stop_id = pg_temp.id('e000', 3);

-- Eliminare una tappa
select lives_ok($$ delete from public.trip_stops where id = pg_temp.id('e000', 2) $$, 'una tappa si elimina');
select is((select string_agg(name, ',' order by created_at) from public.trip_sights), 'Torre di Tokyo,Museo Ghibli,Shibuya,Akihabara', 'coi suoi posti, e gli altri restano');

-- Il secondo utente
select pg_temp.posto(7, 4, 2, 'Alfama', '04');
select pg_temp.chi(2);
select is((select count(*)::int from public.trip_sights), 0, 'un altro utente non li vede');
select throws_ok($$ select pg_temp.posto(16, 4, 2, 'x') $$, '23503',
	'insert or update on table "trip_sights" violates foreign key constraint "trip_sights_stop_owner_fkey"', 'né scrive nella mia tappa');
select throws_ok($$ insert into public.trip_sights (user_id, trip_id, stop_id, name) values (pg_temp.id('a000', 1), pg_temp.id('d000', 2), pg_temp.id('e000', 4), 'x') $$, '42501',
	'new row violates row-level security policy for table "trip_sights"', 'nemmeno a mio nome');
with toccati as (update public.trip_sights set seen = true where id = pg_temp.id('f000', 7) returning 1)
select is((select count(*)::int from toccati), 0, 'non ne spunta');
with tolti as (delete from public.trip_sights where id = pg_temp.id('f000', 7) returning 1)
select is((select count(*)::int from tolti), 0, 'e non ne toglie');
select throws_ok($$ select pg_temp.disponi(4, '{7}', 7, '05') $$, '22023', 'richiesta impossibile', 'né li sposta');
select pg_temp.chi(1);
select is(pg_temp.elenco(4), 'Alfama 04', 'il posto è rimasto dov''era');

-- Un viaggio chiuso
select public.close_trip(pg_temp.id('d000', 1), true);
select throws_ok($$ select pg_temp.posto(17, 1, 1, 'x') $$, 'SR410', 'il viaggio è chiuso', 'chiuso, non si aggiunge');
select throws_ok($$ update public.trip_sights set seen = true where id = pg_temp.id('f000', 1) $$, 'SR410', 'il viaggio è chiuso', 'non si spunta');
select throws_ok($$ delete from public.trip_sights where id = pg_temp.id('f000', 1) $$, 'SR410', 'il viaggio è chiuso', 'non si toglie');
select throws_ok($$ select pg_temp.disponi(1, '{1}', 1, '06') $$, 'SR410', 'il viaggio è chiuso', 'non si sposta');
select lives_ok($$ update public.trip_sights set seen = true where id = pg_temp.id('f000', 7) $$, 'ma nell''altro sì');

-- Le eliminazioni
select public.delete_trip(pg_temp.id('d000', 1));
select is((select string_agg(name, ',') from public.trip_sights), 'Alfama', 'un viaggio chiuso si elimina coi suoi posti');
select public.close_trip(pg_temp.id('d000', 2), true);
select lives_ok($$ select public.delete_current_user() $$, 'e l''account si elimina, anche con un viaggio chiuso');

reset role;
select * from finish();
rollback;
