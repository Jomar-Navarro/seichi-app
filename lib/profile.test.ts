import { describe, expect, it } from "vitest";
import { distinctName } from "@/lib/profile";

describe("distinctName", () => {
	const anna = { displayName: "Anna Riva", email: "anna@esempio.it" };
	const lavoro = { displayName: "Anna Riva", email: "anna@lavoro.it" };
	const sara = { displayName: "Sara Conti", email: "sara@esempio.it" };

	it("il nome basta se è di uno solo", () => {
		expect(distinctName(anna, [anna, sara, { displayName: undefined }])).toBe("Anna Riva");
	});

	it("due omonimi si distinguono dall'email, anche se uno è quello in uso", () => {
		expect(distinctName(lavoro, [lavoro, anna])).toBe("anna@lavoro.it");
		expect(distinctName(lavoro, [lavoro, sara, { displayName: "Anna Riva" }])).toBe("anna@lavoro.it");
	});
});
