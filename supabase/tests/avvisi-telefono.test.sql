-- #167 — gli avvisi sul telefono (`20261206_push`): le iscrizioni, la coda, `send_due_pushes()`,
-- `push_problem()`. Niente esce: pg_net spedisce dopo il commit, e qui si annulla. Le risposte del
-- servizio si scrivono a mano in `net._http_response`.
-- Storia: docs/storia/issue-167-notifiche-telefono.md.
begin;
create extension if not exists pgtap with schema extensions;
select plan(45);

insert into auth.users (id, email) values
	('00000000-0000-4000-a000-000000000001', 'uno@pgtap.seichi.test'),
	('00000000-0000-4000-a000-000000000002', 'due@pgtap.seichi.test');
insert into auth.sessions (id, user_id) values
	('00000000-0000-4000-9000-000000000001', '00000000-0000-4000-a000-000000000001'),
	('00000000-0000-4000-9000-000000000002', '00000000-0000-4000-a000-000000000002');
insert into public.profiles (id, language) values ('00000000-0000-4000-a000-000000000001', 'en')
	on conflict (id) do update set language = 'en';
insert into public.accounts (id, user_id, name) values
	('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000001', 'Conto'),
	('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000002', 'Conto');
insert into public.categories (id, user_id, name, type, icon, color) values
	('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-000000000001', 'Palestra', 'abbonamento', 'Dumbbell', 'murasaki'),
	('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-a000-000000000002', 'Musica', 'abbonamento', 'Music', 'murasaki');

-- Un'iscrizione, con ciò che cambia da una prova all'altra.
create function pg_temp.sub(p_id text, p_user text, p_session text, p_endpoint text, p_zone text) returns void language sql as $$
	insert into public.push_subscriptions (id, user_id, session_id, endpoint, p256dh, auth, time_zone)
	values (p_id::uuid, p_user::uuid, p_session::uuid, p_endpoint, repeat('A', 87), repeat('B', 22), p_zone);
$$;

-- ---------------------------------------------------------------------------
-- Chi può toccare che cosa
-- ---------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.push_subscriptions'::regclass), 'push_subscriptions ha la RLS');
select is((select count(*) from pg_policies where tablename = 'push_subscriptions'), 4::bigint, 'una policy per operazione');
select ok((select relrowsecurity from pg_class where oid = 'public.push_deliveries'::regclass), 'push_deliveries ha la RLS');
select is((select count(*) from pg_policies where tablename = 'push_deliveries'), 0::bigint, 'la coda non ha policy');
select throws_ok($$ set local role authenticated; select count(*) from public.push_deliveries $$,
	'42501', 'permission denied for table push_deliveries', 'nessun client legge la coda');
reset role;
select throws_ok($$ set local role authenticated; select public.send_due_pushes() $$,
	'42501', 'permission denied for function send_due_pushes', 'nessun client fa partire un giro');
reset role;
select throws_ok($$ set local role authenticated; select public.push_problem() $$,
	'42501', 'permission denied for function push_problem', 'nessun client legge i guasti');
reset role;

set local request.jwt.claims = '{"sub": "00000000-0000-4000-a000-000000000001", "role": "authenticated"}';
select lives_ok($$ set local role authenticated;
	insert into public.push_subscriptions (id, user_id, session_id, endpoint, p256dh, auth, time_zone) values
	('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-9000-000000000001',
	 'https://fcm.googleapis.com/fcm/send/uno', repeat('A', 87), repeat('B', 22), 'Europe/Rome') $$, 'accendo le mie');
reset role;
select throws_ok($$ set local role authenticated;
	insert into public.push_subscriptions (user_id, session_id, endpoint, p256dh, auth, time_zone) values
	('00000000-0000-4000-a000-000000000002', '00000000-0000-4000-9000-000000000001',
	 'https://fcm.googleapis.com/fcm/send/x', repeat('A', 87), repeat('B', 22), 'Europe/Rome') $$,
	'42501', 'new row violates row-level security policy for table "push_subscriptions"', 'non accendo quelle di un altro');
