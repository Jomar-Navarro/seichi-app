import { describe, expect, it } from "vitest";
import { isDuplicatePress, type LastPress } from "./duplicate-press";

const presses = (...list: [string, number][]) => {
	const ref: { current: LastPress | null } = { current: null };
	return list.filter(([key, time]) => !isDuplicatePress(ref, key, time)).map(([key]) => key).join("");
};

describe("isDuplicatePress", () => {
	it("lo stesso tasto subito dopo è il doppione di un tocco", () => {
		expect(presses(["5", 1000], ["5", 1012])).toBe("5");
		expect(presses(["5", 1000], ["5", 1010], ["5", 1020])).toBe("5");
	});

	it("ribattere in fretta la stessa cifra si può", () => {
		expect(presses(["1", 0], ["0", 90], ["0", 180])).toBe("100");
	});

	it("due tasti diversi non si disturbano, per quanto vicini", () => {
		expect(presses(["1", 0], ["2", 20], ["1", 40])).toBe("121");
	});
});
