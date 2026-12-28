-- ============================================================================
-- 20261203 — Regali per l'andata e per il ritorno, e a chi si fanno (#372)
-- ============================================================================
-- Di un regalo si dice se si porta all'andata o si riporta al ritorno, e il nome di chi lo
-- riceve si sceglie da un elenco invece di riscriverlo.
--
-- Cosa fa, in ordine:
--   0. guardia: serve la `20261202` (l'ordine dei promemoria);
--   1. `trip_tasks.leg`: andata, ritorno, o non detto;
--   2. `gift_people`, con RLS: le persone a cui si fanno i regali, e la prima volta i nomi già
--      scritti nei regali.
--
-- `delete_current_user()` non cambia: `gift_people` se ne va in cascata con l'utente.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Quello nuovo legge `leg` e `gift_people`, e
-- senza non aprirebbe più nessun viaggio; quello vecchio non li guarda, e un regalo che scrive
-- intanto resta «non detto».
--
-- Rieseguibile: `if not exists`, vincolo e policy tolti per nome. I nomi dei regali entrano solo
-- quando la tabella nasce: rieseguito, il file rimetterebbe quelli che l'utente ha tolto.
-- La controprova è `supabase/tests/regali.test.sql`.
-- ============================================================================


-- ----------------------------------------------------------------------------
-- 0. Guardia
-- ----------------------------------------------------------------------------
do $$
begin
	if to_regprocedure('public.order_trip_tasks(uuid[])') is null then
		raise exception 'STOP: manca la 20261202 (trip_order): un regalo che cambia elenco ci va in fondo con la sua funzione.';
	end if;
end $$;


-- ----------------------------------------------------------------------------
-- 1. Andata o ritorno
-- ----------------------------------------------------------------------------
-- NULL vuol dire «non detto», e senza DEFAULT: i regali scritti prima non hanno un verso, e
-- nessuno lo indovina al posto di chi li ha scritti.
alter table public.trip_tasks add column if not exists leg varchar(10);
comment on column public.trip_tasks.leg is 'Quando viaggia un regalo: andata (si porta) o ritorno (si riporta). NULL = non detto, da smistare.';
alter table public.trip_tasks drop constraint if exists trip_tasks_leg_check;
alter table public.trip_tasks add constraint trip_tasks_leg_check
	check (leg is null or (kind = 'regalo' and leg::text = any (array['andata', 'ritorno']::text[])));


-- ----------------------------------------------------------------------------
-- 2. A chi si fanno i regali
-- ----------------------------------------------------------------------------
-- Dell'account e non di un viaggio: chi riceve i regali è spesso lo stesso. Non sono `trip_people`,
-- che dividono le spese. `trip_tasks.person` resta il testo del nome: tolta una persona da qui, i
-- suoi regali lo tengono.
do $$
begin
	if to_regclass('public.gift_people') is not null then
		return;
	end if;
	create table public.gift_people (
		id         uuid        not null default gen_random_uuid(),
		user_id    uuid        not null references auth.users (id) on delete cascade,
		name       varchar(50) not null,
		created_at timestamptz not null default now(),
		constraint gift_people_pkey primary key (id),
		constraint gift_people_name_check check (name <> '' and name = btrim(name))
	);
	-- «Anna» e «anna» sono la stessa persona. Serve anche a leggere l'elenco di un utente.
	create unique index gift_people_user_name_key on public.gift_people (user_id, lower(name));

	-- Come sono scritti la prima volta, nell'ordine in cui sono comparsi.
	insert into public.gift_people (user_id, name, created_at)
	select distinct on (user_id, lower(btrim(person))) user_id, btrim(person), created_at
	from public.trip_tasks
	where person is not null
	order by user_id, lower(btrim(person)), created_at, id;
end $$;

alter table public.gift_people enable row level security;
drop policy if exists gift_people_select_own on public.gift_people;
drop policy if exists gift_people_insert_own on public.gift_people;
drop policy if exists gift_people_update_own on public.gift_people;
drop policy if exists gift_people_delete_own on public.gift_people;
create policy gift_people_select_own on public.gift_people for select to authenticated using ((select auth.uid()) = user_id);
create policy gift_people_insert_own on public.gift_people for insert to authenticated with check ((select auth.uid()) = user_id);
create policy gift_people_update_own on public.gift_people for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy gift_people_delete_own on public.gift_people for delete to authenticated using ((select auth.uid()) = user_id);
