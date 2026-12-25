"use client";

import { Plus } from "lucide-react";
import { startTransition, useId, useOptimistic, useState, type FormEvent, type ReactNode } from "react";
import { orderTripTasks, saveTripTask, setTripTaskDone } from "@/app/(main)/viaggi/actions";
import { announce } from "@/components/UI/Announcer";
import { CheckMark } from "@/components/UI/Checkbox";
import SectionTitle from "@/components/UI/SectionTitle";
import { SortGrip, SortRow } from "@/components/UI/SortRow";
import TextAction from "@/components/UI/TextAction";
import { StoneGroup } from "@/components/UI/Surface";
import { useSortable } from "@/components/UI/useSortable";
import { logClientError } from "@/lib/client-errors";
import { fill, formatDate } from "@/lib/i18n/format";
import { notesLength } from "@/lib/notes";
import { moveItem } from "@/lib/reorder";
import { TASK_TITLE_MAX, type Trip, type TripTask } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";

type Change = { kind: "done"; id: string; done: boolean } | { kind: "add"; task: TripTask } | { kind: "order"; ids: string[] };

function apply(tasks: TripTask[], change: Change): TripTask[] {
	if (change.kind === "add") return tasks.some((task) => task.id === change.task.id) ? tasks : [...tasks, change.task];
	if (change.kind === "order") {
		const { ids } = change;
		return [...ids.flatMap((id) => tasks.filter((task) => task.id === id)), ...tasks.filter((task) => !ids.includes(task.id))];
	}
	return tasks.map((task) => (task.id === change.id ? { ...task, done: change.done } : task));
}

/**
 * I promemoria di un viaggio (#312): «Da ricordare» e «Regali da portare». Si aggiunge
 * scrivendo e premendo Invio, uno dopo l'altro, senza aprire un pannello: la lista di ciò che
 * va in valigia si scrive di getto. La data e la persona si aggiungono toccando la riga.
 *
 * La spunta e l'ordine (#345) sono subito a schermo e il server arriva dopo; se rifiuta, tornano
 * com'erano e lo dice.
 */
export default function TripTasks({ trip, onEdit, className = "" }: { trip: Trip; onEdit: (task: TripTask) => void; className?: string }) {
	const [tasks, change] = useOptimistic(trip.tasks, apply);
	// A viaggio chiuso si leggono soltanto: un elenco vuoto non ha più niente da dire.
	const lists = (["ricordare", "regalo"] as const).filter((kind) => !trip.closed || tasks.some((task) => task.kind === kind));
	if (lists.length === 0) return null;
	return (
		<div className={`flex-col gap-8 ${className}`}>
			{lists.map((kind) => (
				<TaskList key={kind} kind={kind} trip={trip} tasks={tasks.filter((task) => task.kind === kind)} change={change} onEdit={onEdit} />
			))}
		</div>
	);
}

