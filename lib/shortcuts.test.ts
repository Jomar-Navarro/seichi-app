import { describe, expect, it } from "vitest";
import { shortcutOf, type KeyPress } from "./shortcuts";

const press = (key: string, extra: Partial<KeyPress> = {}): KeyPress => ({
	key,
	ctrlKey: false,
	metaKey: false,
	altKey: false,
	repeat: false,
	isComposing: false,
	defaultPrevented: false,
	...extra,
});

describe("shortcutOf — le scorciatoie del computer (#172)", () => {
	it.each([
		["n", "new"],
		["N", "new"],
		["/", "search"],
		["m", null],
		["Escape", null],
		["Enter", null],
	])("«%s» → %s", (key, expected) => {
		expect(shortcutOf(press(key))).toBe(expected);
	});

	it("non dal `keydown` senza tasto che Chrome manda compilando un campo", () => {
		expect(shortcutOf({ ...press("n"), key: undefined } as unknown as KeyPress)).toBeNull();
	});

	it.each(["ctrlKey", "metaKey", "altKey", "repeat", "isComposing", "defaultPrevented"] as const)("non con %s", (flag) => {
		expect(shortcutOf(press("n", { [flag]: true }))).toBeNull();
		expect(shortcutOf(press("/", { [flag]: true }))).toBeNull();
	});
});
