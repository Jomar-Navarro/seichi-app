import { describe, expect, it } from "vitest";
import { moveItem } from "./reorder";
import { hasMoved, orderStops, placesToCheck, stopBlocks, stopMoves } from "./stops-order";
import type { TripStop } from "./trip-stops";
import { nightsOf } from "./trip-stops";

/* «Tokyo 3-8»: i giorni di novembre 2026, nel viaggio inventato di sempre. */
const day = (n: number) => `2026-11-${String(n).padStart(2, "0")}`;
const stop = (text: string) => {
	const [, id, from, to] = /^(\S+) (\d+)-(\d+)$/.exec(text)!;
	return { id, start_date: day(Number(from)), end_date: day(Number(to)) };
};
const trip = (text: string) => text.split(", ").map(stop);
const read = (stops: { id: string; start_date: string; end_date: string }[]) =>
	stops.map((s) => `${s.id} ${Number(s.start_date.slice(8))}-${Number(s.end_date.slice(8))}`).join(", ");
const inOrder = (stops: ReturnType<typeof trip>) => stopBlocks(stops).map((_, i) => i);
const moveStop = <T extends ReturnType<typeof stop>>(stops: T[], from: number, to: number) => orderStops(stops, moveItem(inOrder(stops), from, to));
const move = (text: string, from: number, to: number) => read(moveStop(trip(text), from, to));

describe("quali tappe si spostano insieme", () => {
	const blocks = (text: string) => stopBlocks(trip(text)).map((block) => block.map((s) => s.id).join("+"));

	it("una gita e una notte altrove seguono la città in cui si dorme", () => {
		expect(blocks("Tokyo 3-8, Nikko 5-5, Kyoto 8-13, Nara 10-10, Kanazawa 11-12, Osaka 13-16")).toEqual([
			"Tokyo+Nikko",
			"Kyoto+Nara+Kanazawa",
			"Osaka",
		]);
	});

	it("una sosta nel giorno in cui si cambia città sta per conto suo", () => {
		expect(blocks("Tokyo 3-8, Hakone 8-8, Kyoto 8-13")).toEqual(["Tokyo", "Hakone", "Kyoto"]);
	});

	it("due soste nello stesso giorno si muovono insieme: le date non sanno dire quale viene prima", () => {
		expect(blocks("Tokyo 3-8, Hakone 8-8, Odawara 8-8, Kyoto 8-13")).toEqual(["Tokyo", "Hakone+Odawara", "Kyoto"]);
	});

	it("due tappe accavallate restano due", () => {
		expect(blocks("Tokyo 3-8, Kyoto 7-13")).toEqual(["Tokyo", "Kyoto"]);
	});
});

describe("spostare una tappa", () => {
	it("le notti restano, e a cambiare sono i giorni", () => {
		expect(move("Tokyo 3-8, Kyoto 8-13, Osaka 13-16", 2, 1)).toBe("Tokyo 3-8, Osaka 8-11, Kyoto 11-16");
		expect(move("Tokyo 3-8, Kyoto 8-13, Osaka 13-16", 2, 0)).toBe("Osaka 3-6, Tokyo 6-11, Kyoto 11-16");
		expect(move("Tokyo 3-8, Kyoto 8-13, Osaka 13-16", 0, 2)).toBe("Kyoto 3-8, Osaka 8-11, Tokyo 11-16");
	});

	it("al suo posto non cambia niente", () => {
		const stops = trip("Tokyo 3-8, Kyoto 9-13, Osaka 13-16");
		expect(moveStop(stops, 1, 1)).toEqual(stops);
	});

	it("un vuoto resta dov'era: la notte in treno dopo la prima tappa", () => {
		expect(move("Tokyo 3-8, Kyoto 9-13, Osaka 13-16", 2, 1)).toBe("Tokyo 3-8, Osaka 9-12, Kyoto 12-16");
	});

	it("la gita va con la sua città", () => {
		expect(move("Tokyo 3-8, Kyoto 8-13, Nara 10-10, Osaka 13-16", 1, 2)).toBe("Tokyo 3-8, Osaka 8-11, Kyoto 11-16, Nara 13-13");
	});

	it("due tappe accavallate lo restano, e chi non c'entra non si muove", () => {
		expect(move("Tokyo 3-8, Kyoto 7-12, Osaka 12-14, Nara 14-16", 2, 3)).toBe("Tokyo 3-8, Kyoto 7-12, Nara 12-14, Osaka 14-16");
	});

	it("ma mai una dentro l'altra: l'ordine non sarebbe più quello scelto", () => {
		// Con un giorno in meno Osaka, lunga una notte, finirebbe dentro Tokyo.
		expect(move("Tokyo 3-8, Kyoto 7-12, Osaka 12-13", 2, 1)).toBe("Tokyo 3-8, Osaka 8-9, Kyoto 9-14");
		// E Osaka comincerebbe insieme a Tokyo, che di notte ne ha una sola.
		expect(move("Tokyo 3-4, Kyoto 4-9, Osaka 8-13", 1, 0)).toBe("Kyoto 3-8, Tokyo 8-9, Osaka 9-14");
	});

	it("passa da un mese all'altro", () => {
		const stops = [
			{ id: "Roma", start_date: "2026-02-26", end_date: "2026-03-01" },
			{ id: "Siena", start_date: "2026-03-01", end_date: "2026-03-02" },
		];
		expect(moveStop(stops, 1, 0)).toEqual([
			{ id: "Siena", start_date: "2026-02-26", end_date: "2026-02-27" },
			{ id: "Roma", start_date: "2026-02-27", end_date: "2026-03-02" },
		]);
	});

	it("tiene tutto il resto della tappa", () => {
		const stops = trip("Tokyo 3-8, Kyoto 8-13").map((s) => ({ ...s, lodging: `Hotel ${s.id}` }));
		expect(moveStop(stops, 0, 1).map((s) => s.lodging)).toEqual(["Hotel Kyoto", "Hotel Tokyo"]);
	});

	it("comunque si sposti, notti, vuoti e giorni in tutto sono gli stessi, e l'ordine è quello delle date", () => {
		// Un generatore fisso: gli stessi viaggi a ogni giro.
		let seed = 7;
		const random = (max: number) => (seed = (seed * 48271) % 2147483647) % max;
		let tried = 0;
		for (let n = 0; n < 200; n++) {
			let at = 1;
			const stops = Array.from({ length: 2 + random(4) }, (_, i) => {
				const start = at + random(2);
				at = start + 1 + random(4);
				return { id: `t${i}`, start_date: day(start), end_date: day(at) };
			});
			if (at > 30) continue;
			const from = random(stops.length);
			const to = random(stops.length);
			const after = moveStop(stops, from, to);
			const gaps = (list: typeof stops) => list.slice(1).map((s, i) => nightsOf({ start_date: list[i].end_date, end_date: s.start_date }));
			expect(gaps(after)).toEqual(gaps(stops));
			expect(after.at(-1)?.end_date).toBe(stops.at(-1)?.end_date);
			for (const s of after) expect(nightsOf(s)).toBe(nightsOf(stops.find((old) => old.id === s.id)!));
			expect([...after].sort((a, b) => (a.start_date + a.end_date < b.start_date + b.end_date ? -1 : 1))).toEqual(after);
			tried++;
		}
		expect(tried).toBeGreaterThan(150);
	});
});

