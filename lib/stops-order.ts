import { addDaysISO, daysBetweenISO } from "@/lib/dates";
import { nightsOf, type TripStop } from "@/lib/trip-stops";

/**
 * Riordinare le tappe (#345). Il loro ordine è quello delle date, quindi spostarne una vuol dire
 * cambiare i giorni: **ognuna tiene le sue notti**, e i vuoti fra una e l'altra restano al loro
 * posto. Funzioni pure; le tappe arrivano già in ordine (`loadTrip`).
 */

type Dated = Pick<TripStop, "id" | "start_date" | "end_date">;

/**
 * Le tappe che si spostano insieme: quella in cui si dorme, e quelle fatte stando lì (una gita in
 * giornata, una notte altrove), che la seguono. Chi comincia il giorno in cui l'altra finisce sta
 * per conto suo: è una sosta lungo la strada.
 */
export function stopBlocks<T extends Dated>(stops: readonly T[]): T[][] {
	const blocks: T[][] = [];
	for (const stop of stops) {
		const block = blocks.at(-1);
		const inside = block && stop.end_date <= block[0].end_date && (stop.start_date < block[0].end_date || nightsOf(block[0]) === 0);
		if (inside) block.push(stop);
		else blocks.push([stop]);
	}
	return blocks;
}

/**
 * Le tappe coi loro blocchi in quest'ordine (`[0, 2, 1]`), e i giorni che ne vengono. Si comincia
 * quando si cominciava. Si parte sempre dalle tappe com'erano: rimettendone una al suo posto tornano
 * tutte com'erano, accavallate comprese.
 */
export function orderStops<T extends Dated>(stops: readonly T[], order: readonly number[]): T[] {
	const blocks = stopBlocks(stops);
	const hosts = blocks.map((block) => block[0]);
	const moved: T[] = [];
	let previous: Dated | null = null;
	for (const [i, from] of order.entries()) {
		const block = blocks[from];
		const [host] = block;
		let start = hosts[0].start_date;
		if (previous) {
			const gap = daysBetweenISO(hosts[i - 1].end_date, hosts[i].start_date);
			// Due tappe che si accavallano restano accavallate, purché nessuna finisca dentro l'altra.
			const overlap = nightsOf(previous) + gap > 0 && nightsOf(host) + gap > 0;
			start = addDaysISO(previous.end_date, gap >= 0 || overlap ? gap : 0);
		}
		const shift = daysBetweenISO(host.start_date, start);
		const dated = block.map((stop) => ({ ...stop, start_date: addDaysISO(stop.start_date, shift), end_date: addDaysISO(stop.end_date, shift) }));
		moved.push(...dated);
		previous = dated[0];
	}
	return moved;
}

/** I giorni nuovi di una tappa, con quelli che aveva: la forma che vuole `move_trip_stops()`. */
export interface StopMove {
	id: string;
	start_date: string;
	end_date: string;
	was_start: string;
	was_end: string;
}

/**
 * Tutte le tappe, anche le ferme: se intanto una è cambiata altrove i giorni delle altre sono calcolati
 * male, e chi salva deve accorgersene.
 */
export function stopMoves(before: readonly Dated[], after: readonly Dated[]): StopMove[] {
	return after.flatMap(({ id, start_date, end_date }) => {
		const was = before.find((stop) => stop.id === id);
		return was ? [{ id, start_date, end_date, was_start: was.start_date, was_end: was.end_date }] : [];
	});
}

/** Ha cambiato giorni. Le notti sono le stesse: basta guardare quando comincia. */
export const hasMoved = (move: StopMove) => move.start_date !== move.was_start;

/**
 * I posti con qualcosa di scritto che può non valere più: l'alloggio di chi ha cambiato giorni, e come ci si
 * arriva anche di chi è rimasto fermo, se prima ora c'è un'altra tappa. Un posto in cui si torna sta una volta sola.
 */
export function placesToCheck(before: readonly TripStop[], after: readonly TripStop[]): string[] {
	const comesFrom = (stops: readonly TripStop[], id: string) => stops[stops.findIndex((stop) => stop.id === id) - 1]?.id;
	const places = after.filter((stop) => {
		const moved = before.find(({ id }) => id === stop.id)?.start_date !== stop.start_date;
		const reached = Boolean(stop.arrival_mode || stop.arrival);
		return moved ? reached || Boolean(stop.lodging) : reached && comesFrom(before, stop.id) !== comesFrom(after, stop.id);
	});
	return [...new Set(places.map((stop) => stop.place))];
}
