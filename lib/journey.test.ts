import { describe, expect, it } from "vitest";
import { FRAME_SECONDS } from "./spring";
import {
	journeyAt,
	journeyFrames,
	placeOf,
	retarget,
	shouldTravel,
	startJourney,
	targetOpacity,
	towardTarget,
	transformTo,
	type Box,
} from "./journey";

// Il nome nella riga (15 px su 20 di interlinea) e nella testata (28 su 36).
const row: Box = { left: 64, top: 300, width: 140, height: 20 };
const header: Box = { left: 20, top: 96, width: 260, height: 36 };

function parse(transform: string) {
	const m = /translate\((-?[\d.]+)px, (-?[\d.]+)px\) scale\(([\d.]+)\)/.exec(transform);
	if (!m) throw new Error(`trasformazione illeggibile: ${transform}`);
	return { x: Number(m[1]), y: Number(m[2]), scale: Number(m[3]) };
}

describe("transformTo", () => {
	it("una copia al suo posto è ferma, e lo scrive: interpolare da `none` è un'altra cosa", () => {
		expect(transformTo(placeOf(row), row)).toBe("translate(0px, 0px) scale(1)");
	});

	it("porta l'angolo in alto a sinistra sul posto, scalando con l'altezza", () => {
		expect(transformTo(placeOf(header), row)).toBe("translate(-44px, -204px) scale(1.8)");
		expect(transformTo(placeOf(row), header)).toBe("translate(44px, 204px) scale(0.5556)");
	});

	it("un rettangolo senza altezza non scala: niente divisioni per zero", () => {
		expect(parse(transformTo(placeOf(header), { ...row, height: 0 })).scale).toBe(1);
	});
});

describe("la corsa", () => {
	const run = startJourney(placeOf(row), placeOf(header));
	const frames = journeyFrames(run, row, header);

	it("parte ferma dalla riga", () => {
		expect(journeyAt(run, 0)).toEqual({ place: placeOf(row), velocity: { left: 0, top: 0, height: 0 } });
	});

	it("il primo fotogramma è la riga com'è: la sua copia intera e ferma, quella della testata invisibile", () => {
		expect(frames[0].source).toEqual({ transform: "translate(0px, 0px) scale(1)", opacity: 1 });
		expect(frames[0].target.opacity).toBe(0);
	});

	it("l'ultimo è la testata com'è: atterra identica al testo vero", () => {
		expect(frames.at(-1)!.target).toEqual({ transform: "translate(0px, 0px) scale(1)", opacity: 1 });
		expect(frames.at(-1)!.source.opacity).toBe(0);
	});

	it("le due copie stanno sempre nello stesso posto: stesso angolo, stessa altezza a schermo", () => {
		for (const { source, target } of frames) {
			const s = parse(source.transform);
			const t = parse(target.transform);
			expect(row.left + s.x).toBeCloseTo(header.left + t.x, 1);
			expect(row.top + s.y).toBeCloseTo(header.top + t.y, 1);
			expect(row.height * s.scale).toBeCloseTo(header.height * t.scale, 1);
		}
	});

	it("insieme fanno sempre un testo intero: le opacità sommano a uno", () => {
		for (const { source, target } of frames) expect(source.opacity + target.opacity).toBeCloseTo(1, 3);
	});

	it("senza rimbalzo: sale sempre, e non supera mai la testata", () => {
		const tops = frames.map((f) => row.top + parse(f.source.transform).y);
		for (let i = 1; i < tops.length; i++) {
			expect(tops[i]).toBeLessThanOrEqual(tops[i - 1] + 0.01);
			expect(tops[i]).toBeGreaterThanOrEqual(header.top - 0.01);
		}
	});

	it("già sulla meta, due fotogrammi", () => {
		expect(journeyFrames(startJourney(placeOf(header), placeOf(header)), row, header)).toHaveLength(2);
	});
});

describe("retarget: interrompere a metà", () => {
	const run = startJourney(placeOf(row), placeOf(header));
	const t = 8 * FRAME_SECONDS;
	const now = journeyAt(run, t);

	it("tornare indietro riparte dal posto di adesso, non da un estremo", () => {
		const back = retarget(run, t, placeOf(row));
		expect(journeyAt(back, 0).place).toEqual(now.place);
		const first = journeyFrames(back, row, header)[0];
		expect(row.top + parse(first.source.transform).y).toBeCloseTo(now.place.top, 1);
		expect(journeyFrames(back, row, header).at(-1)!.source).toEqual({ transform: "translate(0px, 0px) scale(1)", opacity: 1 });
	});

	it("e dall'incrocio in cui si trovava: l'opacità non salta", () => {
		const before = targetOpacity(towardTarget(now.place, row, header));
		const back = journeyFrames(retarget(run, t, placeOf(row)), row, header);
		expect(back[0].target.opacity).toBeCloseTo(before, 3);
	});

	it("con la velocità di adesso: il primo passo continua verso l'alto, niente fermata di colpo", () => {
		const back = retarget(run, t, placeOf(row));
		expect(journeyAt(back, 0).velocity).toEqual(now.velocity);
		expect(journeyAt(back, FRAME_SECONDS).place.top).toBeLessThan(now.place.top);
	});

	it("una meta che si sposta (la testata vera al posto della prevista) non fa salti", () => {
		const moved = { ...placeOf(header), top: header.top + 12 };
		const again = retarget(run, t, moved);
		expect(journeyAt(again, 0).place).toEqual(now.place);
		expect(journeyAt(again, 99).place).toEqual(moved);
	});

	it("oltre la fine della corsa si riparte dalla meta, fermi", () => {
		const late = retarget(run, 10, placeOf(row));
		expect(journeyAt(late, 0)).toEqual({ place: placeOf(header), velocity: { left: 0, top: 0, height: 0 } });
	});
});

describe("l'incrocio", () => {
	it("va da 0 sulla riga a 1 sulla testata", () => {
		expect(towardTarget(placeOf(row), row, header)).toBe(0);
		expect(towardTarget(placeOf(header), row, header)).toBe(1);
	});

	it("sta nel tratto centrale: all'inizio si legge la riga, alla fine la testata", () => {
		expect(targetOpacity(0.1)).toBe(0);
		expect(targetOpacity(0.4)).toBe(0.5);
		expect(targetOpacity(0.7)).toBe(1);
	});

	it("riga e testata nello stesso posto: si vede la testata", () => {
		expect(towardTarget(placeOf(row), row, row)).toBe(1);
	});
});

describe("shouldTravel", () => {
	it("viaggia solo se niente lo esclude", () => {
		expect(shouldTravel({ reduced: false, sideBySide: false, systemAnimated: false })).toBe(true);
	});

	it.each([
		["movimento ridotto: nessun elemento cambia posizione", { reduced: true, sideBySide: false, systemAnimated: false }],
		["elenco e dettaglio affiancati: la riga resta dov'è", { reduced: false, sideBySide: true, systemAnimated: false }],
		["il gesto di iOS anima già il ritorno: non si somma", { reduced: false, sideBySide: false, systemAnimated: true }],
	])("non viaggia con %s", (_, input) => {
		expect(shouldTravel(input)).toBe(false);
	});
});
