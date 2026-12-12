import { describe, expect, it } from "vitest";
import { FRAME_SECONDS, springAt, springFrameCount, springFrames, type Spring } from "./spring";

const rest: Spring = { from: 0, to: 100, velocity: 0, response: 0.4 };

/** Tutti i fotogrammi, dall'inizio fin dopo l'arrivo. */
const frames = (spring: Spring, count = 120) =>
	Array.from({ length: count }, (_, i) => springAt(spring, i * FRAME_SECONDS).value);

describe("springAt", () => {
	it("parte da dove si trova, con la velocità che ha", () => {
		const start = springAt({ ...rest, from: 30, velocity: 250 }, 0);
		expect(start.value).toBeCloseTo(30);
		expect(start.velocity).toBeCloseTo(250);
	});

	it("arriva, e da ferma non passa mai oltre la meta (D28: nessun rimbalzo)", () => {
		const values = frames(rest);
		expect(values.at(-1)).toBeCloseTo(100, 3);
		expect(Math.max(...values)).toBeLessThanOrEqual(100);
		for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
	});

	it("la velocità che dichiara è quella con cui si muove", () => {
		const step = 1e-6;
		for (const t of [0.02, 0.1, 0.3]) {
			const measured = (springAt(rest, t + step).value - springAt(rest, t - step).value) / (2 * step);
			expect(springAt(rest, t).velocity).toBeCloseTo(measured, 2);
		}
	});

	it("interrotta e fatta ripartire verso la stessa meta, prosegue identica", () => {
		const at = springAt(rest, 0.12);
		const resumed: Spring = { ...rest, from: at.value, velocity: at.velocity };
		expect(springAt(resumed, 0.1).value).toBeCloseTo(springAt(rest, 0.22).value, 6);
	});

	it("richiamata indietro, prosegue un istante nel verso di prima: nessuno strappo", () => {
		const at = springAt(rest, 0.08);
		const back: Spring = { ...rest, from: at.value, to: 0, velocity: at.velocity };
		expect(springAt(back, FRAME_SECONDS).value).toBeGreaterThan(at.value);
		expect(frames(back).at(-1)).toBeCloseTo(0, 3);
	});
});

describe("springFrameCount", () => {
	it("all'ultimo fotogramma è arrivata, e non prima del necessario", () => {
		const count = springFrameCount(rest, 0.1);
		expect(Math.abs(springAt(rest, count * FRAME_SECONDS).value - 100)).toBeLessThan(0.1);
		expect(count * FRAME_SECONDS).toBeGreaterThan(0.2);
		expect(count * FRAME_SECONDS).toBeLessThan(0.8);
	});

	it("chi passa veloce sopra la meta non è ancora arrivato", () => {
		const passing: Spring = { from: 100, to: 100, velocity: 900, response: 0.4 };
		expect(springFrameCount(passing, 0.1)).toBeGreaterThan(10);
	});

	it("una molla già ferma al suo posto non ha fotogrammi", () => {
		expect(springFrameCount({ ...rest, from: 100 }, 0.1)).toBe(0);
	});
});

describe("springFrames", () => {
	it("parte da dove si trova e finisce esattamente sulla meta", () => {
		const values = springFrames({ ...rest, from: 30 }, 0.5);
		expect(values[0]).toBe(30);
		expect(values.at(-1)).toBe(100);
		expect(values.length).toBe(springFrameCount({ ...rest, from: 30 }, 0.5) + 1);
	});

	it("già ferma sulla meta, due fotogrammi uguali: un'animazione che non muove", () => {
		expect(springFrames({ ...rest, from: 100 }, 0.5)).toEqual([100, 100]);
	});
});
