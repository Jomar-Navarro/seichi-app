-- #394 — i promemoria di un viaggio che avvisano (`20261207_trip_alerts_push`): i vincoli, dove si è a
-- quell'ora, quando un avviso è dovuto, che cosa lo ferma.
-- Gli anni sono lontani di proposito: un momento già passato quando lo si scrive non avvisa.
-- Storia: docs/storia/issue-394-promemoria-avvisi.md.
begin;
create extension if not exists pgtap with schema extensions;
select plan(62);

insert into auth.users (id, email) values
	('00000000-0000-4000-a000-000000000001', 'uno@pgtap.seichi.test'),
	('00000000-0000-4000-a000-000000000002', 'due@pgtap.seichi.test');
insert into auth.sessions (id, user_id) values
	('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-a000-000000000001');
update public.profiles set currency = 'EUR'
where id in ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002');

create function pg_temp.chi(n int) returns void language sql as $$
	select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.id(gruppo text, n int) returns uuid language sql immutable as $$
	select ('00000000-0000-4000-' || gruppo || '-' || lpad(n::text, 12, '0'))::uuid
$$;
-- Una cosa da ricordare del viaggio 1, con ciò che cambia da una prova all'altra.
create function pg_temp.cosa(n int, giorno date, ora time, anticipo text, fuso text default 'Europe/Rome') returns void language sql as $$
	insert into public.trip_tasks (id, user_id, trip_id, kind, title, due_date, due_time, alert, time_zone)
	values (pg_temp.id('e000', n), pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'ricordare', 'Cosa ' || n, giorno, ora, anticipo, fuso)
$$;
create function pg_temp.vincolo(comando text, nome text, perche text) returns text language sql as $$
	select throws_ok(comando, '23514', format('new row for relation "%s" violates check constraint "%s"', split_part(nome, '.', 1), split_part(nome, '.', 2)), perche)
$$;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;

select pg_temp.chi(1);
set local role authenticated;
select public.save_trip(pg_temp.id('d000', v), 'Viaggio ' || v, '2090-01-11', '2090-01-26', 'JPY', '[]'::jsonb) from generate_series(1, 2) v;

-- ---------------------------------------------------------------------------
-- I vincoli
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.cosa(1, '2090-01-08', null, '1d') $$, 'un giorno prima, senza ora');
select lives_ok($$ select pg_temp.cosa(2, '2090-01-08', '18:30', '30m') $$, 'mezz''ora prima, con l''ora');
select lives_ok($$ select pg_temp.cosa(3, '2090-01-08', '18:30', null, null) $$, 'un''ora senza avviso');
select lives_ok($$ insert into public.trip_tasks (user_id, trip_id, kind, leg, title, due_date) values (auth.uid(), pg_temp.id('d000', 1), 'regalo', 'andata', 'Olio', '2090-01-08') $$,
	'un regalo può avere un giorno');
select pg_temp.vincolo($$ select pg_temp.cosa(10, null, '18:30', null) $$, 'trip_tasks.trip_tasks_due_time_check', 'un''ora senza giorno no');
select pg_temp.vincolo($$ select pg_temp.cosa(10, null, null, '1d') $$, 'trip_tasks.trip_tasks_alert_check', 'un avviso senza giorno no');
select pg_temp.vincolo($$ select pg_temp.cosa(10, '2090-01-08', null, '30m') $$, 'trip_tasks.trip_tasks_alert_check', 'mezz''ora prima di un giorno intero no');
select pg_temp.vincolo($$ select pg_temp.cosa(10, '2090-01-08', '18:30', '3h') $$, 'trip_tasks.trip_tasks_alert_check', 'un anticipo che non c''è no');
select pg_temp.vincolo($$ select pg_temp.cosa(10, '2090-01-08', null, '1d', null) $$, 'trip_tasks.trip_tasks_alert_check', 'un avviso senza il fuso di chi scrive no');
select throws_ok($$ select pg_temp.cosa(10, '2090-01-08', null, '1d', 'Marte/Olympus') $$, '22023', 'time zone "Marte/Olympus" not recognized', 'un fuso che non esiste no');

-- L'avviso di un elenco
select ok((select relrowsecurity from pg_class where oid = 'public.trip_gift_alerts'::regclass), 'trip_gift_alerts ha la RLS');
select is((select count(*) from pg_policies where tablename = 'trip_gift_alerts'), 4::bigint, 'una policy per operazione');
select lives_ok($$ insert into public.trip_gift_alerts (trip_id, user_id, leg, due_date, due_time, time_zone) values (pg_temp.id('d000', 1), auth.uid(), 'ritorno', '2090-01-25', '10:00', 'Europe/Rome') $$,
	'un avviso per i regali del ritorno');
