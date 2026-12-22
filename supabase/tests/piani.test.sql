-- I piani (#312): il budget di un viaggio e, con le stesse tabelle, quello di un mese (#146).
-- Qui stanno i vincoli e chi può scrivere; i calcoli sono in `lib/plan.test.ts`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(52);

insert into auth.users (id, email) values
	('00000000-0000-4000-a000-000000000001', 'uno@pgtap.seichi.test'),
	('00000000-0000-4000-a000-000000000002', 'due@pgtap.seichi.test');
update public.profiles set currency = 'EUR'
where id in ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002');
insert into public.categories (id, user_id, name, icon, color, type) values
	('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-000000000001', 'Cibo', 'Utensils', 'aka', 'spesa'),
	('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-a000-000000000001', 'Musei', 'Ticket', 'aka', 'spesa'),
	('00000000-0000-4000-c000-000000000003', '00000000-0000-4000-a000-000000000001', 'Stipendio', 'Wallet', 'midori', 'entrata'),
	('00000000-0000-4000-c000-000000000009', '00000000-0000-4000-a000-000000000002', 'Altrui', 'Wallet', 'aka', 'spesa');

create function pg_temp.chi(n int) returns void language sql as $$
	select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.id(gruppo text, n int) returns uuid language sql immutable as $$
	select ('00000000-0000-4000-' || gruppo || '-' || lpad(n::text, 12, '0'))::uuid
$$;
create function pg_temp.viaggio(v int, nome text) returns void language sql as $$
	select public.save_trip(pg_temp.id('d000', v), nome, '2026-11-03', '2026-11-16', 'JPY',
		jsonb_build_array(jsonb_build_object('id', pg_temp.id('f000', v * 10 + 1), 'name', 'Anna')))
$$;
create function pg_temp.budget(v int, r int, quanto numeric) returns void language sql as $$
	select public.save_trip_plan_row(pg_temp.id('d000', v), pg_temp.id('e000', r), 'soldi', quanto, false, null, null)
$$;
create function pg_temp.voce(v int, r int, quanto numeric, al_giorno boolean, categoria int, nome text default null) returns void language sql as $$
	select public.save_trip_plan_row(pg_temp.id('d000', v), pg_temp.id('e000', r), 'voci', quanto, al_giorno,
		case when categoria is not null then pg_temp.id('c000', categoria) end, nome)
$$;
create function pg_temp.piano(v int) returns text language sql stable as $$
	select string_agg(r.side || ' ' || r.label || ' ' || r.amount || case when r.per_day then ' al giorno' else '' end
		|| case when r.category_id is null then ' (libera)' else '' end, ' | ' order by r.position)
	from public.budget_plan_rows r join public.budget_plans p on p.id = r.plan_id where p.trip_id = pg_temp.id('d000', v)
$$;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;
select pg_temp.chi(1);
set local role authenticated;
select pg_temp.viaggio(1, 'Giappone');
select pg_temp.viaggio(2, 'Altrove');

-- ---------------------------------------------------------------------------
-- Il piano di un viaggio, dalla sua porta
-- ---------------------------------------------------------------------------
select lives_ok($$ select pg_temp.budget(1, 1, 900) $$, 'il budget si salva, e il piano nasce con lui');
select pg_temp.budget(1, 1, 900);
select pg_temp.budget(1, 7, 850);
select is((select count(*)::int from public.budget_plans), 1, 'un piano solo, anche salvando di nuovo');
select is(pg_temp.piano(1), 'soldi Giappone 850.00 (libera)', 'il budget è una riga sola: da un altro dispositivo vince l''ultimo');
select pg_temp.budget(1, 1, 900);
select pg_temp.voce(1, 2, 25, true, 1, 'un nome che non conta');
select pg_temp.voce(1, 3, 100, false, null, '  Imprevisti ');
select is(pg_temp.piano(1), 'soldi Giappone 900.00 (libera) | voci Cibo 25.00 al giorno | voci Imprevisti 100.00 (libera)',
	'una voce con categoria prende il suo nome, una libera quello scritto');
select pg_temp.voce(1, 2, 25, true, 1);
select is((select count(*)::int from public.budget_plan_rows), 3, 'doppio tocco: nessuna voce in più');
select pg_temp.voce(1, 2, 30, false, 2);
select is(pg_temp.piano(1), 'soldi Giappone 900.00 (libera) | voci Musei 30.00 | voci Imprevisti 100.00 (libera)', 'una voce si cambia, e resta al suo posto');
select pg_temp.voce(1, 2, 25, true, 1);
select lives_ok($$ select pg_temp.voce(1, 4, 0, false, null, 'Regali') $$, 'una voce a zero è un promemoria legittimo');
select lives_ok($$ delete from public.budget_plan_rows where id = pg_temp.id('e000', 4) $$, 'e una voce si toglie');
select lives_ok($$ select pg_temp.voce(2, 20, 10, false, 1) $$, 'un altro viaggio, la stessa categoria, e nessun budget ancora');

select throws_ok($$ select pg_temp.voce(1, 5, 10, false, 1) $$, '23505',
	'duplicate key value violates unique constraint "budget_plan_rows_plan_category_key"', 'una categoria sta nel piano una volta sola');
select throws_ok($$ select pg_temp.voce(1, 5, 10, false, 3) $$, '22023', 'voce impossibile', 'una categoria di entrata non è una voce');
select throws_ok($$ select pg_temp.voce(1, 5, 10, false, 9) $$, '22023', 'voce impossibile', 'né quella di un altro utente');
select throws_ok($$ select pg_temp.voce(1, 5, 10, false, null, '   ') $$, '22023', 'voce impossibile', 'una voce libera vuole un nome');
select throws_ok($$ select pg_temp.voce(1, 5, 10, null, 2) $$, '22023', 'voce impossibile', 'e vuole sapere come si conta');
select throws_ok($$ select pg_temp.voce(1, 5, -1, false, 2) $$, '23514',
	'new row for relation "budget_plan_rows" violates check constraint "budget_plan_rows_amount_check"', 'un importo negativo');
select throws_ok($$ select pg_temp.voce(1, 20, 10, false, 2) $$, '22023', 'la voce è di un altro piano', 'l''id di una voce di un altro viaggio');
select throws_ok($$ select pg_temp.voce(1, 1, 10, false, 2) $$, '22023', 'la voce è di un altro piano', 'l''id del budget non diventa una voce');
select throws_ok($$ select pg_temp.budget(8, 5, 10) $$, '22023', 'richiesta impossibile', 'un viaggio che non c''è');
select throws_ok($$ select public.save_trip_plan_row(pg_temp.id('d000', 1), pg_temp.id('e000', 5), 'altro', 10, false, null, 'x') $$,
	'22023', 'richiesta impossibile', 'un lato che non esiste');
select is((select count(*)::int from public.budget_plan_rows where id = pg_temp.id('e000', 5)), 0, 'e dei rifiuti non resta niente');

-- ---------------------------------------------------------------------------
-- Il piano di un mese: lo stesso schema, senza la sua pagina
-- ---------------------------------------------------------------------------
select lives_ok($$ insert into public.budget_plans (id, user_id, month) values
	(pg_temp.id('b000', 1), pg_temp.id('a000', 1), '2026-11-01'), (pg_temp.id('b000', 2), pg_temp.id('a000', 1), '2026-12-01') $$, 'due mesi, due piani');
select throws_ok($$ insert into public.budget_plans (user_id, month) values (pg_temp.id('a000', 1), '2026-11-01') $$, '23505',
	'duplicate key value violates unique constraint "budget_plans_user_month_key"', 'un mese ha un piano solo');
select throws_ok($$ insert into public.budget_plans (user_id, trip_id) values (pg_temp.id('a000', 1), pg_temp.id('d000', 1)) $$, '23505',
	'duplicate key value violates unique constraint "budget_plans_trip_key"', 'e un viaggio anche');
select throws_ok($$ insert into public.budget_plans (user_id, month) values (pg_temp.id('a000', 1), '2027-01-02') $$, '23514',
	'new row for relation "budget_plans" violates check constraint "budget_plans_month_check"', 'un mese è il suo primo giorno');
select throws_ok($$ insert into public.budget_plans (user_id) values (pg_temp.id('a000', 1)) $$, '23514',
	'new row for relation "budget_plans" violates check constraint "budget_plans_target_check"', 'un piano di niente');
select throws_ok($$ update public.budget_plans set month = '2027-01-01' where trip_id = pg_temp.id('d000', 1) $$, '23514',
	'new row for relation "budget_plans" violates check constraint "budget_plans_target_check"', 'un piano di un mese e di un viaggio insieme');

-- Una riga del piano di novembre: lato, tipo, categoria, «al giorno», viaggio.
create function pg_temp.riga(lato text, tipo text, categoria int default null, al_giorno boolean default false, v int default null, nome text default 'x', piano int default 1)
returns void language sql as $$
	insert into public.budget_plan_rows (plan_id, trip_id, user_id, side, type, category_id, label, amount, per_day, position)
	values (pg_temp.id('b000', piano), case when v is not null then pg_temp.id('d000', v) end, auth.uid(), lato, tipo,
		case when categoria is not null then pg_temp.id('c000', categoria) end, nome, 10, al_giorno, 1)
$$;
reset role;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;
set local role authenticated;
select lives_ok($$ select pg_temp.riga('soldi', 'entrata', 3), pg_temp.riga('soldi', 'entrata') $$, 'un mese può avere più entrate');
select lives_ok($$ select pg_temp.riga('voci', 'spesa', 1), pg_temp.riga('voci', 'abbonamento'), pg_temp.riga('voci', 'risparmio'), pg_temp.riga('voci', 'investimento') $$,
	'e voci di ogni tipo');
create function pg_temp.vincolo(comando text, nome text, perche text) returns text language sql as $$
	select throws_ok(comando, '23514', format('new row for relation "budget_plan_rows" violates check constraint "budget_plan_rows_%s_check"', nome), perche)
$$;
reset role;
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;
set local role authenticated;
select pg_temp.vincolo($$ select pg_temp.riga('voci', 'spesa', null, true) $$, 'per_day', '«al giorno» non esiste nel piano di un mese');
select throws_ok($$ select pg_temp.riga('voci', 'spesa', null, true, 1) $$, '23503',
	'insert or update on table "budget_plan_rows" violates foreign key constraint "budget_plan_rows_plan_trip_fkey"', 'nemmeno dicendo un viaggio che il piano non ha');
select pg_temp.vincolo($$ select pg_temp.riga('voci', 'entrata') $$, 'side', 'un''entrata fra le voci');
select pg_temp.vincolo($$ select pg_temp.riga('voci', null) $$, 'side', 'una voce senza tipo');
select pg_temp.vincolo($$ select pg_temp.riga('soldi', 'spesa') $$, 'side', 'una spesa fra i soldi');
select pg_temp.vincolo($$ select pg_temp.riga('altro', 'spesa') $$, 'side', 'un lato che non esiste');
select pg_temp.vincolo($$ select pg_temp.riga('soldi', null, 3) $$, 'category', 'una categoria senza il suo tipo');
select pg_temp.vincolo($$ select pg_temp.riga('voci', 'spesa', null, false, null, ' ') $$, 'label', 'una riga senza nome');
select throws_ok($$ select pg_temp.riga('voci', 'spesa', 9) $$, '23503',
	'insert or update on table "budget_plan_rows" violates foreign key constraint "budget_plan_rows_category_owner_fkey"', 'la categoria di un altro utente');

-- ---------------------------------------------------------------------------
-- Una categoria eliminata, un viaggio chiuso
-- ---------------------------------------------------------------------------
select lives_ok($$ select public.close_trip(pg_temp.id('d000', 1), true) $$, 'premessa: il viaggio si chiude');
select throws_ok($$ select pg_temp.budget(1, 1, 5) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, il budget non cambia');
select throws_ok($$ delete from public.budget_plan_rows where id = pg_temp.id('e000', 2) $$, 'SR410', 'il viaggio è chiuso', 'né si toglie una voce');
select throws_ok($$ delete from public.budget_plans where trip_id = pg_temp.id('d000', 1) $$, 'SR410', 'il viaggio è chiuso', 'né tutto il piano');
select lives_ok($$ delete from public.categories where id = pg_temp.id('c000', 1) $$, 'ma una sua categoria si elimina');
select is(pg_temp.piano(1), 'soldi Giappone 900.00 (libera) | voci Cibo 25.00 al giorno (libera) | voci Imprevisti 100.00 (libera)',
	'e la voce resta, libera, con il nome che aveva');

-- ---------------------------------------------------------------------------
-- Il secondo utente
-- ---------------------------------------------------------------------------
select pg_temp.chi(2);
select is((select (select count(*) from public.budget_plans) + (select count(*) from public.budget_plan_rows))::int, 0, 'un altro utente non legge niente');
select throws_ok($$ select pg_temp.budget(2, 5, 10) $$, '22023', 'richiesta impossibile', 'non scrive nel mio piano');
select throws_ok($$ select pg_temp.riga('voci', 'spesa') $$, '23503',
	'insert or update on table "budget_plan_rows" violates foreign key constraint "budget_plan_rows_plan_owner_fkey"', 'nemmeno con una riga diretta');
delete from public.budget_plan_rows;
update public.budget_plan_rows set amount = 1;
select throws_ok($$ insert into public.budget_plans (user_id, month) values (pg_temp.id('a000', 1), '2028-01-01') $$, '42501',
	'new row violates row-level security policy for table "budget_plans"', 'né crea un piano a mio nome');
select pg_temp.chi(1);
select is((select count(*)::int || ' ' || count(*) filter (where amount = 1) from public.budget_plan_rows), '10 0', 'e le mie righe sono intatte');

-- ---------------------------------------------------------------------------
-- Le eliminazioni
-- ---------------------------------------------------------------------------
select lives_ok($$ select public.delete_trip(pg_temp.id('d000', 1)) $$, 'un viaggio chiuso si elimina con il suo piano');
select is((select count(*)::int from public.budget_plans where trip_id is not null), 1, 'e resta solo quello dell''altro viaggio');
select public.close_trip(pg_temp.id('d000', 2), true);
select lives_ok($$ select public.delete_current_user() $$, 'l''account con dei piani si elimina, anche con un viaggio chiuso');
reset role;
select is((select (select count(*) from public.budget_plans where user_id = pg_temp.id('a000', 1))
	+ (select count(*) from public.budget_plan_rows where user_id = pg_temp.id('a000', 1)))::int, 0, 'e non resta niente');

select * from finish();
rollback;
