"use client";

import { ArrowUpRight } from "lucide-react";
import { useState } from "react";
import Button from "@/components/UI/Button";
import SegmentedControl from "@/components/UI/SegmentedControl";
import { fill } from "@/lib/i18n/format";
import { directionsHref, TRAVELS, travelBy, type StopMode, type Travel, type TripStop } from "@/lib/trip-stops";
import { useI18n } from "./I18nProvider";
import { ModeIcon } from "./TripStopPieces";

const ICONS: Record<Travel, StopMode> = { transit: "treno", driving: "auto", walking: "piedi" };

/**
 * Come andare da una tappa a quella dopo, in Google Maps (#320). Si parte dal mezzo scritto nella
 * tappa. ⚠️ Una `key` per tappa: il modo scelto è di quella strada, non della prossima.
 */
export default function TripDirections({ from, to }: { from: TripStop; to: TripStop }) {
	const { t } = useI18n();
	const words = t.trips.stops.directions;
	const [travel, setTravel] = useState(() => travelBy(to.arrival_mode));
	return (
		<div>
			<p className="mb-2 text-note font-medium wrap-break-word">{fill(words.from, { from: from.place, to: to.place })}</p>
			<SegmentedControl
				label={words.travel}
				options={TRAVELS.map((value) => ({ value, label: words.by[value], icon: <ModeIcon mode={ICONS[value]} size={18} /> }))}
				value={travel}
				onChange={setTravel}
			/>
			<Button href={directionsHref(from, to, travel)} external icon={<ArrowUpRight size={20} strokeWidth={1.75} aria-hidden />} className="mt-3 w-full">
				{words.open}
			</Button>
		</div>
	);
}
