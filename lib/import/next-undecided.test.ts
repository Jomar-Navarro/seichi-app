import { describe, expect, it } from "vitest";

import { nextUndecided } from "./next-undecided";

const ALL = ["a", "b", "c", "d"];

describe("nextUndecided", () => {
	it("al primo tocco, il primo da decidere", () => {
		expect(nextUndecided(ALL, new Set(["b", "d"]), null)).toBe("b");
	});

	it("poi il successivo, e finiti ricomincia", () => {
		expect(nextUndecided(ALL, new Set(["b", "d"]), "b")).toBe("d");
		expect(nextUndecided(ALL, new Set(["b", "d"]), "d")).toBe("b");
	});

	it("l'ultimo mostrato è stato deciso: si va avanti, non si torna a quello saltato", () => {
		expect(nextUndecided(ALL, new Set(["a", "d"]), "b")).toBe("d");
	});

	it("ne resta uno: sempre lui", () => {
		expect(nextUndecided(ALL, new Set(["c"]), "c")).toBe("c");
	});

	it("niente da decidere, o un gruppo di un altro file", () => {
		expect(nextUndecided(ALL, new Set(), "a")).toBeNull();
		expect(nextUndecided(ALL, new Set(["a"]), "di prima")).toBe("a");
	});
});
