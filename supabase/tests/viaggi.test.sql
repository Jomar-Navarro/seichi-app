-- Viaggi (#305): il nucleo. Le invarianti di `docs/progetti/viaggi/modello.md`, § 4, e
-- la tabella dei movimenti del § 2, provate dalle porte vere (`save_trip()`,
-- `save_trip_expense()`, `close_trip()`) sotto RLS.
-- Le cifre del caso di prova sono verificate a mano, e le stesse di `lib/trips.test.ts`.
begin;
create extension if not exists pgtap with schema extensions;
select plan(96);

insert into auth.users (id, email) values
	('00000000-0000-4000-a000-000000000001', 'uno@pgtap.seichi.test'),
	('00000000-0000-4000-a000-000000000002', 'due@pgtap.seichi.test'),
	('00000000-0000-4000-a000-000000000003', 'tre@pgtap.seichi.test');
update public.profiles set currency = 'JPY' where id = '00000000-0000-4000-a000-000000000003';
update public.profiles set currency = 'EUR'
where id in ('00000000-0000-4000-a000-000000000001', '00000000-0000-4000-a000-000000000002');
insert into public.accounts (id, user_id, name, initial_balance) values
	('00000000-0000-4000-b000-000000000001', '00000000-0000-4000-a000-000000000001', 'Carta', 1000),
	('00000000-0000-4000-b000-000000000002', '00000000-0000-4000-a000-000000000001', 'Contanti', 0),
	('00000000-0000-4000-b000-000000000009', '00000000-0000-4000-a000-000000000002', 'Altrui', 0);
insert into public.categories (id, user_id, name, icon, color, type) values
	('00000000-0000-4000-c000-000000000001', '00000000-0000-4000-a000-000000000001', 'Cibo', 'Utensils', 'aka', 'spesa'),
	('00000000-0000-4000-c000-000000000003', '00000000-0000-4000-a000-000000000001', 'Musei', 'Ticket', 'aka', 'spesa'),
	('00000000-0000-4000-c000-000000000002', '00000000-0000-4000-a000-000000000001', 'Stipendio', 'Wallet', 'midori', 'entrata');

-- Scorciatoie. `chi()` cambia utente; `voce()` salva una spesa con nomi leggibili.
create function pg_temp.chi(n int) returns void language sql as $$
	select set_config('request.jwt.claims', json_build_object('sub', '00000000-0000-4000-a000-00000000000' || n, 'role', 'authenticated')::text, true)
$$;
create function pg_temp.id(gruppo text, n int) returns uuid language sql immutable as $$
	select ('00000000-0000-4000-' || gruppo || '-' || lpad(n::text, 12, '0'))::uuid
$$;
-- 0 = io, 1 = Anna, 2 = Marco, del viaggio v
create function pg_temp.p(v int, n int) returns uuid language sql stable as $$
	select id from public.trip_people where trip_id = pg_temp.id('d000', v) and position = n
$$;
create function pg_temp.voce(v int, e int, giorno date, paga int, per int[], orig numeric, cur text, eur numeric, parti numeric[] default null)
returns void language sql as $$
	select public.save_trip_expense(
		pg_temp.id('e000', e), pg_temp.id('d000', v), 'spesa', giorno::timestamp, pg_temp.p(v, paga), orig, cur, eur,
		case when parti is null then 'uguali' else 'diverse' end,
		(select jsonb_agg(jsonb_build_object('person_id', pg_temp.p(v, x.n), 'original_amount', parti[x.k])) from unnest(per) with ordinality x(n, k)),
		null, case when paga = 0 then pg_temp.id('b000', 1) end, null, pg_temp.id('c000', 1), null)
$$;
create function pg_temp.rimborso(v int, e int, da int, a int, eur numeric) returns void language sql as $$
	select public.save_trip_expense(pg_temp.id('e000', e), pg_temp.id('d000', v), 'rimborso', '2026-11-16', pg_temp.p(v, da), eur, 'EUR', eur,
		null, '[]', pg_temp.p(v, a), case when da = 0 then pg_temp.id('b000', 1) end, case when a = 0 then pg_temp.id('b000', 1) end)
$$;
create function pg_temp.viaggio(v int, nome text) returns void language sql as $$
	select public.save_trip(pg_temp.id('d000', v), nome, '2026-11-03', '2026-11-16', 'JPY',
		jsonb_build_array(jsonb_build_object('id', pg_temp.id('f000', v * 10 + 1), 'name', 'Anna'),
		                  jsonb_build_object('id', pg_temp.id('f000', v * 10 + 2), 'name', 'Marco')),
		pg_temp.id('b000', 1))
$$;
create function pg_temp.saldo(v int) returns numeric language sql stable as $$
	select balance from public.account_balances where trip_id = pg_temp.id('d000', v)
$$;
create function pg_temp.parti(e int) returns text language sql stable as $$
	select string_agg(s.amount::text, ' ' order by p.position)
	from public.trip_shares s join public.trip_people p on p.id = s.person_id where s.expense_id = pg_temp.id('e000', e)
$$;
-- I movimenti di una voce: «tipo importo conto→destinazione».
create function pg_temp.movimenti(e int) returns text language sql stable as $$
	select string_agg(t.type || ' ' || t.amount || ' ' || a.name || coalesce('→' || b.name, ''), ' | ' order by t.type)
	from public.transactions t join public.accounts a on a.id = t.account_id left join public.accounts b on b.id = t.to_account_id
	where t.trip_expense_id = pg_temp.id('e000', e)
$$;

-- ---------------------------------------------------------------------------
-- Il viaggio
-- ---------------------------------------------------------------------------
-- Le funzioni nuove non sono di `public`: l'execute si concede (#154).
do $$ begin execute format('grant execute on all functions in schema %I to authenticated', (select nspname from pg_namespace where oid = pg_my_temp_schema())); end $$;
select pg_temp.chi(1);
set local role authenticated;

select lives_ok($$ select pg_temp.viaggio(1, 'Giappone') $$, 'un viaggio si crea');
select lives_ok($$ select pg_temp.viaggio(1, 'Giappone') $$, 'lo stesso salvataggio due volte passa');
select is((select count(*)::int from public.trips), 1, 'e non crea un secondo viaggio');
select is((select string_agg(coalesce(name, 'io'), ' ' order by position) from public.trip_people), 'io Anna Marco', 'né altri partecipanti');
select is((select string_agg(name, ' ') from public.accounts where trip_id is not null), 'Giappone', 'nasce un conto collegato solo');

-- ---------------------------------------------------------------------------
-- Il caso di prova del modello, § 2
-- ---------------------------------------------------------------------------
select pg_temp.voce(1, 1, '2026-10-14', 1, '{0,1,2}', 540, 'EUR', 540);
select pg_temp.voce(1, 2, '2026-11-03', 0, '{0,1,2}', 10200, 'JPY', 60);
select pg_temp.voce(1, 3, '2026-11-04', 2, '{0,1,2}', 15300, 'JPY', 90);
select pg_temp.voce(1, 4, '2026-11-04', 0, '{0,1}', 6800, 'JPY', 40);
select pg_temp.voce(1, 5, '2026-11-05', 0, '{0}', 1700, 'JPY', 10);

select is(pg_temp.movimenti(1), 'spesa 180.00 Giappone', 'paga un altro, partecipo: solo la mia parte');
select is(pg_temp.movimenti(2), 'spesa 20.00 Giappone | trasferimento 60.00 Carta→Giappone', 'pago io per tre: il trasferimento intero e la mia parte');
select is(pg_temp.movimenti(5), 'spesa 10.00 Carta', 'pago io solo per me: una spesa normale');
select is((select string_agg(coalesce(name, 'io') || ' ' || paid || ' ' || owed || ' ' || balance, ' | ' order by position) from public.trip_positions),
	'io 110.00 260.00 -150.00 | Anna 540.00 250.00 290.00 | Marco 90.00 230.00 -140.00', 'pagato, parti e posizioni del modello');
select is((select sum(balance) from public.trip_positions), 0.00, 'inv. 3 · le posizioni sommano a zero');
select is(pg_temp.saldo(1), -150.00, 'inv. 1 · il saldo del conto è la mia posizione');
select is((select balance from public.account_balances where name = 'Carta'), 890.00, 'la carta scende di quanto ho pagato');
select is((select sum(amount) from public.transactions where type = 'spesa'), 260.00, 'nelle Spese entra solo la mia parte');
select is((select sum(balance) from public.account_balances), 740.00, 'il Saldo complessivo scende della mia parte');

-- La lista su tutti i conti: si nasconde solo il trasferimento con accanto la spesa.
select is((select count(*)::int from public.transactions t where public.trip_transfer_has_twin(t)), 2, 'due trasferimenti hanno la mia parte accanto');
select is((select count(*)::int from public.transactions t where t.type = 'spesa' and public.trip_transfer_has_twin(t)), 0, 'la spesa non si nasconde mai');

-- ---------------------------------------------------------------------------
-- Modifica, doppio tocco, eliminazione
-- ---------------------------------------------------------------------------
create temp table prima as select id from public.transactions where trip_expense_id = pg_temp.id('e000', 2);
select pg_temp.voce(1, 2, '2026-11-03', 0, '{0,1,2}', 10200, 'JPY', 60);
select is((select count(*)::int from public.transactions where trip_expense_id = pg_temp.id('e000', 2)), 2, 'doppio tocco: i movimenti restano due');
select is(pg_temp.saldo(1), -150.00, 'e la posizione non si muove');
select pg_temp.voce(1, 2, '2026-11-03', 0, '{0,1,2}', 10200, 'JPY', 63);
select is(pg_temp.saldo(1), -148.00, 'correggere gli euro ricalcola la posizione');
select is((select count(*)::int from public.transactions t join prima using (id)), 2, 'e i movimenti sono le stesse righe');
select pg_temp.voce(1, 2, '2026-11-03', 0, '{1,2}', 10200, 'JPY', 60);
select is(pg_temp.movimenti(2), 'trasferimento 60.00 Carta→Giappone', 'pago io senza partecipare: solo il trasferimento');
select is((select count(*)::int from public.transactions t where t.trip_expense_id = pg_temp.id('e000', 2) and public.trip_transfer_has_twin(t)), 0, 'che da solo resta visibile');
select pg_temp.voce(1, 2, '2026-11-03', 1, '{1,2}', 10200, 'JPY', 60);
select is(pg_temp.movimenti(2), null, 'paga un altro e non partecipo: nessun movimento');
select is(pg_temp.saldo(1), (select balance from public.trip_positions where is_me), 'inv. 1 · dopo ogni modifica');
select pg_temp.voce(1, 2, '2026-11-03', 0, '{0,1,2}', 10200, 'JPY', 60);
select public.delete_trip_expense(pg_temp.id('e000', 4));
select is((select count(*)::int from public.transactions where trip_expense_id is null), 0, 'eliminare una spesa non lascia movimenti orfani');
select is(pg_temp.saldo(1), -170.00, 'e rimette a posto il conto');
select is((select balance from public.trip_positions where is_me), -170.00, 'e la posizione');
select pg_temp.voce(1, 4, '2026-11-04', 0, '{0,1}', 6800, 'JPY', 40);

-- ---------------------------------------------------------------------------
-- La divisione (inv. 2)
-- ---------------------------------------------------------------------------
select pg_temp.viaggio(2, 'Divisioni');
select pg_temp.voce(2, 20, '2026-11-03', 0, '{0,1,2}', 10, 'EUR', 10);
select is(pg_temp.parti(20), '3.34 3.33 3.33', 'il centesimo di resto va a chi ha pagato');
select pg_temp.voce(2, 21, '2026-11-03', 2, '{0,1,2}', 10.01, 'EUR', 10.01);
select is(pg_temp.parti(21), '3.34 3.33 3.34', 'due di resto: chi ha pagato, poi il primo dell''elenco');
select pg_temp.voce(2, 22, '2026-11-03', 2, '{0,1}', 0.01, 'EUR', 0.01);
select is(pg_temp.parti(22), '0.01 0.00', 'un centesimo in due: chi ha zero resta partecipante');
select pg_temp.voce(2, 23, '2026-11-03', 0, '{0,1,2}', 10200, 'JPY', 60, '{2550,5100,2550}');
select is(pg_temp.parti(23), '15.00 30.00 15.00', 'importi diversi, in proporzione');
select pg_temp.voce(2, 24, '2026-11-03', 1, '{0,1,2}', 1000, 'JPY', 6.13, '{333,334,333}');
select is(pg_temp.parti(24), '2.04 2.05 2.04', 'importi diversi, il resto a chi ha pagato');
select is((select count(*)::int from public.trip_expenses e where e.kind = 'spesa'
           and e.amount <> (select sum(s.amount) from public.trip_shares s where s.expense_id = e.id)), 0, 'inv. 2 · le quote sommano sempre all''importo');
select throws_ok($$ select pg_temp.voce(2, 25, '2026-11-03', 0, '{0,1,2}', 10200, 'JPY', 60, '{2550,5100,2549}') $$,
	'22023', 'le parti non sommano all''importo', 'importi diversi che non sommano: rifiutati');
select is((select count(*)::int from public.trip_expenses where id = pg_temp.id('e000', 25)), 0, 'e non resta mezza spesa');

-- Un profilo in yen divide yen interi.
select pg_temp.chi(3);
select public.save_trip(pg_temp.id('d000', 4), 'In yen', '2026-11-03', null, 'JPY',
	jsonb_build_array(jsonb_build_object('id', pg_temp.id('f000', 41), 'name', 'Anna'), jsonb_build_object('id', pg_temp.id('f000', 42), 'name', 'Marco')));
create function pg_temp.yen(e int, eur numeric) returns void language sql as $$
	select public.save_trip_expense(pg_temp.id('e000', e), pg_temp.id('d000', 4), 'spesa', '2026-11-03', pg_temp.p(4, 1), 1000, 'EUR', eur, 'uguali',
		(select jsonb_agg(jsonb_build_object('person_id', id)) from public.trip_people where trip_id = pg_temp.id('d000', 4)))
$$;
select pg_temp.yen(26, 1000);
select is(pg_temp.parti(26), '333.00 334.00 333.00', 'in yen l''unità è l''intero');
select throws_ok($$ select pg_temp.yen(27, 10.5) $$, '22023', 'importo con troppi decimali', 'e mezzo yen non esiste');
select pg_temp.chi(1);

-- ---------------------------------------------------------------------------
-- Rifiuti di `save_trip_expense()`
-- ---------------------------------------------------------------------------
select throws_ok($$ select pg_temp.voce(1, 30, '2026-11-03', 0, '{0}', 10, 'EUR', 11) $$, '22023', 'stessa valuta, due importi diversi', 'in euro i due importi coincidono');
select throws_ok($$ select public.save_trip_expense(pg_temp.id('e000', 31), pg_temp.id('d000', 1), 'spesa', '2026-11-03', pg_temp.p(1, 0), 10, 'EUR', 10, 'uguali',
	jsonb_build_array(jsonb_build_object('person_id', pg_temp.p(1, 0)))) $$, '22023', 'il conto non corrisponde a chi paga', 'pago io ma manca il conto');
select throws_ok($$ select public.save_trip_expense(pg_temp.id('e000', 32), pg_temp.id('d000', 1), 'spesa', '2026-11-03', pg_temp.p(1, 0), 10, 'EUR', 10, 'uguali',
	jsonb_build_array(jsonb_build_object('person_id', pg_temp.p(2, 1))), null, pg_temp.id('b000', 1)) $$, '22023', 'partecipante di un altro viaggio', 'un partecipante di un altro viaggio');
select throws_ok($$ select public.save_trip_expense(pg_temp.id('e000', 33), pg_temp.id('d000', 1), 'spesa', '2026-11-03', pg_temp.p(1, 0), 10, 'EUR', 10, 'uguali',
	jsonb_build_array(jsonb_build_object('person_id', pg_temp.p(1, 0))), null, (select id from public.accounts where trip_id = pg_temp.id('d000', 1))) $$,
	'SR412', 'non si paga dal conto di un viaggio', 'non si paga dal conto collegato');
select throws_ok($$ select public.save_trip_expense(pg_temp.id('e000', 34), pg_temp.id('d000', 1), 'spesa', '2026-11-03', pg_temp.p(1, 0), 10, 'EUR', 10, 'uguali',
	jsonb_build_array(jsonb_build_object('person_id', pg_temp.p(1, 0))), null, pg_temp.id('b000', 1), null, pg_temp.id('c000', 2)) $$,
	'22023', 'categoria non di spesa', 'una categoria di entrata');
select throws_ok($$ select public.save_trip(pg_temp.id('d000', 1), 'Giappone', '2026-11-03', null, 'JPY',
	jsonb_build_array(jsonb_build_object('id', pg_temp.id('f000', 11), 'name', 'Anna'))) $$,
	'23503', 'update or delete on table "trip_people" violates foreign key constraint "trip_expenses_payer_fkey" on table "trip_expenses"', 'chi ha già delle spese non si toglie');

-- ---------------------------------------------------------------------------
-- Il conto del viaggio non si muove da fuori (inv. 5)
-- ---------------------------------------------------------------------------
select throws_ok($$ insert into public.transactions (user_id, account_id, amount, type, date)
	select pg_temp.id('a000', 1), id, 5, 'spesa', now() from public.accounts where trip_id = pg_temp.id('d000', 1) $$,
	'SR412', 'il conto di un viaggio si muove solo dalle sue spese', 'una spesa qualunque sul conto del viaggio');
select throws_ok($$ insert into public.transactions (user_id, account_id, to_account_id, amount, type, date)
	select pg_temp.id('a000', 1), pg_temp.id('b000', 1), id, 5, 'trasferimento', now() from public.accounts where trip_id = pg_temp.id('d000', 1) $$,
	'SR412', 'il conto di un viaggio si muove solo dalle sue spese', 'un trasferimento verso il conto del viaggio');
select lives_ok($$ insert into public.transactions (user_id, account_id, to_account_id, amount, type, date)
	values (pg_temp.id('a000', 1), pg_temp.id('b000', 1), pg_temp.id('b000', 2), 5, 'trasferimento', now()) $$, 'fra due conti veri passa');
select throws_ok($$ insert into public.recurring_rules (user_id, account_id, amount, type, frequency, start_date, next_run)
	select pg_temp.id('a000', 1), id, 5, 'spesa', 'mensile', '2026-11-03', '2026-12-03' from public.accounts where trip_id = pg_temp.id('d000', 1) $$,
	'SR412', 'il conto di un viaggio si muove solo dalle sue spese', 'una ricorrente sul conto del viaggio');
select lives_ok($$ insert into public.recurring_rules (user_id, account_id, amount, type, frequency, start_date, next_run)
	values (pg_temp.id('a000', 1), pg_temp.id('b000', 1), 5, 'spesa', 'mensile', '2026-11-03', '2026-12-03') $$, 'su un conto vero passa');

-- Le scritture dirette: la RLS le lascerebbe passare, le invarianti no. Ognuna sui propri
-- dati, com'è una PATCH mandata a mano o da una schermata rimasta indietro.
create function pg_temp.vietato(comando text, perche text) returns text language sql as $$
	select throws_ok(comando, 'SR412', 'un viaggio si scrive solo dalle sue funzioni', perche)
$$;
select pg_temp.vietato($$ update public.transactions set amount = 1 where trip_expense_id = pg_temp.id('e000', 2) $$, 'l''importo di un movimento di viaggio');
select pg_temp.vietato($$ update public.transactions set trip_expense_id = null where trip_expense_id = pg_temp.id('e000', 5) $$, 'staccare un movimento dalla sua spesa');
select pg_temp.vietato($$ delete from public.transactions where trip_expense_id = pg_temp.id('e000', 2) $$, 'eliminare mezza spesa');
select pg_temp.vietato($$ insert into public.transactions (user_id, account_id, amount, type, date, trip_expense_id)
	values (pg_temp.id('a000', 1), pg_temp.id('b000', 1), 5, 'spesa', now(), pg_temp.id('e000', 41)) $$, 'aggiungere un movimento a una spesa');
select pg_temp.vietato($$ update public.trip_shares set amount = 0 where expense_id = pg_temp.id('e000', 2) $$, 'cambiare una quota');
select pg_temp.vietato($$ update public.trip_expenses set amount = 1 where id = pg_temp.id('e000', 2) $$, 'cambiare l''importo di una spesa');
select pg_temp.vietato($$ delete from public.trip_expenses where id = pg_temp.id('e000', 2) $$, 'eliminare una spesa senza la funzione');
select pg_temp.vietato($$ update public.trip_people set is_me = false, name = 'x' where is_me $$, 'togliere me dal viaggio');
select pg_temp.vietato($$ update public.accounts set archived = true where trip_id = pg_temp.id('d000', 1) $$, 'chiudere archiviando il conto');
select pg_temp.vietato($$ update public.accounts set trip_id = null where trip_id = pg_temp.id('d000', 1) $$, 'staccare il conto dal viaggio');
select pg_temp.vietato($$ update public.accounts set initial_balance = 9 where trip_id = pg_temp.id('d000', 1) $$, 'un saldo iniziale sul conto del viaggio');
select lives_ok($$ update public.accounts set name = 'Carta' where id = pg_temp.id('b000', 1) $$, 'un conto vero si cambia');
select throws_ok($$ insert into public.attachments (user_id, transaction_id, storage_path, mime_type, size_bytes)
	select pg_temp.id('a000', 1), id, 'x', 'image/png', 1 from public.transactions where trip_expense_id = pg_temp.id('e000', 2) limit 1 $$,
	'SR412', 'un movimento di viaggio non ha ricevute', 'una ricevuta su un movimento di viaggio');
select throws_ok($$ update public.profiles set currency = 'USD' where id = pg_temp.id('a000', 1) $$,
	'SR413', 'c''è un viaggio aperto in un''altra valuta', 'la valuta del profilo con un viaggio aperto');

-- Una categoria eliminata non si porta via la mia parte.
select public.save_trip_expense(pg_temp.id('e000', 4), pg_temp.id('d000', 1), 'spesa', '2026-11-04', pg_temp.p(1, 0), 6800, 'JPY', 40, 'uguali',
	jsonb_build_array(jsonb_build_object('person_id', pg_temp.p(1, 0)), jsonb_build_object('person_id', pg_temp.p(1, 1))),
	null, pg_temp.id('b000', 1), null, pg_temp.id('c000', 3));
insert into public.transactions (user_id, account_id, amount, type, date, category_id)
	values (pg_temp.id('a000', 1), pg_temp.id('b000', 1), 3, 'spesa', now(), pg_temp.id('c000', 3));
delete from public.categories where id = pg_temp.id('c000', 3);
select is(pg_temp.movimenti(4), 'spesa 20.00 Giappone | trasferimento 40.00 Carta→Giappone', 'eliminata la categoria, i movimenti del viaggio restano');
select is((select count(*)::int from public.transactions where amount = 3), 0, 'e quelli normali spariscono, come sempre');
select is(pg_temp.saldo(1), (select balance from public.trip_positions where is_me and trip_id = pg_temp.id('d000', 1)), 'inv. 1 · anche dopo');

-- ---------------------------------------------------------------------------
-- Rimborsi, cambio, chiusura (inv. 4 e 8)
-- ---------------------------------------------------------------------------
select throws_ok($$ select public.close_trip(pg_temp.id('d000', 1), true) $$, 'SR411', 'non siete ancora pari', 'non si chiude con dei conti aperti');
select pg_temp.rimborso(1, 40, 0, 1, 150);
select is(pg_temp.movimenti(40), 'trasferimento 150.00 Carta→Giappone', 'rimborso da me');
select is(pg_temp.saldo(1), 0.00, 'io sono pari');
select throws_ok($$ select public.close_trip(pg_temp.id('d000', 1), true) $$, 'SR411', 'non siete ancora pari', 'ma gli altri no, e non si chiude');
select pg_temp.rimborso(1, 41, 2, 1, 140);
select is(pg_temp.movimenti(41), null, 'rimborso fra altri due: nessun movimento');
select is((select sum(t.amount) from public.transactions t join public.trip_expenses e on e.id = t.trip_expense_id
	where e.trip_id = pg_temp.id('d000', 1) and t.type <> 'trasferimento'), 260.00, 'inv. 4 · i rimborsi non toccano Spese né Entrate');
select lives_ok($$ select public.close_trip(pg_temp.id('d000', 1), true) $$, 'da pari si chiude');
select throws_ok($$ select pg_temp.voce(1, 42, '2026-11-17', 0, '{0}', 1, 'EUR', 1) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, non si scrive');
select throws_ok($$ select public.delete_trip_expense(pg_temp.id('e000', 2)) $$, 'SR410', 'il viaggio è chiuso', 'chiuso, non si elimina una spesa');
select is((select count(*)::int from public.transactions where trip_expense_id = pg_temp.id('e000', 2)), 2, 'e i suoi movimenti ci sono ancora');

-- Chiuso, il profilo cambia valuta; riaprirlo riporterebbe euro scritti come dollari.
select public.delete_trip(pg_temp.id('d000', 2));
select lives_ok($$ update public.profiles set currency = 'USD' where id = pg_temp.id('a000', 1) $$, 'chiusi i viaggi, la valuta cambia');
select throws_ok($$ select public.close_trip(pg_temp.id('d000', 1), false) $$, 'SR413', 'il viaggio è in un''altra valuta', 'e il viaggio non si riapre');
update public.profiles set currency = 'EUR' where id = pg_temp.id('a000', 1);
select lives_ok($$ select public.close_trip(pg_temp.id('d000', 1), false) $$, 'rimessa la sua, si riapre');
select pg_temp.viaggio(2, 'Divisioni');
select pg_temp.voce(2, 20, '2026-11-03', 0, '{0,1,2}', 10, 'EUR', 10);

select pg_temp.rimborso(2, 43, 1, 0, 7);
select is(pg_temp.movimenti(43), 'trasferimento 7.00 Divisioni→Carta', 'rimborso verso di me');
select is(pg_temp.saldo(2), (select balance from public.trip_positions where is_me and trip_id = pg_temp.id('d000', 2)), 'inv. 1 · anche dopo un rimborso ricevuto');
select public.save_trip_expense(pg_temp.id('e000', 44), pg_temp.id('d000', 2), 'cambio', '2026-11-03', pg_temp.p(2, 0), 32000, 'JPY', 200,
	null, '[]', null, pg_temp.id('b000', 1), pg_temp.id('b000', 2));
select is(pg_temp.movimenti(44), 'trasferimento 200.00 Carta→Contanti', 'il cambio sposta fra i miei conti e non tocca il viaggio');
-- Una carta che tiene due valute: il denaro resta nello stesso conto (#306).
select public.save_trip_expense(pg_temp.id('e000', 45), pg_temp.id('d000', 2), 'cambio', '2026-11-03', pg_temp.p(2, 0), 17000, 'JPY', 100,
	null, '[]', null, pg_temp.id('b000', 1), pg_temp.id('b000', 1));
select is((select count(*)::int from public.transactions where trip_expense_id = pg_temp.id('e000', 45)), 0, 'un cambio dentro lo stesso conto non crea movimenti');
select is(pg_temp.saldo(2), (select balance from public.trip_positions where is_me and trip_id = pg_temp.id('d000', 2)), 'inv. 1 · un cambio non è verso il gruppo');
select public.save_trip_expense(pg_temp.id('e000', 45), pg_temp.id('d000', 2), 'cambio', '2026-11-03', pg_temp.p(2, 0), 17000, 'JPY', 100,
	null, '[]', null, pg_temp.id('b000', 1), pg_temp.id('b000', 2));
select is(pg_temp.movimenti(45), 'trasferimento 100.00 Carta→Contanti', 'corretto il conto, il movimento nasce');
select public.delete_trip_expense(pg_temp.id('e000', 45));
select is((select count(*)::int from public.transactions where trip_expense_id = pg_temp.id('e000', 45)), 0, 'e sparisce con il cambio');

-- ---------------------------------------------------------------------------
-- Il secondo utente
-- ---------------------------------------------------------------------------
select pg_temp.chi(2);
select is((select (select count(*) from public.trips) + (select count(*) from public.trip_people) + (select count(*) from public.trip_expenses)
	+ (select count(*) from public.trip_shares) + (select count(*) from public.trip_positions))::int, 0, 'un altro utente non legge niente');
select throws_ok($$ select public.close_trip(pg_temp.id('d000', 1), true) $$, '22023', 'viaggio inesistente', 'non chiude');
select public.delete_trip(pg_temp.id('d000', 1));
select throws_ok($$ select public.save_trip(pg_temp.id('d000', 1), 'Mio', '2026-11-03', null, 'JPY', '[]') $$,
	'42501', 'new row violates row-level security policy (USING expression) for table "trips"', 'non si prende un viaggio con il suo id');

-- ---------------------------------------------------------------------------
-- Le eliminazioni
-- ---------------------------------------------------------------------------
select pg_temp.chi(1);
select throws_ok($$ delete from public.trips where id = pg_temp.id('d000', 1) $$,
	'SR412', 'un viaggio si scrive solo dalle sue funzioni', 'un viaggio non si elimina con un delete diretto');
select lives_ok($$ select public.delete_trip(pg_temp.id('d000', 1)) $$, 'un viaggio con movimenti si elimina');
select is((select count(*)::int from public.transactions t left join public.trip_expenses e on e.id = t.trip_expense_id
	where e.trip_id is distinct from pg_temp.id('d000', 2) and t.trip_expense_id is not null), 0, 'con i suoi movimenti');
select is((select count(*)::int from public.accounts where name = 'Giappone'), 0, 'con il suo conto');
select lives_ok($$ select public.delete_current_user() $$, 'l''account con un viaggio si elimina');
reset role;
select is((select (select count(*) from public.trips where user_id = pg_temp.id('a000', 1)) + (select count(*) from public.trip_people where user_id = pg_temp.id('a000', 1))
	+ (select count(*) from public.trip_expenses where user_id = pg_temp.id('a000', 1)) + (select count(*) from public.trip_shares where user_id = pg_temp.id('a000', 1))
	+ (select count(*) from public.accounts where user_id = pg_temp.id('a000', 1)))::int, 0, 'e non resta niente');

-- La stessa cosa dalla console di Supabase, senza la funzione: solo le cascate.
insert into public.accounts (id, user_id, name) values (pg_temp.id('b000', 21), pg_temp.id('a000', 2), 'Carta');
select pg_temp.chi(2);
set local role authenticated;
select public.save_trip(pg_temp.id('d000', 3), 'Altro', '2026-11-03', null, 'JPY',
	jsonb_build_array(jsonb_build_object('id', pg_temp.id('f000', 31), 'name', 'Anna')), pg_temp.id('b000', 21));
select public.save_trip_expense(pg_temp.id('e000', 50), pg_temp.id('d000', 3), 'spesa', '2026-11-03', pg_temp.p(3, 0), 10, 'EUR', 10, 'uguali',
	jsonb_build_array(jsonb_build_object('person_id', pg_temp.p(3, 0)), jsonb_build_object('person_id', pg_temp.p(3, 1))), null, pg_temp.id('b000', 21));
reset role;
select is((select count(*)::int from public.transactions where trip_expense_id = pg_temp.id('e000', 50)), 2, 'premessa: il secondo utente ha un viaggio');
select lives_ok($$ delete from auth.users where id = pg_temp.id('a000', 2) $$, 'un utente con un viaggio si elimina anche dalla console');

select * from finish();
rollback;
