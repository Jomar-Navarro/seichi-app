"use client";

import { Bell } from "lucide-react";
import { type ReactNode, useId, useRef, useState, useSyncExternalStore } from "react";
import DatePicker from "@/components/UI/DatePicker";
import SelectField from "@/components/UI/SelectField";
import TextAction from "@/components/UI/TextAction";
import { isComputer, subscribeComputer } from "@/lib/app-lock";
import { finishTime } from "@/lib/clock-input";
import { fill, formatDate } from "@/lib/i18n/format";
import { alertClock, alertMoment, alertsFor, type Due, keepAlert, openDay, readyDays, type TripAlert } from "@/lib/trip-alerts";
import type { TaskList, Trip, TripLeg } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TimeField from "./TimeField";
import { useClientClock, useClientToday } from "./useClientNow";
import { usePushHere } from "./usePushHere";

/*
 * Data, ora e avviso di una cosa da ricordare, di un regalo o di un elenco di regali (#394), come nel
 * calendario del telefono: i campi, e la frase che dice quando l'avviso arriverà davvero.
 */

/** Ciò che si sta scegliendo. `due` è `null` senza un giorno; `valid` è falso con un'ora scritta a metà. */
export function useDueDraft(saved: { due_date: string | null; due_time: string | null; alert: TripAlert | null }) {
	const [date, pickDate] = useState(saved.due_date ?? "");
	const [time, setTime] = useState(saved.due_time ?? "");
	const [picked, setAlert] = useState(saved.alert);
	const due_time = time === "" ? null : finishTime(time);
	return {
		date,
		time,
		// Derivato e non riscritto: tolta l'ora e rimessa, «30 minuti prima» torna com'era.
		alert: time === "" ? keepAlert(picked, null) : picked,
		due: date === "" ? null : { due_date: date, due_time },
		valid: time === "" || due_time !== null,
		setTime,
		setAlert,
		setDate(next: string) {
			pickDate(next);
			if (next !== "") return;
			setTime("");
			setAlert(null);
		},
	};
}
export type DueDraft = ReturnType<typeof useDueDraft>;

/** Il giorno, e accanto l'ora: senza un giorno un'ora non vuol dire niente. */
export function DueFields({ trip, list, draft, timeHint }: { trip: Trip; list: TaskList; draft: DueDraft; timeHint: string }) {
	const { t } = useI18n();
	const today = useClientToday();
	const labelId = useId();
	const dated = draft.date !== "";
	return (
		<div className={dated ? "grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-3" : ""}>
			<div className="flex flex-col gap-2">
				<p id={labelId} className="text-note font-medium text-foreground">
					{t.trips.tasks.due}
				</p>
				<DatePicker
					variant="field"
					labelledBy={labelId}
					value={draft.date}
					onChange={draft.setDate}
					placeholder={t.trips.tasks.noDue}
					clearLabel={t.trips.tasks.clearDue}
					half={dated ? "day" : undefined}
					min={today ?? undefined}
					openAt={today ? openDay(trip, list, today) : undefined}
					ready={today ? readyDays(trip, list, today).map(({ day, date }) => ({ label: t.trips.tasks.readyDays[day], date })) : undefined}
					range={{ start: trip.start_date, end: trip.end_date ?? trip.start_date, label: t.trips.tasks.inTrip }}
				/>
			</div>
			{dated && <TimeField label={t.trips.tasks.time} hint={timeHint} value={draft.time} onChange={draft.setTime} />}
		</div>
	);
}

/** `always`: l'avviso c'è per forza, e si sceglie solo quanto prima (un elenco di regali). */
export function AlertField({ draft, always = false }: { draft: DueDraft; always?: boolean }) {
	const { t } = useI18n();
	const names = draft.time === "" ? t.trips.tasks.dayAlerts : t.trips.tasks.alerts;
	return (
		<SelectField
			label={t.trips.tasks.alert}
			icon={<Bell size={18} strokeWidth={1.5} className="text-muted" />}
			options={[
				...(always ? [] : [{ value: "", label: t.trips.tasks.noAlert }]),
				...alertsFor(draft.time === "" ? null : draft.time).map((value, i) => ({
					value,
					label: (names as Record<TripAlert, string>)[value],
					divider: i === 0 && !always,
				})),
			]}
			selected={draft.alert ?? ""}
			onChange={(value) => draft.setAlert((value || null) as TripAlert | null)}
		/>
	);
}