select throws_ok($$ insert into public.trip_gift_alerts (trip_id, user_id, leg, due_date, time_zone) values (pg_temp.id('d000', 1), auth.uid(), 'ritorno', '2090-01-25', 'Europe/Rome') $$,
	'23505', 'duplicate key value violates unique constraint "trip_gift_alerts_pkey"', 'uno per elenco');
select pg_temp.vincolo($$ insert into public.trip_gift_alerts (trip_id, user_id, leg, due_date, time_zone) values (pg_temp.id('d000', 1), auth.uid(), 'altro', '2090-01-25', 'Europe/Rome') $$,
	'trip_gift_alerts.trip_gift_alerts_leg_check', 'un elenco che non esiste no');
select pg_temp.vincolo($$ insert into public.trip_gift_alerts (trip_id, user_id, leg, due_date, alert, time_zone) values (pg_temp.id('d000', 1), auth.uid(), 'andata', '2090-01-25', '1h', 'Europe/Rome') $$,
	'trip_gift_alerts.trip_gift_alerts_alert_check', 'un''ora prima di un giorno intero no, nemmeno per un elenco');
select pg_temp.chi(2);
select is((select count(*) from public.trip_gift_alerts), 0::bigint, 'un altro utente non lo vede');
select throws_ok($$ insert into public.trip_gift_alerts (trip_id, user_id, leg, due_date, time_zone) values (pg_temp.id('d000', 1), auth.uid(), 'andata', '2090-01-25', 'Europe/Rome') $$,
	'23503', 'insert or update on table "trip_gift_alerts" violates foreign key constraint "trip_gift_alerts_trip_owner_fkey"', 'né ne mette nel mio viaggio');
select throws_ok($$ select * from public.due_trip_alerts(now()) $$, '42501', 'permission denied for function due_trip_alerts', 'nessun client legge gli avvisi di tutti');
select throws_ok($$ select * from public.due_trip_pushes(now()) $$, '42501', 'permission denied for function due_trip_pushes', 'né i dispositivi');
select pg_temp.chi(1);
reset role;

-- ---------------------------------------------------------------------------
-- Dove si è: gli stessi casi di `placeAt()` (`lib/trip-alerts.test.ts`)
-- ---------------------------------------------------------------------------
insert into public.trip_stops (user_id, trip_id, place, start_date, end_date, time_zone) values
	(pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'Tokyo', '2090-01-11', '2090-01-18', 'Asia/Tokyo'),
	(pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'Pechino in giornata', '2090-01-15', '2090-01-15', 'Asia/Shanghai'),
	(pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'Sydney', '2090-01-18', '2090-01-26', 'Australia/Sydney'),
	(pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'Da qualche parte', '2090-01-28', '2090-01-29', null),
	(pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'Suva in giornata', '2090-02-01', '2090-02-01', 'Pacific/Fiji'),
	(pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'Auckland', '2090-02-01', '2090-02-05', 'Pacific/Auckland');
insert into public.trip_flights (user_id, trip_id, from_place, to_place, departs_at, arrives_at, from_time_zone, to_time_zone) values
	(pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'Roma', 'Tokyo', '2090-01-11 14:00', '2090-01-12 10:00', 'Europe/Rome', 'Asia/Tokyo'),
	(pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'Sydney', 'Roma', '2090-01-26 10:00', '2090-01-26 18:00', 'Australia/Sydney', 'Europe/Rome');
create function pg_temp.dove(quando timestamp) returns text language sql as $$ select public.trip_zone_at(pg_temp.id('d000', 1), quando) $$;
select is(pg_temp.dove('2090-01-08 09:00'), null, 'prima del viaggio non si sa');
select is(pg_temp.dove('2090-01-11 09:00'), 'Europe/Rome', 'il giorno della partenza si è ancora a casa, anche se la tappa è cominciata');
select is(pg_temp.dove('2090-01-11 20:00'), 'Asia/Tokyo', 'partiti, vale la tappa');
select is(pg_temp.dove('2090-01-15 12:00'), 'Asia/Shanghai', 'una gita in giornata vince');
select is(pg_temp.dove('2090-02-01 12:00'), 'Pacific/Fiji', 'anche il giorno in cui si arriva in città');
select is(pg_temp.dove('2090-01-18 09:00'), 'Australia/Sydney', 'il giorno in cui si cambia vale quella d''arrivo');
select is(pg_temp.dove('2090-01-26 09:00'), 'Australia/Sydney', 'prima del ritorno si è ancora là');
select is(pg_temp.dove('2090-01-26 20:00'), 'Europe/Rome', 'atterrati, si è a casa');
select is(pg_temp.dove('2090-01-28 09:00'), null, 'una tappa senza un punto non dice niente');

