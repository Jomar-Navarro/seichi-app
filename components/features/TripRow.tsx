"use client";

import { ListRow } from "@/components/UI/List";
import { formatMoney } from "@/lib/i18n/format";
import { PlaneIcon } from "@/lib/seichi-icons";
import { tripDates } from "@/lib/trip-money";
import type { TripSummary } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { useClientToday } from "./useClientNow";

/**
 * Un viaggio in un elenco (`/viaggi`, Conti): nome, date, la mia posizione. La direzione la
 * dicono le parole sotto la cifra, mai il segno né il colore.
 */
export default function TripRow({ trip, current = false }: { trip: TripSummary; current?: boolean }) {
	const { t, locale, currency } = useI18n();
	const today = useClientToday();

	return (
		<ListRow
			href={`/viaggi/${trip.id}`}
			current={current}
			tone="neutral"
			icon={<PlaneIcon size={22} strokeWidth={1.5} className={trip.closed ? undefined : "text-ao"} />}
			title={trip.name}
			subtitle={tripDates(trip.start_date, trip.end_date, locale, today)}
			amount={
				trip.balance === 0 ? (
					// Chiuso vuol dire pari per tutti; aperto lo so solo di me.
					<span className="text-note font-normal text-muted">{trip.closed ? t.trips.even : t.trips.meEven}</span>
				) : (
					formatMoney(Math.abs(trip.balance), { locale, currency, decimals: 2 })
				)
			}
			amountNote={trip.balance === 0 ? undefined : trip.balance < 0 ? t.trips.oweShort : t.trips.owedShort}
		/>
	);
}
