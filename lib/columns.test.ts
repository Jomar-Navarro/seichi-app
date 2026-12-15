import { describe, expect, it } from "vitest";
import { fromColumn } from "./columns";

describe("fromColumn", () => {
	it("con lo stesso numero di colonne è la stessa colonna", () => {
		expect([0, 1, 2, 3, 4, 5].map((i) => fromColumn(i, 6, 6))).toEqual([0, 1, 2, 3, 4, 5]);
	});

	it("da sei mesi a dodici, due colonne nuove su ognuna di prima", () => {
		expect(Array.from({ length: 12 }, (_, i) => fromColumn(i, 12, 6))).toEqual([0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5]);
	});

	it("da dodici mesi a sei, la colonna sotto il centro", () => {
		// Il centro della colonna 0 di sei sta a 1/12: sotto c'è la colonna 1 di dodici.
		expect(Array.from({ length: 6 }, (_, i) => fromColumn(i, 6, 12))).toEqual([1, 3, 5, 7, 9, 11]);
	});

	it("da sei a sette giorni resta dentro il grafico di prima", () => {
		const from = Array.from({ length: 7 }, (_, i) => fromColumn(i, 7, 6));
		expect(from).toEqual([0, 1, 2, 3, 3, 4, 5]);
		expect(Math.max(...from)).toBeLessThan(6);
	});

	it("senza colonne prima non c'è da dove partire", () => {
		expect(fromColumn(0, 6, 0)).toBe(-1);
		expect(fromColumn(0, 0, 6)).toBe(-1);
	});
});