-- ---------------------------------------------------------------------------
-- Quando è dovuto. A Roma a gennaio le 09:00 sono le 08:00 UTC; a Sydney le 17:30 sono le 06:30.
-- ---------------------------------------------------------------------------
delete from public.trip_tasks;
insert into public.push_subscriptions (id, user_id, session_id, endpoint, p256dh, auth, time_zone)
values (pg_temp.id('b000', 1), pg_temp.id('a000', 1), pg_temp.id('9000', 1), 'https://fcm.googleapis.com/fcm/send/uno', repeat('A', 87), repeat('B', 22), 'Europe/Rome');
create function pg_temp.partiti(prefisso text default '') returns bigint language sql as $$
	select count(*) from public.push_deliveries where payload ->> 'title' like prefisso || '%' or (prefisso = 'regali' and kind = 'trip_gifts')
$$;
create function pg_temp.campanella() returns bigint language sql as $$ select count(*) from public.notifications $$;

select pg_temp.cosa(1, '2090-01-08', null, '1d');
select public.send_due_pushes('2090-01-07 07:59+00');
select is(pg_temp.partiti('Cosa 1'), 0::bigint, 'un minuto prima niente');
select is(pg_temp.campanella(), 0::bigint, 'nemmeno nella campanella');
select public.send_due_pushes('2090-01-07 08:00+00');
select results_eq($$ select kind, payload, expires_at from public.push_deliveries $$,
	$$ values ('trip_task', jsonb_build_object('title', 'Cosa 1', 'person', null, 'trip', 'Viaggio 1', 'date', '2090-01-08', 'time', null, 'day', '2090-01-07',
	          'url', '/viaggi/00000000-0000-4000-d000-000000000001/promemoria?riga=00000000-0000-4000-e000-000000000001'), '2090-01-07 23:00+00'::timestamptz) $$,
	'alle 9 della vigilia parte, e vale fino a mezzanotte');
select is((select destination from public.notifications where type = 'trip_task'),
	'/viaggi/00000000-0000-4000-d000-000000000001/promemoria?riga=00000000-0000-4000-e000-000000000001', 'ed è nella campanella');
select public.send_due_pushes('2090-01-07 08:01+00');
select is(pg_temp.partiti('Cosa 1') + pg_temp.campanella(), 2::bigint, 'il giro dopo non li ripete');

select pg_temp.cosa(2, '2090-01-20', '18:30', '1h');
select public.send_due_pushes('2090-01-20 06:29+00');
select is(pg_temp.partiti('Cosa 2'), 0::bigint, 'a Sydney sono le 17:29');
select public.send_due_pushes('2090-01-20 06:30+00');
select is(pg_temp.partiti('Cosa 2'), 1::bigint, 'alle 17:30 di Sydney parte, col telefono rimasto sull''ora di Roma');

-- Dove il viaggio non dice niente vale il dispositivo; per la campanella, chi ha scritto.
update public.push_subscriptions set time_zone = 'America/New_York';
select pg_temp.cosa(3, '2090-01-09', '10:00', '0m');
select public.send_due_pushes('2090-01-09 09:00+00');
select is(pg_temp.partiti('Cosa 3'), 0::bigint, 'alle 10 di Roma a New York è notte');
select is((select count(*) from public.notifications where payload ->> 'title' = 'Cosa 3'), 1::bigint, 'nella campanella c''è già');
select public.send_due_pushes('2090-01-09 15:00+00');
select is(pg_temp.partiti('Cosa 3'), 1::bigint, 'alle 10 di New York parte');
update public.push_subscriptions set time_zone = 'Europe/Rome';

