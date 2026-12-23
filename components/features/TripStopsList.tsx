"use client";

import { CircleAlert, Plus } from "lucide-react";
import type { ReactNode, Ref } from "react";
import { ROW_KEY_ATTR, ROW_NAME_ATTR } from "@/components/UI/ink-motion";
import { part } from "@/components/UI/stops-motion";
import { plural } from "@/lib/i18n/format";
import { hasPoint } from "@/lib/trip-map";
import { currentStop, lodgingMissing, outsideTrip, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { ModeIcon, StopNumber, useStopWords } from "./TripStopPieces";

const FOCUS = "cursor-pointer hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground";

/**
 * L'elenco delle tappe (#319): i posti in ordine di data, e fra l'uno e l'altro come ci si arriva.
 * Il numero di una tappa è la sua posizione: cambiando le date cambia da sé.
 *
 * Lo mostrano la pagina e il suo scheletro, che arrivando dal viaggio ha già le tappe (#326):
 * senza `onOpen` le righe non sono bottoni. I segni `data-stop-part` li legge `stops-motion.ts`.
 *
 * `chosen` c'è solo accanto a una mappa che si usa (#320): è la tappa che si guarda, o `null`.
 */
export default function TripStopsList({
	trip,
	day,
	chosen,
	onOpen,
	onAdd,
	ref,
}: {
	trip: Trip;
	day: string;
	chosen?: string | null;
	onOpen?: (stop: TripStop) => void;
	onAdd?: () => void;
	ref?: Ref<HTMLDivElement>;
}) {
	const { t, locale } = useI18n();
	const words = useStopWords();
	const { stops } = trip;
	// Un viaggio chiuso è finito: non si è più da nessuna parte.
	const now = trip.closed ? -1 : currentStop(stops, day);

	// Un avviso solo se è un'eccezione: senza nessuna tappa sulla mappa lo dice la pagina, una volta.
	const onMap = stops.some(hasPoint);

	const warnings = (stop: TripStop) => {
		const { before, after } = outsideTrip(stop, trip);
		return [
			...(before > 0 ? [plural(t.trips.stops.before, before, locale)] : []),
			...(after > 0 ? [plural(t.trips.stops.after, after, locale)] : []),
			...(onMap && !hasPoint(stop) ? [t.trips.stops.offMap] : []),
		];
	};

	return (
		<div ref={ref} className="relative surface-stone rounded-card overflow-hidden">
			<ol className="py-3">
				{stops.map((stop, i) => (
					<li key={stop.id} {...{ [ROW_KEY_ATTR]: stop.id }}>
						{i > 0 && (
							<div className="flex items-stretch gap-3.5 min-h-10 px-5">
								<span aria-hidden className="relative w-7 shrink-0 flex justify-center">
									{/* Con l'icona in mezzo la strada va più vicino ai numeri, o ne resterebbero due punti. */}
									<span {...part("road")} className={stop.arrival_mode ? "absolute inset-x-0 -inset-y-1.75 stop-path stop-path-gap" : "absolute inset-0 stop-path"} />
									{stop.arrival_mode && (
										<span {...part("mode")} className="self-center text-muted">
											<ModeIcon mode={stop.arrival_mode} size={18} />
										</span>
									)}
								</span>
								{words.arrival(stop) && (
									<p {...part("said")} className="min-w-0 self-center py-1 text-note text-muted break-words">
										{words.arrival(stop)}
									</p>
								)}
							</div>
						)}
						<StopRow current={i === now} chosen={chosen === undefined || !hasPoint(stop) ? undefined : stop.id === chosen} onClick={onOpen && (() => onOpen(stop))}>
							<span className="mt-1.75">
								<StopNumber n={i + 1} today={i === now} />
							</span>
							<span {...part("text")} className="flex-1 min-w-0 flex flex-col">
								<span className="flex items-baseline justify-between gap-3 text-body">
									<span {...{ [ROW_NAME_ATTR]: stop.id }} className={`min-w-0 break-words ${i === now ? "font-semibold" : "font-medium"}`}>
										{stop.place}
									</span>
									<span {...part("when")} className="shrink-0 tabular-nums">
										{words.short(stop)}
									</span>
								</span>
								<span {...part("detail")} className="flex items-baseline justify-between gap-3 text-note text-muted">
									<span className="min-w-0 line-clamp-2 break-words">
										{stop.lodging ?? (!trip.closed && lodgingMissing(stop, day) ? t.trips.stops.noLodging : "")}
									</span>
									<span className="shrink-0 tabular-nums">{i === now ? words.tonight(stop, day) : words.nights(stop)}</span>
								</span>
								{warnings(stop).map((warning) => (
									<span key={warning} {...part("detail")} className="mt-1 flex items-center gap-1.5 text-note">
										<CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
										{warning}
									</span>
								))}
							</span>
						</StopRow>
					</li>
				))}
			</ol>
			{!trip.closed && (
				<button
					type="button"
					{...part("add")}
					disabled={!onAdd}
					onClick={onAdd}
					className={`flex items-center gap-3.5 w-full min-h-14 px-5 py-3 border-t border-line text-left text-body font-medium text-foreground ${FOCUS}`}
				>
					<span aria-hidden className="w-7 shrink-0 flex justify-center">
						<Plus size={22} strokeWidth={1.75} />
					</span>
					{t.trips.stops.add}
				</button>
			)}
		</div>
	);
}

/** `chosen` c'è solo se la riga sceglie la tappa sulla mappa, invece di aprirne il pannello. */
function StopRow({ current, chosen, onClick, children }: { current: boolean; chosen?: boolean; onClick?: () => void; children: ReactNode }) {
	const classes = "flex items-start gap-3.5 w-full px-5 py-1 text-left text-foreground";
	if (!onClick)
		return (
			<div {...part("row")} className={classes}>
				{children}
			</div>
		);
	return (
		<button
			type="button"
			{...part("row")}
			aria-current={current ? "step" : undefined}
			aria-pressed={chosen}
			onClick={onClick}
			className={`relative isolate ${classes} ${chosen === undefined ? FOCUS : "cursor-pointer outline-none group aria-pressed:[--text-muted:var(--text-secondary)]"}`}
		>
			{chosen !== undefined && (
				<span
					aria-hidden
					className={`absolute -z-1 inset-x-2 -inset-y-1 rounded-inner group-hover:bg-selected group-focus-visible:outline-2 group-focus-visible:-outline-offset-2 group-focus-visible:outline-foreground ${chosen ? "bg-selected" : ""}`}
				/>
			)}
			{children}
		</button>
	);
}