reset role;
select pg_temp.sub('00000000-0000-4000-d000-000000000002', '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-9000-000000000002', 'https://web.push.apple.com/due', 'Asia/Tokyo');
set local role authenticated;
select is((select count(*) from public.push_subscriptions), 1::bigint, 'vedo solo le mie');
update public.push_subscriptions set renewals = false where id = '00000000-0000-4000-d000-000000000002';
delete from public.push_subscriptions where id = '00000000-0000-4000-d000-000000000002';
reset role;
select is((select renewals from public.push_subscriptions where id = '00000000-0000-4000-d000-000000000002'), true, 'quelle di un altro non le cambio e non le tolgo');

-- ---------------------------------------------------------------------------
-- I vincoli
-- ---------------------------------------------------------------------------
create function pg_temp.bad(p_endpoint text, p_zone text) returns text language sql as $$
	select format('select pg_temp.sub(%L, %L, %L, %L, %L)', gen_random_uuid(), '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-9000-000000000001', p_endpoint, p_zone);
$$;
create function pg_temp.refused(p_name text) returns text language sql as $$
	select 'new row for relation "push_subscriptions" violates check constraint "' || p_name || '"';
$$;
select throws_ok(pg_temp.bad('https://169.254.169.254/latest', 'Europe/Rome'), '23514', pg_temp.refused('push_subscriptions_endpoint_check'), 'un indirizzo qualunque no');
select throws_ok(pg_temp.bad('https://fcm.googleapis.com.evil.test/x', 'Europe/Rome'), '23514', pg_temp.refused('push_subscriptions_endpoint_check'), 'un dominio che ci somiglia no');
select throws_ok(pg_temp.bad('https://fcm.googleapis.com@evil.test/x', 'Europe/Rome'), '23514', pg_temp.refused('push_subscriptions_endpoint_check'), 'un nome utente che ci somiglia no');
select throws_ok(pg_temp.bad('http://fcm.googleapis.com/x', 'Europe/Rome'), '23514', pg_temp.refused('push_subscriptions_endpoint_check'), 'senza https no');
select throws_ok(pg_temp.bad('https://fcm.googleapis.com/x', 'Marte/Olympus'), '22023', 'time zone "Marte/Olympus" not recognized', 'un fuso che non esiste no');
select throws_ok(pg_temp.bad('https://fcm.googleapis.com/fcm/send/uno', 'Europe/Rome'), '23505', 'duplicate key value violates unique constraint "push_subscriptions_device_key"', 'un dispositivo una volta sola');
select lives_ok($$ select pg_temp.sub('00000000-0000-4000-d000-000000000003', '00000000-0000-4000-a000-000000000002', '00000000-0000-4000-9000-000000000002', 'https://fcm.googleapis.com/fcm/send/uno', 'Europe/Rome') $$,
	'lo stesso telefono con un altro account sì');
delete from public.push_subscriptions where id = '00000000-0000-4000-d000-000000000003';

-- ---------------------------------------------------------------------------
-- Quando è dovuto: il rinnovo è il 5 gennaio. A Roma le 09:00 sono le 08:00 UTC, a Tokyo le 00:00.
-- ---------------------------------------------------------------------------
insert into public.recurring_rules (id, user_id, amount, type, category_id, frequency, start_date, next_run, account_id) values
	('00000000-0000-4000-e000-000000000001', '00000000-0000-4000-a000-000000000001', 30, 'abbonamento', '00000000-0000-4000-c000-000000000001', 'mensile', '2027-01-05', '2027-01-05', '00000000-0000-4000-b000-000000000001'),
	('00000000-0000-4000-e000-000000000002', '00000000-0000-4000-a000-000000000002', 10, 'abbonamento', '00000000-0000-4000-c000-000000000002', 'mensile', '2027-01-05', '2027-01-05', '00000000-0000-4000-b000-000000000002');
create function pg_temp.queued(p_sub text) returns bigint language sql as $$
	select count(*) from public.push_deliveries where user_id = ('00000000-0000-4000-a000-00000000000' || p_sub)::uuid;
$$;