/**
 * Che cosa succederà con ciò che è scelto, in una frase sola: quando arriva, o perché non arriverà.
 * Senza un avviso resta vuota ma montata: una regione che nasce col suo testo non si annuncia.
 */
export function AlertNote({ trip, due, alert, gifts }: { trip: Trip; due: Due | null; alert: TripAlert | null; gifts?: TripLeg }) {
	const box = useRef<HTMLDivElement>(null);
	return (
		<div ref={box} tabIndex={-1} aria-live="polite" className="outline-none">
			{due && alert && (
				<AlertWords
					trip={trip}
					due={due}
					alert={alert}
					gifts={gifts}
					// Accese le notifiche il comando se ne va, e il fuoco con lui: resta qui.
					onTurned={() => document.activeElement === document.body && box.current?.focus({ preventScroll: true })}
				/>
			)}
		</div>
	);
}

function AlertWords({ trip, due, alert, gifts, onTurned }: { trip: Trip; due: Due; alert: TripAlert; gifts?: TripLeg; onTurned: () => void }): ReactNode {
	const { t, locale } = useI18n();
	const clock = useClientClock();
	const onComputer = useSyncExternalStore(subscribeComputer, isComputer, () => false);
	const { here, busy, error, turnOn } = usePushHere();
	if (clock === null) return null;
	const { at, place, past } = alertMoment(trip, due, alert, clock);
	if (past) return <p className="text-note text-foreground">{t.trips.tasks.alertPast}</p>;
	if (here !== "on") {
		const why = { off: null, install: t.push.install, unsupported: t.push.unsupported, blocked: onComputer ? t.push.blockedComputer : t.push.blockedPhone }[here];
		return (
			<>
				<p className="text-note text-foreground">{t.trips.tasks.pushOff}</p>
				{why ? (
					<p className="mt-1 text-note text-muted">{why}</p>
				) : (
					<TextAction onClick={() => turnOn(onTurned)} disabled={busy}>
						{t.trips.tasks.turnOnPush}
					</TextAction>
				)}
				{error && (
					<p role="alert" className="text-note text-aka-ink">
						{error}
					</p>
				)}
			</>
		);
	}
	// All'ora stabilita, dove l'orologio è questo: i campi qui sopra lo dicono già.
	if (alert === "0m" && !place && !gifts) return null;
	const words = t.trips.tasks;
	const phrase = gifts ? (place ? words.arrivesGiftsThere : words.arrivesGifts)[gifts] : place ? words.arrivesThere : words.arrives;
	const day = formatDate(at.slice(0, 10), locale, { weekday: "long", day: "numeric", month: "long" });
	return <p className="text-note text-muted">{fill(phrase, { day, time: at.slice(11), place: place ?? "" })}</p>;
}

/** Gli avvisi di un viaggio visti da un elenco: quali devono ancora arrivare, e come si scrive quando. */
export function useTripAlerts(trip: Trip) {
	const { locale } = useI18n();
	const clock = useClientClock();
	return {
		coming: (due: Due, alert: TripAlert | null) => alert !== null && clock !== null && !trip.closed && !alertMoment(trip, due, alert, clock).past,
		/** «8 gennaio, 18:30». */
		when: ({ due_date, due_time }: Due) => [formatDate(due_date, locale), due_time].filter(Boolean).join(", "),
		/** «25 gen, 10:00»: quando arriva, tolto l'anticipo. */
		brief: (due: Due, alert: TripAlert) => {
			const at = alertClock(due, alert);
			return `${formatDate(at.slice(0, 10), locale, { day: "numeric", month: "short" })}, ${at.slice(11)}`;
		},
	};
}
