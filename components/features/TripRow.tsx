"use client";

import { ListRow } from "@/components/UI/List";
import { formatMoney } from "@/lib/i18n/format";
import { PlaneIcon } from "@/lib/seichi-icons";
import type { TripSummary } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { useTripDates } from "./TripPieces";

/**
 * Un viaggio in un elenco: nome, date e una cifra. In `/viaggi` è quella del vetro, quanto
 * resta da spendere (`show="budget"`); in Conti è la mia posizione, che sta nel saldo. Cosa
 * sia lo dicono le parole sotto, mai il segno né il colore.
 */
export default function TripRow({ trip, show }: { trip: TripSummary; show: "budget" | "position" }) {
	const { t, locale, currency } = useI18n();
	const dates = useTripDates();
	const money = (value: number) => formatMoney(Math.abs(value), { locale, currency, decimals: 2 });
	const left = trip.budget === null || trip.closed ? null : (Math.round(trip.budget * 100) - Math.round(trip.spent * 100)) / 100;
	const figure =
		show === "budget"
			? left === null
				? { amount: money(trip.spent), note: t.trips.budget.spentShort }
				: { amount: money(left), note: left < 0 ? t.trips.budget.overShort : t.trips.budget.leftShort }
			: trip.balance === 0
				? // Chiuso vuol dire pari per tutti; aperto lo so solo di me.
					{ amount: <span className="text-note font-normal text-muted">{trip.closed ? t.trips.even : t.trips.meEven}</span>, note: undefined }
				: { amount: money(trip.balance), note: trip.balance < 0 ? t.trips.oweShort : t.trips.owedShort };

	return (
		<ListRow
			href={`/viaggi/${trip.id}`}
			tone="neutral"
			icon={<PlaneIcon size={22} strokeWidth={1.5} className={trip.closed ? undefined : "text-ao"} />}
			title={trip.name}
			subtitle={dates(trip)}
			amount={figure.amount}
			amountNote={figure.note}
		/>
	);
}
