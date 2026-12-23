"use client";

import { MapPin } from "lucide-react";
import CommandRow from "@/components/UI/CommandRow";
import { ListRow } from "@/components/UI/List";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { fill } from "@/lib/i18n/format";
import { currentStop, lodgingMissing, stopsInBrief } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { StopNumber, useStopWords } from "./TripStopPieces";

/**
 * Le tappe nella pagina del viaggio (#319): dove si è e dove si va dopo, con l'alloggio. È ciò
 * che si cerca appena scesi dal treno; il resto sta nella loro pagina.
 */
export default function TripStopsSection({ trip, day }: { trip: Trip; day: string }) {
	const { t } = useI18n();
	const words = useStopWords();
	const href = `/viaggi/${trip.id}/tappe`;
	const { stops } = trip;
	if (stops.length === 0 && trip.closed) return null;

	const now = trip.closed ? -1 : currentStop(stops, day);
	const brief = stopsInBrief(stops, day);
	return (
		<section aria-labelledby="trip-stops-title">
			<SectionTitle
				id="trip-stops-title"
				action={
					stops.length > 0 && (
						<TextAction href={href} className="-my-3">
							{stops.length > brief.length ? fill(t.trips.stops.seeAll, { n: stops.length }) : t.trips.stops.seeFew}
						</TextAction>
					)
				}
			>
				{t.trips.stops.title}
			</SectionTitle>
			{stops.length === 0 ? (
				<StoneGroup>
					<CommandRow
						icon={<MapPin size={22} strokeWidth={1.5} />}
						label={t.trips.stops.start}
						subtitle={t.trips.stops.startHint}
						trailing="page"
						href={href}
					/>
				</StoneGroup>
			) : (
				<StoneGroup divider="number">
					{brief.map((i) => {
						const stop = stops[i];
						const when = i === now ? t.trips.stops.today : now >= 0 ? t.trips.stops.next : null;
						const lodging = stop.lodging ?? (!trip.closed && lodgingMissing(stop, day) ? t.trips.stops.noLodging : null);
						return (
							<ListRow
								key={stop.id}
								tone="neutral"
								icon={<StopNumber n={i + 1} today={i === now} />}
								title={stop.place}
								subtitle={[when, lodging].filter(Boolean).join(" · ") || undefined}
								amount={<span className="font-normal">{words.short(stop)}</span>}
								href={href}
							/>
						);
					})}
				</StoneGroup>
			)}
		</section>
	);
}