describe("che cosa si salva", () => {
	it("tutte, coi giorni che avevano: anche chi resta fermo", () => {
		const before = trip("Tokyo 3-8, Kyoto 8-13, Osaka 13-16");
		const moves = stopMoves(before, moveStop(before, 2, 1));
		expect(moves).toEqual([
			{ id: "Tokyo", start_date: day(3), end_date: day(8), was_start: day(3), was_end: day(8) },
			{ id: "Osaka", start_date: day(8), end_date: day(11), was_start: day(13), was_end: day(16) },
			{ id: "Kyoto", start_date: day(11), end_date: day(16), was_start: day(8), was_end: day(13) },
		]);
		expect(moves.filter(hasMoved).map((move) => move.id)).toEqual(["Osaka", "Kyoto"]);
	});

	it("e nessuna si è mossa, se si torna com'era, anche con due tappe accavallate", () => {
		for (const text of ["Tokyo 3-8, Kyoto 8-13, Osaka 13-16", "Tokyo 3-8, Kyoto 7-12, Osaka 12-13"]) {
			const before = trip(text);
			const there = moveItem(inOrder(before), 2, 1);
			expect(stopMoves(before, orderStops(before, there)).some(hasMoved)).toBe(true);
			expect(stopMoves(before, orderStops(before, moveItem(there, 1, 2))).some(hasMoved)).toBe(false);
		}
	});
});

describe("che cosa può non valere più", () => {
	const full = (text: string, more: Record<string, Partial<TripStop>>) =>
		trip(text).map((s): TripStop => ({
			...s,
			place: s.id,
			lodging: null,
			arrival_mode: null,
			arrival: null,
			notes: null,
			latitude: null,
			longitude: null,
			country: null,
			...more[s.id],
		}));
	const check = (stops: TripStop[], from: number, to: number) => placesToCheck(stops, orderStops(stops, moveItem(inOrder(stops), from, to)));

	it("chi ha cambiato giorni e aveva scritto dove si dorme, o come ci si arriva", () => {
		const stops = full("Tokyo 3-8, Kyoto 8-13, Osaka 13-16", { Tokyo: { lodging: "Appartamento" }, Kyoto: { arrival_mode: "treno" } });
		expect(check(stops, 2, 1), "Tokyo è ferma, Osaka non ha niente di scritto").toEqual(["Kyoto"]);
		expect(check(stops, 2, 0), "nell'ordine nuovo").toEqual(["Tokyo", "Kyoto"]);
	});

	it("anche chi è rimasto fermo, se ora ci si arriva da un'altra tappa", () => {
		const stops = full("Tokyo 3-8, Kyoto 8-13, Osaka 13-16", { Osaka: { arrival: "Shinkansen, 15 minuti" } });
		expect(check(stops, 1, 0)).toEqual(["Osaka"]);
		expect(check(full("Tokyo 3-8, Kyoto 8-13, Osaka 13-16", { Osaka: { lodging: "Hotel" } }), 1, 0), "l'alloggio di chi è fermo vale ancora").toEqual([]);
	});

	it("un posto in cui si torna una volta sola, e niente se non si sposta niente", () => {
		const stops = full("Tokyo 3-8, Kyoto 8-13, Osaka 13-15, Ritorno 15-16", { Tokyo: { lodging: "A" }, Ritorno: { place: "Tokyo", lodging: "B" }, Osaka: { lodging: "C" } });
		expect(check(stops, 3, 0)).toEqual(["Tokyo", "Osaka"]);
		expect(check(stops, 1, 1)).toEqual([]);
	});
});
