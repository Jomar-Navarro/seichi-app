import { describe, expect, it } from "vitest";
import {
	DISMISS_FRACTION,
	RECEDE,
	recedeTransform,
	releaseVelocity,
	rubberBand,
	sheetProgress,
	shouldDismiss,
	trimSamples,
	untransformedTop,
	VELOCITY_STALE_MS,
} from "./sheet-gesture";

describe("rubberBand", () => {
	it("segue sempre meno, e mai oltre la misura del foglio", () => {
		const d = 600;
		const pulls = [10, 50, 200, 1000, 10000].map((o) => rubberBand(o, d));
		for (let i = 1; i < pulls.length; i++) expect(pulls[i]).toBeGreaterThan(pulls[i - 1]);
		for (const [i, o] of [10, 50, 200, 1000, 10000].entries()) expect(pulls[i]).toBeLessThan(o);
		expect(pulls.at(-1)).toBeLessThan(d);
	});

	it("da fermo non sposta niente", () => {
		expect(rubberBand(0, 600)).toBe(0);
		expect(rubberBand(-20, 600)).toBe(0);
	});
});

describe("releaseVelocity", () => {
	it("misura dal punto in cui il dito si è posato: un colpo rapido arriva come un evento solo", () => {
		// Posato a 0, un solo `pointermove` a 120 px dopo 40 ms, lasciato subito.
		const samples = [
			{ y: 0, t: 1000 },
			{ y: 120, t: 1040 },
		];
		expect(releaseVelocity(samples, 1045)).toBeCloseTo(3000);
	});

	it("dopo una pausa il dito è fermo: lasciato così, nessuna velocità", () => {
		const samples = [
			{ y: 0, t: 1000 },
			{ y: 300, t: 1100 },
		];
		expect(releaseVelocity(samples, 1100 + VELOCITY_STALE_MS + 1)).toBe(0);
		expect(releaseVelocity(samples, 1100 + VELOCITY_STALE_MS)).toBeCloseTo(3000);
	});

	it("un tocco senza movimento non ha velocità", () => {
		expect(releaseVelocity([{ y: 10, t: 1000 }], 1000)).toBe(0);
		expect(releaseVelocity([], 1000)).toBe(0);
	});

	it("verso l'alto è negativa", () => {
		const samples = [
			{ y: 200, t: 1000 },
			{ y: 100, t: 1050 },
		];
		expect(releaseVelocity(samples, 1050)).toBeCloseTo(-2000);
	});
});

describe("trimSamples", () => {
	it("tiene solo gli ultimi 80 ms, ma almeno due punti", () => {
		const samples = [0, 20, 40, 100, 150, 160].map((t) => ({ y: t, t }));
		expect(trimSamples(samples, 160).map((s) => s.t)).toEqual([100, 150, 160]);
		expect(trimSamples(samples.slice(0, 2), 5000)).toHaveLength(2);
	});
});

describe("shouldDismiss", () => {
	const h = 600;

	it("lasciato oltre la soglia, fermo, si chiude; appena sopra, torna su", () => {
		expect(shouldDismiss(h * DISMISS_FRACTION + 1, 0, h)).toBe(true);
		expect(shouldDismiss(h * DISMISS_FRACTION - 1, 0, h)).toBe(false);
	});

	it("un colpo secco basta anche partendo da vicino", () => {
		expect(shouldDismiss(40, 1500, h)).toBe(true);
	});

	it("un ripensamento verso l'alto lo tiene aperto anche lasciato in basso", () => {
		expect(shouldDismiss(h * 0.8, -400, h)).toBe(false);
	});

	it("un lento ritorno verso l'alto non annulla una chiusura già decisa dalla posizione", () => {
		expect(shouldDismiss(h * 0.9, -150, h)).toBe(true);
	});
});

describe("sheetProgress", () => {
	it("da fuori ad aperto, e tirato oltre la cima resta aperto", () => {
		expect(sheetProgress(600, 600)).toBe(0);
		expect(sheetProgress(300, 600)).toBe(0.5);
		expect(sheetProgress(0, 600)).toBe(1);
		expect(sheetProgress(-30, 600)).toBe(1);
		expect(sheetProgress(900, 600)).toBe(0);
	});
});

describe("recedeTransform", () => {
	it("a foglio aperto la pagina è più piccola e più in basso; a foglio chiuso non c'è", () => {
		expect(recedeTransform(1)).toBe(`translateY(${RECEDE.shift}px) scale(${1 - RECEDE.scale})`);
		expect(recedeTransform(0)).toBe("none");
		expect(recedeTransform(0.5)).toBe("translateY(7px) scale(0.9625)");
	});
});

describe("untransformedTop", () => {
	// Una pagina scorsa di 600: il suo bordo alto sta 600 sopra lo schermo, e
	// l'origine dell'arretramento è la cima di ciò che si vede, 600 sotto il bordo.
	const drawn = (scale: number, shift: number) => -600 + 600 * (1 - scale) + shift;

	it("ritrova il bordo vero della pagina arretrata del tutto", () => {
		expect(drawn(0.925, 14)).toBeCloseTo(-541);
		expect(untransformedTop(drawn(0.925, 14), 600, 0.925, 14)).toBeCloseTo(-600);
	});

	it("e a metà corsa, e da ferma", () => {
		expect(untransformedTop(drawn(0.9625, 7), 600, 0.9625, 7)).toBeCloseTo(-600);
		expect(untransformedTop(-600, 600, 1, 0)).toBe(-600);
	});
});
