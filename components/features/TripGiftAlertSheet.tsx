"use client";

import { removeGiftAlert, saveGiftAlert } from "@/app/(main)/viaggi/actions";
import { MORNING } from "@/lib/trip-alerts";
import type { Trip, TripLeg } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { AlertField, AlertNote, DueFields, useDueDraft, useTripAlerts } from "./TripAlertFields";
import { EntryFooter, TripPanel } from "./TripPieces";

/** L'avviso di un elenco di regali (#394): un giorno, un'ora e quanto prima, e quando arriva conta ciò che manca. */
export default function TripGiftAlertSheet({ trip, leg, onClose }: { trip: Trip; leg: TripLeg; onClose: () => void }) {
	const { t } = useI18n();
	const { coming } = useTripAlerts(trip);
	const saved = trip.giftAlerts.find((alert) => alert.leg === leg);
	// Uno già arrivato non si corregge: se ne sceglie un altro, da capo.
	const current = saved && coming(saved, saved.alert) ? saved : null;
	const draft = useDueDraft({ due_date: current?.due_date ?? null, due_time: current?.due_time ?? null, alert: current?.alert ?? "0m" });
	const { due } = draft;
	// Tolta la data l'anticipo se ne va con lei: rimessa, si riparte dal giorno stesso.
	const alert = draft.alert ?? "0m";
	return (
		<TripPanel title={t.trips.tasks.giftAlert} subtitle={t.trips.tasks.groups[leg]} onClose={onClose}>
			<div className="mt-3 flex flex-col gap-3">
				<DueFields trip={trip} list={leg} draft={draft} timeHint={MORNING} />
				{due && <AlertField draft={{ ...draft, alert }} always />}
				<AlertNote trip={trip} due={draft.valid ? due : null} alert={alert} gifts={leg} />
			</div>
			<EntryFooter
				inline
				editing={current !== null}
				deleteBelow
				valid={due !== null && draft.valid}
				save={async () => (due ? saveGiftAlert(trip.id, { leg, ...due, alert }, Intl.DateTimeFormat().resolvedOptions().timeZone) : {})}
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
