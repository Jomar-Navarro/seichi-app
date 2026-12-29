"use client";

import { SortGrip, SortRow } from "@/components/UI/SortRow";
import { useSortable } from "@/components/UI/useSortable";
import { capitalize } from "@/lib/i18n/format";
import { moveItem } from "@/lib/reorder";
import { dayRowAbove, dropSight, orderRows, type TripSight } from "@/lib/trip-sights";
import type { TripStop } from "@/lib/trip-stops";
import { useI18n } from "./I18nProvider";
import { TripPanel } from "./TripPieces";
import { useSightWords, type SightActions } from "./TripSightPieces";
import { TaskProblems } from "./TripTaskRows";

const keyOfDay = (day: string | null) => `giorno-${day}`;

/**
 * «Riordina i posti» (#378): un elenco solo, dove i giorni sono righe che restano ferme e un posto
 * prende quello che ha sopra. Si salva al rilascio, come i promemoria: qui non si tocca nient'altro.
 */
export default function TripSightsOrder({ stop, sights, actions, onClose }: { stop: TripStop; sights: readonly TripSight[]; actions: SightActions; onClose: () => void }) {
	const { t } = useI18n();
	const words = useSightWords();
	const labels = t.trips.sights.order;
	const rows = orderRows(stop, sights);
	const { list, over, grip } = useSortable(
		rows.map((row) => ("sight" in row ? row.sight.id : keyOfDay(row.day))),
		(from, to) => {
			const move = dropSight(rows, from, to);
			if (move) actions.arrange(stop, sights, move);
		},
		// Sopra il primo giorno non c'è niente.
		1,
	);
	/** Il giorno in cui cadrebbe il posto alzato. */
	const after = over && moveItem(rows, over.from, over.to);
	const target = after && after[dayRowAbove(after, over.to)];

	return (
		<TripPanel title={labels.title} subtitle={labels.hint} onClose={onClose}>
			<div ref={list} className="mt-3 shrink-0">
				<div className="surface-stone rounded-card pt-1 pb-3.5">
					{rows.map((row, i) =>
						"sight" in row ? (
							<SortRow key={row.sight.id} id={row.sight.id} className="flex items-center min-h-12 pl-5 pr-2">
								<span className="flex-1 min-w-0 py-1 text-body wrap-break-word">{row.sight.name}</span>
								<SortGrip name={row.sight.name} {...grip(i)} />
							</SortRow>
						) : (
							<SortRow key={keyOfDay(row.day)} id={keyOfDay(row.day)}>
								{i > 0 && <span aria-hidden className="absolute top-0 inset-x-0 h-px bg-line transition-opacity motion-reduce:transition-none in-data-sorting:opacity-0" />}
								<p
									className={`flex justify-between gap-3 px-5 pt-3.5 pb-0.5 text-caption font-medium tabular-nums transition-colors motion-reduce:transition-none ${
										row === target ? "text-foreground" : "text-muted"
									}`}
								>
									<span>{row.day === null ? t.trips.sights.undecided : capitalize(words.date(row.day))}</span>
									<span aria-hidden className={row === target ? "" : "invisible"}>
										{labels.here}
									</span>
								</p>
							</SortRow>
						),
					)}
				</div>
			</div>
			<TaskProblems actions={actions} className="mt-5" />
		</TripPanel>
	);
}
