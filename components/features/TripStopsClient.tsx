"use client";

import { CircleAlert, MapPin, Plus } from "lucide-react";
import { useState } from "react";
import Button from "@/components/UI/Button";
import PageHeader from "@/components/UI/PageHeader";
import { beforeNextPanel } from "@/components/UI/useCloseOnBack";
import { plural } from "@/lib/i18n/format";
import { currentStop, lodgingDate, lodgingMissing, outsideTrip, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TripExpenseSheet, { type ExpenseDraft } from "./TripExpenseSheet";
import { useTripDates } from "./TripPieces";
import { ModeIcon, StopNumber, useStopWords } from "./TripStopPieces";
import TripStopSheet from "./TripStopSheet";
import { useClientToday } from "./useClientNow";

type Panel = { kind: "stop"; stop: TripStop | null } | { kind: "expense"; draft: ExpenseDraft };

/**
 * `/viaggi/[id]/tappe` (#319, scheda `viaggi.md` § 3): i posti in ordine di data, e fra l'uno e
 * l'altro come ci si arriva. Il numero di una tappa è la sua posizione: cambiando le date
 * cambia da sé.
 */
export default function TripStopsClient({ trip, serverToday }: { trip: Trip; serverToday: string }) {
	const { t, locale } = useI18n();
	const dates = useTripDates();
	const words = useStopWords();
	const day = useClientToday() ?? serverToday;
	const [panel, setPanel] = useState<Panel | null>(null);
	const close = () => setPanel(null);

	const { stops } = trip;
	// Un viaggio chiuso è finito: non si è più da nessuna parte.
	const now = trip.closed ? -1 : currentStop(stops, day);

	async function recordLodging(stop: TripStop) {
		close();
		await beforeNextPanel();
		setPanel({ kind: "expense", draft: { notes: stop.lodging ?? stop.place, date: lodgingDate(stop, day) } });
	}

	const warnings = (stop: TripStop) => {
		const { before, after } = outsideTrip(stop, trip);
		return [
			...(before > 0 ? [plural(t.trips.stops.before, before, locale)] : []),
			...(after > 0 ? [plural(t.trips.stops.after, after, locale)] : []),
		];
	};

	return (
		<>
			<PageHeader title={t.trips.stops.title} backHref={`/viaggi/${trip.id}`} />
			<p className="mt-1 text-note text-muted">{`${trip.name} · ${dates(trip)}`}</p>

			{stops.length > 0 && (
				<div className="mt-6 surface-stone rounded-card overflow-hidden">
					<ol className="py-3">
						{stops.map((stop, i) => (
							<li key={stop.id}>
								{i > 0 && (
									<div className="flex items-stretch gap-3.5 min-h-10 px-5">
										<span aria-hidden className="relative w-7 shrink-0 flex justify-center">
											{/* Con l'icona in mezzo la strada va più vicino ai numeri, o ne resterebbero due punti. */}
											<span className={stop.arrival_mode ? "absolute inset-x-0 -inset-y-1.75 stop-path stop-path-gap" : "absolute inset-0 stop-path"} />
											{stop.arrival_mode && (
												<span className="self-center text-muted">
													<ModeIcon mode={stop.arrival_mode} size={18} />
												</span>
											)}
										</span>
										{words.arrival(stop) && <p className="min-w-0 self-center py-1 text-note text-muted break-words">{words.arrival(stop)}</p>}
									</div>
								)}
								<button
									type="button"
									data-row-key={stop.id}
									aria-current={i === now ? "step" : undefined}
									onClick={() => setPanel({ kind: "stop", stop })}
									className="flex items-start gap-3.5 w-full px-5 py-1 text-left text-foreground hover:bg-selected active:bg-selected cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
								>
									<span className="mt-1.75">
										<StopNumber n={i + 1} today={i === now} />
									</span>
									<span className="flex-1 min-w-0 flex flex-col">
										<span className="flex items-baseline justify-between gap-3 text-body">
											<span className={`min-w-0 break-words ${i === now ? "font-semibold" : "font-medium"}`}>{stop.place}</span>
											<span className="shrink-0 tabular-nums">{words.short(stop)}</span>
										</span>
										<span className="flex items-baseline justify-between gap-3 text-note text-muted">
											<span className="min-w-0 line-clamp-2 break-words">
												{stop.lodging ?? (!trip.closed && lodgingMissing(stop, day) ? t.trips.stops.noLodging : "")}
											</span>
											<span className="shrink-0 tabular-nums">{i === now ? words.tonight(stop, day) : words.nights(stop)}</span>
										</span>
										{warnings(stop).map((warning) => (
											<span key={warning} className="mt-1 flex items-center gap-1.5 text-note">
												<CircleAlert size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
												{warning}
											</span>
										))}
									</span>
								</button>
							</li>
						))}
					</ol>
					{!trip.closed && (
						<button
							type="button"
							onClick={() => setPanel({ kind: "stop", stop: null })}
							className="flex items-center gap-3.5 w-full min-h-14 px-5 py-3 border-t border-line text-left text-body font-medium text-foreground hover:bg-selected active:bg-selected cursor-pointer focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
						>
							<span aria-hidden className="w-7 shrink-0 flex justify-center">
								<Plus size={22} strokeWidth={1.75} />
							</span>
							{t.trips.stops.add}
						</button>
					)}
				</div>
			)}

			{stops.length === 0 &&
				(trip.closed ? (
					<p className="mt-6 text-body text-muted">{t.trips.stops.none}</p>
				) : (
					<div className="mt-6 surface-stone rounded-card flex flex-col items-center px-7 pt-9 pb-7 text-center">
						<MapPin size={28} strokeWidth={1.5} aria-hidden className="text-muted" />
						<h2 className="mt-4 text-section">{t.trips.stops.emptyTitle}</h2>
						<p className="mt-1 text-body text-muted text-balance">{t.trips.stops.emptyDescription}</p>
						<Button
							icon={<Plus size={20} strokeWidth={1.75} aria-hidden />}
							onClick={() => setPanel({ kind: "stop", stop: null })}
							className="mt-6 w-full"
						>
							{t.trips.stops.addFirst}
						</Button>
					</div>
				))}

			{panel?.kind === "stop" && (
				<TripStopSheet
					key={panel.stop?.id ?? "nuova"}
					trip={trip}
					stop={panel.stop}
					onRecordLodging={(stop) => void recordLodging(stop)}
					onClose={close}
				/>
			)}
			{panel?.kind === "expense" && <TripExpenseSheet trip={trip} expense={null} draft={panel.draft} onClose={close} />}
		</>
	);
}
