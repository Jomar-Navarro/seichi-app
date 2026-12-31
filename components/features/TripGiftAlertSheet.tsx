"use client";

import { removeGiftAlert, saveGiftAlert } from "@/app/(main)/viaggi/actions";
import { MORNING } from "@/lib/trip-alerts";
import type { Trip, TripLeg } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { AlertNote, DueFields, useDueDraft, useTripAlerts } from "./TripAlertFields";
import { EntryFooter, TripPanel } from "./TripPieces";

/** L'avviso di un elenco di regali (#394): un giorno e un'ora, e quando arriva conta ciò che manca. */
export default function TripGiftAlertSheet({ trip, leg, onClose }: { trip: Trip; leg: TripLeg; onClose: () => void }) {
	const { t } = useI18n();
	const { coming } = useTripAlerts(trip);
	const saved = trip.giftAlerts.find((alert) => alert.leg === leg);
	// Uno già arrivato non si corregge: se ne sceglie un altro, da capo.
	const current = saved && coming(saved, "0m") ? saved : null;
	const draft = useDueDraft({ due_date: current?.due_date ?? null, due_time: current?.due_time ?? null, alert: "0m" });
	const { due } = draft;
	return (
		<TripPanel title={t.trips.tasks.giftAlert} subtitle={t.trips.tasks.groups[leg]} onClose={onClose}>
			<div className="mt-3 flex flex-col gap-3">
				<DueFields trip={trip} list={leg} draft={draft} timeHint={MORNING} />
				<div aria-live="polite">{due && draft.valid && <AlertNote trip={trip} due={due} alert="0m" gifts />}</div>
			</div>
			<EntryFooter
				inline
				editing={current !== null}
				deleteBelow
				valid={due !== null && draft.valid}
				save={async () => (due ? saveGiftAlert(trip.id, { leg, ...due }, Intl.DateTimeFormat().resolvedOptions().timeZone) : {})}
				remove={() => removeGiftAlert(trip.id, leg)}
				labels={{
					save: t.trips.tasks.saveAlert,
					delete: t.trips.tasks.removeAlert,
					saved: t.trips.tasks.alertSaved,
					deleted: t.trips.tasks.alertRemoved,
				}}
				onClose={onClose}
			/>
		</TripPanel>
	);
}