select public.send_due_pushes('2027-01-03 23:59+00');
select is(pg_temp.queued('2'), 0::bigint, 'a Tokyo non sono ancora le 9');
select public.send_due_pushes('2027-01-04 00:00+00');
select is(pg_temp.queued('2'), 1::bigint, 'alle 9 di Tokyo parte quello di Tokyo');
select is(pg_temp.queued('1'), 0::bigint, 'e a Roma è ancora notte');
select is((select last_error from public.push_deliveries limit 1), 'push_url o push_secret mancano in Vault', 'senza i segreti non parte, e lo dice');
select is((select count(*) from net.http_request_queue), 0::bigint, 'e non chiama nessuno');

select vault.create_secret('https://seichi.test/api/cron/avvisi', 'push_url');
select vault.create_secret('segreto-di-prova', 'push_secret');
select public.send_due_pushes('2027-01-04 07:59+00');
select is(pg_temp.queued('1'), 0::bigint, 'un minuto prima delle 9 di Roma niente');
select public.send_due_pushes('2027-01-04 08:00+00');
select is(pg_temp.queued('1'), 1::bigint, 'alle 9 di Roma parte quello di Roma');
select results_eq(
	$$ select convert_from(q.body, 'utf8')::jsonb - 'id' - 'subscription', q.headers ->> 'authorization', q.url
	     from net.http_request_queue q join public.push_deliveries d on d.request_id = q.id
	    where d.user_id = '00000000-0000-4000-a000-000000000001' $$,
	$$ values ('{"kind": "renewal", "language": "en", "ttl": 43200, "payload": {"name": "Palestra", "frequency": "mensile"}}'::jsonb, 'Bearer segreto-di-prova'::text, 'https://seichi.test/api/cron/avvisi'::text) $$,
	'la route riceve nome, cadenza, lingua e quanto vale. Mai l''importo'
);

select public.send_due_pushes('2027-01-04 08:15+00');
select is(pg_temp.queued('1'), 1::bigint, 'il giro dopo non lo ripete');
delete from public.push_subscriptions where id = '00000000-0000-4000-d000-000000000001';
select pg_temp.sub('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-9000-000000000001', 'https://fcm.googleapis.com/fcm/send/uno', 'Europe/Rome');
select public.send_due_pushes('2027-01-04 09:00+00');
select is(pg_temp.queued('1'), 1::bigint, 'e nemmeno chi spegne e riaccende');

-- Dopo le 21 non si comincia: un'iscrizione nuova, e il gemello alle 20:59.
insert into public.recurring_rules (user_id, amount, type, category_id, frequency, start_date, next_run, account_id) values
	('00000000-0000-4000-a000-000000000001', 5, 'abbonamento', '00000000-0000-4000-c000-000000000001', 'mensile', '2027-02-05', '2027-02-05', '00000000-0000-4000-b000-000000000001'),
	('00000000-0000-4000-a000-000000000001', 5, 'spesa', null, 'mensile', '2027-02-05', '2027-02-05', '00000000-0000-4000-b000-000000000001');
select public.send_due_pushes('2027-02-04 20:00+00');
select is(pg_temp.queued('1'), 1::bigint, 'alle 21 è tardi');
select public.send_due_pushes('2027-02-04 19:59+00');
select is(pg_temp.queued('1'), 2::bigint, 'alle 20:59 no, e una spesa ricorrente non avvisa');

update public.push_subscriptions set renewals = false where id = '00000000-0000-4000-d000-000000000001';
update public.recurring_rules set next_run = '2027-03-05' where user_id = '00000000-0000-4000-a000-000000000001';
select public.send_due_pushes('2027-03-04 09:00+00');
select is(pg_temp.queued('1'), 2::bigint, 'coi rinnovi spenti niente');
update public.push_subscriptions set renewals = true where id = '00000000-0000-4000-d000-000000000001';
select public.send_due_pushes('2027-03-04 09:00+00');
select is(pg_temp.queued('1'), 4::bigint, 'riaccesi, sì');