function TaskList({
	kind,
	trip,
	tasks,
	change,
	onEdit,
}: {
	kind: TripTask["kind"];
	trip: Trip;
	tasks: TripTask[];
	change: (change: Change) => void;
	onEdit: (task: TripTask) => void;
}) {
	const { t } = useI18n();
	const titleId = useId();
	const gift = kind === "regalo";
	const [text, setText] = useState("");
	const [error, setError] = useState<string | null>(null);
	/** Scritte e rifiutate: restano qui, tutte, finché non si salvano. In fila se ne perdevano. */
	const [failed, setFailed] = useState<TripTask[]>([]);

	function toggle(task: TripTask) {
		setError(null);
		startTransition(async () => {
			change({ kind: "done", id: task.id, done: !task.done });
			try {
				const result = await setTripTaskDone(task.id, !task.done);
				if (result.error) startTransition(() => setError(result.error ?? null));
			} catch (e) {
				logClientError("[viaggio] spunta:", e);
				startTransition(() => setError(t.trips.errors.saveFailed));
			}
		});
	}

	const { list, grip } = useSortable(
		tasks.map((task) => task.id),
		(from, to) => {
			const ids = moveItem(tasks, from, to).map((task) => task.id);
			setError(null);
			announce(fill(t.common.moved, { name: tasks[from].title, n: to + 1, total: tasks.length }));
			startTransition(async () => {
				change({ kind: "order", ids });
				try {
					const result = await orderTripTasks(ids);
					if (result.error) startTransition(() => setError(result.error ?? null));
				} catch (e) {
					logClientError("[viaggio] ordine dei promemoria:", e);
					startTransition(() => setError(t.trips.errors.saveFailed));
				}
			});
		},
	);

	function add(e: FormEvent) {
		e.preventDefault();
		const title = text.trim();
		if (!title) return;
		if (notesLength(title) > TASK_TITLE_MAX) {
			setError(fill(t.trips.tasks.titleInvalid, { max: TASK_TITLE_MAX }));
			return;
		}
		const task: TripTask = { id: newUuid(), kind, title, person: null, due_date: null, done: false };
		setError(null);
		setText("");
		send(task);
	}

	/** Lo stesso id a ogni prova: una salvata davvero, ma senza risposta, non si ripete. */
	function send(task: TripTask) {
		const { id, title } = task;
		startTransition(async () => {
			change({ kind: "add", task });
			const undo = (message: string) =>
				startTransition(() => {
					setError(message);
					setFailed((prev) => [...prev, task]);
				});
			try {
				const result = await saveTripTask({ id, tripId: trip.id, kind, title, person: null, due_date: null });
				if (result.error) undo(result.error);
				else announce(fill(t.trips.tasks.added, { title }));
			} catch (err) {
				logClientError("[viaggio] promemoria:", err);
				undo(t.trips.errors.saveFailed);
			}
		});
	}

	function retry() {
		setError(null);
		setFailed([]);
		failed.forEach(send);
	}

	const row = (task: TripTask, i: number) => (
		<TaskRow
			key={task.id}
			task={task}
			readOnly={trip.closed}
			grip={tasks.length > 1 && <SortGrip name={task.title} {...grip(i)} className="mr-2" />}
			onToggle={() => toggle(task)}
			onEdit={() => onEdit(task)}
		/>
	);

	return (
		<section aria-labelledby={titleId}>
			<SectionTitle id={titleId}>{gift ? t.trips.tasks.gifts : t.trips.tasks.remember}</SectionTitle>
			<div ref={list}>
				<StoneGroup>
					{/* Una cosa fatta resta al suo posto: un tocco sbagliato si corregge lì. */}
					{tasks.map(row)}
					{!trip.closed && (
						<form key="add" onSubmit={add} className="flex items-center gap-3.5 min-h-14 pl-5 pr-3">
							<Plus size={22} strokeWidth={1.5} aria-hidden className="shrink-0 text-muted" />
							<input
								value={text}
								onChange={(e) => setText(e.target.value)}
								aria-label={gift ? t.trips.tasks.addGift : t.trips.tasks.addRemember}
								placeholder={gift ? t.trips.tasks.addGift : t.trips.tasks.addRemember}
								enterKeyHint="done"
								autoComplete="off"
								className="flex-1 min-w-0 h-11 bg-transparent text-body text-foreground placeholder:text-muted outline-none"
							/>
							{text.trim() !== "" && (
								<button
									type="submit"
									className="shrink-0 h-11 px-2 rounded-inner text-note font-medium text-foreground cursor-pointer active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
								>
									{t.trips.tasks.add}
								</button>
							)}
						</form>
					)}
				</StoneGroup>
			</div>
			{error && (
				<p role="alert" className="mt-3 text-note text-aka-ink">
					{error}
				</p>
			)}
			{failed.length > 0 && (
				<div className="flex items-center justify-between gap-3">
					<p className="min-w-0 text-note text-muted break-words">{fill(t.trips.tasks.notSaved, { titles: failed.map((task) => task.title).join(", ") })}</p>
					<TextAction onClick={retry} className="shrink-0">
						{t.common.retry}
					</TextAction>
				</div>
			)}
		</section>
	);
}

/** Una riga: il cerchio spunta, il testo apre il pannello, la maniglia la sposta. */
function TaskRow({
	task,
	readOnly,
	grip,
	onToggle,
	onEdit,
}: {
	task: TripTask;
	readOnly: boolean;
	grip: ReactNode;
	onToggle: () => void;
	onEdit: () => void;
}) {
	const { t, locale } = useI18n();
	const note = task.person
		? fill(t.trips.tasks.forPerson, { name: task.person })
		: task.due_date
			? fill(t.trips.tasks.dueBy, { date: formatDate(task.due_date, locale) })
			: null;
	const text = (
		<>
			<span className={`text-body font-medium break-words ${task.done ? "text-muted line-through" : ""}`}>{task.title}</span>
			{note && <span className="text-note text-muted">{note}</span>}
		</>
	);
	if (readOnly) {
		return (
			<div className="flex items-center gap-3.5 min-h-14 px-5 py-2">
				<CheckMark checked={task.done} />
				<span className="flex-1 min-w-0 flex flex-col">{text}</span>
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
				className="flex-1 min-w-0 flex flex-col justify-center pr-3 py-2 text-left cursor-pointer active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
			>
				{text}
			</button>
			{grip}
		</SortRow>
	);
}
