-- ============================================================================
-- 20261207 — i promemoria di un viaggio avvisano (issue #394)
-- ============================================================================
-- A una cosa da ricordare o a un regalo si danno giorno, ora e quanto prima avvisare; a un elenco
-- di regali un avviso solo, che conta ciò che manca quando arriva. Usa la coda della `20261206`.
--
-- ⚠️ Giorno e ora sono quelli del posto in cui si sarà: si salvano senza fuso, e l'istante si
-- ricava a ogni giro da dove si è quel giorno (`trip_zone_at()`). Salvato, resterebbe quello di
-- prima quando una tappa si sposta.
--
-- Cosa fa, in ordine:
--   0. guardia: servono la `20261206` (la coda) e la `20261203` (il verso dei regali);
--   1. `trip_tasks`: ora, anticipo, fuso di chi scrive; e un regalo può avere una data;
--   2. `trip_gift_alerts`: l'avviso di un elenco di regali, con RLS;
--   3. il fuso di tappe e aeroporti, e `trip_zone_at()`;
--   4. `due_trip_alerts()` e `due_trip_pushes()`: che cosa è dovuto adesso;
--   5. `send_due_pushes()` ridefinita per intero (corpo della `20261206`): accoda i promemoria,
--      scarta quelli che non valgono più, e ritenta diradando;
--   6. il cron, ogni minuto invece che ogni quarto d'ora.
--
-- `delete_trip()` e `delete_current_user()` non cambiano: `trip_gift_alerts` va via in cascata.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice, che legge le colonne nuove e senza non aprirebbe
-- più nessun viaggio. Quello vecchio non le guarda.
--
-- Rieseguibile. La controprova è `supabase/tests/promemoria-avvisi.test.sql`.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Guardia
-- ----------------------------------------------------------------------------
do $$
begin
	if to_regclass('public.push_deliveries') is null or to_regclass('public.gift_people') is null then
		raise exception 'STOP: mancano la 20261206 (push) o la 20261203 (trip_gifts): i promemoria usano la coda e il verso dei regali.';
	end if;
end $$;


-- ----------------------------------------------------------------------------
-- 1. Una cosa da ricordare, o un regalo
-- ----------------------------------------------------------------------------
-- `due_time` NULL: senza ora, e l'avviso arriva alle 09:00. `alert` NULL: nessun avviso; i suoi
-- valori sono `ALERTS` (`lib/trip-alerts.ts`), scritti come li legge `::interval`: «1d» toglie un
-- giorno dal calendario, «1h» un'ora dall'orologio.
-- `time_zone` è il fuso del dispositivo che ha scritto: vale per la campanella quando il viaggio
-- non dice dove si è.
alter table public.trip_tasks
	add column if not exists due_time     time,
	add column if not exists alert        varchar(3),
	add column if not exists time_zone    text,
	add column if not exists alert_set_at timestamptz not null default now();
comment on column public.trip_tasks.due_date is 'Il giorno, del posto in cui si sarà. NULL = non detto.';

alter table public.trip_tasks drop constraint if exists trip_tasks_due_date_check;
alter table public.trip_tasks drop constraint if exists trip_tasks_due_time_check;
alter table public.trip_tasks add constraint trip_tasks_due_time_check check (due_time is null or due_date is not null);
alter table public.trip_tasks drop constraint if exists trip_tasks_alert_check;
alter table public.trip_tasks add constraint trip_tasks_alert_check check (
	alert is null or (
		due_date is not null and time_zone is not null
		-- Minuti e ore prima vogliono un'ora da cui contare.
		and alert::text = any (case when due_time is null
			then array['0m', '1d', '2d', '7d']
			else array['0m', '5m', '10m', '15m', '30m', '1h', '2h', '1d', '2d', '7d'] end)
	)
);
alter table public.trip_tasks drop constraint if exists trip_tasks_time_zone_check;
alter table public.trip_tasks add constraint trip_tasks_time_zone_check check (
	time_zone is null or (char_length(time_zone) <= 64 and timezone(time_zone, timestamptz '2026-01-01 00:00:00+00') is not null)
);
create index if not exists trip_tasks_alert_idx on public.trip_tasks (due_date) where alert is not null and not done;


-- ----------------------------------------------------------------------------
-- 2. L'avviso di un elenco di regali
-- ----------------------------------------------------------------------------
create table if not exists public.trip_gift_alerts (
	trip_id      uuid        not null,
	user_id      uuid        not null references auth.users (id) on delete cascade,
	leg          varchar(10) not null,
	due_date     date        not null,
	due_time     time,
	time_zone    text        not null,
	alert_set_at timestamptz not null default now(),
	created_at   timestamptz not null default now(),
	constraint trip_gift_alerts_pkey primary key (trip_id, leg),
	constraint trip_gift_alerts_leg_check check (leg::text = any (array['andata', 'ritorno']::text[])),
	constraint trip_gift_alerts_time_zone_check check (
		char_length(time_zone) <= 64 and timezone(time_zone, timestamptz '2026-01-01 00:00:00+00') is not null
	),
	constraint trip_gift_alerts_trip_owner_fkey foreign key (trip_id, user_id)
		references public.trips (id, user_id) on delete cascade
);
create index if not exists trip_gift_alerts_user_idx on public.trip_gift_alerts (user_id);

alter table public.trip_gift_alerts enable row level security;
revoke all on table public.trip_gift_alerts from public, anon;
grant select, insert, update, delete on table public.trip_gift_alerts to authenticated;
drop policy if exists trip_gift_alerts_select_own on public.trip_gift_alerts;
drop policy if exists trip_gift_alerts_insert_own on public.trip_gift_alerts;
drop policy if exists trip_gift_alerts_update_own on public.trip_gift_alerts;
drop policy if exists trip_gift_alerts_delete_own on public.trip_gift_alerts;
create policy trip_gift_alerts_select_own on public.trip_gift_alerts for select to authenticated using ((select auth.uid()) = user_id);
create policy trip_gift_alerts_insert_own on public.trip_gift_alerts for insert to authenticated with check ((select auth.uid()) = user_id);
create policy trip_gift_alerts_update_own on public.trip_gift_alerts for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy trip_gift_alerts_delete_own on public.trip_gift_alerts for delete to authenticated using ((select auth.uid()) = user_id);

drop trigger if exists trip_gift_alerts_guard_closed on public.trip_gift_alerts;
create trigger trip_gift_alerts_guard_closed before insert or update or delete on public.trip_gift_alerts
	for each row execute function public.guard_closed_trip();

-- Da quando l'avviso è quello di adesso. Un momento già passato quando lo si scrive, o quando si
-- toglie la spunta, non è dovuto: senza, una cosa scritta alle 15 per le 9 avviserebbe subito.
create or replace function public.mark_alert_set()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
	n jsonb := to_jsonb(new);
	o jsonb;
begin
	new.alert_set_at := clock_timestamp();
	if tg_op = 'UPDATE' then
		o := to_jsonb(old);
		if jsonb_build_array(n -> 'due_date', n -> 'due_time', n -> 'alert', n -> 'done')
		   = jsonb_build_array(o -> 'due_date', o -> 'due_time', o -> 'alert', o -> 'done') then
			new.alert_set_at := old.alert_set_at;
		end if;
	end if;
	return new;
end $$;
revoke all on function public.mark_alert_set() from public, anon, authenticated;
drop trigger if exists trip_tasks_alert_set on public.trip_tasks;
create trigger trip_tasks_alert_set before insert or update on public.trip_tasks
	for each row execute function public.mark_alert_set();
drop trigger if exists trip_gift_alerts_alert_set on public.trip_gift_alerts;
create trigger trip_gift_alerts_alert_set before insert or update on public.trip_gift_alerts
	for each row execute function public.mark_alert_set();


-- ----------------------------------------------------------------------------
-- 3. Dove si è, e che ora è lì
-- ----------------------------------------------------------------------------
-- Li scrive l'app dal punto sulla mappa (`lib/place-zone.ts`): Postgres conosce i fusi, non i loro
-- confini. NULL = il posto non ha un punto, o nessuno ha ancora messo un avviso in quel viaggio.
alter table public.trip_stops   add column if not exists time_zone      text;
alter table public.trip_flights add column if not exists from_time_zone text;
alter table public.trip_flights add column if not exists to_time_zone   text;
alter table public.trip_stops   drop constraint if exists trip_stops_time_zone_check;
alter table public.trip_stops   add constraint trip_stops_time_zone_check check (
	time_zone is null or (char_length(time_zone) <= 64 and timezone(time_zone, timestamptz '2026-01-01 00:00:00+00') is not null)
);
alter table public.trip_flights drop constraint if exists trip_flights_time_zones_check;
alter table public.trip_flights add constraint trip_flights_time_zones_check check (
	(from_time_zone is null or (char_length(from_time_zone) <= 64 and timezone(from_time_zone, timestamptz '2026-01-01 00:00:00+00') is not null))
	and (to_time_zone is null or (char_length(to_time_zone) <= 64 and timezone(to_time_zone, timestamptz '2026-01-01 00:00:00+00') is not null))
);

-- Il fuso di dove si è a quel giorno e a quell'ora, o NULL se il viaggio non lo dice. Gemella di
-- `placeAt()` (`lib/trip-alerts.ts`), che lo mostra mentre si scrive: si cambiano insieme, e i due
-- file di prove hanno gli stessi casi. Nell'ordine:
--   1. il giorno di un volo, prima che parta: da dove parte;
--   2. dopo che è atterrato: dove atterra;
--   3. la tappa, come `currentStop()`: una gita in giornata vince sulla città.
-- Il primo che c'è decide, anche se il suo fuso non si sa: il giorno in cui si parte da casa la
-- tappa d'arrivo sarebbe l'ora sbagliata.
create or replace function public.trip_zone_at(p_trip_id uuid, p_at timestamp)
returns text
language sql
stable
set search_path = ''
as $$
	select w.zone from (
		(select 1 as step, f.from_time_zone as zone
		   from public.trip_flights f
		  where f.trip_id = p_trip_id and f.departs_at > p_at and f.departs_at::date = p_at::date
		  order by f.departs_at, f.created_at, f.id
		  limit 1)
		union all
		(select 2, f.to_time_zone
		   from public.trip_flights f
		  where f.trip_id = p_trip_id and f.arrives_at <= p_at and f.arrives_at::date = p_at::date
		  order by f.arrives_at desc, f.created_at desc, f.id desc
		  limit 1)
		union all
		(select 3, s.time_zone
		   from public.trip_stops s
		  where s.trip_id = p_trip_id and p_at::date between s.start_date and s.end_date
		  order by (s.start_date = s.end_date) desc, s.start_date desc, s.end_date desc, s.created_at desc, s.id desc
		  limit 1)
	) w
	order by w.step
	limit 1;
$$;
revoke all on function public.trip_zone_at(uuid, timestamp) from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 4. Che cosa è dovuto
-- ----------------------------------------------------------------------------
-- Gli avvisi dei viaggi intorno ad adesso, coi fatti com'è adesso: una cosa spuntata, tolta o
-- spostata non c'è più, e l'elenco conta ciò che manca. `at` è l'ora sull'orologio di là; `zone` è
-- NULL se il viaggio non dice dove si è, e allora vale il fuso di chi riceve.
-- La `dedup_key` ha il momento: spostato, è un altro avviso.
create or replace function public.due_trip_alerts(p_now timestamptz)
returns table (
	user_id uuid, kind text, dedup_key text, destination text, payload jsonb,
	at timestamp, zone text, own_zone text, set_at timestamptz
)
language sql
stable
security definer
set search_path = ''
as $$
	with near as (
		-- L'istante esatto lo decide il fuso: qui basta non leggere tutto.
		select (p_now at time zone 'UTC') - interval '2 days' as since, (p_now at time zone 'UTC') + interval '1 day' as until
	)
	select t.user_id, 'trip_task'::text,
	       'trip_task:' || t.id || ':' || to_char(w.at, 'YYYY-MM-DD"T"HH24:MI'),
	       '/viaggi/' || t.trip_id || '/promemoria?riga=' || t.id,
	       jsonb_build_object('title', t.title, 'person', t.person, 'trip', v.name, 'date', t.due_date,
	                          'time', to_char(t.due_time, 'HH24:MI'), 'day', w.at::date),
	       w.at, public.trip_zone_at(t.trip_id, w.at), t.time_zone, t.alert_set_at
	  from public.trip_tasks t
	  join public.trips v on v.id = t.trip_id and v.user_id = t.user_id
	 cross join near
	 cross join lateral (select t.due_date + coalesce(t.due_time, time '09:00') - t.alert::interval as at) w
	 where t.alert is not null and not t.done and w.at between near.since and near.until
	   and not exists (select 1 from public.accounts a where a.trip_id = t.trip_id and a.archived)
	union all
	select g.user_id, 'trip_gifts'::text,
	       'trip_gifts:' || g.trip_id || ':' || g.leg || ':' || to_char(w.at, 'YYYY-MM-DD"T"HH24:MI'),
	       '/viaggi/' || g.trip_id || '/promemoria?elenco=' || g.leg,
	       jsonb_build_object('leg', g.leg, 'count', l.count, 'titles', l.titles, 'trip', v.name),
	       w.at, public.trip_zone_at(g.trip_id, w.at), g.time_zone, g.alert_set_at
	  from public.trip_gift_alerts g
	  join public.trips v on v.id = g.trip_id and v.user_id = g.user_id
	 cross join near
	 cross join lateral (select g.due_date + coalesce(g.due_time, time '09:00') as at) w
	 cross join lateral (
		-- Nell'ordine dell'elenco. Tre bastano: la frase ne dice due o tre.
		select count(*) as count,
		       to_jsonb((array_agg(t.title order by t.position nulls last, t.created_at, t.id))[1:3]) as titles
		  from public.trip_tasks t
		 where t.trip_id = g.trip_id and t.kind = 'regalo' and t.leg = g.leg and not t.done
	 ) l
	 where l.count > 0 and w.at between near.since and near.until
	   and not exists (select 1 from public.accounts a where a.trip_id = g.trip_id and a.archived);
$$;
revoke all on function public.due_trip_alerts(timestamptz) from public, anon, authenticated;

-- Gli stessi, per ogni dispositivo che li aspetta. Valgono fino a mezzanotte di là: dopo, «Oggi» e
-- «Domani» sarebbero falsi.
create or replace function public.due_trip_pushes(p_now timestamptz)
returns table (user_id uuid, endpoint text, kind text, payload jsonb, dedup_key text, expires_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
	select s.user_id, s.endpoint, a.kind, a.payload || jsonb_build_object('url', a.destination), a.dedup_key, m.ends
	  from public.due_trip_alerts(p_now) a
	  join public.push_subscriptions s on s.user_id = a.user_id and s.gone_at is null
	 cross join lateral (select coalesce(a.zone, s.time_zone) as zone) z
	 cross join lateral (
		select a.at at time zone z.zone as starts, (a.at::date + 1)::timestamp at time zone z.zone as ends
	 ) m
	 where m.starts <= p_now and p_now < m.ends and m.starts >= a.set_at;
$$;
revoke all on function public.due_trip_pushes(timestamptz) from public, anon, authenticated;

alter table public.push_deliveries drop constraint if exists push_deliveries_kind_check;
alter table public.push_deliveries add constraint push_deliveries_kind_check check (kind in ('renewal', 'trip_task', 'trip_gifts'));

alter table public.notifications drop constraint if exists notifications_type_check;
alter table public.notifications add constraint notifications_type_check check (type in (
	'budget_soglia', 'budget_sforato', 'obiettivo_soglia', 'abbonamento_rinnovo', 'ricorrenti_generate',
	'ricorrente_saltata', 'trip_task', 'trip_gifts'
));


-- ----------------------------------------------------------------------------
-- 5. Il giro
-- ----------------------------------------------------------------------------
-- `p_now` serve alle prove. Un guasto annulla tutto il giro e resta in `job_runs`; un giro sano
-- non scrive niente, o ne farebbe 1440 righe al giorno.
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

	-- #394 — i promemoria dei viaggi. Uno ancora da consegnare si riscrive coi fatti di adesso.
	insert into public.push_deliveries (user_id, endpoint, kind, payload, dedup_key, created_at, expires_at)
	select a.user_id, a.endpoint, a.kind, a.payload, a.dedup_key, p_now, a.expires_at
	  from public.due_trip_pushes(p_now) a
	on conflict (user_id, endpoint, dedup_key) do update
	   set payload = excluded.payload, expires_at = excluded.expires_at
	 where push_deliveries.status = 'pending' and push_deliveries.request_id is null
	   and (push_deliveries.payload, push_deliveries.expires_at) is distinct from (excluded.payload, excluded.expires_at);
	-- Spuntato, tolto o spostato mentre si ritentava: non si manda più. Uno scaduto è un guasto, e
	-- lo segna chi viene dopo.
	delete from public.push_deliveries d
	 where d.kind in ('trip_task', 'trip_gifts') and d.status = 'pending' and d.request_id is null and d.expires_at > p_now
	   and not exists (
		select 1 from public.due_trip_pushes(p_now) a
		 where a.user_id = d.user_id and a.endpoint = d.endpoint and a.dedup_key = d.dedup_key
	   );
	-- E nella campanella, anche per chi non ha acceso le notifiche: nel fuso di chi ha scritto, se il
	-- viaggio non dice dove si è.
	insert into public.notifications (user_id, type, payload, dedup_key, destination)
	select a.user_id, a.kind, a.payload, a.dedup_key, a.destination
	  from public.due_trip_alerts(p_now) a
	 cross join lateral (select coalesce(a.zone, a.own_zone) as zone) z
	 where a.at at time zone z.zone <= p_now and p_now < (a.at::date + 1)::timestamp at time zone z.zone
	   and a.at at time zone z.zone >= a.set_at
	on conflict (user_id, dedup_key) do nothing;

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
			 where s.user_id = d.user_id and s.endpoint = d.endpoint and s.gone_at is null and d.status = 'pending' and d.request_id is null
			   -- Dopo un minuto, poi due, fino a ogni quarto d'ora: un servizio fermo non si chiama
			   -- mille volte. I 30 secondi sono il gioco fra due giri.
			   and (d.attempted_at is null or d.attempted_at <= p_now - make_interval(secs => least(d.attempts, 15) * 60 - 30));
		end if;
	end if;

	-- Le prove più vecchie non fermano più nessun doppione.
	delete from public.push_deliveries where created_at < p_now - interval '60 days';
	-- pg_cron non pulisce da sé il suo storico, e questo cron ci scrive 1440 righe al giorno.
	-- `push_problem()` guarda solo l'ultima.
	delete from cron.job_run_details d using cron.job j
	 where j.jobid = d.jobid and j.jobname = 'seichi-push' and d.start_time < p_now - interval '2 days';
exception when others then
	raise warning 'send_due_pushes fallita: % (%)', sqlerrm, sqlstate;
	insert into public.job_runs (job_name, run_at, step, status, details)
	values ('seichi-push', clock_timestamp(), 'send', 'error', sqlerrm || ' [' || sqlstate || ']');
end;
$$;
revoke all on function public.send_due_pushes(timestamptz) from public, anon, authenticated;


-- ----------------------------------------------------------------------------
-- 6. Il cron. Ogni minuto: «alle 18:30» non può voler dire le 18:44.
-- ----------------------------------------------------------------------------
select cron.schedule('seichi-push', '* * * * *', $job$select public.send_due_pushes();$job$);
