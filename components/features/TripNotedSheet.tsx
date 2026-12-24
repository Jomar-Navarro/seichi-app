"use client";

import { ListRow } from "@/components/UI/List";
import { StoneGroup } from "@/components/UI/Surface";
import { todayLocalISO } from "@/lib/dates";
import { capitalize, formatMoney, plural } from "@/lib/i18n/format";
import { noteWhen, type OfflineNote } from "@/lib/offline-notes";
import { formatOriginal } from "@/lib/trip-money";
import { useI18n } from "./I18nProvider";
import { TripPanel } from "./TripPieces";

/**
 * «Da confermare» (#309, scheda `viaggi.md` § 3): le spese annotate senza rete, quando sono più
 * di una. Da qui ognuna si apre nel suo pannello: niente si salva da solo.
 */
export default function TripNotedSheet({
	notes,
	onPick,
	onClose,
}: {
	notes: readonly OfflineNote[];
	onPick: (note: OfflineNote) => void;
	onClose: () => void;
}) {
	const { t, locale, currency } = useI18n();
	// Il pannello si monta solo nel browser: l'oggi è quello di chi legge.
	const today = todayLocalISO();
	return (
		<TripPanel title={t.trips.offline.listTitle} subtitle={plural(t.trips.offline.listSubtitle, notes.length, locale)} onClose={onClose}>
			<p className="my-3 text-note text-muted">{t.trips.offline.listHint}</p>
			<StoneGroup divider="text">
				{notes.map((note) => {
					const { day, time } = noteWhen(note.at, today, locale);
					return (
						<ListRow
							key={note.id}
							tone="neutral"
							title={note.notes || t.trips.offline.noNote}
							subtitle={`${capitalize(day)}, ${time}`}
							amount={
								note.currency === currency
									? formatMoney(note.amount, { locale, currency, decimals: 2 })
									: formatOriginal(note.amount, note.currency, locale)
							}
							onClick={() => onPick(note)}
						/>
					);
				})}
			</StoneGroup>
			<p className="mt-4 text-note text-muted">{plural(t.trips.offline.listFoot, notes.length, locale)}</p>
		</TripPanel>
	);
}
