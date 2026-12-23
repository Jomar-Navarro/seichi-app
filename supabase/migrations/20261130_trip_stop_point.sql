-- ============================================================================
-- 20261130 — Dove sta una tappa sulla mappa (#320)
-- ============================================================================
-- Tre colonne su `trip_stops`: il punto (`latitude`, `longitude`) e la sigla del suo paese.
-- Il punto lo sceglie chi scrive la tappa, dai risultati di una ricerca: il nome da solo non
-- basta, perché «Osaka» è una città del Giappone e anche un paese della Virginia.
--
-- NULL vuol dire «non è sulla mappa», e non c'è un default: 0, 0 è un punto vero, in mezzo
-- al golfo di Guinea. Una tappa senza punto («In volo») resta nell'elenco come prima, e per
-- questo la migration non prova a indovinare i punti di quelle che ci sono già.
--
-- Cinque decimali sono circa un metro: di più sarebbe precisione che una città non ha. Il
-- paese si tiene in sigla, perché il suo nome dipende dalla lingua di chi legge.
--
-- Ordine di deploy: QUESTO FILE PRIMA del codice. Quello nuovo legge le colonne, e senza non
-- aprirebbe più nessun viaggio; quello vecchio non le guarda.
--
-- Rieseguibile: `if not exists`, e i vincoli si tolgono per nome.
-- La controprova è `supabase/tests/tappe.test.sql`.
-- ============================================================================

do $$
begin
	if to_regclass('public.trip_stops') is null then
		raise exception 'STOP: manca la 20261128 (trip_stops).';
	end if;
end $$;

alter table public.trip_stops
	add column if not exists latitude numeric(7, 5),
	add column if not exists longitude numeric(8, 5),
	add column if not exists country varchar(2);

-- Mezzo punto non è un punto: o tutti e due i numeri, o nessuno.
alter table public.trip_stops drop constraint if exists trip_stops_point_check;
alter table public.trip_stops add constraint trip_stops_point_check check (
	(latitude is null) = (longitude is null)
	and (latitude is null or latitude between -90 and 90)
	and (longitude is null or longitude between -180 and 180)
);

-- Il paese descrive il punto, e senza non dice niente. Può mancare: un'isola contesa non ne ha uno.
alter table public.trip_stops drop constraint if exists trip_stops_country_check;
alter table public.trip_stops add constraint trip_stops_country_check
	check (country is null or (country ~ '^[A-Z]{2}$' and latitude is not null));

comment on column public.trip_stops.latitude is 'Il punto sulla mappa, insieme a longitude. NULL = la tappa non è sulla mappa.';
comment on column public.trip_stops.longitude is 'Il punto sulla mappa, insieme a latitude. NULL = la tappa non è sulla mappa.';
comment on column public.trip_stops.country is 'La sigla del paese del punto (ISO 3166-1, due lettere). NULL = non si sa, o non c''è un punto.';
