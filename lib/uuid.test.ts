import { expect, it } from "vitest";
import { isUuid } from "./accounts";
import { newUuid } from "./uuid";

it("un uuid v4 ben formato, ogni volta diverso", () => {
	const ids = Array.from({ length: 200 }, newUuid);
	for (const id of ids) {
		expect(isUuid(id)).toBe(true);
		expect(id).toMatch(/^.{14}4.{4}[89ab]/);
	}
	expect(new Set(ids).size).toBe(200);
});
