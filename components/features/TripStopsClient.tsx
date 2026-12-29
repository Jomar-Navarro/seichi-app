"use client";

import { MapPin, Plane, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useOptimistic, useRef, useState } from "react";
import Button from "@/components/UI/Button";
import PageHeader from "@/components/UI/PageHeader";
import TextAction from "@/components/UI/TextAction";
import { beforeNextPanel, whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { countLabel } from "@/lib/flight-words";
import { stopBlocks } from "@/lib/stops-order";
import { dayOf, hereNow, tripCount, type TripFlight } from "@/lib/trip-flights";
import { hasPoint, tripRoute } from "@/lib/trip-map";
import { applySightChange, sightsAt } from "@/lib/trip-sights";
import { lodgingDate, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import TripExpenseSheet, { type ExpenseDraft } from "./TripExpenseSheet";
import TripFlightSheet from "./TripFlightSheet";
import { useTripDates } from "./TripPieces";
import TripMap from "./TripMap";
import { MapNote } from "./TripMapPieces";
import { sightsHref, useSightActions } from "./TripSightPieces";
import TripSightSheet from "./TripSightSheet";
import { TripStopsFrame } from "./TripStopPieces";
import TripStopSheet from "./TripStopSheet";
import TripStopsList from "./TripStopsList";
import TripStopsOrder from "./TripStopsOrder";
import { TaskProblems } from "./TripTaskRows";
import { useClientClock } from "./useClientNow";
import { useStopsChange, useStopsEntry, useStopsExit } from "./useStopsMotion";
import { useTripMap } from "./useTripMap";

type Panel =
	| { kind: "stop"; stop: TripStop | null }
	| { kind: "flight"; flight: TripFlight | null }
	| { kind: "expense"; draft: ExpenseDraft }
	| { kind: "sight"; id: string }
	| { kind: "order" };

/** `/viaggi/[id]/tappe` (#319, scheda `viaggi.md` § 3): l'elenco, i suoi pannelli, e come si muove (#326). */
export default function TripStopsClient({ trip, serverToday }: { trip: Trip; serverToday: string }) {
	const { t, locale } = useI18n();
	const dates = useTripDates();
	const router = useRouter();
	const clock = useClientClock() ?? `${serverToday}T00:00`;
	const [panel, setPanel] = useState<Panel | null>(null);
	const close = () => setPanel(null);

	const { stops, flights } = trip;
	const empty = stops.length === 0 && flights.length === 0;
	const onMap = stops.some(hasPoint);
	const map = useTripMap(onMap);
	// I posti da vedere si guardano, e si mettono al loro posto, anche da questa mappa.
	const today = dayOf(clock);
	const [sights, change] = useOptimistic(trip.sights, applySightChange);
	const actions = useSightActions(trip, today, change);
	const sight = panel?.kind === "sight" ? sights.find(({ id }) => id === panel.id) : undefined;
	const city = sight && stops.find(({ id }) => id === sight.stop_id);
	if (panel?.kind === "sight" && !city) close();
	// Ciò che la mappa sa disegnare: una riga di queste lo sceglie lì, le altre aprono il loro pannello.
	const drawn = useMemo(() => {
		const route = tripRoute(stops, flights);
		return new Set([...route.stops.map(({ id }) => id), ...route.legs.flatMap((leg) => leg.flight ?? [])]);
	}, [stops, flights]);
	const picks = map.picks && onMap ? { chosen: map.chosen, ids: drawn } : undefined;
	const open = (id: string, sheet: Panel) => (picks?.ids.has(id) ? map.choose(id) : setPanel(sheet));
	const list = useRef<HTMLDivElement>(null);
	useStopsEntry(list, trip);
	useStopsChange(list, trip, panel !== null || map.full);
	useStopsExit(list, trip.id);
	useEffect(() => useUIStore.getState().consumeTripPreview(trip.id), [trip.id]);

	async function recordLodging(stop: TripStop) {
		close();
		await beforeNextPanel();
		setPanel({ kind: "expense", draft: { notes: stop.lodging ?? stop.place, date: lodgingDate(stop, today) } });
	}

	async function openSights(stop: TripStop) {
		// Lo scheletro della città sa già il nome, le date e quanti posti sono.
		useUIStore.getState().setTripPreview(trip);
		close();
		// Scelta sulla mappa a tutto schermo, sotto c'è ancora lei, con la sua voce nella cronologia.
		map.close();
		await whenModalEntryGone();
		router.push(sightsHref(trip.id, stop.id));
	}

	return (
		<>
			<PageHeader
				title={t.trips.stops.title}
				backHref={`/viaggi/${trip.id}`}
				action={
					// Con una tappa sola, o con le sue gite, non c'è niente da scambiare.
					!trip.closed &&
					stopBlocks(stops).length > 1 && (
						<TextAction size="body" onClick={() => setPanel({ kind: "order" })} className="ml-2 -mr-1 px-1">
							{t.trips.stops.order.open}
						</TextAction>
					)
				}
			/>
			<p className="mt-1 text-note text-muted">{`${trip.name} · ${dates(trip)}`}</p>
			{flights.length > 0 && <p className="text-note text-muted tabular-nums">{countLabel(tripCount(stops, flights), t, locale)}</p>}

			{!panel && <TaskProblems actions={actions} className="mt-3" />}

			{!empty && (
				<TripStopsFrame>
					<TripStopsList
						ref={list}
						trip={trip}
						clock={clock}
						picks={picks}
						onOpen={(stop) => open(stop.id, { kind: "stop", stop })}
						onOpenFlight={(flight) => open(flight.id, { kind: "flight", flight })}
						onAdd={() => setPanel({ kind: "stop", stop: null })}
						onAddFlight={() => setPanel({ kind: "flight", flight: null })}
					/>
					{onMap ? (
						<TripMap
							trip={trip}
							today={hereNow(trip, clock)}
							map={map}
							sights={{ all: sights, date: today, actions, onOpen: ({ id }) => setPanel({ kind: "sight", id }) }}
							covered={panel !== null}
							onOpenStop={(stop) => setPanel({ kind: "stop", stop })}
							onOpenFlight={(flight) => setPanel({ kind: "flight", flight })}
						/>
					) : (
						!trip.closed && stops.length > 0 && <MapNote icon={<MapPin size={22} strokeWidth={1.5} />} title={t.trips.stops.noneOnMap} hint={t.trips.stops.noneOnMapHint} />
					)}
				</TripStopsFrame>
			)}

			{empty &&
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
						<Button
							variant="secondary"
							icon={<Plane size={20} strokeWidth={1.75} aria-hidden />}
							onClick={() => setPanel({ kind: "flight", flight: null })}
							className="mt-3 w-full"
						>
							{t.trips.flights.add}
						</Button>
					</div>
				))}

			{panel?.kind === "stop" && (
				<TripStopSheet
					key={panel.stop?.id ?? "nuova"}
					trip={trip}
					stop={panel.stop}
					onRecordLodging={(stop) => void recordLodging(stop)}
					onOpenSights={(stop) => void openSights(stop)}
					onClose={close}
				/>
			)}
			{sight && city && <TripSightSheet key={sight.id} trip={trip} stop={city} sights={sightsAt(sights, city)} sight={sight} today={today} actions={actions} onClose={close} />}
			{panel?.kind === "flight" && <TripFlightSheet key={panel.flight?.id ?? "nuovo"} trip={trip} flight={panel.flight} onClose={close} />}
			{panel?.kind === "order" && <TripStopsOrder trip={trip} onClose={close} />}
			{panel?.kind === "expense" && <TripExpenseSheet trip={trip} expense={null} draft={panel.draft} onClose={close} />}
		</>
	);
}
