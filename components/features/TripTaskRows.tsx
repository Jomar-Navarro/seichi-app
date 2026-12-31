"use client";

import { Bell, Plus } from "lucide-react";
import { useState, type FormEvent, type ReactNode, type Ref } from "react";
import { orderTripTasks, saveTripTask, setTripTaskDone, sortTripGift } from "@/app/(main)/viaggi/actions";
import { announce } from "@/components/UI/Announcer";
import { CheckMark } from "@/components/UI/Checkbox";
import { SortGrip, SortRow } from "@/components/UI/SortRow";
import TextAction from "@/components/UI/TextAction";
import { useSortable } from "@/components/UI/useSortable";
import { fill } from "@/lib/i18n/format";
import { notesLength } from "@/lib/notes";
import { moveItem } from "@/lib/reorder";
import { TASK_TITLE_MAX, type Trip, type TripLeg, type TripTask } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import { useTripAlerts } from "./TripAlertFields";
import { useInstantChange } from "./useInstantChange";

/*
 * Ciò che «Da ricordare» (`TripTasks`) e i regali (`TripGifts`) hanno in comune: le righe, la riga
 * per aggiungere, e ciò che si salva da un elenco senza aprire un pannello.
 */

export type TaskChange =
	| { kind: "done"; id: string; done: boolean }
	| { kind: "add"; task: TripTask }
	| { kind: "order"; ids: string[] }
	/** Un regalo smistato va in fondo alla sua sezione, come lo scrive `sortTripGift()`. */
	| { kind: "sort"; task: TripTask; leg: TripLeg };

export function applyTaskChange(tasks: TripTask[], change: TaskChange): TripTask[] {
	switch (change.kind) {
		case "add":
			return tasks.some((task) => task.id === change.task.id) ? tasks : [...tasks, change.task];
		case "order": {
			const { ids } = change;
			return [...ids.flatMap((id) => tasks.filter((task) => task.id === id)), ...tasks.filter((task) => !ids.includes(task.id))];
		}
		case "sort":
			return [...tasks.filter((task) => task.id !== change.task.id), { ...change.task, leg: change.leg }];
		case "done":
			return tasks.map((task) => (task.id === change.id ? { ...task, done: change.done } : task));
	}
}

/** Le modifiche di un elenco, con ciò che non si è potuto salvare. */
export function useTaskActions(tripId: string, change: (change: TaskChange) => void) {
	const { t } = useI18n();
	const { error, setError, run } = useInstantChange(change);
	/** Scritti e rifiutati: restano qui, tutti e per intero, finché non si salvano. In fila se ne perdevano. */
	const [failed, setFailed] = useState<TripTask[]>([]);

	/** Lo stesso id a ogni prova: uno salvato davvero, ma senza risposta, non si ripete. */
	function send(task: TripTask) {
		run({ kind: "add", task }, () => saveTripTask({ ...task, tripId }), "[viaggio] promemoria:", {
			saved: fill(t.trips.tasks.added, { title: task.title }),
			lost: () => setFailed((prev) => [...prev, task]),
		});
	}

	return {
		error,
		failed: failed.map((task) => task.title),
		/** Falso se il testo non si può salvare: chi scrive lo tiene nel campo. */
		add(text: string, about: Pick<TripTask, "kind" | "leg" | "person">): boolean {
			const title = text.trim();
			if (!title) return false;
			if (notesLength(title) > TASK_TITLE_MAX) {
				setError(fill(t.trips.tasks.titleInvalid, { max: TASK_TITLE_MAX }));
				return false;
			}
			send({ ...about, id: newUuid(), title, due_date: null, due_time: null, alert: null, done: false });
			return true;
		},
		retry() {
			setFailed([]);
			failed.forEach(send);
		},
		toggle(task: TripTask) {
			run({ kind: "done", id: task.id, done: !task.done }, () => setTripTaskDone(task.id, !task.done), "[viaggio] spunta:");
		},
		order(tasks: TripTask[], from: number, to: number) {
			const ids = moveItem(tasks, from, to).map((task) => task.id);
			announce(fill(t.common.moved, { name: tasks[from].title, n: to + 1, total: tasks.length }));
			run({ kind: "order", ids }, () => orderTripTasks(ids), "[viaggio] ordine dei promemoria:");
		},
		/** `after`: i regali che nella sezione ci sono già. */
		sort(task: TripTask, leg: TripLeg, after: TripTask[]) {
			run({ kind: "sort", task, leg }, () => sortTripGift(task.id, leg, after.map((other) => other.id)), "[viaggio] regalo smistato:", {
				saved: fill(t.trips.tasks.moveTo[leg], { title: task.title }),
			});
		},
	};
}

export type TaskActions = ReturnType<typeof useTaskActions>;

/** Un elenco che si mette in ordine: dove si attacca, e la maniglia di ogni riga. Una riga sola non ne ha. */
export function useTaskSort(tasks: TripTask[], actions: TaskActions) {
	const { list, grip } = useSortable(
		tasks.map((task) => task.id),
		(from, to) => actions.order(tasks, from, to),
	);
	return {
		list,
		grip: (task: TripTask, i: number) => (tasks.length > 1 ? <SortGrip name={task.title} {...grip(i)} className="mr-2" /> : null),
	};
}

