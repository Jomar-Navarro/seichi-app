import { describe, expect, it } from "vitest";
import { flipDeltas } from "./flip";

describe("flipDeltas", () => {
	it("dà la distanza che rimette la riga dov'era", () => {
		const before = new Map([["a", 0], ["b", 60]]);
		const after = new Map([["a", 0], ["b", 120]]);
		expect(flipDeltas(before, after)).toEqual(new Map([["b", -60]]));
	});

	it("salta le righe nuove e quelle ferme", () => {
		const before = new Map([["a", 10]]);
		const after = new Map([["new", 10], ["a", 10.2]]);
		expect(flipDeltas(before, after).size).toBe(0);
	});

	it("una riga che sale ha un delta positivo", () => {
		expect(flipDeltas(new Map([["a", 100]]), new Map([["a", 40]])).get("a")).toBe(60);
	});

	it("senza posizioni vecchie non si muove niente", () => {
		expect(flipDeltas(new Map(), new Map([["a", 5]])).size).toBe(0);
	});
});