-- L'elenco dei regali: il 25 alle 10 di Sydney, le 23:00 UTC del 24.
insert into public.trip_tasks (id, user_id, trip_id, kind, leg, title, position, done) values
	(pg_temp.id('e000', 21), pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'regalo', 'ritorno', 'Bacchette', 2, false),
	(pg_temp.id('e000', 22), pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'regalo', 'ritorno', 'Tè verde', 1, false),
	(pg_temp.id('e000', 23), pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'regalo', 'ritorno', 'Ventaglio', 3, true),
	(pg_temp.id('e000', 24), pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'regalo', 'andata', 'Olio', 1, false);
select public.send_due_pushes('2090-01-24 22:59+00');
select is(pg_temp.partiti('regali'), 0::bigint, 'un minuto prima niente');
select public.send_due_pushes('2090-01-24 23:00+00');
select is((select payload - 'url' from public.push_deliveries where kind = 'trip_gifts'),
	'{"leg": "ritorno", "count": 2, "titles": ["Tè verde", "Bacchette"], "trip": "Viaggio 1", "date": "2090-01-25", "time": "10:00", "day": "2090-01-25"}'::jsonb, 'conta ciò che manca, in quel verso, nel suo ordine');
-- I segreti in Vault non ci sono: è ancora da consegnare.
update public.trip_tasks set done = true where id = pg_temp.id('e000', 22);
select public.send_due_pushes('2090-01-24 23:01+00');
select is((select payload -> 'count' from public.push_deliveries where kind = 'trip_gifts'), '1'::jsonb, 'e se si ritenta, ciò che manca adesso');
update public.trip_tasks set done = true where id = pg_temp.id('e000', 21);
select public.send_due_pushes('2090-01-24 23:02+00');
select is(pg_temp.partiti('regali'), 0::bigint, 'presi tutti, non si manda più');

-- ---------------------------------------------------------------------------
-- Che cosa lo ferma
-- ---------------------------------------------------------------------------
create function pg_temp.pulito() returns void language sql as $$ delete from public.push_deliveries; delete from public.notifications; delete from public.trip_tasks; delete from public.trip_gift_alerts $$;
select pg_temp.pulito();
select pg_temp.cosa(4, '2090-01-08', '10:00', '0m');
update public.trip_tasks set done = true;
select public.send_due_pushes('2090-01-08 09:00+00');
select is(pg_temp.partiti() + pg_temp.campanella(), 0::bigint, 'spuntata, non avvisa');
update public.trip_tasks set done = false;
select public.send_due_pushes('2090-01-08 09:00+00');
select is(pg_temp.partiti() + pg_temp.campanella(), 2::bigint, 'da fare, sì');
update public.trip_tasks set due_time = '12:00';
select public.send_due_pushes('2090-01-08 09:01+00');
select is(pg_temp.partiti(), 0::bigint, 'spostata prima di arrivare, all''ora vecchia non arriva');
select public.send_due_pushes('2090-01-08 11:00+00');
select is(pg_temp.partiti() + pg_temp.campanella(), 3::bigint, 'e arriva a quella nuova');
select public.send_due_pushes('2090-01-08 23:00+00');
select is((select status from public.push_deliveries), 'failed', 'a mezzanotte non vale più, ed è un guasto');

select pg_temp.pulito();
select pg_temp.cosa(5, '2090-01-08', '10:00', '0m');
insert into public.trip_gift_alerts (trip_id, user_id, leg, due_date, due_time, time_zone) values (pg_temp.id('d000', 1), pg_temp.id('a000', 1), 'andata', '2090-01-08', '10:00', 'Europe/Rome');
insert into public.trip_tasks (user_id, trip_id, kind, leg, title) values (pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'regalo', 'andata', 'Olio');
select set_config('seichi.trip_write', 'on', true);
update public.accounts set archived = true where trip_id = pg_temp.id('d000', 1);
select public.send_due_pushes('2090-01-08 09:00+00');
select is(pg_temp.partiti() + pg_temp.campanella(), 0::bigint, 'un viaggio chiuso tace');
update public.accounts set archived = false where trip_id = pg_temp.id('d000', 1);
select set_config('seichi.trip_write', '', true);
select public.send_due_pushes('2090-01-08 09:00+00');
select is((select count(*) from public.push_deliveries) + pg_temp.campanella(), 4::bigint, 'riaperto, no');

