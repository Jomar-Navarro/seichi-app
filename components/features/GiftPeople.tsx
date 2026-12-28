"use client";

import { Check, Plus } from "lucide-react";
import { useOptimistic, useState } from "react";
import { addGiftPerson, removeGiftPerson } from "@/app/(main)/viaggi/actions";
import Chip from "@/components/UI/Chip";
import { fill } from "@/lib/i18n/format";
import { notesLength } from "@/lib/notes";
import { type GiftPerson, samePerson, TASK_PERSON_MAX } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import { useInstantChange } from "./useInstantChange";

type Change = { add: GiftPerson } | { remove: string };

function apply(people: GiftPerson[], change: Change): GiftPerson[] {
	if ("remove" in change) return people.filter((person) => person.id !== change.remove);
	// Riletto dal server mentre un'altra modifica è in corso, c'è già.
	return people.some((person) => samePerson(person.name, change.add.name)) ? people : [...people, change.add];
}

/** Le persone a cui si fanno i regali (#372), le stesse per ogni viaggio: si aggiungono e si tolgono subito. */
export function useGiftPeople(saved: GiftPerson[]) {
	const { t } = useI18n();
	const [people, change] = useOptimistic(saved, apply);
	const { error, setError, run } = useInstantChange(change);
	return {
		people,
		error,
		/** Il nome da usare: quello già in elenco, se c'è. `null` = non si può salvare, e `error` lo dice. */
		add(text: string): string | null {
			const name = text.trim();
			if (!name) return null;
			const known = people.find((person) => samePerson(person.name, name));
			if (known) return known.name;
			if (notesLength(name) > TASK_PERSON_MAX) {
				setError(fill(t.trips.tasks.titleInvalid, { max: TASK_PERSON_MAX }));
				return null;
			}
			const person = { id: newUuid(), name };
			run({ add: person }, () => addGiftPerson(person), "[regali] persona:", { saved: fill(t.trips.tasks.personAdded, { name }) });
			return name;
		},
		remove({ id, name }: GiftPerson) {
			run({ remove: id }, () => removeGiftPerson(id), "[regali] persona, eliminazione:", { saved: fill(t.trips.tasks.personRemoved, { name }) });
		},
	};
}

export type GiftPeople = ReturnType<typeof useGiftPeople>;

/** Per chi è un regalo: un nome scelto fra i chip, nessuno, o uno nuovo che si sta scrivendo (`naming`). */
export function useGiftPerson(people: GiftPeople, initial: string | null) {
	const [person, setPerson] = useState(initial);
	const [naming, setNaming] = useState<string | null>(null);
	return {
		people,
		person,
		naming,
		pick: setPerson,
		setNaming,
		/** Un nome scritto e non confermato vale: chi salva lo dà per messo. `undefined` = non si può salvare. */
		settle(): string | null | undefined {
			if (!naming?.trim()) {
				setNaming(null);
				return person;
			}
			const name = people.add(naming);
			if (name === null) return undefined;
			setPerson(name);
			setNaming(null);
			return name;
		},
	};
}

export type GiftPersonChoice = ReturnType<typeof useGiftPerson>;

/** I nomi da toccare. Quello scelto si vede anche se nell'elenco non c'è più. */
export function GiftPersonChips({ choice: { people, person, naming, pick, setNaming } }: { choice: GiftPersonChoice }) {
	const { t } = useI18n();
	const names = people.people.map(({ name }) => name);
	if (person !== null && !names.some((name) => samePerson(name, person))) names.push(person);
	return (
		<>
			{names.map((name) => {
				const chosen = person !== null && samePerson(name, person);
				return (
					<Chip
						key={name}
						aria-pressed={chosen}
						selected={chosen}
						// Il fuoco resta dove si scrive: con Invio si salva il regalo, e la tastiera del telefono non scende.
						onMouseDown={(e) => e.preventDefault()}
						onClick={() => pick(chosen ? null : name)}
					>
						{chosen && <Check size={14} strokeWidth={2} aria-hidden />}
						{name}
					</Chip>
				);
			})}
			{naming === null && (
				<Chip aria-label={t.trips.tasks.newPersonLabel} onClick={() => setNaming("")}>
					<Plus size={14} strokeWidth={1.75} aria-hidden />
					{t.trips.tasks.newPerson}
				</Chip>
			)}
		</>
	);
}
