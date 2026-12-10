import { describe, expect, it } from "vitest";
import { en } from "@/lib/i18n/dictionaries/en";
import { it as itDict } from "@/lib/i18n/dictionaries/it";
import { deadlineMonth, goalMoney, reachedOnLabel } from "./goals";

describe("obiettivi: le parole", () => {
	it("l'articolo si accorda col giorno: il 14, l'8, l'11", () => {
		expect(reachedOnLabel("2026-10-14", itDict, "it")).toBe("Raggiunto il 14 ottobre 2026");
		expect(reachedOnLabel("2026-10-08", itDict, "it")).toBe("Raggiunto l'8 ottobre 2026");
		expect(reachedOnLabel("2026-11-11", itDict, "it")).toBe("Raggiunto l'11 novembre 2026");
		expect(reachedOnLabel("2026-10-18", itDict, "it")).toBe("Raggiunto il 18 ottobre 2026");
		expect(reachedOnLabel("2026-10-08", en, "en")).toBe("Reached on 8 October 2026");
	});

	it("un importo tondo è tondo, i centesimi non si arrotondano", () => {
		// `Intl` in italiano non raggruppa sotto le cinque cifre: vedi `transaction-utils.test.ts`.
		expect(goalMoney(3000, "it", "EUR")).toBe("€ 3000");
		expect(goalMoney(30000, "it", "EUR")).toBe("€ 30.000");
		expect(goalMoney(320.5, "it", "EUR")).toBe("€ 320,50");
		expect(goalMoney(0, "it", "EUR")).toBe("€ 0");
		expect(goalMoney(1500, "it", "JPY")).not.toContain(",");
	});

	it("la scadenza dice il mese", () => {
		expect(deadlineMonth("2027-08-31", "it")).toBe("agosto 2027");
	});
});