-- L'anticipo di un elenco: due giorni prima dell'8, la mattina.
select pg_temp.pulito();
insert into public.trip_tasks (user_id, trip_id, kind, leg, title) values (pg_temp.id('a000', 1), pg_temp.id('d000', 1), 'regalo', 'andata', 'Olio');
insert into public.trip_gift_alerts (trip_id, user_id, leg, due_date, alert, time_zone) values (pg_temp.id('d000', 1), pg_temp.id('a000', 1), 'andata', '2090-01-08', '2d', 'Europe/Rome');
select public.send_due_pushes('2090-01-06 08:00+00');
select is(pg_temp.partiti('regali') + pg_temp.campanella(), 2::bigint, 'un elenco avvisa due giorni prima');
select public.send_due_pushes('2090-01-08 08:00+00');
select is(pg_temp.campanella(), 1::bigint, 'e il giorno stesso non ripete');

-- Il giro è rimasto fermo tutto il giorno: a Roma è l'una di notte del 9.
select pg_temp.pulito();
select pg_temp.cosa(8, '2090-01-08', '10:00', '0m');
select public.send_due_pushes('2090-01-09 00:00+00');
select is(pg_temp.partiti() + pg_temp.campanella(), 0::bigint, 'mai partito, il giorno dopo non arriva');

-- Un momento già passato quando lo si scrive. Il giorno è quello vero: l'orologio è `now()`.
select pg_temp.pulito();
select pg_temp.cosa(6, (now() at time zone 'UTC')::date - 1, '23:59', '0m', 'Pacific/Kiritimati');
select pg_temp.cosa(7, (now() at time zone 'UTC')::date, '00:00', '0m', 'UTC');
update public.push_subscriptions set time_zone = 'UTC';
select public.send_due_pushes();
select is(pg_temp.partiti() + pg_temp.campanella(), 0::bigint, 'scritta dopo la sua ora, non avvisa subito');
alter table public.trip_tasks disable trigger trip_tasks_alert_set;
update public.trip_tasks set alert_set_at = now() - interval '2 days' where id = pg_temp.id('e000', 7);
alter table public.trip_tasks enable trigger trip_tasks_alert_set;
update public.trip_tasks set title = 'Cosa 7, corretta', position = 4 where id = pg_temp.id('e000', 7);
select public.send_due_pushes();
select is(pg_temp.partiti() + pg_temp.campanella(), 2::bigint, 'scritta prima sì, anche corretto il testo');
delete from public.push_deliveries;
delete from public.notifications;
update public.trip_tasks set done = true where id = pg_temp.id('e000', 7);
update public.trip_tasks set done = false where id = pg_temp.id('e000', 7);
select public.send_due_pushes();
select is(pg_temp.partiti() + pg_temp.campanella(), 0::bigint, 'tolta la spunta dopo la sua ora, nemmeno');

-- ---------------------------------------------------------------------------
-- Si ritenta diradando, e il giro è ogni minuto
-- ---------------------------------------------------------------------------
select is((select schedule from cron.job where jobname = 'seichi-push'), '* * * * *', 'il cron è ogni minuto');
select vault.create_secret('https://seichi.test/api/cron/avvisi', 'push_url');
select vault.create_secret('segreto-di-prova', 'push_secret');
delete from public.push_deliveries;
insert into public.push_deliveries (user_id, endpoint, kind, payload, dedup_key, created_at, expires_at, attempts, attempted_at)
values (pg_temp.id('a000', 1), 'https://fcm.googleapis.com/fcm/send/uno', 'renewal', '{}', 'prova', '2090-05-01 08:00+00', '2090-05-01 19:00+00', 5, '2090-05-01 08:00+00');
select public.send_due_pushes('2090-05-01 08:04+00');
select is((select attempts from public.push_deliveries), 5, 'dopo cinque tentativi si aspettano cinque minuti');
select public.send_due_pushes('2090-05-01 08:05+00');
select is((select attempts from public.push_deliveries), 6, 'e poi si ritenta');

-- Le eliminazioni
insert into public.trip_gift_alerts (trip_id, user_id, leg, due_date, time_zone) values (pg_temp.id('d000', 1), pg_temp.id('a000', 1), 'andata', '2090-01-08', 'Europe/Rome');
set local role authenticated;
select lives_ok($$ select public.close_trip(pg_temp.id('d000', 1), true) $$, 'il viaggio si chiude');
select throws_ok($$ delete from public.trip_gift_alerts where trip_id = pg_temp.id('d000', 1) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, l''avviso non si tocca');
select public.delete_trip(pg_temp.id('d000', 1));
select is((select count(*) from public.trip_gift_alerts), 0::bigint, 'e se ne va col viaggio');
reset role;

select * from finish();
rollback;
