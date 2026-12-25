"use client";

import { useState, type ReactNode } from "react";
import { moveTripStops } from "@/app/(main)/viaggi/actions";
import { announce } from "@/components/UI/Announcer";
import { SortGrip, SortRow } from "@/components/UI/SortRow";
import { StoneGroup } from "@/components/UI/Surface";
import { useSortable } from "@/components/UI/useSortable";
import { fill, listNames } from "@/lib/i18n/format";
import { moveItem } from "@/lib/reorder";
import { orderStops, stopBlocks, stopMoves } from "@/lib/stops-order";
import type { TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { EntryFooter, TripPanel } from "./TripPieces";
import { StopNumber, useStopWords } from "./TripStopPieces";

/**
 * «Riordina le tappe» (#345, scheda `viaggi.md`): ognuna tiene le sue notti, e trascinandola a
 * spostarsi sono i giorni. Una gita va con la città in cui si dorme. Si salva tutto insieme.
 *
 * ⚠️ Chi lo usa lo monta e lo smonta: montare è l'azzeramento (`react.md`).
 */
export default function TripStopsOrder({ trip, onClose }: { trip: Trip; onClose: () => void }) {
	const { t, locale } = useI18n();
	const labels = t.trips.stops.order;
	/** Com'erano aprendo: su queste si calcola, e una cambiata intanto altrove ferma il salvataggio (`SR409`). */
	const [before] = useState(trip.stops);
	const blocks = stopBlocks(before);
	/** I blocchi di `before`, nell'ordine scelto. */
	const [order, setOrder] = useState(() => blocks.map((_, i) => i));
	const { list, over, grip } = useSortable(
		order.map((block) => blocks[block][0].id),
		(from, to) => {
			setOrder(moveItem(order, from, to));
			announce(fill(t.common.moved, { name: blocks[order[from]][0].place, n: to + 1, total: order.length }));
		},
	);

	// Finché la riga è alzata cambiano solo i giorni e i numeri: le righe si scambiano quando la si lascia.
	const shown = orderStops(before, over ? moveItem(order, over.from, over.to) : order);
	const after = orderStops(before, order);
	const moves = stopMoves(before, after);
	const toCheck = after.filter((stop) => moves.some((move) => move.id === stop.id) && (stop.lodging || stop.arrival_mode || stop.arrival));
	const notes = [
		...(toCheck.length > 0 ? [fill(labels.check, { places: listNames(toCheck.map((stop) => stop.place), locale) })] : []),
		...(moves.length > 0 && trip.flights.length > 0 ? [labels.flightsStay] : []),
	];

	return (
		<TripPanel title={labels.title} subtitle={labels.hint} onClose={onClose}>
			<div ref={list} className="mt-3 shrink-0">
				<StoneGroup divider="number">
					{order.map((block, i) => (
						<SortRow key={blocks[block][0].id} id={blocks[block][0].id}>
							{blocks[block].map((stop, k) => (
								<OrderLine key={stop.id} stops={shown} was={stop}>
									{k === 0 && <SortGrip name={stop.place} {...grip(i)} />}
								</OrderLine>
							))}
						</SortRow>
					))}
				</StoneGroup>
			</div>
			{notes.length > 0 && <p className="mt-5 text-note text-muted">{notes.join(" ")}</p>}
			<EntryFooter
				inline
				valid={moves.length > 0}
				save={() => moveTripStops(moves)}
				labels={{ save: labels.save, saved: labels.saved }}
				onClose={onClose}
			/>
		</TripPanel>
	);
}

/** Una tappa coi giorni che avrebbe adesso e, se sono cambiati, quelli che aveva. Una gita non ha la maniglia. */
function OrderLine({ stops, was, children }: { stops: TripStop[]; was: TripStop; children: ReactNode }) {
	const { t } = useI18n();
	const words = useStopWords();
	const index = stops.findIndex((stop) => stop.id === was.id);
	const stop = stops[index];
	const moved = stop.start_date !== was.start_date;
	return (
		<div className="flex items-center gap-3.5 min-h-16 pl-5 pr-2 py-2">
			<StopNumber n={index + 1} today={false} />
			<span className="flex-1 min-w-0 flex flex-col">
				<span className="flex items-baseline justify-between gap-3 text-body">
					<span className="min-w-0 font-medium break-words">{stop.place}</span>
					<span className={`shrink-0 tabular-nums ${moved ? "font-medium" : ""}`}>{words.short(stop)}</span>
				</span>
				<span className="flex items-baseline justify-between gap-3 text-note text-muted">
					<span>{words.nights(stop)}</span>
					{moved && <span className="shrink-0 tabular-nums">{fill(t.trips.stops.order.was, { dates: words.short(was) })}</span>}
				</span>
			</span>
			{children || <span className="w-11 shrink-0" />}
		</div>
	);
}
