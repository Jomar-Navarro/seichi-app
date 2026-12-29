"use client";

import { BusFront, Car, Footprints, Plane, Ship, TrainFront, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { part } from "@/components/UI/stops-motion";
import { fill, plural } from "@/lib/i18n/format";
import { tripDates } from "@/lib/trip-money";
import { nightNumber, nightsOf, STOP_MODES, type StopMode, type TripStop } from "@/lib/trip-stops";
import { useI18n } from "./I18nProvider";

/**
 * L'elenco e la mappa (#320). Nel codice viene prima l'elenco, che dice tutto e sul computer sta a
 * sinistra; sul telefono la mappa gli passa davanti.
 */
export function TripStopsFrame({ gap = "gap-4", children: [list, map] }: { gap?: string; children: [list: ReactNode, map: ReactNode] }) {
	return (
		<div className={`${map ? "mt-5" : "mt-6"} xl:mt-6 flex flex-col ${gap} xl:has-data-trip-map:grid xl:grid-cols-[minmax(0,1fr)_minmax(0,1.45fr)] xl:gap-8 xl:items-start`}>
			<div className="min-w-0">{list}</div>
			{map && <div className="min-w-0 max-xl:order-first xl:h-full">{map}</div>}
		</div>
	);
}

/**
 * Il numero di una tappa, pieno dove si è oggi (#319). Il segno è sempre accompagnato da parole.
 * Il pieno e la cifra stanno su strati loro: cambiando città l'inchiostro si muove, la cifra no (#326).
 */
export function StopNumber({ n, today }: { n: number; today: boolean }) {
	return (
		<span
			{...part("number")}
			className={`relative isolate w-7 h-7 shrink-0 flex items-center justify-center rounded-full text-note font-semibold tabular-nums ${
				today ? "text-cta-text" : "text-foreground shadow-[inset_0_0_0_1.5px_var(--line-strong)]"
			}`}
		>
			{today && <span {...part("fill")} className="absolute inset-0 rounded-full bg-cta" />}
			<span {...part("digit")} className="relative">
				{n}
			</span>
		</span>
	);
}

const MODE_ICONS: Record<StopMode, LucideIcon> = {
	treno: TrainFront,
	aereo: Plane,
	autobus: BusFront,
	auto: Car,
	traghetto: Ship,
	piedi: Footprints,
};

export function ModeIcon({ mode, size }: { mode: StopMode; size: number }) {
	const Icon = MODE_ICONS[mode];
	return <Icon size={size} strokeWidth={1.5} aria-hidden />;
}

/**
 * Il mezzo con cui si arriva (#326): sei segni, e quello scelto dice il suo nome. Toccarlo di
 * nuovo lo toglie: «non detto» è una risposta, e per questo sono bottoni con `aria-pressed` e
 * non un gruppo di radio, da cui non si esce.
 *
 * La riga scorre: su un telefono stretto il nome allarga la scelta, e l'ultimo segno esce dal bordo.
 */
export function ModePicker({ value, onChange }: { value: StopMode | null; onChange: (mode: StopMode | null) => void }) {
	const { t } = useI18n();
	return (
		<div role="group" aria-label={t.trips.stops.modes} className="-mx-5 px-5 py-0.5 flex gap-1.5 overflow-x-auto scrollbar-none">
			{STOP_MODES.map((mode) => {
				const selected = mode === value;
				return (
					<button
						key={mode}
						type="button"
						aria-pressed={selected}
						aria-label={t.trips.stops.mode[mode]}
						onClick={() => onChange(selected ? null : mode)}
						className={`shrink-0 h-11 min-w-11 flex items-center justify-center gap-2 rounded-full text-note cursor-pointer press-small focus-visible:outline-2 focus-visible:outline-foreground ${
							selected ? "pl-3 pr-3.5 surface-selected font-medium text-foreground" : "surface-stone text-muted"
						}`}
					>
						<ModeIcon mode={mode} size={20} />
						{selected && t.trips.stops.mode[mode]}
					</button>
				);
			})}
		</div>
	);
}

/** Le parole di una tappa, uguali nella pagina del viaggio, nell'elenco e nel suo pannello. */
export function useStopWords() {
	const { t, locale } = useI18n();
	return {
		/** «3–8 nov», per una riga: l'anno lo dice già la testata. */
		short: (stop: TripStop) => tripDates(stop.start_date, stop.end_date, locale, null, "short"),
		/** «In treno · la mattina»: il mezzo, ciò che si è scritto, o tutti e due. */
		arrival: (stop: TripStop) =>
			[stop.arrival_mode && t.trips.stops.byMode[stop.arrival_mode], stop.arrival].filter(Boolean).join(" · "),
		/** «5 notti», «in giornata». */
		nights: (stop: TripStop) => {
			const nights = nightsOf(stop);
			return nights === 0 ? t.trips.stops.dayTrip : plural(t.trips.stops.nights, nights, locale);
		},
		/** Dove si è oggi: «notte 3 di 5», o che è l'ultimo giorno. */
		tonight: (stop: TripStop, day: string) => {
			const nights = nightsOf(stop);
			if (nights === 0) return t.trips.stops.dayTrip;
			const n = nightNumber(stop, day);
			return n === null ? t.trips.stops.leaving : fill(t.trips.stops.night, { n, total: nights });
		},
	};
}
