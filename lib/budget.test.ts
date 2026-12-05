import { describe, expect, it } from "vitest";
import { BUDGET_WARNING_THRESHOLD, budgetStatus, budgetTone } from "./budget";

describe("budgetStatus", () => {
	it("passa in ambra alla soglia e in rosso al limite, non prima", () => {
		expect(budgetStatus(79.99, 100)).toBe("ok");
		expect(budgetStatus(100 * BUDGET_WARNING_THRESHOLD, 100)).toBe("soglia");
		expect(budgetStatus(99.99, 100)).toBe("soglia");
		expect(budgetStatus(100, 100)).toBe("sforato");
		expect(budgetStatus(131.5, 120)).toBe("sforato");
	});

	it("un limite non positivo non divide per zero", () => {
		expect(budgetStatus(10, 0)).toBe("ok");
	});
});

describe("budgetTone", () => {
	it("neutro, ambra, rosso: mai il colore della categoria", () => {
		expect(budgetTone("ok")).toBe("kiri");
		expect(budgetTone("soglia")).toBe("kin");
		expect(budgetTone("sforato")).toBe("aka");
	});
});
