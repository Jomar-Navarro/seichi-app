import { describe, expect, it } from "vitest";
import { INK_DROP_TTL_MS, inkDropFor } from "./ink-drop";

describe("inkDropFor", () => {
	const drop = { id: "a", at: 1_000 };

	it("vale per la riga salvata, appena salvata", () => {
		expect(inkDropFor(drop, "a", 1_000)).toBe(true);
		expect(inkDropFor(drop, "a", 1_000 + INK_DROP_TTL_MS)).toBe(true);
	});

	it("non vale per un'altra riga", () => {
		expect(inkDropFor(drop, "b", 1_000)).toBe(false);
	});

	it("scade: navigando più tardi verso la riga non compare", () => {
		expect(inkDropFor(drop, "a", 1_000 + INK_DROP_TTL_MS + 1)).toBe(false);
	});

	it("senza un salvataggio non vale, e nemmeno con un orologio tornato indietro", () => {
		expect(inkDropFor(null, "a", 1_000)).toBe(false);
		expect(inkDropFor(drop, "a", 999)).toBe(false);
	});
});
