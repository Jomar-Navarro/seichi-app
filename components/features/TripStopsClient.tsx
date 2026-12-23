"use client";

import { MapPin, Plus } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import Button from "@/components/UI/Button";
import PageHeader from "@/components/UI/PageHeader";
import { beforeNextPanel } from "@/components/UI/useCloseOnBack";
import { hasPoint } from "@/lib/trip-map";
import { lodgingDate, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import TripExpenseSheet, { type ExpenseDraft } from "./TripExpenseSheet";
import { useTripDates } from "./TripPieces";
import TripMap, { useTripMap } from "./TripMap";
import { MapNote } from "./TripMapPieces";
import { TripStopsFrame } from "./TripStopPieces";
import TripStopSheet from "./TripStopSheet";
import TripStopsList from "./TripStopsList";
import { useClientToday } from "./useClientNow";
import { useStopsChange, useStopsEntry, useStopsExit } from "./useStopsMotion";

type Panel = { kind: "stop"; stop: TripStop | null } | { kind: "expense"; draft: ExpenseDraft };

/** `/viaggi/[id]/tappe` (#319, scheda `viaggi.md` § 3): l'elenco, i suoi pannelli, e come si muove (#326). */
export default function TripStopsClient({ trip, serverToday }: { trip: Trip; serverToday: string }) {
	const { t } = useI18n();
	const dates = useTripDates();
	const day = useClientToday() ?? serverToday;
	const [panel, setPanel] = useState<Panel | null>(null);
	const close = () => setPanel(null);

	const { stops } = trip;
	const onMap = stops.some(hasPoint);
	const map = useTripMap(onMap);
	const list = useRef<HTMLDivElement>(null);
	useStopsEntry(list, trip);
	useStopsChange(list, trip, panel !== null || map.full);
	useStopsExit(list, trip.id);
	useEffect(() => useUIStore.getState().consumeTripPreview(trip.id), [trip.id]);

	async function recordLodging(stop: TripStop) {
		close();
		await beforeNextPanel();
		setPanel({ kind: "expense", draft: { notes: stop.lodging ?? stop.place, date: lodgingDate(stop, day) } });
	}

	return (
		<>
			<PageHeader title={t.trips.stops.title} backHref={`/viaggi/${trip.id}`} />
			<p className="mt-1 text-note text-muted">{`${trip.name} · ${dates(trip)}`}</p>

			{stops.length > 0 && (
				<TripStopsFrame>
					<TripStopsList
						ref={list}
						trip={trip}
						day={day}
						chosen={map.picks && onMap ? map.chosen : undefined}
						onOpen={(stop) => (map.picks && hasPoint(stop) ? map.choose(stop.id) : setPanel({ kind: "stop", stop }))}
						onAdd={() => setPanel({ kind: "stop", stop: null })}
					/>
					{onMap ? (
						<TripMap trip={trip} day={day} map={map} covered={panel !== null} onOpenStop={(stop) => setPanel({ kind: "stop", stop })} />
					) : (
						!trip.closed && <MapNote icon={<MapPin size={22} strokeWidth={1.5} />} title={t.trips.stops.noneOnMap} hint={t.trips.stops.noneOnMapHint} />
					)}
				</TripStopsFrame>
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
