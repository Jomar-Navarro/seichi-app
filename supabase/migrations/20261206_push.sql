-- ============================================================================
-- 20261206 — gli avvisi sul telefono: iscrizioni, coda e invio (issue #167)
-- ============================================================================
-- Il primo avviso è il rinnovo di un abbonamento, il giorno prima alle 09:00 nel fuso del
-- dispositivo. I promemoria dei viaggi (#394) useranno la stessa coda.
--
-- Come viaggia un avviso:
--   1. ogni quarto d'ora pg_cron chiama `send_due_pushes()`, che decide che cosa è dovuto;
--   2. se c'è qualcosa, e solo allora, pg_net fa una POST a `/api/cron/avvisi`, con
--      l'indirizzo e il segreto letti da Vault (`push_url`, `push_secret`);
--   3. la route scrive la frase nella lingua dell'utente, la cifra, la consegna al servizio
--      del telefono e risponde con l'esito, che il giro dopo legge da `net._http_response`.
--
-- Perché così: Postgres non sa firmare un push (ES256), e l'app sì. ⚠️ La route riceve già
-- tutto ciò che le serve, quindi non legge il database: la chiave segreta di Supabase resta
-- fuori da Vercel. Storia: docs/storia/issue-167-notifiche-telefono.md.
--
-- Cosa fa, in ordine:
--   1. `push_subscriptions`: un dispositivo di un account, con le sue quattro policy;
--   2. `push_deliveries`: la coda e il registro. RLS accesa e ZERO policy, come `job_runs`:
--      nessun client la deve toccare;
--   3. `send_due_pushes()` e il suo cron;
--   4. `push_problem()`, e `run_daily_jobs()` ridefinita per intero (corpo della `20261122`)
--      col passo che la chiama;
--   5. `consume_rate_limit()` ridefinita per intero (corpo della `20261120`) con l'azione
--      `push`: la notifica di prova, 10 all'ora.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice, che legge `push_subscriptions` in
-- /impostazioni/notifiche. Senza i segreti in Vault non parte niente, e finché nessuno
-- accende le notifiche non è un errore.
-- Rieseguibile. La controprova è `supabase/tests/avvisi-telefono.test.sql`.
-- ============================================================================

create extension if not exists pg_net with schema extensions;


-- ----------------------------------------------------------------------------
-- 1. Le iscrizioni
-- ----------------------------------------------------------------------------
-- Un'iscrizione è di un account SU un dispositivo: con più account (#292) lo stesso telefono
-- ha lo stesso `endpoint`, e due righe.
create table if not exists public.push_subscriptions (
	id         uuid        not null default gen_random_uuid(),
	user_id    uuid        not null references auth.users (id) on delete cascade,
	-- La sessione che l'ha accesa. ⚠️ Senza FK verso `auth.sessions`, che è di GoTrue:
	-- `send_due_pushes()` toglie le iscrizioni la cui sessione è finita, così chi esce, da qui o
	-- da un altro dispositivo, smette di ricevere.
	session_id uuid        not null,
	endpoint   text        not null,
	p256dh     text        not null,
	auth       text        not null,
	time_zone  text        not null,
	renewals   boolean     not null default true,
	-- Il servizio non la riconosce più. ⚠️ Si segna e non si toglie: il browser la ridarebbe uguale, e
	-- l'interruttore riacceso non riceverebbe niente. La toglie `savePushDevice()`, che ne chiede una nuova.
	gone_at    timestamptz,
	created_at timestamptz not null default now(),
	constraint push_subscriptions_pkey primary key (id),
	constraint push_subscriptions_device_key unique (user_id, endpoint),
	-- ⚠️ L'app fa una POST a questo indirizzo, che arriva dal client: solo i servizi dei browser,
	-- o diventerebbe un modo per farle chiamare qualunque server. Gemella di `isPushEndpoint()`
	-- (`lib/web-push.ts`).
	constraint push_subscriptions_endpoint_check check (
		char_length(endpoint) <= 1000
		and endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)/'
	),
	constraint push_subscriptions_keys_check check (p256dh ~ '^[A-Za-z0-9_-]{87}$' and auth ~ '^[A-Za-z0-9_-]{22}$'),
	-- Un fuso che non esiste fa fallire la conversione: qui ferma una riga, nel giro fermerebbe tutti.
	constraint push_subscriptions_time_zone_check check (
		char_length(time_zone) <= 64 and timezone(time_zone, timestamptz '2026-01-01 00:00:00+00') is not null
	)
);

alter table public.push_subscriptions enable row level security;
revoke all on table public.push_subscriptions from public, anon;
grant select, insert, update, delete on table public.push_subscriptions to authenticated;

drop policy if exists push_subscriptions_select_own on public.push_subscriptions;
create policy push_subscriptions_select_own on public.push_subscriptions
	for select to authenticated using ((select auth.uid()) = user_id);
drop policy if exists push_subscriptions_insert_own on public.push_subscriptions;
create policy push_subscriptions_insert_own on public.push_subscriptions
	for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists push_subscriptions_update_own on public.push_subscriptions;
create policy push_subscriptions_update_own on public.push_subscriptions
	for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists push_subscriptions_delete_own on public.push_subscriptions;
create policy push_subscriptions_delete_own on public.push_subscriptions
	for delete to authenticated using ((select auth.uid()) = user_id);


-- ----------------------------------------------------------------------------
-- 2. La coda, che è anche la prova che un avviso è già partito
-- ----------------------------------------------------------------------------
create table if not exists public.push_deliveries (
	id           uuid        not null default gen_random_uuid(),
	-- Il dispositivo, e non la sua iscrizione: chi spegne e riaccende, o esce e rientra, ne ha una
	-- nuova, e con quella riceverebbe da capo l'avviso di stamattina.
	user_id      uuid        not null references auth.users (id) on delete cascade,
	endpoint     text        not null,
	kind         text        not null,
	-- Fatti, non frasi: la frase la scrive la route, nella lingua dell'utente.
	payload         jsonb       not null,
	dedup_key       text        not null,
	status          text        not null default 'pending',
	attempts        integer     not null default 0,
	-- La richiesta in volo, in `net._http_response`. NULL: da mandare.
	request_id      bigint,
	last_error      text,
	created_at      timestamptz not null,
	attempted_at    timestamptz,
	-- Oltre, la frase sarebbe falsa («Domani si rinnova…» il giorno dopo) o arriverebbe di notte:
	-- vale per i nostri tentativi e per quelli del servizio del telefono, a telefono spento.
	expires_at      timestamptz not null,
	constraint push_deliveries_pkey primary key (id),
	constraint push_deliveries_once_key unique (user_id, endpoint, dedup_key),
	constraint push_deliveries_kind_check check (kind in ('renewal')),
	constraint push_deliveries_status_check check (status in ('pending', 'sent', 'failed'))
);
create index if not exists push_deliveries_pending_idx on public.push_deliveries (created_at) where status = 'pending';

alter table public.push_deliveries enable row level security;
revoke all on table public.push_deliveries from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 3. Il giro: raccoglie gli esiti, accoda, spedisce
-- ----------------------------------------------------------------------------
-- `p_now` serve alle prove. Un guasto annulla tutto il giro e resta in `job_runs`; un giro sano
-- non scrive niente, o ne farebbe 96 righe al giorno.
create or replace function public.send_due_pushes(p_now timestamptz default now())
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_url    text;
	v_secret text;
begin
	-- Chi è uscito non riceve più niente.
	delete from public.push_subscriptions s
	 where not exists (
		select 1 from auth.sessions a
		 where a.id = s.session_id and a.user_id = s.user_id
		   and (a.not_after is null or a.not_after > p_now)
	 );

	-- «gone» lo dice la route, dopo averlo saputo dal servizio del telefono: il telefono non c'è
	-- più. ⚠️ Mai dal codice HTTP: un 404 è anche una route che manca, e spegnerebbe tutti.
	update public.push_subscriptions s
	   set gone_at = p_now
	  from public.push_deliveries d, net._http_response r
	 where d.user_id = s.user_id and d.endpoint = s.endpoint and d.status = 'pending' and r.id = d.request_id
	   and r.status_code = 200 and pg_input_is_valid(r.content, 'jsonb')
	   and r.content::jsonb ->> 'result' = 'gone';

	update public.push_deliveries d
	   set status = 'sent', last_error = null
	  from net._http_response r
	 where d.status = 'pending' and r.id = d.request_id
	   and r.status_code = 200 and pg_input_is_valid(r.content, 'jsonb')
	   and r.content::jsonb ->> 'result' = 'sent';

	-- Ogni altra risposta si ritenta, e anche il silenzio: la risposta può perdersi con un riavvio.
	-- Se era arrivato lo stesso, il `tag` fa sostituire l'avviso, non raddoppiarlo.
	update public.push_deliveries d
	   set request_id = null,
	       last_error = coalesce(
				(select coalesce(r.error_msg, 'HTTP ' || r.status_code || ' ' || left(r.content, 200))
				   from net._http_response r where r.id = d.request_id),
				'nessuna risposta')
	 where d.status = 'pending' and d.request_id is not null
	   and (exists (select 1 from net._http_response r where r.id = d.request_id)
	        or d.attempted_at < p_now - interval '10 minutes');

	-- I rinnovi di domani, dalle 09:00 di dove sta il dispositivo. Fino alle 21:00, per
	-- recuperare un guasto.
	-- Il nome è quello della campanella (`generate_notifications()`), e l'importo non c'è: lo
	-- schermo bloccato lo legge chiunque.
	insert into public.push_deliveries (user_id, endpoint, kind, payload, dedup_key, created_at, expires_at)
	select s.user_id, s.endpoint, 'renewal',
	       jsonb_build_object('name', c.name, 'frequency', r.frequency),
	       'renewal:' || r.id::text || ':' || r.next_run::text,
	       p_now, (l.local_now::date + time '21:00') at time zone s.time_zone
	  from public.push_subscriptions s
	 cross join lateral (select p_now at time zone s.time_zone as local_now) l
	  join public.recurring_rules r on r.user_id = s.user_id
	  left join public.categories c on c.id = r.category_id and c.user_id = r.user_id
	 where s.renewals and s.gone_at is null and r.active and r.type = 'abbonamento'
	   and r.next_run = l.local_now::date + 1
	   and (r.end_date is null or r.end_date >= r.next_run)
	   and l.local_now::time >= time '09:00' and l.local_now::time < time '21:00'
	on conflict (user_id, endpoint, dedup_key) do nothing;

	-- Senza un dispositivo che lo aspetti un avviso non è perso: non serve più.
	delete from public.push_deliveries d
	 where d.status = 'pending' and d.request_id is null and d.expires_at <= p_now
	   and not exists (
		select 1 from public.push_subscriptions s
		 where s.user_id = d.user_id and s.endpoint = d.endpoint and s.gone_at is null
	 );
	update public.push_deliveries
	   set status = 'failed'
	 where status = 'pending' and request_id is null and expires_at <= p_now;

	if exists (select 1 from public.push_deliveries where status = 'pending' and request_id is null) then
		select decrypted_secret into v_url    from vault.decrypted_secrets where name = 'push_url';
		select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'push_secret';
		if v_url is null or v_secret is null then
			update public.push_deliveries set attempts = attempts + 1, last_error = 'push_url o push_secret mancano in Vault'
			 where status = 'pending' and request_id is null;
		else
			update public.push_deliveries d
			   set attempts = d.attempts + 1,
			       attempted_at = p_now,
			       request_id = net.http_post(
						url     := v_url,
						headers := jsonb_build_object('content-type', 'application/json', 'authorization', 'Bearer ' || v_secret),
						body    := jsonb_build_object(
							'id', d.id, 'kind', d.kind, 'payload', d.payload, 'language', p.language,
							'ttl', ceil(extract(epoch from (d.expires_at - p_now)))::integer,
							'subscription', jsonb_build_object('endpoint', s.endpoint, 'p256dh', s.p256dh, 'auth', s.auth)),
						timeout_milliseconds := 20000)
			  from public.push_subscriptions s
			  left join public.profiles p on p.id = s.user_id
			 where s.user_id = d.user_id and s.endpoint = d.endpoint and s.gone_at is null and d.status = 'pending' and d.request_id is null;
		end if;
	end if;

	-- Le prove più vecchie non fermano più nessun doppione.
	delete from public.push_deliveries where created_at < p_now - interval '60 days';
	-- pg_cron non pulisce da sé il suo storico, e questo cron ci scrive 96 righe al giorno.
	delete from cron.job_run_details d using cron.job j
	 where j.jobid = d.jobid and j.jobname = 'seichi-push' and d.start_time < p_now - interval '60 days';
exception when others then
	raise warning 'send_due_pushes fallita: % (%)', sqlerrm, sqlstate;
	insert into public.job_runs (job_name, run_at, step, status, details)
	values ('seichi-push', clock_timestamp(), 'send', 'error', sqlerrm || ' [' || sqlstate || ']');
end;
$$;

-- Lavora per tutti gli utenti: la chiama solo il cron.
revoke all on function public.send_due_pushes(timestamptz) from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 4. Chi se ne accorge
-- ----------------------------------------------------------------------------
-- Che cosa non va, o NULL. Tre cause, tre frasi: finiscono in `job_runs.details`.
create or replace function public.push_problem(p_now timestamptz default now())
returns text
language sql
stable
security definer
set search_path = ''
as $$
	select nullif(concat_ws('; ',
		(select 'send_due_pushes in errore ' || count(*) || ' volte, per esempio: ' || max(details)
		   from public.job_runs
		  where job_name = 'seichi-push' and status = 'error' and run_at > p_now - interval '1 day'
		 having count(*) > 0),
		(select count(*) || ' avvisi non consegnati, per esempio: ' || max(last_error)
		   from public.push_deliveries
		  where status = 'failed' and created_at > p_now - interval '36 hours'
		 having count(*) > 0),
		-- Un database appena nato non ha ancora un giro, e non è un guasto.
		(select 'il cron seichi-push non gira dal ' || max(d.start_time)
		   from cron.job j join cron.job_run_details d on d.jobid = j.jobid
		  where j.jobname = 'seichi-push'
		 having max(d.start_time) < p_now - interval '2 hours')
	), '');
$$;
revoke all on function public.push_problem(timestamptz) from public, anon, authenticated;

create or replace function public.run_daily_jobs()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
	v_run_at  timestamptz := clock_timestamp();
	v_skipped uuid[] := '{}';
begin
	begin
		v_skipped := coalesce(public.generate_recurring_transactions(), '{}');
		if cardinality(v_skipped) > 0 then
			insert into public.job_runs (job_name, run_at, step, status, details)
			values ('seichi-daily', v_run_at, 'recurring', 'partial',
				cardinality(v_skipped) || ' regole saltate: ' || array_to_string(v_skipped, ', ')
				|| ' — il motivo di ciascuna è nei WARNING dei log di Postgres');
		else
			insert into public.job_runs (job_name, run_at, step, status)
			values ('seichi-daily', v_run_at, 'recurring', 'ok');
		end if;
	exception when others then
		raise warning 'generate_recurring_transactions fallita: % (%)', sqlerrm, sqlstate;
		insert into public.job_runs (job_name, run_at, step, status, details)
		values ('seichi-daily', v_run_at, 'recurring', 'error', sqlerrm || ' [' || sqlstate || ']');
	end;

	begin
		perform public.generate_notifications();

		-- #173 — la regola saltata, al suo proprietario. La join verso
		-- `categories` confronta anche `user_id` come tutte le altre del job
		-- (regola 8 di database.md).
		insert into public.notifications (user_id, type, payload, dedup_key, destination)
		select
			r.user_id,
			'ricorrente_saltata',
			jsonb_build_object(
				'name',   c.name,
				'amount', r.amount,
				'date',   r.next_run
			),
			'ricorrente_saltata:' || r.id::text || ':' || r.next_run::text,
			'/impostazioni/ricorrenti'
		from public.recurring_rules r
		left join public.categories c on c.id = r.category_id and c.user_id = r.user_id
		where r.id = any (v_skipped)
		on conflict (user_id, dedup_key) do nothing;

		insert into public.job_runs (job_name, run_at, step, status)
		values ('seichi-daily', v_run_at, 'notifications', 'ok');
	exception when others then
		raise warning 'generate_notifications fallita: % (%)', sqlerrm, sqlstate;
		insert into public.job_runs (job_name, run_at, step, status, details)
		values ('seichi-daily', v_run_at, 'notifications', 'error', sqlerrm || ' [' || sqlstate || ']');
	end;

	-- #167 — gli avvisi sui telefoni li manda un altro cron, e un cron morto non può annunciarsi:
	-- se ne accorge questo, che ha già chi lo sorveglia (#160).
	begin
		insert into public.job_runs (job_name, run_at, step, status, details)
		select 'seichi-daily', v_run_at, 'push', case when p.problem is null then 'ok' else 'error' end, p.problem
		from (select public.push_problem(v_run_at) as problem) p;
	exception when others then
		raise warning 'push_problem fallita: % (%)', sqlerrm, sqlstate;
		insert into public.job_runs (job_name, run_at, step, status, details)
		values ('seichi-daily', v_run_at, 'push', 'error', sqlerrm || ' [' || sqlstate || ']');
	end;
end;
$$;

revoke all on function public.run_daily_jobs() from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 5. Il tetto della notifica di prova
-- ----------------------------------------------------------------------------
alter table public.rate_events drop constraint if exists rate_events_action_check;
alter table public.rate_events
	add constraint rate_events_action_check
	check (action::text = any (array['receipt', 'import', 'export', 'avatar', 'archive', 'push']::text[]));

create or replace function public.consume_rate_limit(p_action text)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
	uid       uuid := auth.uid();
	v_limit   integer;
	v_window  interval;
	v_count   integer;
	v_frees   timestamptz;
begin
	if uid is null then
		raise exception 'not authenticated' using errcode = '28000';
	end if;

	case p_action
		when 'receipt' then v_limit := 30; v_window := interval '1 hour';
		when 'import'  then v_limit := 10; v_window := interval '1 day';
		when 'export'  then v_limit := 10; v_window := interval '1 hour';
		when 'avatar'  then v_limit :=  5; v_window := interval '1 hour';
		when 'archive' then v_limit :=  3; v_window := interval '1 day';
		when 'push'    then v_limit := 10; v_window := interval '1 hour';
		else
			raise exception 'azione sconosciuta: %', p_action using errcode = '22023';
	end case;

	-- Un lock per utente e azione, rilasciato alla fine della transazione.
	perform pg_advisory_xact_lock(hashtextextended(uid::text || ':' || p_action, 0));

	-- Gli eventi usciti dalla finestra non servono più a nessuno.
	delete from public.rate_events
	 where user_id = uid and action = p_action and created_at <= now() - v_window;

	select count(*) into v_count
	  from public.rate_events
	 where user_id = uid and action = p_action;

	if v_count >= v_limit then
		-- Si libera un posto quando scade l'evento in posizione `v_limit` dal più
		-- recente: con N eventi devono scaderne N − limite + 1. Vale anche se un
		-- giorno la soglia scende sotto gli eventi già registrati.
		select created_at into v_frees
		  from public.rate_events
		 where user_id = uid and action = p_action
		 order by created_at desc
		offset v_limit - 1
		 limit 1;

		return greatest(1, ceil(extract(epoch from (v_frees + v_window - now())))::integer);
	end if;

	insert into public.rate_events (user_id, action) values (uid, p_action);
	return 0;
end;
$$;

revoke all     on function public.consume_rate_limit(text) from public, anon;
grant  execute on function public.consume_rate_limit(text) to authenticated;


-- ----------------------------------------------------------------------------
-- 6. Il cron. Un quarto d'ora perché ogni fuso del mondo ha le 09:00 su un quarto.
-- ----------------------------------------------------------------------------
select cron.schedule('seichi-push', '*/15 * * * *', $job$select public.send_due_pushes();$job$);
