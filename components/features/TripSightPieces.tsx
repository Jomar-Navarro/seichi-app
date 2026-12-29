"use client";

import { useEffect, useRef, useState } from "react";
import { addTripSight, arrangeTripSights, placeTripSight, setTripSightSeen } from "@/app/(main)/viaggi/actions";
import { announce } from "@/components/UI/Announcer";
import { CheckMark } from "@/components/UI/Checkbox";
import { capitalize, fill, formatDate, plural } from "@/lib/i18n/format";
import { notesLength } from "@/lib/notes";
import { canTick, SIGHT_NAME_MAX, sightsOn, sightTime, stopDays, type DayEvent, type SightChange, type SightMove, type SightPoint, type TripSight } from "@/lib/trip-sights";
import type { TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import { TaskAddRow } from "./TripTaskRows";
import { useInstantChange } from "./useInstantChange";

/*
 * Ciò che la pagina di una città, i suoi pannelli e «Oggi a …» hanno in comune (#378): le parole, le
 * righe con la strada che le unisce, e ciò che si salva senza aprire un modulo.
 */

export const sightsHref = (tripId: string, stopId: string) => `/viaggi/${tripId}/tappe/${stopId}`;

/** La pagina di una città si apre su un posto da guardare sulla mappa, o di cui cercare il punto. */
export const SIGHT_MAP_PARAM = "mappa";
export const sightMapHref = (tripId: string, { id, stop_id }: TripSight) => `${sightsHref(tripId, stop_id)}?${SIGHT_MAP_PARAM}=${id}`;

export function useSightWords() {
	const { t, locale } = useI18n();
	const words = t.trips.sights;
	const seen = (sights: readonly TripSight[]) => {
		const n = sights.filter((sight) => sight.seen).length;
		return n > 0 ? fill(plural(words.seenOf, n, locale), { total: sights.length }) : null;
	};
	return {
		/** «venerdì 6 novembre». */
		date: (day: string) => formatDate(day, locale, { weekday: "long", day: "numeric", month: "long" }),
		/** «Venerdì». */
		weekday: (day: string) => capitalize(formatDate(day, locale, { weekday: "long" })),
		/** «6 nov». */
		short: (day: string) => formatDate(day, locale, { day: "numeric", month: "short" }),
		/** «7 posti», «3 visti su 7»; niente se non ce n'è. */
		count: (sights: readonly TripSight[]) => (sights.length === 0 ? null : (seen(sights) ?? plural(words.count, sights.length, locale))),
		/** Lo stesso, dove va detto di cosa si parla: «7 posti da vedere». A viaggio chiuso non c'è più niente da vedere. */
		toSee: (sights: readonly TripSight[], closed: boolean) =>
			sights.length === 0 ? null : (seen(sights) ?? plural(closed ? words.count : words.toSee, sights.length, locale)),
		event: (event: DayEvent) => (event.kind === "outing" ? fill(words.events.outing, { place: event.place }) : words.events[event.kind]),
	};
}

/** Le modifiche che si vedono subito, con ciò che non si è potuto salvare. */
export function useSightActions(trip: Trip, today: string, change: (change: SightChange) => void) {
	const { t } = useI18n();
	const words = useSightWords();
	const { error, setError, run } = useInstantChange(change);
	/** Scritti e rifiutati: restano qui finché non si salvano, come i promemoria. */
	const [failed, setFailed] = useState<TripSight[]>([]);

	/** Lo stesso id a ogni prova: uno salvato davvero, ma senza risposta, non si ripete. */
	function send(sight: TripSight) {
		run({ kind: "add", sight }, () => addTripSight(sight, trip.id), "[viaggio] posto:", {
			saved: fill(t.trips.sights.added, { name: sight.name }),
			lost: () => setFailed((prev) => [...prev, sight]),
		});
	}

	return {
		error,
		/** Il rifiuto di chi salva da un modulo: se il posto non c'è più il modulo si chiude, e lo dice la pagina. */
		report: setError,
		failed: failed.map((sight) => sight.name),
		/** Falso se il testo non si può salvare: chi scrive lo tiene nel campo. */
		add(text: string, stop: TripStop, day: string | null): boolean {
			const name = text.trim();
			if (!name) return false;
			if (notesLength(name) > SIGHT_NAME_MAX) {
				setError(fill(t.trips.sights.nameInvalid, { max: SIGHT_NAME_MAX }));
				return false;
			}
			send({ id: newUuid(), stop_id: stop.id, name, day, visit_time: null, notes: null, seen: false, latitude: null, longitude: null });
			return true;
		},
		retry() {
			setFailed([]);
			for (const sight of failed) {
				const stop = trip.stops.find(({ id }) => id === sight.stop_id);
				// Il giorno può essere ciò che lo ha fatto rifiutare: la tappa, intanto, si è spostata altrove.
				const kept = stop && sight.day !== null && stopDays(stop).includes(sight.day);
				send(kept ? sight : { ...sight, day: null });
			}
		},
		/** Il punto scelto sulla mappa: ciò che si è scritto del posto non cambia. `after`: a schermo si vede subito, e si salva dopo. */
		place(sight: TripSight, { latitude, longitude }: SightPoint, after?: Promise<void>) {
			const save = async () => {
				await after;
				return placeTripSight(sight.id, { latitude, longitude });
			};
			run({ kind: "place", id: sight.id, latitude, longitude }, save, "[viaggio] posto sulla mappa:", {
				saved: fill(t.trips.sights.map.placed, { name: sight.name }),
			});
		},
		toggle(sight: TripSight) {
			run({ kind: "seen", id: sight.id, seen: !sight.seen }, () => setTripSightSeen(sight.id, !sight.seen, today), "[viaggio] posto visto:");
		},
		/** `sights` sono quelli della tappa. Si annuncia il giorno se cambia, se no il posto che ha preso in quello. */
		arrange(stop: TripStop, sights: readonly TripSight[], move: SightMove) {
			const sight = sights.find(({ id }) => id === move.moved);
			if (!sight) return;
			const { name } = sight;
			if (sight.day === move.day) {
				const same = sightsOn(sights, move.day).map(({ id }) => id);
				const n = move.ids.filter((id) => same.includes(id)).indexOf(sight.id) + 1;
				announce(fill(t.common.moved, { name, n, total: same.length }));
			} else announce(fill(t.trips.sights.moved, { name, day: move.day === null ? t.trips.sights.undecided : words.date(move.day) }));
			run({ kind: "move", today, ...move }, () => arrangeTripSights(stop.id, move, today), "[viaggio] posto spostato:");
		},
	};
}

export type SightActions = ReturnType<typeof useSightActions>;

/**
 * Chiuso il pannello di un posto, il fuoco torna alla sua riga anche se intanto è un'altra: cambiando giorno
 * rinasce altrove, e quella da cui si era aperto non c'è più. `rest` è dove va se la riga non c'è affatto.
 */
export function useFocusBack(opened: string | null, rest?: string) {
	const last = useRef(opened);
	useEffect(() => {
		const closed = last.current;
		last.current = opened;
		// Gira dopo `useDialog`, che lo ha già ridato a chi c'è ancora.
		if (closed === null || opened !== null || document.activeElement !== document.body) return;
		const live = (selector: string) => [...document.querySelectorAll<HTMLElement>(selector)].find((el) => !el.closest("[inert]"));
		(live(`[data-sight="${closed}"]`) ?? (rest ? live(rest) : undefined))?.focus({ preventScroll: true });
	}, [opened, rest]);
}

/** I segni della strada: il sasso di un giorno, il cerchietto di un posto, la casella di uno da spuntare. */
type Mark = "day" | "sight" | "tick";

/** Dove comincia la fila di punti sotto un segno, e dove finisce prima di quello dopo: a 4 da tutti e due. */
const ROAD_FROM: Record<Mark, string> = { day: "top-10", sight: "top-7.5", tick: "top-9.5" };
const ROAD_TO: Record<Mark, string> = { day: "-bottom-1", sight: "-bottom-3.25", tick: "-bottom-1.5" };

/** La strada fino al segno dopo. `gap`: prima di lui c'è lo spazio che stacca un giorno dai posti di quello prima. */
export function SightRoad({ from, to, gap = false }: { from: Mark; to: Mark; gap?: boolean }) {
	return <span aria-hidden className={`absolute z-10 left-8 w-1 pointer-events-none stop-path bg-repeat-space ${ROAD_FROM[from]} ${gap ? "-bottom-3" : ROAD_TO[to]}`} />;
}

/** La colonna dei segni: 28 al centro fra i 20 del bordo e i 14 prima del testo, come i numeri delle tappe. */
const MARK_COLUMN = "w-15.5 pl-5 pr-3.5 shrink-0 flex justify-center items-start";

/** Il cerchietto di un posto, pieno se si è visto: non si tocca. */
const Dot = ({ full }: { full: boolean }) => (
	<span aria-hidden className={`block w-2.25 h-2.25 mt-4.25 rounded-full text-muted ${full ? "bg-current" : "shadow-[inset_0_0_0_1.5px_currentColor]"}`} />
);

/** Sotto il dito il fondo si scurisce, e il testo secondario con lui: se no scende sotto i 4,5:1. */
export const SIGHT_PRESS =
	"cursor-pointer hover:bg-selected active:bg-selected hover:[--text-muted:var(--text-secondary)] active:[--text-muted:var(--text-secondary)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground";

/** Lo stesso, ma il fondo resta finché il posto è scelto: rientra e si arrotonda, come una tappa nel suo elenco. */
const SIGHT_CHOICE =
	"isolate cursor-pointer after:absolute after:-z-1 after:inset-y-0 after:-left-3 after:right-2 after:rounded-inner hover:after:bg-selected active:after:bg-selected hover:[--text-muted:var(--text-secondary)] active:[--text-muted:var(--text-secondary)] focus-visible:outline-none focus-visible:after:outline-2 focus-visible:after:-outline-offset-2 focus-visible:after:outline-foreground";

/** Che segno ha un posto: la casella c'è solo quando serve, e uno già visto ieri torna un cerchietto, che si tocca ancora. */
export function sightMark({ seen, day }: TripSight, today: string, closed: boolean): Mark {
	return canTick(day, today, closed) && !(seen && day !== null && day < today) ? "tick" : "sight";
}

/**
 * Un posto: il segno a sinistra, il nome con la nota sotto, l'ora a destra. Il nome apre il suo
 * pannello, dove si legge tutto; qui la nota si ferma a due righe.
 */
export function SightRow({
	sight,
	today,
	closed,
	chosen,
	onToggle,
	onOpen,
}: {
	sight: TripSight;
	today: string;
	closed: boolean;
	/** C'è solo se la riga sceglie sulla mappa accanto, invece di aprire il suo pannello. */
	chosen?: boolean;
	onToggle: () => void;
	onOpen: () => void;
}) {
	const { t } = useI18n();
	const ticks = canTick(sight.day, today, closed);
	const time = sightTime(sight);
	return (
		<div className="flex items-stretch min-h-11">
			{ticks ? (
				<button
					type="button"
					role="checkbox"
					aria-checked={sight.seen}
					aria-label={fill(t.trips.sights.tick, { name: sight.name })}
					onClick={onToggle}
					className={`${MARK_COLUMN} cursor-pointer active:opacity-70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground`}
				>
					{sightMark(sight, today, closed) === "tick" ? (
						<span className="mt-2.5">
							<CheckMark checked={sight.seen} />
						</span>
					) : (
						<Dot full />
					)}
				</button>
			) : (
				<span className={MARK_COLUMN}>
					<Dot full={closed && sight.seen} />
				</span>
			)}
			<button
				type="button"
				data-sight={sight.id}
				aria-pressed={chosen}
				onClick={onOpen}
				// Dove non c'è una casella anche il segno apre il posto: toccarlo a vuoto sembrerebbe un guasto.
				className={`relative flex-1 min-w-0 pr-5 py-2.75 flex items-baseline gap-3 text-left text-foreground ${chosen === undefined ? SIGHT_PRESS : SIGHT_CHOICE} ${chosen ? "after:bg-selected [--text-muted:var(--text-secondary)]" : ""} ${
					ticks ? "" : "before:absolute before:inset-y-0 before:-left-15.5 before:w-15.5"
				}`}
			>
				<span className="flex-1 min-w-0 flex flex-col">
					<span className={`text-body wrap-break-word ${ticks && sight.seen ? "text-muted" : ""}`}>{sight.name}</span>
					{sight.notes && <span className="text-note text-muted line-clamp-2 wrap-break-word">{sight.notes}</span>}
					{closed && sight.seen && <span className="sr-only">{t.trips.sights.seen}</span>}
				</span>
				{time && <span className="shrink-0 text-note text-muted tabular-nums">{time}</span>}
			</button>
		</div>
	);
}

/** La riga per scrivere un posto: Invio lo aggiunge, e si scrive subito il prossimo. */
export function AddSight({ onAdd }: { onAdd: (text: string) => boolean }) {
	const { t } = useI18n();
	const [text, setText] = useState("");
	return (
		<TaskAddRow
			wide
			label={t.trips.sights.add}
			value={text}
			onChange={setText}
			onAdd={() => {
				if (onAdd(text)) setText("");
			}}
		/>
	);
}
