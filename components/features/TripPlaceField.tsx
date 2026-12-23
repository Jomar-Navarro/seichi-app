"use client";

import { MapPin, Search, TextAlignStart } from "lucide-react";
import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Field from "@/components/UI/Field";
import { useDismissLayer } from "@/components/UI/useDialog";
import { fill, plural } from "@/lib/i18n/format";
import { logClientError } from "@/lib/client-errors";
import { countryName, PLACE_QUERY_MIN, PLACE_WAIT_MS, searchPlaces, stillFits, type Place } from "@/lib/places";
import type { TripStop } from "@/lib/trip-stops";
import { useI18n } from "./I18nProvider";

export type Spot = Pick<TripStop, "place" | "latitude" | "longitude" | "country">;

/** L'ultima risposta, e a che parole rispondeva. */
interface Found {
	query: string;
	places: Place[];
	failed: boolean;
}

/**
 * «Dove» (#320): si scrive un posto e lo si sceglie fra quelli trovati, che gli danno un punto sulla
 * mappa. Restano buone anche le parole scritte e basta: «Casa di Anna» sta nell'elenco e non sulla
 * mappa. ⚠️ Cambiare il testo toglie il punto: resterebbe quello del posto di prima.
 *
 * I risultati stanno nel foglio, sotto il campo, e non in una tendina: sul telefono la tastiera
 * lascia poco spazio, e una tendina coprirebbe le date.
 */
