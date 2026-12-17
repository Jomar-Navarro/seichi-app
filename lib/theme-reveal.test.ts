import { describe, expect, it } from "vitest";
import { revealCircle } from "./theme-reveal";

const VIEW = { width: 400, height: 300 };

describe("revealCircle", () => {
	it("un comando al centro: il raggio arriva a un angolo", () => {
		const c = revealCircle({ left: 190, top: 140, width: 20, height: 20 }, VIEW);
		expect(c.x).toBe(200);
		expect(c.y).toBe(150);
		expect(c.r).toBeCloseTo(Math.hypot(200, 150));
	});

	it("un comando in un angolo: il raggio arriva all'angolo opposto", () => {
		const c = revealCircle({ left: 0, top: 0, width: 40, height: 40 }, VIEW);
		expect(c.x).toBe(20);
		expect(c.y).toBe(20);
		expect(c.r).toBeCloseTo(Math.hypot(380, 280));
	});

	it("un comando fuori dalla finestra: il cerchio copre comunque ogni angolo", () => {
		const c = revealCircle({ left: -100, top: 500, width: 20, height: 20 }, VIEW);
		expect(c.x).toBe(-90);
		expect(c.y).toBe(510);
		// Ogni angolo della finestra sta dentro il raggio.
		for (const [px, py] of [[0, 0], [400, 0], [0, 300], [400, 300]]) {
			expect(Math.hypot(px - c.x, py - c.y)).toBeLessThanOrEqual(c.r + 1e-9);
		}
	});
});
