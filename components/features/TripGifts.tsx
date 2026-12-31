"use client";

import { Bell } from "lucide-react";
import { useId, useRef, useState, type ReactNode } from "react";
import { ChipRow } from "@/components/UI/Chip";
import SectionTitle from "@/components/UI/SectionTitle";
import { DividedRows, StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { focusAfter } from "@/components/UI/focus-after";
import { SORT_ROW_ATTR } from "@/components/UI/useSortable";
import { isComposing } from "@/lib/composing";
import { fill } from "@/lib/i18n/format";
import { type TaskList, taskList, type Trip, TRIP_LEGS, type TripLeg, type TripTask } from "@/lib/trips";
import { GiftPersonChips, type GiftPeople, useGiftPeople, useGiftPerson } from "./GiftPeople";
import { useI18n } from "./I18nProvider";
import { useTripAlerts } from "./TripAlertFields";
import { SmallSubmit, TaskAddRow, type TaskActions, type TaskChange, TaskProblems, TaskRow, useTaskActions, useTaskSort } from "./TripTaskRows";

/**
 * I regali di un viaggio (#372): un foglio solo, con ciò che si porta all'andata e ciò che si
 * riporta al ritorno. In cima, finché ce n'è uno, quelli scritti prima che si potesse dire: con un
 * tocco vanno al loro posto, e nessuno lo indovina per loro.
 */
export default function TripGifts({
	trip,
	gifts,
	change,
	onEdit,
	onPeople,
	onAlert,
}: {
	trip: Trip;
	gifts: TripTask[];
	change: (change: TaskChange) => void;
	onEdit: (task: TripTask) => void;
	onPeople: () => void;
	onAlert: (leg: TripLeg) => void;
}) {
	const { t } = useI18n();
	const titleId = useId();
	const section = useRef<HTMLElement>(null);
	const people = useGiftPeople(trip.giftPeople);
	/** La sezione in cui si è scritto per ultimo: lì restano i nomi. Chiuderli al tocco altrove sposterebbe ciò che si tocca. */
	const [writing, setWriting] = useState<TripLeg | null>(null);
	// Qui e non nel gruppo: smistato l'ultimo il gruppo se ne va, e con lui l'errore che lo riporta.
	const sorting = useTaskActions(trip.id, change);

	const inList = (list: TaskList) => gifts.filter((gift) => taskList(gift) === list);
	const unsorted = inList("smistare");
	const legs = TRIP_LEGS.filter((leg) => !trip.closed || inList(leg).length > 0);

	/** Il fuoco passa al prossimo da smistare; smistato l'ultimo, lo segue nella sua sezione. */
	function sort(gift: TripTask, leg: TripLeg) {
		const i = unsorted.indexOf(gift);
		const next = unsorted[i + 1] ?? unsorted[i - 1] ?? gift;
		focusAfter(
			() => sorting.sort(gift, leg, inList(leg)),
			() => section.current?.querySelector<HTMLElement>(`[${SORT_ROW_ATTR}="${next.id}"] button`),
		);
	}

	return (
		<section ref={section} aria-labelledby={titleId}>
			<SectionTitle
				id={titleId}
				action={
					!trip.closed &&
					people.people.length > 0 && (
						<TextAction onClick={onPeople} className="-my-3">
							{t.trips.tasks.people}
						</TextAction>
					)
				}
			>
				{t.trips.tasks.gifts}
			</SectionTitle>
			<StoneGroup divider="full">
				{unsorted.length > 0 && (
					<GiftGroup key="smistare" list="smistare">
						<DividedRows>
							{unsorted.map((gift) => (
								<TaskRow
									key={gift.id}
									trip={trip}
									task={gift}
									end={
										<span className="shrink-0 flex items-center pr-3">
											{TRIP_LEGS.map((leg) => (
												<TextAction key={leg} onClick={() => sort(gift, leg)} className="px-2">
													<span aria-hidden>{t.trips.tasks.legs[leg]}</span>
													<span className="sr-only">{fill(t.trips.tasks.moveTo[leg], { title: gift.title })}</span>
												</TextAction>
											))}
										</span>
									}
									onToggle={() => sorting.toggle(gift)}
									onEdit={() => onEdit(gift)}
								/>
							))}
						</DividedRows>
						<TaskProblems actions={sorting} className="px-5 pt-1 pb-3" />
					</GiftGroup>
				)}
				{legs.map((leg) => (
					<GiftGroup key={leg} list={leg} action={!trip.closed && <GiftAlert trip={trip} leg={leg} gifts={inList(leg)} onOpen={() => onAlert(leg)} />}>
						<GiftLeg
							trip={trip}
							leg={leg}
							gifts={inList(leg)}
							people={people}
							change={change}
							onEdit={onEdit}
							writing={writing === leg}
							onWrite={() => setWriting(leg)}
						/>
					</GiftGroup>
				))}
			</StoneGroup>
		</section>
	);
}

/** Un gruppo dentro il foglio dei regali, col suo nome. */
function GiftGroup({ list, action, children }: { list: Exclude<TaskList, "ricordare">; action?: ReactNode; children: ReactNode }) {
	const { t } = useI18n();
	const titleId = useId();
	return (
		<div role="group" aria-labelledby={titleId} data-gift-list={list}>
			<div className="flex items-center justify-between gap-3 min-h-11 px-5 pt-1">
				<h3 id={titleId} className="text-note font-medium">
					{t.trips.tasks.groups[list]}
				</h3>
				{action}
			</div>
			{children}
		</div>
	);
}

/** L'avviso dell'elenco (#394): «Avvisami», o quando arriva. Senza niente da comprare non c'è niente da ricordare. */
function GiftAlert({ trip, leg, gifts, onOpen }: { trip: Trip; leg: TripLeg; gifts: TripTask[]; onOpen: () => void }) {
	const { t } = useI18n();
	const { coming, brief } = useTripAlerts(trip);
	const saved = trip.giftAlerts.find((alert) => alert.leg === leg);
	const when = saved && coming(saved, saved.alert) ? brief(saved, saved.alert) : null;
	if (!when && gifts.every((gift) => gift.done)) return null;
	return (
		<TextAction onClick={onOpen} className="shrink-0 gap-1.5 px-1 -mr-1">
			<Bell size={16} strokeWidth={1.75} aria-hidden />
			<span aria-hidden>{when ?? t.trips.tasks.alertMe}</span>
			<span className="sr-only">{when ? fill(t.trips.tasks.alertSetLabel[leg], { when }) : t.trips.tasks.alertMeLabel[leg]}</span>
		</TextAction>
	);
}

/** Ciò che si porta, o si riporta: si scrive, si spunta e si mette in ordine. */
function GiftLeg({
	trip,
	leg,
	gifts,
	people,
	change,
	onEdit,
	writing,
	onWrite,
}: {
	trip: Trip;
	leg: TripLeg;
	gifts: TripTask[];
	people: GiftPeople;
	change: (change: TaskChange) => void;
	onEdit: (task: TripTask) => void;
	writing: boolean;
	onWrite: () => void;
}) {
	const actions = useTaskActions(trip.id, change);
	const { list, grip } = useTaskSort(gifts, actions);
	return (
		<>
			<div ref={list}>
				<DividedRows>
					{gifts.map((gift, i) => (
						<TaskRow
							key={gift.id}
							trip={trip}
							task={gift}
							// Senza maniglia il suo posto resta: i nomi stanno in colonna fra una sezione e l'altra.
							end={grip(gift, i) ?? <span aria-hidden className="shrink-0 w-13" />}
							onToggle={() => actions.toggle(gift)}
							onEdit={() => onEdit(gift)}
						/>
					))}
					{!trip.closed && <GiftWriter key="add" leg={leg} actions={actions} people={people} open={writing} onOpen={onWrite} />}
				</DividedRows>
			</div>
			<TaskProblems actions={actions} className="px-5 pt-1 pb-3" />
		</>
	);
}

/**
 * Dove si scrive un regalo. Sotto, la frase continua: «Tè verde», «Per Giulia». Il nome resta scelto
 * per il regalo dopo, finché non lo si tocca di nuovo.
 */
function GiftWriter({ leg, actions, people, open, onOpen }: { leg: TripLeg; actions: TaskActions; people: GiftPeople; open: boolean; onOpen: () => void }) {
	const { t } = useI18n();
	const [text, setText] = useState("");
	const choice = useGiftPerson(people, null);
	const input = useRef<HTMLInputElement>(null);

	function add() {
		if (!text.trim()) return;
		const person = choice.settle();
		if (person !== undefined && actions.add(text, { kind: "regalo", leg, person })) setText("");
	}
	function name() {
		if (choice.settle() !== undefined) input.current?.focus();
	}
	const { naming } = choice;
	return (
		<div className={open ? "pb-2" : ""}>
			<TaskAddRow
				label={t.trips.tasks.addGift[leg]}
				placeholder={t.trips.tasks.giftHint[leg]}
				value={text}
				onChange={setText}
				onAdd={add}
				onFocus={() => {
					// Riaprendo la riga, un campo del nome rimasto vuoto si riprenderebbe il fuoco.
					if (!open && !naming?.trim()) choice.setNaming(null);
					onOpen();
				}}
				inputRef={input}
			/>
			{open && (
				<div className="flex items-center min-h-11 pl-5">
					<span aria-hidden className="shrink-0 w-9 text-note text-muted">
						{t.trips.tasks.giftFor}
					</span>
					{naming === null ? (
						<ChipRow role="group" aria-label={t.trips.tasks.person} className="flex-1 min-w-0 mr-0 pr-5">
							<GiftPersonChips choice={choice} />
						</ChipRow>
					) : (
						<form
							onSubmit={(e) => {
								e.preventDefault();
								name();
							}}
							className="flex-1 min-w-0 flex items-center gap-3 pr-3"
						>
							<input
								value={naming}
								onChange={(e) => choice.setNaming(e.target.value)}
								onKeyDown={(e) => {
									if (e.key !== "Escape" || isComposing(e)) return;
									choice.setNaming(null);
									input.current?.focus();
								}}
								autoFocus={naming === ""}
								aria-label={t.trips.tasks.newPersonLabel}
								placeholder={t.trips.tasks.newPerson}
								enterKeyHint="done"
								autoComplete="off"
								className="flex-1 min-w-0 h-11 bg-transparent text-body text-foreground placeholder:text-muted outline-none"
							/>
							{naming.trim() !== "" && <SmallSubmit>{t.trips.tasks.addPerson}</SmallSubmit>}
						</form>
					)}
				</div>
			)}
			{open && <TaskProblems actions={people} className="px-5 pb-1" />}
		</div>
	);
}
