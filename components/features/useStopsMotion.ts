"use client";

import { useLayoutEffect, useMemo, useRef, type RefObject } from "react";
import { enterStops, leaveStops, playStopsChange, stopTops, watchSystemBack, type Scene } from "@/components/UI/stops-motion";
import { toLocalClock } from "@/lib/dates";
import { INK_DROP_TTL_MS } from "@/lib/ink-drop";
import { cityChange, markStops, stopsChange, type StopMark } from "@/lib/stops-motion";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useClientToday } from "./useClientNow";

/** L'elenco compare: i numeri arrivano dal viaggio, e se oggi si cambia città il mezzo fa la strada (#326). */
export function useStopsEntry(root: RefObject<HTMLElement | null>, trip: Trip) {
	const today = useClientToday();
	const atOpening = useRef(trip);

	// Una volta sola, appena il browser dice che giorno è: una tappa scritta dopo ha il suo movimento.
	useLayoutEffect(() => {
		const { id, closed, stops, flights } = atOpening.current;
		if (!root.current || today === null) return;
		return enterStops(root.current, id, closed ? null : cityChange(stops, flights, toLocalClock(new Date())), today);
	}, [root, today]);
}

/** Si esce dalle tappe: la pagina del viaggio, se torna subito, sa da dove arrivano i suoi numeri. */
export function useStopsExit(root: RefObject<HTMLElement | null>, tripId: string) {
	useLayoutEffect(() => {
		const list = root.current;
		const unwatch = watchSystemBack();
		return () => {
			unwatch();
			if (list) leaveStops(list, tripId);
		};
	}, [root, tripId]);
}

/**
 * L'elenco che cambia dopo un gesto (#326). Come la goccia (`useInkDrop`): il «prima» si congela
 * finché un pannello lo copre, perché la risposta dell'action porta già l'elenco nuovo, e il
 * movimento comincia quando il foglio scende.
 */
export function useStopsChange(root: RefObject<HTMLElement | null>, trip: Trip, covered: boolean) {
	const marks = useMemo(() => markStops(trip.stops, trip.flights), [trip.stops, trip.flights]);
	const seen = useRef<{ marks: StopMark[]; tops: ReadonlyMap<string, number> } | null>(null);
	const wasCovered = useRef(false);
	const running = useRef<Scene | null>(null);

	// Senza dipendenze di proposito: le posizioni si registrano a ogni commit.
	useLayoutEffect(() => {
		// Il primo commit col pannello aperto misura ancora: è l'elenco che si è visto per ultimo.
		const frozen = covered && wasCovered.current;
		wasCovered.current = covered;
		if (frozen) return;

		if (running.current?.active()) {
			// Un altro render mentre ci si muove: il «prima» sono già i posti d'arrivo.
			if (seen.current?.marks === marks) return;
			running.current.end();
		}
		const list = root.current;
		const now = { marks, tops: list ? stopTops(list) : new Map<string, number>() };
		const before = seen.current;
		seen.current = now;
		if (covered || !list || !before) return;
		const change = stopsChange(before.marks, marks);
		const gesture = Date.now() - useUIStore.getState().transactionSavedAt <= INK_DROP_TTL_MS;
		if (change && gesture) running.current = playStopsChange(list, change, before.tops);
	});

	useLayoutEffect(() => () => running.current?.end(), []);
}
