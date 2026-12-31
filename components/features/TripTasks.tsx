"use client";

import { useId, useOptimistic, useState } from "react";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import { taskList, type Trip, type TripLeg, type TripTask } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TripGifts from "./TripGifts";
import { applyTaskChange, TaskAddRow, type TaskChange, TaskProblems, TaskRow, useTaskActions, useTaskSort } from "./TripTaskRows";

/**
 * I promemoria di un viaggio (#312): «Da ricordare» e i regali (#372). Si aggiunge scrivendo e
 * premendo Invio, uno dopo l'altro, senza aprire un pannello: la lista di ciò che va in valigia si
 * scrive di getto. Quando, e se avvisa, si aggiunge toccando la riga.
 *
 * La spunta e l'ordine (#345) sono subito a schermo e il server arriva dopo; se rifiuta, tornano
 * com'erano e lo dice.
 */
export default function TripTasks({
	trip,
	onEdit,
	onPeople,
	onAlert,
	className = "",
}: {
	trip: Trip;
	onEdit: (task: TripTask) => void;
	/** Apre l'elenco delle persone a cui si fanno i regali. */
	onPeople: () => void;
	/** Apre l'avviso di un elenco di regali (#394). */
	onAlert: (leg: TripLeg) => void;
	className?: string;
}) {
	const [tasks, change] = useOptimistic(trip.tasks, applyTaskChange);
	const remember = tasks.filter((task) => taskList(task) === "ricordare");
	const gifts = tasks.filter((task) => taskList(task) !== "ricordare");
	// A viaggio chiuso si leggono soltanto: un elenco vuoto non ha più niente da dire.
	if (trip.closed && tasks.length === 0) return null;
	return (
		<div className={`flex-col gap-8 ${className}`}>
			{(!trip.closed || remember.length > 0) && <RememberList trip={trip} tasks={remember} change={change} onEdit={onEdit} />}
			{(!trip.closed || gifts.length > 0) && <TripGifts trip={trip} gifts={gifts} change={change} onEdit={onEdit} onPeople={onPeople} onAlert={onAlert} />}
		</div>
	);
}

function RememberList({ trip, tasks, change, onEdit }: { trip: Trip; tasks: TripTask[]; change: (change: TaskChange) => void; onEdit: (task: TripTask) => void }) {
	const { t } = useI18n();
	const titleId = useId();
	const actions = useTaskActions(trip.id, change);
	const { list, grip } = useTaskSort(tasks, actions);
	const [text, setText] = useState("");
	return (
		<section aria-labelledby={titleId}>
			<SectionTitle id={titleId}>{t.trips.tasks.lists.ricordare}</SectionTitle>
			<div ref={list}>
				<StoneGroup>
					{/* Una cosa fatta resta al suo posto: un tocco sbagliato si corregge lì. */}
					{tasks.map((task, i) => (
						<TaskRow key={task.id} trip={trip} task={task} end={grip(task, i)} onToggle={() => actions.toggle(task)} onEdit={() => onEdit(task)} />
					))}
					{!trip.closed && (
						<TaskAddRow
							key="add"
							label={t.trips.tasks.addRemember}
							value={text}
							onChange={setText}
							onAdd={() => {
								if (actions.add(text, { kind: "ricordare", leg: null, person: null })) setText("");
							}}
						/>
					)}
				</StoneGroup>
			</div>
			<TaskProblems actions={actions} className="mt-3" />
		</section>
	);
}
