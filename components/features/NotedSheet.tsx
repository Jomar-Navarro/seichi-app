"use client";

import { useId } from "react";
import { ListRow } from "@/components/UI/List";
import { StoneGroup } from "@/components/UI/Surface";
import { todayLocalISO } from "@/lib/dates";
import { capitalize, formatMoney, plural } from "@/lib/i18n/format";
import { noteWhen, type OfflineNote } from "@/lib/offline-notes";
import { formatOriginal } from "@/lib/trip-money";
import { useI18n } from "./I18nProvider";
import { TripPanel } from "./TripPieces";

/**
 * «Da confermare» (#309, #351, scheda `viaggi.md` § 3): le spese annotate senza rete, quando sono
 * più di una, nel viaggio e in home. Da qui ognuna si apre nel suo pannello: niente si salva da solo.
 */
export default function NotedSheet({
	notes,
	inTrip,
	onPick,
	onClose,
}: {
	notes: readonly OfflineNote[];
	/** Se c'è, le divide fra nel viaggio e fuori: in home, con un viaggio aperto. */
	inTrip?: (note: OfflineNote) => boolean;
	onPick: (note: OfflineNote) => void;
	onClose: () => void;
}) {
	const { t, locale, currency } = useI18n();
	// Il pannello si monta solo nel browser: l'oggi è quello di chi legge.
	const today = todayLocalISO();
	const headingId = useId();
	const groups = inTrip
		? [
				{ heading: t.trips.offline.inTrip, rows: notes.filter(inTrip) },
				{ heading: t.trips.offline.outsideTrip, rows: notes.filter((note) => !inTrip(note)) },
			].filter((group) => group.rows.length > 0)
		: [{ heading: null, rows: notes }];
	const rowOf = (note: OfflineNote) => {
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
	};
	return (
		<TripPanel title={t.trips.offline.listTitle} subtitle={plural(t.trips.offline.listSubtitle, notes.length, locale)} onClose={onClose}>
			<p className="my-3 text-note text-muted">{t.trips.offline.listHint}</p>
			<div className="flex flex-col gap-5">
				{groups.map(({ heading, rows }, i) =>
					heading === null ? (
						<StoneGroup key={i} divider="text">
							{rows.map(rowOf)}
						</StoneGroup>
					) : (
						<section key={i} aria-labelledby={`${headingId}-${i}`}>
							<h3 id={`${headingId}-${i}`} className="mb-2 text-note font-medium text-muted">
								{heading}
							</h3>
							<StoneGroup divider="text">{rows.map(rowOf)}</StoneGroup>
						</section>
					),
				)}
			</div>
			<p className="mt-4 text-note text-muted">{plural(t.trips.offline.listFoot, notes.length, locale)}</p>
		</TripPanel>
	);
}
