"use client";

import { useId, useState } from "react";
import { deleteTripTask, saveTripTask } from "@/app/(main)/viaggi/actions";
import DatePicker from "@/components/UI/DatePicker";
import Field from "@/components/UI/Field";
import { fill } from "@/lib/i18n/format";
import { notesLength } from "@/lib/notes";
import { TASK_PERSON_MAX, TASK_TITLE_MAX, type TripTask } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { EntryFooter, TripPanel } from "./TripPieces";

/** Un promemoria da correggere (#312): il testo, e la data o la persona. Si aggiunge dalla lista. */
export default function TripTaskSheet({ tripId, task, onClose }: { tripId: string; task: TripTask; onClose: () => void }) {
	const { t } = useI18n();
	const dueId = useId();
	const gift = task.kind === "regalo";
	const [title, setTitle] = useState(task.title);
	const [person, setPerson] = useState(task.person ?? "");
	const [due, setDue] = useState(task.due_date ?? "");

	const tooLong = (text: string, max: number) => (notesLength(text.trim()) > max ? fill(t.trips.tasks.titleInvalid, { max }) : undefined);
	const titleError = tooLong(title, TASK_TITLE_MAX);
	const personError = tooLong(person, TASK_PERSON_MAX);

	return (
		<TripPanel title={gift ? t.trips.tasks.editGift : t.trips.tasks.editRemember} onClose={onClose}>
			<div className="mt-3 flex flex-col gap-6">
				<Field label={t.trips.tasks.title} value={title} onChange={(e) => setTitle(e.target.value)} error={titleError} />
				{gift ? (
					<Field
						label={t.trips.tasks.person}
						placeholder={t.trips.tasks.personPlaceholder}
						value={person}
						onChange={(e) => setPerson(e.target.value)}
						error={personError}
					/>
				) : (
					<div className="flex flex-col gap-2">
						<p id={dueId} className="text-note font-medium text-foreground">
							{t.trips.tasks.due}
						</p>
						<DatePicker
							variant="field"
							labelledBy={dueId}
							value={due}
							onChange={setDue}
							placeholder={t.trips.tasks.noDue}
							clearLabel={t.trips.tasks.clearDue}
						/>
					</div>
				)}
			</div>
			<EntryFooter
				inline
				editing
				valid={title.trim() !== "" && !titleError && !personError}
				save={() => saveTripTask({ id: task.id, tripId, kind: task.kind, title, person: gift ? person : null, due_date: gift ? null : due || null })}
				remove={() => deleteTripTask(task.id)}
				labels={{
					save: t.trips.tasks.save,
					delete: t.trips.tasks.delete,
					saved: t.trips.tasks.saved,
					deleted: t.trips.tasks.deleted,
				}}
				onClose={onClose}
			/>
		</TripPanel>
	);
}
