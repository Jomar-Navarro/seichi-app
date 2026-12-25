import { describe, expect, it } from "vitest";
import { moveItem, placeAt, rowShift } from "./reorder";

/* Righe di altezze diverse: un promemoria può andare a capo. */
const HEIGHTS = [56, 80, 56, 100];

describe("spostare una voce", () => {
	it("avanti, indietro e al suo posto", () => {
		expect(moveItem(["a", "b", "c", "d"], 0, 2)).toEqual(["b", "c", "a", "d"]);
		expect(moveItem(["a", "b", "c", "d"], 3, 1)).toEqual(["a", "d", "b", "c"]);
		expect(moveItem(["a", "b", "c"], 1, 1)).toEqual(["a", "b", "c"]);
	});

	it("non tocca l'elenco di partenza", () => {
		const items = ["a", "b"];
		moveItem(items, 0, 1);
		expect(items).toEqual(["a", "b"]);
	});
});

describe("dove cade la riga trascinata", () => {
	it("cambia posto passata la metà della vicina, e non prima", () => {
		expect(placeAt(HEIGHTS, 0, 40)).toBe(0);
		expect(placeAt(HEIGHTS, 0, 41)).toBe(1);
		// 80 della seconda, più la metà dei 56 della terza.
		expect(placeAt(HEIGHTS, 0, 108)).toBe(1);
		expect(placeAt(HEIGHTS, 0, 109)).toBe(2);
	});

	it("anche verso l'alto", () => {
		expect(placeAt(HEIGHTS, 3, -28)).toBe(3);
		expect(placeAt(HEIGHTS, 3, -29)).toBe(2);
		expect(placeAt(HEIGHTS, 3, -97)).toBe(1);
	});

	it("oltre i bordi resta la prima o l'ultima", () => {
		expect(placeAt(HEIGHTS, 1, 5000)).toBe(3);
		expect(placeAt(HEIGHTS, 1, -5000)).toBe(0);
	});
});

describe("di quanto si scostano le righe", () => {
	const shifts = (from: number, to: number) => HEIGHTS.map((_, i) => rowShift(HEIGHTS, i, from, to));

	it("chi sta in mezzo fa posto, gli altri stanno fermi", () => {
		expect(shifts(0, 2)).toEqual([136, -56, -56, 0]);
		expect(shifts(3, 1)).toEqual([0, 100, 100, -136]);
	});

	it("ferma al suo posto non muove nessuno", () => {
		expect(shifts(2, 2).map(Math.abs)).toEqual([0, 0, 0, 0]);
	});

	it("alla fine ogni riga sta dove la metterebbe l'elenco nuovo", () => {
		for (let from = 0; from < HEIGHTS.length; from++) {
			for (let to = 0; to < HEIGHTS.length; to++) {
				const top = (order: number[], i: number) => order.slice(0, order.indexOf(i)).reduce((sum, j) => sum + HEIGHTS[j], 0);
				const before = [0, 1, 2, 3];
				const after = moveItem(before, from, to);
				for (const i of before) expect(top(before, i) + rowShift(HEIGHTS, i, from, to), `${i}: ${from}→${to}`).toBe(top(after, i));
			}
		}
	});
});
