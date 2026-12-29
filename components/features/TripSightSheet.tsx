"use client";

import { Map as MapIcon, MapPin, TextAlignStart } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { deleteTripSight, saveTripSight } from "@/app/(main)/viaggi/actions";
import CommandRow from "@/components/UI/CommandRow";
import Field from "@/components/UI/Field";
import { focusAfter } from "@/components/UI/focus-after";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import TextArea from "@/components/UI/TextArea";
import { finishTime } from "@/lib/clock-input";
import { fill, parseDate, weekdayInitials } from "@/lib/i18n/format";
import { notesLength } from "@/lib/notes";
import { hasPoint } from "@/lib/trip-map";
import { sendSight, SIGHT_NAME_MAX, SIGHT_NOTES_MAX, sightTime, stopDays, type TripSight } from "@/lib/trip-sights";
import { mapsHref, nightsOf, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TimeField from "./TimeField";
import { EntryFooter, TripPanel } from "./TripPieces";
import { useSightWords, type SightActions } from "./TripSightPieces";
import { TaskProblems } from "./TripTaskRows";

/**
 * Un posto (#378): prima si legge, come una tappa, e si sceglie il giorno fra quelli in cui si è lì;
 * «Modifica» apre il nome, l'ora e la nota nello stesso pannello.
 *
 * ⚠️ Chi lo usa lo monta e lo smonta: montare è l'azzeramento (`react.md`).
 */
export default function TripSightSheet({
	trip,
	stop,
	sights,
	sight,
	today,
	actions,
	onMap,
	onClose,
}: {
	trip: Trip;
	stop: TripStop;
	/** Tutti quelli della tappa: cambiando giorno va in fondo a quelli che ci sono. */
	sights: readonly TripSight[];
	sight: TripSight;
	today: string;
	actions: SightActions;
	/** Lo si guarda sulla mappa, o se ne cerca il punto se non ce l'ha. Manca se è da lì che si è aperto. */
	onMap?: () => void;
	onClose: () => void;
}) {
	const { t } = useI18n();
	const words = useSightWords();
	const [editing, setEditing] = useState(false);
	if (editing) return <SightForm stop={stop} sight={sight} actions={actions} onClose={onClose} />;

	const outing = nightsOf(stop) === 0;
	const { day } = sight;
	const when =
		day === null
			? [trip.closed ? t.trips.sights.noDay : t.trips.sights.dayMissing]
			: [!outing && fill(t.trips.sights.day, { n: stopDays(stop).indexOf(day) + 1 }), words.date(day)];
	return (
		<TripPanel
			title={sight.name}
			subtitle={[...when, sightTime(sight)].filter(Boolean).join(" · ")}
			action={
				!trip.closed && (
					<TextAction size="body" onClick={() => setEditing(true)} className="px-1">
						{t.common.edit}
					</TextAction>
				)
			}
			onClose={onClose}
		>
			<div className="mt-3 shrink-0 flex flex-col gap-5">
				<StoneGroup>
					{/* Si cerca intorno alla città: se non si sa dov'è, lo dice la sua pagina. */}
					{onMap && (hasPoint(sight) || (!trip.closed && hasPoint(stop))) && (
						<CommandRow
							icon={<MapIcon size={22} strokeWidth={1.5} />}
							label={hasPoint(sight) ? t.trips.sights.map.see : t.trips.sights.map.put}
							trailing="page"
							onClick={onMap}
						/>
					)}
					{/* ⚠️ Esce solo col tocco, e solo il posto con la sua città: mai il viaggio o le date (`mappa.md`, 2). */}
					<CommandRow
						icon={<MapPin size={22} strokeWidth={1.5} />}
						label={t.trips.stops.maps}
						trailing="external"
						href={mapsHref(`${sight.name}, ${stop.place}`)}
					/>
					{sight.notes && (
						<CommandRow
							wrap
							icon={<TextAlignStart size={22} strokeWidth={1.5} />}
							label={sight.notes}
							subtitle={t.trips.sights.notes}
							trailing="none"
						/>
					)}
				</StoneGroup>
				{!trip.closed && !outing && (
					<DayPicker stop={stop} day={day} today={today} onPick={(next) => actions.arrange(stop, sights, sendSight(sights, sight.id, next))} />
				)}
				<TaskProblems actions={actions} />
			</div>
		</TripPanel>
	);
}

/** Il calendario coi soli giorni in cui si è lì, ognuno sotto il suo giorno della settimana. */
function DayPicker({ stop, day, today, onPick }: { stop: TripStop; day: string | null; today: string; onPick: (day: string | null) => void }) {
	const { t, locale } = useI18n();
	const words = useSightWords();
	const labelId = useId();
	const root = useRef<HTMLDivElement>(null);
	const days = stopDays(stop);
	/** Da lunedì, la colonna del primo giorno. */
	const column = ((parseDate(days[0]).getDay() + 6) % 7) + 1;
	return (
		<div ref={root}>
			<p id={labelId} className="mb-1 text-note font-medium">
				{t.trips.sights.whichDay}
			</p>
			{/* Esce di 14 per parte: a 320 sette colonne da 44 non ci starebbero. */}
			<div role="group" aria-labelledby={labelId} className="-mx-3.5 grid grid-cols-7 text-center tabular-nums">
				{weekdayInitials(locale).map((name) => (
					<span key={name} aria-hidden className="py-1 text-caption font-medium text-muted">
						{name}
					</span>
				))}
				{days.map((other, i) => (
					<button
						key={other}
						type="button"
						aria-pressed={other === day}
						aria-label={words.date(other)}
						aria-current={other === today ? "date" : undefined}
						style={i === 0 ? { gridColumnStart: column } : undefined}
						onClick={() => {
							if (other !== day) onPick(other);
						}}
						className="group h-12 flex items-center justify-center text-body text-foreground cursor-pointer press-small outline-none"
					>
						<span
							className={`w-10 h-10 flex items-center justify-center rounded-full group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-foreground ${
								other === day
									? "bg-cta text-cta-text font-semibold"
									: other === today
										? "shadow-[inset_0_0_0_1.5px_var(--line-strong)] group-hover:bg-selected"
										: "group-hover:bg-selected"
							}`}
						>
							{parseDate(other).getDate()}
						</span>
					</button>
				))}
			</div>
			{day !== null && (
				// Toccato sparisce: il fuoco torna al calendario.
				<TextAction onClick={() => focusAfter(() => onPick(null), () => root.current?.querySelector("button"))}>{t.trips.sights.unset}</TextAction>
			)}
		</div>
	);
}

function SightForm({ stop, sight, actions, onClose }: { stop: TripStop; sight: TripSight; actions: SightActions; onClose: () => void }) {
	const { t } = useI18n();
	const labels = t.trips.sights;
	const [name, setName] = useState(sight.name);
	const [time, setTime] = useState(sightTime(sight));
	const [notes, setNotes] = useState(sight.notes ?? "");

	// «Modifica» sparisce col tocco, e il fuoco con lui: passa ai campi, senza aprire la tastiera.
	const fields = useRef<HTMLDivElement>(null);
	useEffect(() => fields.current?.focus(), []);

	const tooLong = notesLength(name.trim()) > SIGHT_NAME_MAX;
	const at = time.trim() === "" ? null : finishTime(time);
	return (
		<TripPanel title={labels.editTitle} subtitle={stop.place} onClose={onClose}>
			<div ref={fields} tabIndex={-1} role="group" aria-label={labels.editTitle} className="mt-3 flex flex-col gap-5 outline-none">
				<Field
					label={labels.name}
					autoComplete="off"
					value={name}
					onChange={(e) => setName(e.target.value)}
					error={tooLong ? fill(labels.nameInvalid, { max: SIGHT_NAME_MAX }) : undefined}
				/>
				<TimeField label={labels.time} hint={labels.optional} value={time} onChange={setTime} />
				<TextArea label={labels.notes} placeholder={labels.optional} value={notes} onChange={setNotes} max={SIGHT_NOTES_MAX} />
			</div>
			<EntryFooter
				inline
				editing
				valid={name.trim() !== "" && !tooLong && (time.trim() === "" || at !== null)}
				save={async () => {
					const result = await saveTripSight({ id: sight.id, name, visit_time: at, notes });
					actions.report(result.error ?? null);
					return result;
				}}
				remove={() => deleteTripSight(sight.id)}
				labels={{ save: labels.save, delete: labels.delete, saved: labels.saved, deleted: labels.deleted }}
				onClose={onClose}
			/>
		</TripPanel>
	);
}
