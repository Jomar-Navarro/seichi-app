import { describe, expect, it } from "vitest";

import { chartScale } from "./chart-scale";

describe("chartScale — lo zero e due valori tondi", () => {
	it.each([
		// I quattro grafici del mockup.
		[2150, [0, 1000, 2000]],
		[200, [0, 100, 200]],
		[2.2, [0, 1, 2]],
		[21650, [0, 10000, 20000]],
		// Un mese da 2.500: col passo 2.000 la colonna più alta starebbe a metà.
		[2500, [0, 1500, 3000]],
		[900, [0, 400, 800]],
		[0.3, [0, 1, 2]],
		[3, [0, 2, 4]],
		[0, [0, 100, 200]],
	])("con %d in cima", (max, ticks) => {
		expect(chartScale(max).ticks).toEqual(ticks);
	});

	it("la colonna più alta ci sta sempre, e occupa almeno metà del grafico", () => {
		for (let max = 2.4; max < 2_000_000; max *= 1.037) {
			const { top, ticks } = chartScale(max);
			expect(max, `${max}`).toBeLessThanOrEqual(top);
			expect(max / top, `${max}`).toBeGreaterThan(0.49);
			expect(ticks.every(Number.isInteger), `${max}: ${ticks}`).toBe(true);
		}
	});

	it("un massimo che non è un numero non rompe il grafico", () => {
		expect(chartScale(Number.NaN).ticks).toEqual([0, 100, 200]);
		expect(chartScale(-5).ticks).toEqual([0, 100, 200]);
	});
});
