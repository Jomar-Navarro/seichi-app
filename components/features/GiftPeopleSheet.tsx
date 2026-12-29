"use client";

import { Plus, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";
import { StoneGroup } from "@/components/UI/Surface";
import { focusAfter } from "@/components/UI/focus-after";
import { fill } from "@/lib/i18n/format";
import type { GiftPerson } from "@/lib/trips";
import { useGiftPeople } from "./GiftPeople";
import { useI18n } from "./I18nProvider";
import { TripPanel } from "./TripPieces";
import { TaskProblems } from "./TripTaskRows";

const ICON_BUTTON =
	"shrink-0 w-11 h-11 flex items-center justify-center rounded-full text-muted cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground";

/** A chi si fanno i regali (#372): da qui si toglie un nome. Un tocco solo, senza conferma: si riscrive in un attimo. */
export default function GiftPeopleSheet({ saved, onClose }: { saved: GiftPerson[]; onClose: () => void }) {
	const { t } = useI18n();
	const actions = useGiftPeople(saved);
	const { people, add, remove } = actions;
	const [text, setText] = useState("");
	const input = useRef<HTMLInputElement>(null);
	const list = useRef<HTMLDivElement>(null);

	function submit(e: FormEvent) {
		e.preventDefault();
		if (!text.trim()) input.current?.focus();
		else if (add(text) !== null) setText("");
	}

	return (
		<TripPanel title={t.trips.tasks.peopleTitle} onClose={onClose}>
			<div ref={list} className="mt-3 shrink-0">
				<StoneGroup divider="text">
					{people.map((person, i) => (
						<div key={person.id} className="flex items-center min-h-14 pl-5 pr-1.5">
							<span className="flex-1 min-w-0 py-2 text-body font-medium wrap-break-word">{person.name}</span>
							<button
								type="button"
								// Il fuoco va al nome che prende il suo posto; tolto l'ultimo, al comando per aggiungerne.
								onClick={() =>
									focusAfter(
										() => remove(person),
										() => list.current?.querySelectorAll("button")[i],
									)
								}
								aria-label={fill(t.trips.tasks.removePerson, { name: person.name })}
								className={ICON_BUTTON}
							>
								<X size={20} strokeWidth={1.75} aria-hidden />
							</button>
						</div>
					))}
					<form key="add" onSubmit={submit} className="flex items-center min-h-14 pl-5 pr-1.5">
						<input
							ref={input}
							value={text}
							onChange={(e) => setText(e.target.value)}
							aria-label={t.trips.tasks.otherPerson}
							placeholder={t.trips.tasks.otherPerson}
							enterKeyHint="done"
							autoComplete="off"
							className="flex-1 min-w-0 h-11 bg-transparent text-body text-foreground placeholder:text-muted outline-none"
						/>
						<button type="submit" aria-label={t.trips.tasks.newPersonLabel} className={ICON_BUTTON}>
							<Plus size={22} strokeWidth={1.5} aria-hidden />
						</button>
					</form>
				</StoneGroup>
			</div>
			<TaskProblems actions={actions} className="mt-3" />
			<p className="mt-3 text-note text-muted">{t.trips.tasks.peopleHint}</p>
		</TripPanel>
	);
}