-- ---------------------------------------------------------------------------
-- Gli esiti. Una coda pulita, con un avviso solo.
-- ---------------------------------------------------------------------------
create function pg_temp.fresh() returns void language sql as $$
	delete from public.push_deliveries;
	select pg_temp.sub('00000000-0000-4000-d000-000000000001', '00000000-0000-4000-a000-000000000001', '00000000-0000-4000-9000-000000000001', 'https://fcm.googleapis.com/fcm/send/uno', 'Europe/Rome')
	 where not exists (select 1 from public.push_subscriptions where id = '00000000-0000-4000-d000-000000000001');
	insert into public.push_deliveries (user_id, endpoint, kind, payload, dedup_key, created_at, expires_at, attempts, attempted_at, request_id)
	values ('00000000-0000-4000-a000-000000000001', 'https://fcm.googleapis.com/fcm/send/uno', 'renewal', '{}', 'prova', '2027-05-01 08:00+00', '2027-05-01 19:00+00', 1, '2027-05-01 08:00+00', -1);
	delete from net._http_response where id = -1;
$$;
create function pg_temp.answer(p_status integer, p_content text) returns void language sql as $$
	insert into net._http_response (id, status_code, content) values (-1, p_status, p_content);
	select public.send_due_pushes('2027-05-01 08:15+00');
$$;
select pg_temp.fresh();
select pg_temp.answer(200, '{"result": "sent"}');
select is((select status from public.push_deliveries), 'sent', 'consegnato');
select pg_temp.fresh();
select pg_temp.answer(404, '<html>non c''è</html>');
select is((select attempts from public.push_deliveries), 2, 'una route che manca si ritenta');
select is((select gone_at from public.push_subscriptions where id = '00000000-0000-4000-d000-000000000001'), null, 'e non spegne il telefono');
select pg_temp.fresh();
select public.send_due_pushes('2027-05-01 08:05+00');
select is((select attempts from public.push_deliveries), 1, 'senza risposta da cinque minuti si aspetta');
select public.send_due_pushes('2027-05-01 08:15+00');
select is((select attempts from public.push_deliveries), 2, 'da un quarto d''ora si ritenta');
select pg_temp.fresh();
select pg_temp.answer(200, '{"result": "gone"}');
select isnt((select gone_at from public.push_subscriptions where id = '00000000-0000-4000-d000-000000000001'), null, 'un telefono che non c''è più si segna');
select is((select attempts from public.push_deliveries), 1, 'e non si chiama più');
select public.send_due_pushes('2027-05-01 19:00+00');
select is((select count(*) from public.push_deliveries), 0::bigint, 'il suo avviso non è un guasto');
delete from public.push_subscriptions where id = '00000000-0000-4000-d000-000000000001';

-- ---------------------------------------------------------------------------
-- Chi se ne accorge
-- ---------------------------------------------------------------------------
select pg_temp.fresh();
delete from public.job_runs where job_name = 'seichi-push';
delete from cron.job_run_details;
select is(public.push_problem('2027-05-01 09:00+00'), null, 'tutto a posto');
update public.push_deliveries set request_id = null, last_error = 'HTTP 500';
select public.send_due_pushes('2027-05-01 19:00+00');
select is(public.push_problem('2027-05-01 20:00+00'), '1 avvisi non consegnati, per esempio: HTTP 500', 'un avviso perso si vede');
delete from public.push_deliveries;
insert into cron.job_run_details (jobid, runid, status, start_time)
	select jobid, -1, 'succeeded', '2027-05-01 06:00+00' from cron.job where jobname = 'seichi-push';
select matches(public.push_problem('2027-05-01 09:00+00'), '^il cron seichi-push non gira dal', 'un cron fermo si vede');

-- ---------------------------------------------------------------------------
-- Chi esce smette di ricevere
-- ---------------------------------------------------------------------------
delete from auth.sessions where id = '00000000-0000-4000-9000-000000000001';
select public.send_due_pushes('2027-05-01 08:15+00');
select is((select count(*) from public.push_subscriptions where user_id = '00000000-0000-4000-a000-000000000001'), 0::bigint, 'finita la sessione, finita l''iscrizione');
select is((select count(*) from public.push_subscriptions where user_id = '00000000-0000-4000-a000-000000000002'), 1::bigint, 'quella dell''altro resta');

select * from finish();
rollback;