export default function TripPlaceField({ value, onChange, error }: { value: Spot; onChange: (next: Spot) => void; error?: string }) {
	const { t, locale } = useI18n();
	const words = t.trips.stops.search;
	const ids = useId();
	const root = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState(-1);
	const [found, setFound] = useState<Found | null>(null);

	const query = value.place.trim();
	const searching = open && query.length >= PLACE_QUERY_MIN && !error;
	const answered = found?.query === query;
	// Finché non arriva la risposta nuova resta ciò che va ancora bene: la lista non lampeggia a ogni
	// lettera, e sotto il dito non c'è un posto di una ricerca diversa.
	const places = !searching || !found ? [] : answered ? found.places : found.places.filter((place) => stillFits(place, query));

	useEffect(() => {
		if (!searching || answered) return;
		const request = new AbortController();
		const timer = setTimeout(() => {
			const answer = (places: Place[], failed: boolean) => {
				setFound({ query, places, failed });
				// La riga evidenziata è di prima: al suo posto adesso può esserci altro.
				setActive(-1);
			};
			searchPlaces(query, locale, request.signal)
				.then((result) => answer(result, false))
				.catch((error: unknown) => {
					// Superata da altre lettere, o davvero muta: la seconda si dice, e il testo resta buono.
					if (request.signal.aborted) return;
					logClientError("[posti]", error);
					answer([], true);
				});
		}, PLACE_WAIT_MS);
		return () => {
			clearTimeout(timer);
			request.abort();
		};
	}, [searching, answered, query, locale]);

	const close = () => {
		setOpen(false);
		setActive(-1);
		// Una ricerca andata male si rifà tornando nel campo, senza dover cambiare le parole.
		setFound((last) => (last?.failed ? null : last));
	};
	useDismissLayer(searching, close);

	// ⚠️ Un tocco altrove toglie il fuoco PRIMA di arrivare: chiudendo subito, ciò che sta sotto
	// sale di qualche riga e il tocco va a vuoto. Si chiude quando è arrivato.
	const press = useRef<"up" | "down" | "left">("up");
	useEffect(() => {
		if (!searching) return;
		const down = () => {
			// Un trascinamento può finire senza `mouseup`: chi doveva chiudere chiude al clic dopo.
			if (press.current !== "left") press.current = "down";
		};
		// Il clic segue `mouseup` nello stesso compito.
		const up = () =>
			setTimeout(() => {
				if (press.current === "left") {
					setOpen(false);
					setActive(-1);
					setFound((last) => (last?.failed ? null : last));
				}
				press.current = "up";
			});
		window.addEventListener("mousedown", down, true);
		window.addEventListener("mouseup", up, true);
		return () => {
			press.current = "up";
			window.removeEventListener("mousedown", down, true);
			window.removeEventListener("mouseup", up, true);
		};
	}, [searching]);

	const pick = (index: number) => {
		const place = places[index];
		// L'ultima voce sono le parole e basta: anche il punto di prima se ne va.
		onChange(place ? { place: place.name, latitude: place.latitude, longitude: place.longitude, country: place.country } : { place: value.place, latitude: null, longitude: null, country: null });
		close();
	};
	/** I posti, e in fondo le parole così come sono. */
	const options = searching ? places.length + 1 : 0;
	const onKeyDown = (event: KeyboardEvent) => {
		// 229: Safari manda l'Invio che conferma i caratteri giapponesi e cinesi quando la composizione è già finita.
		if (event.nativeEvent.isComposing || event.keyCode === 229) return;
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			if (options === 0) setOpen(true);
			else setActive((active + (event.key === "ArrowDown" ? 1 : active < 0 ? 0 : -1) + options) % options);
		} else if (event.key === "Enter" && searching) {
			event.preventDefault();
			if (active >= 0) pick(active);
			else close();
		}
	};

	const country = countryName(value.country, locale);
	const hint =
		searching || query === "" || error
			? undefined
			: value.latitude === null
				? words.offMap
				: country
					? fill(words.onMap, { country })
					: words.onMapPlain;
	const optionId = (index: number) => `${ids}-${index}`;
	// `key` è il posto e non la riga: se la risposta arriva col dito giù, al rilascio lì sotto c'è altro
	// e il tocco non sceglie niente. Con la riga sceglierebbe ciò che ne ha preso il posto.
	const row = (index: number, key: string, icon: ReactNode, name: string, detail: string) => (
		<li
			key={key}
			id={optionId(index)}
			role="option"
			aria-selected={index === active}
			onClick={() => pick(index)}
			className={`min-h-14 flex items-center gap-3.5 px-4 text-left cursor-pointer active:bg-line ${index === active ? "bg-line" : "pointer-fine:hover:bg-line"}`}
		>
			<span aria-hidden className="shrink-0 text-muted">
				{icon}
			</span>
			<span className={`flex-1 min-w-0 self-stretch flex flex-col justify-center py-2 ${index > 0 ? "border-t border-line" : ""}`}>
				<span className="text-body font-medium break-words">{name}</span>
				<span className="text-note text-muted break-words">{detail}</span>
			</span>
		</li>
	);

	return (
		<div
			ref={root}
			onBlur={(event) => {
				if (root.current?.contains(event.relatedTarget)) return;
				if (press.current === "up") close();
				else press.current = "left";
			}}
		>
			<Field
				label={t.trips.stops.place}
				placeholder={t.trips.stops.placeHint}
				leading={value.latitude === null ? <Search size={20} strokeWidth={1.5} aria-hidden /> : <MapPin size={20} strokeWidth={1.5} aria-hidden />}
				value={value.place}
				onChange={(event) => {
					onChange({ place: event.target.value, latitude: null, longitude: null, country: null });
					setOpen(true);
					setActive(-1);
				}}
				onFocus={() => value.latitude === null && setOpen(true)}
				onClick={() => value.latitude === null && setOpen(true)}
				onKeyDown={onKeyDown}
				error={error}
				hint={hint}
				role="combobox"
				aria-expanded={searching}
				aria-controls={searching ? `${ids}-list` : undefined}
				aria-autocomplete="list"
				aria-activedescendant={active >= 0 && active < options ? optionId(active) : undefined}
				autoComplete="off"
				autoCorrect="off"
				spellCheck={false}
			/>
			{searching && (
				// Il fuoco resta nel campo: toccando una voce la tastiera non deve chiudersi e la pagina non deve saltare.
				// Su questo fondo le parole tenui non si leggerebbero (3,7:1 sulla voce attiva): qui sono più scure.
				<div onMouseDown={(event) => event.preventDefault()} className="mt-2 [--text-muted:var(--text-secondary)] surface-selected rounded-inner overflow-hidden">
					{answered && places.length === 0 && (
						<p className="px-4 pt-3 pb-1 text-note text-muted">{found.failed ? words.failed : words.none}</p>
					)}
					<ul id={`${ids}-list`} role="listbox" aria-label={t.trips.stops.place}>
						{places.map((place, i) =>
							row(
								i,
								`${place.name} ${place.latitude} ${place.longitude}`,
								<MapPin size={20} strokeWidth={1.5} />,
								place.name,
								[place.region, countryName(place.country, locale)].filter(Boolean).join(", "),
							),
						)}
						{row(places.length, "così", <TextAlignStart size={20} strokeWidth={1.5} />, fill(words.asIs, { text: query }), words.asIsHint)}
					</ul>
					<p className="px-4 py-2 border-t border-line text-caption font-normal text-muted">
						<Credit text={words.source} />
					</p>
				</div>
			)}
			<p role="status" className="sr-only">
				{searching && answered && (found.failed ? words.failed : found.places.length === 0 ? words.none : plural(words.found, found.places.length, locale))}
			</p>
		</div>
	);
}

const SERVICE = { "{service}": ["Open-Meteo", "https://open-meteo.com"], "{data}": ["GeoNames", "https://www.geonames.org"] } as const;

/** «Ricerca Open-Meteo · dati GeoNames», con i due nomi che portano a chi sono: è la condizione per usarli (CC BY 4.0). */
function Credit({ text }: { text: string }) {
	return text.split(/(\{service\}|\{data\})/).map((piece) => {
		if (piece !== "{service}" && piece !== "{data}") return piece;
		const [name, href] = SERVICE[piece];
		return (
			<a key={piece} href={href} target="_blank" rel="noopener noreferrer" className="hover:underline focus-visible:underline">
				{name}
			</a>
		);
	});
}
