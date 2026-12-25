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
/** Una ricerca andata male si dimentica: tornando alle stesse parole si rifà. */
const unlessFailed = (last: Found | null) => (last?.failed ? null : last);

/**
 * Una voce è il suo posto e non la sua riga: se la risposta cambia ciò che le sta intorno, l'evidenza
 * resta su di lei; e un dito già giù, al rilascio su un'altra voce, non sceglie niente.
 */
const keyOf = (place: Place) => `${place.name} ${place.latitude} ${place.longitude}`;
const AS_IS = "così";

/**
 * «Dove» (#320): si scrive un posto e lo si sceglie fra quelli trovati, che gli danno un punto sulla
 * mappa. Restano buone anche le parole scritte e basta: «Casa di Anna» sta nell'elenco e non sulla
 * mappa. ⚠️ Cambiare il testo toglie il punto: resterebbe quello del posto di prima.
 *
 * I risultati stanno nel foglio, sotto il campo, e non in una tendina: sul telefono la tastiera
 * lascia poco spazio, e una tendina coprirebbe le date.
 *
 * Con `known` è un capo di un volo (#340): a campo vuoto propone quei posti, e non parla della mappa,
 * dove i voli non ci sono.
 */
export default function TripPlaceField({
	value,
	onChange,
	error,
	label,
	known,
}: {
	value: Spot;
	onChange: (next: Spot) => void;
	error?: string;
	/** Di norma «Dove». */
	label?: string;
	known?: readonly Spot[];
}) {
	const { t, locale } = useI18n();
	const words = t.trips.stops.search;
	const name = label ?? t.trips.stops.place;
	const ids = useId();
	const root = useRef<HTMLDivElement>(null);
	const [open, setOpen] = useState(false);
	const [active, setActive] = useState<string | null>(null);
	const [found, setFound] = useState<Found | null>(null);
	/** Quante volte si è tornati nell'app con la ricerca aperta. */
	const [returns, setReturns] = useState(0);

	const query = value.place.trim();
	const searching = open && query.length >= PLACE_QUERY_MIN && !error;
	const picks = open && known && query.length < PLACE_QUERY_MIN ? known.filter((spot) => spot.place.toLowerCase().startsWith(query.toLowerCase())) : [];
	/** C'è una lista sotto il campo: i posti trovati, o quelli del viaggio. */
	const listed = searching || picks.length > 0;
	const answered = found?.query === query;
	// Finché non arriva la risposta nuova resta ciò che va ancora bene: la lista non lampeggia a ogni
	// lettera, e sotto il dito non c'è un posto di una ricerca diversa.
	const places = !searching || !found ? [] : answered ? found.places : found.places.filter((place) => stillFits(place, query));
	/** I posti, e in fondo le parole così come sono. */
	const keys = searching ? [...places.map(keyOf), AS_IS] : picks.map((spot) => `${spot.place} ${spot.latitude} ${spot.longitude}`);
	const at = active === null ? -1 : keys.indexOf(active);

	useEffect(() => {
		if (!searching || answered) return;
		const request = new AbortController();
		const timer = setTimeout(() => {
			searchPlaces(query, locale, request.signal)
				.then((places) => setFound({ query, places, failed: false }))
				.catch((error: unknown) => {
					// Superata da altre lettere, o davvero muta: la seconda si dice, e il testo resta buono.
					if (request.signal.aborted) return;
					logClientError("[posti]", error);
					setFound({ query, places: [], failed: true });
				});
		}, PLACE_WAIT_MS);
		return () => {
			clearTimeout(timer);
			request.abort();
		};
	}, [searching, answered, query, locale, returns]);

	// In secondo piano una richiesta muore, o scade senza che la rete c'entri: tornando si rifà.
	useEffect(() => {
		if (!searching) return;
		const back = () => {
			if (document.hidden) return;
			setFound(unlessFailed);
			setReturns((n) => n + 1);
		};
		document.addEventListener("visibilitychange", back);
		return () => document.removeEventListener("visibilitychange", back);
	}, [searching]);

	const close = () => {
		setOpen(false);
		setActive(null);
		setFound(unlessFailed);
	};
	useDismissLayer(listed, close);

	// ⚠️ Un tocco altrove toglie il fuoco PRIMA di arrivare: chiudendo subito, ciò che sta sotto
	// sale di qualche riga e il tocco va a vuoto. Si chiude quando è arrivato.
	const press = useRef<"up" | "down" | "left">("up");
	useEffect(() => {
		if (!listed) return;
		const down = () => {
			// Un trascinamento può finire senza `mouseup`: chi doveva chiudere chiude al clic dopo.
			if (press.current !== "left") press.current = "down";
		};
		// Il clic segue `mouseup` nello stesso compito.
		const up = () =>
			setTimeout(() => {
				if (press.current === "left") {
					setOpen(false);
					setActive(null);
					setFound(unlessFailed);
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
	}, [listed]);

	const pick = (index: number) => {
		if (!searching) {
			onChange(picks[index]);
			close();
			return;
		}
		const place = places[index];
		// L'ultima voce sono le parole e basta: anche il punto di prima se ne va.
		onChange(place ? { place: place.name, latitude: place.latitude, longitude: place.longitude, country: place.country } : { place: value.place, latitude: null, longitude: null, country: null });
		close();
	};
	const onKeyDown = (event: KeyboardEvent) => {
		// 229: Safari manda l'Invio che conferma i caratteri giapponesi e cinesi quando la composizione è già finita.
		if (event.nativeEvent.isComposing || event.keyCode === 229) return;
		if (event.key === "ArrowDown" || event.key === "ArrowUp") {
			event.preventDefault();
			if (keys.length === 0) setOpen(true);
			else setActive(keys[(at + (event.key === "ArrowDown" ? 1 : at < 0 ? 0 : -1) + keys.length) % keys.length]);
		} else if (event.key === "Enter" && listed) {
			event.preventDefault();
			if (at >= 0) pick(at);
			else close();
		}
	};

	const country = countryName(value.country, locale);
	const hint =
		searching || query === "" || error || known
			? undefined
			: value.latitude === null
				? words.offMap
				: country
					? fill(words.onMap, { country })
					: words.onMapPlain;
	const optionId = (index: number) => `${ids}-${index}`;
	const row = (index: number, icon: ReactNode, name: string, detail: string) => (
		<li
			key={keys[index]}
			id={optionId(index)}
			role="option"
			aria-selected={index === at}
			onClick={() => pick(index)}
			className={`min-h-14 flex items-center gap-3.5 px-4 text-left cursor-pointer active:bg-line ${index === at ? "bg-line" : "pointer-fine:hover:bg-line"}`}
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
				label={name}
				placeholder={t.trips.stops.placeHint}
				leading={value.latitude === null ? <Search size={20} strokeWidth={1.5} aria-hidden /> : <MapPin size={20} strokeWidth={1.5} aria-hidden />}
				value={value.place}
				onChange={(event) => {
					onChange({ place: event.target.value, latitude: null, longitude: null, country: null });
					setOpen(true);
					setActive(null);
					setFound(unlessFailed);
				}}
				onFocus={() => value.latitude === null && setOpen(true)}
				onClick={() => value.latitude === null && setOpen(true)}
				onKeyDown={onKeyDown}
				error={error}
				hint={hint}
				role="combobox"
				aria-expanded={listed}
				aria-controls={listed ? `${ids}-list` : undefined}
				aria-autocomplete="list"
				aria-activedescendant={at >= 0 ? optionId(at) : undefined}
				autoComplete="off"
				autoCorrect="off"
				spellCheck={false}
			/>
			{picks.length > 0 && (
				<div onMouseDown={(event) => event.preventDefault()} className="mt-2 [--text-muted:var(--text-secondary)] surface-selected rounded-inner overflow-hidden">
					<p id={`${ids}-known`} className="px-4 pt-3 pb-1 text-caption font-normal text-muted">
						{t.trips.flights.known}
					</p>
					<ul id={`${ids}-list`} role="listbox" aria-labelledby={`${ids}-known`}>
						{picks.map((spot, index) => (
							<li
								key={keys[index]}
								id={optionId(index)}
								role="option"
								aria-selected={index === at}
								onClick={() => pick(index)}
								className={`h-13 flex items-center gap-3.5 px-4 text-left cursor-pointer active:bg-line ${index === at ? "bg-line" : "pointer-fine:hover:bg-line"}`}
							>
								<MapPin size={20} strokeWidth={1.5} aria-hidden className="shrink-0 text-muted" />
								<span className={`flex-1 min-w-0 self-stretch flex items-center gap-3 ${index > 0 ? "border-t border-line" : ""}`}>
									<span className="flex-1 min-w-0 text-body font-medium truncate">{spot.place}</span>
									<span className="shrink-0 max-w-[45%] text-note text-muted truncate">{countryName(spot.country, locale)}</span>
								</span>
							</li>
						))}
					</ul>
				</div>
			)}
			{searching && (
				// Il fuoco resta nel campo: toccando una voce la tastiera non deve chiudersi e la pagina non deve saltare.
				// Su questo fondo le parole tenui non si leggerebbero (3,7:1 sulla voce attiva): qui sono più scure.
				<div onMouseDown={(event) => event.preventDefault()} className="mt-2 [--text-muted:var(--text-secondary)] surface-selected rounded-inner overflow-hidden">
					{answered && places.length === 0 && (
						<p className="px-4 pt-3 pb-1 text-note text-muted">{found.failed ? words.failed : words.none}</p>
					)}
					<ul id={`${ids}-list`} role="listbox" aria-label={name}>
						{places.map((place, i) =>
							row(
								i,
								<MapPin size={20} strokeWidth={1.5} />,
								place.name,
								[place.region, countryName(place.country, locale)].filter(Boolean).join(", "),
							),
						)}
						{row(places.length, <TextAlignStart size={20} strokeWidth={1.5} />, fill(words.asIs, { text: query }), words.asIsHint)}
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
