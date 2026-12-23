"use client";

import { fill, plural } from "@/lib/i18n/format";
import { tripDates } from "@/lib/trip-money";
import { nightNumber, nightsOf, type TripStop } from "@/lib/trip-stops";
import { useI18n } from "./I18nProvider";

/** Il numero di una tappa, pieno dove si è oggi (#319). Il segno è sempre accompagnato da parole. */
export function StopNumber({ n, today }: { n: number; today: boolean }) {
	return (
		<span
			className={`w-7 h-7 shrink-0 flex items-center justify-center rounded-full text-note font-semibold tabular-nums ${
				today ? "bg-cta text-cta-text" : "text-foreground shadow-[inset_0_0_0_1.5px_var(--line-strong)]"
			}`}
		>
			{n}
		</span>
	);
}

/** Le parole di una tappa, uguali nella pagina del viaggio, nell'elenco e nel suo pannello. */
export function useStopWords() {
	const { t, locale } = useI18n();
	return {
		/** «3–8 nov», per una riga: l'anno lo dice già la testata. */
		short: (stop: TripStop) => tripDates(stop.start_date, stop.end_date, locale, null, "short"),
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
