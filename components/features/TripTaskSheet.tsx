"use client";

import { useId, useRef, useState } from "react";
import { deleteTripTask, saveTripTask } from "@/app/(main)/viaggi/actions";
import Button from "@/components/UI/Button";
import Field from "@/components/UI/Field";
import SegmentedControl from "@/components/UI/SegmentedControl";
import { focusAfter } from "@/components/UI/focus-after";
import { isComposing } from "@/lib/composing";
import { fill } from "@/lib/i18n/format";
import { notesLength } from "@/lib/notes";
import { TASK_PERSON_MAX, TASK_TITLE_MAX, taskList, type Trip, TRIP_LEGS, type TripLeg, type TripTask } from "@/lib/trips";
import { type GiftPersonChoice, GiftPersonChips, useGiftPeople, useGiftPerson } from "./GiftPeople";
import { useI18n } from "./I18nProvider";
import { AlertField, AlertNote, DueFields, useDueDraft } from "./TripAlertFields";
import { EntryFooter, TripPanel } from "./TripPieces";

/** Un promemoria da correggere (#312): il testo, e quando avvisa (#394); di un regalo per chi è, e il verso (#372). */
export default function TripTaskSheet({ trip, task, onClose }: { trip: Trip; task: TripTask; onClose: () => void }) {
	const { t } = useI18n();
	const gift = task.kind === "regalo";
	const [title, setTitle] = useState(task.title);
	const draft = useDueDraft(task);
	const { due, alert } = draft;
	const [leg, setLeg] = useState(task.leg);
	const people = useGiftPeople(trip.giftPeople);
	const choice = useGiftPerson(people, task.person);

	const tooLong = (text: string, max: number) => (notesLength(text.trim()) > max ? fill(t.trips.tasks.titleInvalid, { max }) : undefined);
	const titleError = tooLong(title, TASK_TITLE_MAX);
	const personError = tooLong(choice.naming ?? "", TASK_PERSON_MAX);

	function save() {
		const moved = leg !== null && leg !== task.leg;
		return saveTripTask(
			{ id: task.id, tripId: trip.id, kind: task.kind, title, leg, person: choice.settle() ?? null, due_date: due?.due_date ?? null, due_time: due?.due_time ?? null, alert, timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
			moved ? trip.tasks.filter((other) => taskList(other) === leg).map((other) => other.id) : undefined,
		);
	}

	return (
		<TripPanel title={gift ? t.trips.tasks.editGift : t.trips.tasks.editRemember} onClose={onClose}>
			<div className="mt-3 flex flex-col gap-6">
				<Field label={t.trips.tasks.title} value={title} onChange={(e) => setTitle(e.target.value)} error={titleError} />
				{gift && (
					<>
						<PersonField choice={choice} error={personError ?? people.error ?? undefined} />
						<div className="flex flex-col gap-2">
							<p aria-hidden className="text-note font-medium text-foreground">
								{t.trips.tasks.when}
							</p>
							<SegmentedControl<TripLeg | "">
								label={t.trips.tasks.when}
								options={TRIP_LEGS.map((value) => ({ value, label: t.trips.tasks.legs[value] }))}
								value={leg ?? ""}
								onChange={(value) => setLeg(value || null)}
							/>
						</div>
					</>
				)}
				<DueFields trip={trip} list={taskList({ kind: task.kind, leg })} draft={draft} timeHint={t.trips.tasks.timeOptional} />
				{due && (
					<div className="flex flex-col gap-3">
						<AlertField draft={draft} />
						{/* Di una cosa già fatta non arriva niente, e non si promette. */}
						<div aria-live="polite">{alert && draft.valid && !task.done && <AlertNote trip={trip} due={due} alert={alert} />}</div>
					</div>
				)}
			</div>
			<EntryFooter
				inline
				editing
				valid={title.trim() !== "" && !titleError && !personError && draft.valid}
				save={save}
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

/** Per chi: i nomi da toccare, e sotto il campo per uno nuovo. */
function PersonField({ choice, error }: { choice: GiftPersonChoice; error?: string }) {
	const { t } = useI18n();
	const labelId = useId();
	const group = useRef<HTMLDivElement>(null);
	const { naming, setNaming, settle } = choice;

	/** Il campo si chiude, e il fuoco passa al nome scelto. Se non si può salvare resta aperto. */
	function confirm() {
		focusAfter(settle, (name) => {
			if (name === undefined) return null;
			return group.current?.querySelector<HTMLElement>('[aria-pressed="true"]') ?? group.current?.querySelector("button");
		});
	}

	return (
		<div ref={group} role="group" aria-labelledby={labelId} className="flex flex-col gap-1">
			<p id={labelId} className="text-note font-medium text-foreground">
				{t.trips.tasks.person}
			</p>
			<div className="flex flex-wrap gap-x-2">
				<GiftPersonChips choice={choice} />
			</div>
			{naming !== null && (
				<div className="flex items-end gap-3">
					<Field
						label={t.trips.tasks.newPerson}
						value={naming}
						autoFocus
						enterKeyHint="done"
						autoComplete="off"
						onChange={(e) => setNaming(e.target.value)}
						onKeyDown={(e) => {
							if (e.key !== "Enter" || isComposing(e)) return;
							e.preventDefault();
							confirm();
						}}
						className="flex-1 min-w-0"
					/>
					<Button variant="secondary" onClick={confirm} className="shrink-0">
						{t.trips.tasks.addPerson}
					</Button>
				</div>
			)}
			{error && (
				<p role="alert" className="text-note text-aka-ink">
					{error}
				</p>
			)}
		</div>
	);
}
