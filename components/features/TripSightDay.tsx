"use client";

import { useId, useRef, type ReactNode } from "react";
import Chip from "@/components/UI/Chip";
import { focusAfter } from "@/components/UI/focus-after";
import { StoneGroup } from "@/components/UI/Surface";
import { capitalize, fill } from "@/lib/i18n/format";
import { dayEvent, sendSight, sightsOn, stopDays, type TripSight } from "@/lib/trip-sights";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { TripPanel } from "./TripPieces";
import { AddSight, useSightWords, type SightActions } from "./TripSightPieces";
import { TaskProblems } from "./TripTaskRows";

/** Un giorno (#378): i suoi posti, uno nuovo da scrivere, e quelli da decidere, che un tocco mette qui. */
export default function TripSightDay({
	trip,
	index,
	sights,
	day,
	today,
	actions,
	row,
	onClose,
}: {
	trip: Trip;
	index: number;
	/** Tutti quelli della tappa. */
	sights: readonly TripSight[];
	day: string;
	today: string;
	actions: SightActions;
	row: (sight: TripSight) => ReactNode;
	onClose: () => void;
}) {
	const { t } = useI18n();
	const words = useSightWords();
	const labelId = useId();
	const root = useRef<HTMLDivElement>(null);
	const stop = trip.stops[index];
	const undecided = sightsOn(stop, sights, null);
	const event = dayEvent(trip.stops, index, day, today);
	const n = stopDays(stop).indexOf(day) + 1;

	/** Il chip toccato sparisce: con la tastiera il fuoco passa al prossimo, o al campo se era l'ultimo. */
	function pick(sight: TripSight, chip: HTMLElement) {
		const send = () => actions.arrange(stop, sights, sendSight(sights, sight.id, day));
		if (chip !== document.activeElement) return send();
		const i = undecided.indexOf(sight);
		focusAfter(send, () => {
			const chips = root.current?.querySelectorAll<HTMLElement>("[data-undecided]");
			return chips?.[Math.min(i, chips.length - 1)] ?? root.current;
		});
	}

	return (
		<TripPanel
			title={capitalize(words.date(day))}
			subtitle={[fill(t.trips.sights.dayAt, { n, place: stop.place }), event && words.event(event)].filter(Boolean).join(" · ")}
			onClose={onClose}
		>
			<div ref={root} tabIndex={-1} role="group" aria-label={capitalize(words.date(day))} className="mt-3 shrink-0 flex flex-col gap-5 outline-none">
				<StoneGroup divider="number" className="py-1">
					{sightsOn(stop, sights, day).map((sight) => (
						<div key={sight.id}>{row(sight)}</div>
					))}
					<AddSight key="add" onAdd={(text) => actions.add(text, stop, day)} />
				</StoneGroup>
				<TaskProblems actions={actions} />
				{undecided.length > 0 && (
					<div role="group" aria-labelledby={labelId}>
						<p id={labelId} className="mb-1 text-note font-medium">
							{t.trips.sights.undecided}
						</p>
						<div className="flex flex-wrap gap-x-2">
							{undecided.map((sight) => (
								<Chip
									key={sight.id}
									data-undecided=""
									// Il tocco non toglie il fuoco dal campo: la tastiera del telefono resta su, e la riga dov'è.
									onMouseDown={(e) => e.preventDefault()}
									onClick={(e) => pick(sight, e.currentTarget)}
									className="max-w-full"
								>
									<span className="truncate">{sight.name}</span>
								</Chip>
							))}
						</div>
					</div>
				)}
			</div>
		</TripPanel>
	);
}
