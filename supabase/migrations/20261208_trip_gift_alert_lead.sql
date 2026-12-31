-- ============================================================================
-- 20261208 — l'avviso di un elenco di regali ha il suo anticipo (issue #394)
-- ============================================================================
-- «1 giorno prima», «2 giorni prima», come su una cosa sola: la `20261207` lo dava solo alle righe di
-- `trip_tasks`, e un elenco avvisava sempre all'ora scritta.
--
-- Cosa fa: la colonna `trip_gift_alerts.alert`, e `due_trip_alerts()` ridefinita per intero (corpo
-- della `20261207`), che la sottrae e aggiunge ai fatti
-- per quando sono i regali: avvisati due giorni prima, va detto. `mark_alert_set()` guarda già `alert`: non cambia.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice, che legge la colonna e senza non aprirebbe più
-- nessun viaggio. Quello vecchio non la scrive, e il default gli lascia ciò che faceva.
--
-- Rieseguibile. La controprova è `supabase/tests/promemoria-avvisi.test.sql`.
-- ============================================================================

do $$
begin
	if to_regclass('public.trip_gift_alerts') is null then
		raise exception 'STOP: manca la 20261207 (trip_alerts_push): qui si aggiunge una colonna alla sua tabella.';
	end if;
end $$;

-- Mai NULL, a differenza di `trip_tasks`: un elenco senza avviso non ha la riga. Il default è ciò che
-- le righe già scritte hanno sempre voluto dire: all'ora scritta.
alter table public.trip_gift_alerts add column if not exists alert varchar(3) not null default '0m';
alter table public.trip_gift_alerts drop constraint if exists trip_gift_alerts_alert_check;
-- Gli stessi valori di `trip_tasks_alert_check`: minuti e ore prima vogliono un'ora da cui contare.
alter table public.trip_gift_alerts add constraint trip_gift_alerts_alert_check check (
	alert::text = any (case when due_time is null
		then array['0m', '1d', '2d', '7d']
		else array['0m', '5m', '10m', '15m', '30m', '1h', '2h', '1d', '2d', '7d'] end)
);

-- Gemella di `alertClock()` (`lib/trip-alerts.ts`): si cambiano insieme.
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
	       jsonb_build_object('leg', g.leg, 'count', l.count, 'titles', l.titles, 'trip', v.name,
	                          'date', g.due_date, 'time', to_char(g.due_time, 'HH24:MI'), 'day', w.at::date),
	       w.at, public.trip_zone_at(g.trip_id, w.at), g.time_zone, g.alert_set_at
	  from public.trip_gift_alerts g
	  join public.trips v on v.id = g.trip_id and v.user_id = g.user_id
	 cross join near
	 cross join lateral (select g.due_date + coalesce(g.due_time, time '09:00') - g.alert::interval as at) w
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