/** Cosa non si è salvato, e «Riprova». */
export function TaskProblems({ actions: { error, failed, retry }, className = "" }: { actions: Pick<TaskActions, "error" | "failed" | "retry">; className?: string }) {
	const { t } = useI18n();
	if (!error && failed.length === 0) return null;
	return (
		<div className={className}>
			{error && (
				<p role="alert" className="text-note text-aka-ink">
					{error}
				</p>
			)}
			{failed.length > 0 && (
				<div className="flex items-center justify-between gap-3">
					<p className="min-w-0 text-note text-muted wrap-break-word">{fill(t.trips.tasks.notSaved, { titles: failed.join(", ") })}</p>
					<TextAction onClick={retry} className="shrink-0">
						{t.common.retry}
					</TextAction>
				</div>
			)}
		</div>
	);
}

/** La riga in fondo a un elenco: si scrive, e Invio aggiunge. */
export function TaskAddRow({
	label,
	placeholder = label,
	value,
	onChange,
	onAdd,
	onFocus,
	inputRef,
	wide = false,
}: {
	label: string;
	placeholder?: string;
	value: string;
	onChange: (value: string) => void;
	onAdd: () => void;
	onFocus?: () => void;
	inputRef?: Ref<HTMLInputElement>;
	/** Sotto righe col segno largo 28, come i numeri (#378): il testo comincia dove comincia il loro. */
	wide?: boolean;
}) {
	const { t } = useI18n();
	function submit(e: FormEvent) {
		e.preventDefault();
		onAdd();
	}
	return (
		<form onSubmit={submit} className="flex items-center gap-3.5 min-h-14 pl-5 pr-3">
			<Plus size={22} strokeWidth={1.5} aria-hidden className={`shrink-0 text-muted ${wide ? "w-7" : ""}`} />
			<input
				ref={inputRef}
				value={value}
				onChange={(e) => onChange(e.target.value)}
				onFocus={onFocus}
				aria-label={label}
				placeholder={placeholder}
				enterKeyHint="done"
				autoComplete="off"
				className="flex-1 min-w-0 h-11 bg-transparent text-body text-foreground placeholder:text-muted outline-none"
			/>
			{value.trim() !== "" && <SmallSubmit>{t.trips.tasks.add}</SmallSubmit>}
		</form>
	);
}

/** Il comando di una riga in cui si scrive: compare quando c'è qualcosa da aggiungere. */
export function SmallSubmit({ children }: { children: ReactNode }) {
	return (
		<button
			type="submit"
			className="shrink-0 h-11 px-2 rounded-inner text-note font-medium text-foreground cursor-pointer active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
		>
			{children}
		</button>
	);
}

/** Una riga: il cerchio spunta, il testo apre il pannello, e in fondo ciò che la sposta. */
export function TaskRow({
	trip,
	task,
	end,
	onToggle,
	onEdit,
}: {
	trip: Trip;
	task: TripTask;
	end: ReactNode;
	onToggle: () => void;
	onEdit: () => void;
}) {
	const { t } = useI18n();
	const { coming, when } = useTripAlerts(trip);
	const forPerson = task.person && fill(t.trips.tasks.forPerson, { name: task.person });
	// Chi riceve un regalo sta a destra, in colonna; in uno da smistare lì ci sono i due comandi.
	const aside = task.person && task.leg !== null;
	// Di una cosa fatta il quando non serve più.
	const due = task.due_date && !task.done ? { due_date: task.due_date, due_time: task.due_time } : null;
	const shape = "items-center justify-between gap-3";
	const text = (
		<>
			<span className="min-w-0 flex flex-col">
				<span className={`max-w-full text-body font-medium wrap-break-word ${task.done ? "text-muted line-through" : ""}`}>{task.title}</span>
				{forPerson && !aside && <span className="text-note text-muted">{forPerson}</span>}
				{due && (
					<span className="flex items-center gap-1.5 text-note text-muted">
						{when(due)}
						{coming(due, task.alert) && (
							<>
								<Bell size={14} strokeWidth={1.75} aria-hidden className="shrink-0" />
								<span className="sr-only">, {t.trips.tasks.withAlert}</span>
							</>
						)}
					</span>
				)}
			</span>
			{aside && (
				<>
					<span aria-hidden className="shrink-0 max-w-2/5 text-right text-body text-muted wrap-break-word">
						{task.person}
					</span>
					<span className="sr-only">{forPerson}</span>
				</>
			)}
		</>
	);
	if (trip.closed) {
		return (
			<div className="flex items-center gap-3.5 min-h-14 px-5 py-2">
				<CheckMark checked={task.done} />
				<span className={`flex-1 min-w-0 flex ${shape}`}>{text}</span>
			</div>
		);
	}
	return (
		<SortRow id={task.id} className="flex items-stretch min-h-14">
			<button
				type="button"
				role="checkbox"
				aria-checked={task.done}
				aria-label={task.title}
				onClick={onToggle}
				className="shrink-0 w-14 pl-1 flex items-center justify-center cursor-pointer press-small focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
			>
				<CheckMark checked={task.done} />
			</button>
			<button
				type="button"
				onClick={onEdit}
				className={`relative flex-1 min-w-0 flex ${shape} pr-3 py-2 text-left cursor-pointer active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground`}
			>
				{text}
			</button>
			{end}
		</SortRow>
	);
}
