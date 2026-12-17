import { describe, expect, it } from "vitest";
import { advanceSeal, initialSeal } from "./seal";

const open = { goalId: "a", reached: false, covered: false, shown: { pct: 40 } };

describe("advanceSeal", () => {
	it("all'apertura di un obiettivo già raggiunto non disegna", () => {
		const s = initialSeal("a", true, { pct: 100 });
		expect(advanceSeal(s, { ...open, reached: true, shown: { pct: 100 } })).toBe(s);
		expect(s.drawToken).toBe(0);
	});

	it("disegna quando il traguardo viene superato a pagina scoperta", () => {
		const s = initialSeal("a", false, { pct: 40 });
		const n = advanceSeal(s, { ...open, reached: true, shown: { pct: 100 } });
		expect(n.drawToken).toBe(1);
		expect(n.settledToken).toBe(0);
		expect(n.reached).toBe(true);
		expect(n.shown).toEqual({ pct: 100 });
	});

	it("coperta: niente cambia, né il blocco mostrato; alla chiusura disegna", () => {
		const s = initialSeal("a", false, { pct: 40 });
		const hidden = advanceSeal(s, { ...open, reached: true, covered: true, shown: { pct: 100 } });
		expect(hidden).toBe(s);
		const closed = advanceSeal(hidden, { ...open, reached: true, shown: { pct: 100 } });
		expect(closed.drawToken).toBe(1);
	});

	it("un obiettivo che smette di essere raggiunto perde il sigillo senza disegno", () => {
		const s = initialSeal("a", true, { pct: 100 });
		const n = advanceSeal(s, { ...open, reached: false, shown: { pct: 80 } });
		expect(n.reached).toBe(false);
		expect(n.drawToken).toBe(0);
		expect(n.settledToken).toBe(0);
	});

	it("dopo un disegno, perdere il sigillo assorbe il gettone", () => {
		const drawn = advanceSeal(initialSeal("a", false, { pct: 40 }), { ...open, reached: true, shown: { pct: 100 } });
		const lost = advanceSeal(drawn, { ...open, reached: false, shown: { pct: 80 } });
		expect(lost.settledToken).toBe(lost.drawToken);
	});

	it("cambiando obiettivo non disegna, nemmeno se coperta", () => {
		const s = initialSeal("a", false, { pct: 40 });
		const n = advanceSeal(s, { goalId: "b", reached: true, covered: true, shown: { pct: 100 } });
		expect(n.goalId).toBe("b");
		expect(n.reached).toBe(true);
		expect(n.drawToken).toBe(n.settledToken);
	});

	it("cambiando obiettivo dopo un disegno il gettone resta assorbito", () => {
		const drawn = advanceSeal(initialSeal("a", false, { pct: 40 }), { ...open, reached: true, shown: { pct: 100 } });
		const n = advanceSeal(drawn, { goalId: "b", reached: true, covered: false, shown: { pct: 100 } });
		expect(n.drawToken).toBe(n.settledToken);
	});

	it("restituisce lo stesso oggetto se niente cambia (il render non cicla)", () => {
		const s = initialSeal("a", false, { pct: 40 });
		expect(advanceSeal(s, { ...open, shown: { pct: 40 } })).toBe(s);
	});

	it("un avanzamento senza traguardo superato aggiorna il blocco, senza gettone", () => {
		const s = initialSeal("a", false, { pct: 40 });
		const n = advanceSeal(s, { ...open, shown: { pct: 60 } });
		expect(n.shown).toEqual({ pct: 60 });
		expect(n.drawToken).toBe(0);
	});
});
