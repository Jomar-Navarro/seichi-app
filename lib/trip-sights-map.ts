import type { Point } from "@/lib/stops-motion";
import { GAP_PX, hasPoint, mercator, type Leg, type Route } from "@/lib/trip-map";
import { sightsOn, stopDays, type SightPoint, type TripSight } from "@/lib/trip-sights";
import type { TripStop } from "@/lib/trip-stops";

/**
 * I posti da vedere sulla mappa (#378), la parte che si calcola: chi ci sta, chi manca, la strada di un
 * giorno, e quando i numeri delle tappe lasciano il posto a loro. Senza DOM; la scena è `trip-map-stage.ts`.
 */

export type PlacedSight = TripSight & SightPoint;

export const placedSights = (sights: readonly TripSight[]): PlacedSight[] => sights.filter((sight): sight is PlacedSight => hasPoint(sight));

/** Quelli di una tappa ancora senza un punto, come si leggono prima di partire: da decidere, e poi giorno per giorno. */
export const missingSights = (stop: Pick<TripStop, "start_date" | "end_date">, sights: readonly TripSight[]): TripSight[] =>
	[null, ...stopDays(stop)].flatMap((day) => sightsOn(sights, day)).filter((sight) => !hasPoint(sight));

/** Dove cade un posto, nella stessa copia del mondo della sua città: il viaggio può stare un giro più in là. */
export function spotNear({ latitude, longitude }: SightPoint, city: Point): Point {
	const { x, y } = mercator(latitude, longitude);
	return { x: x + Math.round(city.x - x), y };
}

/** Una tappa coi suoi posti: dove sta sulla mappa. */
export interface City {
	id: string;
	at: Point;
}

/**
 * Le tappe della mappa, e quelle che non hanno più un punto ma i cui posti ce l'hanno ancora: stanno dove
 * sta il primo di loro.
 */
export function citiesOn({ stops }: { stops: readonly Pick<Route["stops"][number], "id" | "n" | "at">[] }, sights: readonly TripSight[]): City[] {
	const cities = stops.flatMap(({ id, n, at }) => (n === null ? [] : [{ id, at }]));
	for (const { stop_id, latitude, longitude } of placedSights(sights)) {
		if (!cities.some(({ id }) => id === stop_id)) cities.push({ id: stop_id, at: mercator(latitude, longitude) });
	}
	return cities;
}

/** Il giorno da cui si comincia: in viaggio quello di oggi, se c'è qualcosa da vederci. */
export const firstDay = (sights: readonly TripSight[], stop: string | null, today: string): string | null =>
	placedSights(sights).some((sight) => sight.stop_id === stop && sight.day === today) ? today : null;

/** Che cosa si inquadra quando non è una tappa o il viaggio, e fin dove ci si avvicina. */
export interface Frame {
	points: readonly Point[];
	closest: number;
}
/** Un posto solo: la via, e quelle intorno. */
export const SIGHT_ZOOM = 14;
/** Una città di cui non si sa ancora dove siano i posti. */
export const CITY_ZOOM = 11.5;

export const sameFrame = (a: Frame | null, b: Frame | null): boolean =>
	a === b || (a !== null && b !== null && a.closest === b.closest && a.points.length === b.points.length && a.points.every(({ x, y }, i) => x === b.points[i].x && y === b.points[i].y));

/** Da lontano si vedono i numeri delle tappe, da vicino i posti: fra questi due zoom si danno il cambio. */
export const NEAR_FROM = 8.2;
export const NEAR_TO = 9.2;
/** 0 da lontano, 1 da vicino. */
export const nearness = (zoom: number): number => Math.min(1, Math.max(0, (zoom - NEAR_FROM) / (NEAR_TO - NEAR_FROM)));

/**
 * Di quanto si anticipa il cambio, in livelli di zoom, perché a questo zoom i posti si vedano: con Nara fra quelli
 * di Kyoto la città si inquadra da più lontano di `NEAR_FROM`.
 */
export const earlier = (zoom: number): number => Math.max(0, NEAR_TO - zoom);

/** Quanto lontano dalla città si può guardare e starci ancora, in parti del mondo: 0,4 gradi. */
const CITY_REACH = 0.4 / 360;

/**
 * In che città si è, muovendo la mappa a mano: la più vicina a dove si guarda fra quelle coi posti.
 * `null` da lontano, dove si guarda il viaggio; `undefined` a metà strada, dove resta com'era.
 */
export function cityAt(zoom: number, at: Point, cities: readonly City[], inside: string | null): string | null | undefined {
	if (zoom < NEAR_FROM) return null;
	if (zoom <= NEAR_TO) return undefined;
	const away = (city: { at: Point }) => Math.hypot(city.at.x - at.x, city.at.y - at.y);
	const here = cities.find(({ id }) => id === inside);
	if (here && away(here) <= CITY_REACH) return inside;
	const near = cities.filter((city) => away(city) < CITY_REACH).sort((a, b) => away(a) - away(b))[0];
	return near?.id;
}

/** Quanto spazio lascia la strada a un cerchietto: è più piccolo di un numero. */
export const SIGHT_GAP = 13 - GAP_PX;
/** Quanto piega, in parti della distanza, sempre dalla stessa parte. */
const DAY_BOW = 0.12;

/** La strada di un giorno, da un posto al prossimo: `from` e `to` sono posizioni in `points`. */
export function dayRoad(points: readonly Point[]): Leg[] {
	return points.slice(1).map((end, i): Leg => {
		const start = points[i];
		const bend = { x: (start.x + end.x) / 2 + (end.y - start.y) * DAY_BOW, y: (start.y + end.y) / 2 - (end.x - start.x) * DAY_BOW };
		return { from: i, to: i + 1, mode: null, start, bend, end };
	});
}
