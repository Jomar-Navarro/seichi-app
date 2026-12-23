-- ============================================================================
-- 20261129 — Con che mezzo si arriva in una tappa (#326)
-- ============================================================================
-- Una colonna sola: `trip_stops.arrival_mode`. Il testo libero `arrival` resta accanto, e
-- dice il resto («la mattina», «binario 14»).
--
-- NULL vuol dire «non detto», e non c'è un default: dal testo il mezzo non si ricava, e un
-- valore di partenza sarebbe un viaggio in treno che nessuno ha scritto.
--
-- L'elenco sta in un `check` come gli altri (`trip_tasks.kind`): un mezzo nuovo vuole la sua
-- icona e le sue parole nell'app, quindi una migration non è il passo che costa.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Quello nuovo legge la colonna, e senza non
-- aprirebbe più nessun viaggio; quello vecchio non la guarda.
--
-- Rieseguibile: `if not exists`, e il vincolo si toglie per nome.
-- La controprova è `supabase/tests/tappe.test.sql`.
-- ============================================================================

do $$
begin
	if to_regclass('public.trip_stops') is null then
		raise exception 'STOP: manca la 20261128 (trip_stops).';
	end if;
end $$;

alter table public.trip_stops add column if not exists arrival_mode varchar(10);

alter table public.trip_stops drop constraint if exists trip_stops_arrival_mode_check;
alter table public.trip_stops add constraint trip_stops_arrival_mode_check
	check (arrival_mode in ('treno', 'aereo', 'autobus', 'auto', 'traghetto', 'piedi'));

comment on column public.trip_stops.arrival_mode is
	'Il mezzo con cui si arriva qui: treno, aereo, autobus, auto, traghetto, piedi. NULL = non detto.';
