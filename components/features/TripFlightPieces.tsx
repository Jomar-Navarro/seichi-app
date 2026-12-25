"use client";

import { Plane } from "lucide-react";
import { part } from "@/components/UI/stops-motion";
import { durationLabel, flightTimes, flightTitle, flightWhen, layoverLabel, layoverNote, shortDay } from "@/lib/flight-words";
import type { flightsAround, TripFlight } from "@/lib/trip-flights";
import { useI18n } from "./I18nProvider";

/** Il segno di un volo (#340), al posto del numero di una tappa: pieno quando è lui che si prende adesso. */
export function FlightMark({ current }: { current: boolean }) {
	return (
		<span
			{...part("number")}
			className={`w-7 h-7 shrink-0 flex items-center justify-center rounded-full ${current ? "bg-cta text-cta-text" : "text-foreground"}`}
		>
			<Plane size={current ? 16 : 20} strokeWidth={current ? 1.75 : 1.5} aria-hidden />
		</span>
	);
}

/** Le parole di un volo, uguali nella pagina del viaggio, nell'elenco e nel suo pannello. */
export function useFlightWords() {
	const { t, locale } = useI18n();
	return {
		title: flightTitle,
		/** «10:35–14:55», «17:30–13:40 del 3 nov». */
		times: (flight: TripFlight) => flightTimes(flight, t, locale),
		/** «2 novembre, 10:35–14:55». */
		when: (flight: TripFlight) => flightWhen(flight, t, locale),
		/** «2 nov». */
		day: (iso: string) => shortDay(iso, locale),
		/** «2 h 35 min». */
		duration: (minutes: number) => durationLabel(minutes, t),
		/** «Scalo di 2 h 35 min». */
		layover: (minutes: number) => layoverLabel(minutes, t),
		/** «Scalo di 2 h 35 min, poi AY73 per Tokyo.» */
		layoverNote: (flight: TripFlight, around: ReturnType<typeof flightsAround>) => layoverNote(flight, around, t),
	};
}
