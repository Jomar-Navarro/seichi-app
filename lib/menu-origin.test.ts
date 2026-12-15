import { describe, expect, it } from "vitest";
import { menuOrigin } from "./menu-origin";

describe("menuOrigin", () => {
	const chip = { left: 20, top: 100, width: 120, height: 36 };

	it("sotto il comando nasce dal suo bordo basso, al suo centro", () => {
		const menu = { left: 20, top: 144, width: 224, height: 200 };
		// 136 è il bordo basso del chip: 8 sopra la tendina.
		expect(menuOrigin(chip, menu)).toEqual({ x: 60, y: -8 });
	});

	it("sopra il comando nasce dal suo bordo alto", () => {
		const menu = { left: 20, top: -108, width: 224, height: 200 };
		expect(menuOrigin(chip, menu)).toEqual({ x: 60, y: 208 });
	});

	it("una tendina spostata per stare nella finestra nasce comunque dal lato del comando", () => {
		// Il chip è a destra, la tendina è stata spinta a sinistra del suo bordo.
		const right = { left: 300, top: 100, width: 60, height: 36 };
		const menu = { left: 150, top: 144, width: 224, height: 200 };
		expect(menuOrigin(right, menu).x).toBe(180);
	});

	it("il centro del comando fuori dalla tendina si ferma al suo bordo", () => {
		const far = { left: 500, top: 100, width: 40, height: 36 };
		const menu = { left: 20, top: 144, width: 224, height: 200 };
		expect(menuOrigin(far, menu).x).toBe(224);
		const before = { left: -100, top: 100, width: 40, height: 36 };
		expect(menuOrigin(before, menu).x).toBe(0);
	});

	it("una tendina che copre in parte il comando sta dalla parte del suo centro", () => {
		// La campanella alta 44 e un pannello che parte a metà di lei.
		const bell = { left: 300, top: 40, width: 44, height: 44 };
		const panel = { left: 0, top: 62, width: 384, height: 300 };
		expect(menuOrigin(bell, panel)).toEqual({ x: 322, y: 22 });
	});
});
