-- ============================================================================
-- 20261205 — Dove sta un posto da vedere sulla mappa (#378)
-- ============================================================================
-- Due colonne su `trip_sights`: il punto (`latitude`, `longitude`), scelto da chi scrive fra quelli
-- trovati cercando. Il nome da solo non basta: «Yanaka» è un quartiere in tre città diverse.
--
-- NULL vuol dire «non è sulla mappa», e non c'è un default: 0, 0 è un punto vero. Un posto senza
-- punto resta nell'elenco come prima, e la migration non indovina quelli dei posti che ci sono già.
--
-- Il paese, che una tappa ha, qui non serve: è quello della città. Cinque decimali, come le tappe:
-- circa un metro.
--
-- Le policy, la guardia dei viaggi chiusi e quella dei giorni (`20261204`) valgono già: la prima
-- guarda ogni modifica, la seconda solo `day` e `stop_id`.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Quello nuovo legge le colonne, e senza non
-- aprirebbe più nessun viaggio; quello vecchio non le guarda.
--
-- Rieseguibile: `if not exists`, e il vincolo si toglie per nome.
-- La controprova è `supabase/tests/posti.test.sql`.
-- ============================================================================

do $$
begin
	if to_regclass('public.trip_sights') is null then
		raise exception 'STOP: manca la 20261204 (trip_sights).';
	end if;
end $$;

alter table public.trip_sights
	add column if not exists latitude numeric(7, 5),
	add column if not exists longitude numeric(8, 5);

-- Mezzo punto non è un punto: o tutti e due i numeri, o nessuno.
alter table public.trip_sights drop constraint if exists trip_sights_point_check;
alter table public.trip_sights add constraint trip_sights_point_check check (
	(latitude is null) = (longitude is null)
	and (latitude is null or latitude between -90 and 90)
	and (longitude is null or longitude between -180 and 180)
);

comment on column public.trip_sights.latitude is 'Il punto sulla mappa, insieme a longitude. NULL = il posto non è sulla mappa.';
comment on column public.trip_sights.longitude is 'Il punto sulla mappa, insieme a latitude. NULL = il posto non è sulla mappa.';
