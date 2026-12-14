import { describe, expect, it } from "vitest";
import { formatAmount } from "./transaction-utils";
import { planDigits } from "./digits";

/*
 * Il contratto delle cifre che girano (29c, #281; scheda del movimento §5.1, D27).
 *
 * «Girano le cifre di un numero che è cambiato per un gesto dell'utente, ognuna
 * dalla vecchia alla nuova. Mai un conteggio, mai all'apertura di una pagina.»
 * Un numero DIVERSO (un altro periodo) o più LUNGO si scambia intero: cifra per
 * cifra, per un istante si leggerebbe un importo mai esistito («12.677» →
 * «1.973» mostrava «2.677» nel prototipo).
 *
 * `planDigits` lavora sul testo già formattato, qualunque sia la lingua o la
 * valuta: i casi usano stringhe scritte per intero, così il contratto non
 * dipende dalle scelte di raggruppamento di `Intl`.
 */

const n = (text: string, value: number) => ({ text, value });

describe("planDigits — quando NON gira niente", () => {
	it("all'apertura della pagina il numero c'è e basta: nessun prima, nessun movimento", () => {
		expect(planDigits(null, n("€ 4.385,40", 4385.4))).toEqual({ kind: "still" });
	});

	it("lo stesso numero riscritto non si muove", () => {
		expect(planDigits(n("€ 4.385,40", 4385.4), n("€ 4.385,40", 4385.4))).toEqual({ kind: "still" });
	});
});

describe("planDigits — girano solo le cifre cambiate", () => {
	it("€ 4.385,40 → € 4.373,20: girano tre cifre, da destra, verso il basso", () => {
		expect(planDigits(n("€ 4.385,40", 4385.4), n("€ 4.373,20", 4373.2))).toEqual({
			kind: "roll",
			direction: "down",
			changes: [
				{ index: 8, from: "4", to: "2" },
				{ index: 6, from: "5", to: "3" },
				{ index: 5, from: "8", to: "7" },
			],
		});
	});

	it("un numero che sale gira verso l'alto", () => {
		expect(planDigits(n("€ 12,50", 12.5), n("€ 12,75", 12.75))).toEqual({
			kind: "roll",
			direction: "up",
			changes: [
				{ index: 6, from: "0", to: "5" },
				{ index: 5, from: "5", to: "7" },
			],
		});
	});

	it("la direzione la dà il valore, non le cifre: − € 12,00 → − € 15,00 scende", () => {
		const plan = planDigits(n("− € 12,00", -12), n("− € 15,00", -15));
		expect(plan).toEqual({ kind: "roll", direction: "down", changes: [{ index: 5, from: "2", to: "5" }] });
	});

	it("funziona sul testo vero dell'app, in una valuta senza decimali (#171)", () => {
		const yen = (v: number) => n(formatAmount(v, null, "it", "JPY"), v);
		const plan = planDigits(yen(1234), yen(1284));
		expect(plan.kind).toBe("roll");
		expect(plan.kind === "roll" && plan.changes.map((c) => [c.from, c.to])).toEqual([["3", "8"]]);
	});

	it("le posizioni si contano in caratteri, non in unità UTF-16", () => {
		// «𝟙» è un carattere solo, ma due unità UTF-16: contando le unità, la
		// cifra cambiata starebbe una posizione più in là.
		expect(planDigits(n("𝟙 10", 10), n("𝟙 15", 15))).toEqual({
			kind: "roll",
			direction: "up",
			changes: [{ index: 3, from: "0", to: "5" }],
		});
	});
});

describe("planDigits — un numero diverso si scambia intero", () => {
	it("più lungo: € 999,99 → € 1.000,49 non passa da un importo mai esistito", () => {
		expect(planDigits(n("€ 999,99", 999.99), n("€ 1.000,49", 1000.49))).toEqual({ kind: "swap", direction: "up" });
	});

	it("più lungo senza separatori: ¥ 10 → ¥ 100 non è «nessuna cifra cambiata»", () => {
		// L'inizio coincide: confrontando solo le posizioni del più corto, il
		// carattere in più sfuggirebbe e il piano sarebbe un giro vuoto.
		expect(planDigits(n("¥ 10", 10), n("¥ 100", 100))).toEqual({ kind: "swap", direction: "up" });
		expect(planDigits(n("¥ 100", 100), n("¥ 10", 10))).toEqual({ kind: "swap", direction: "down" });
	});

	it("più corto: il caso del prototipo, 12.677,17 → 1.973,17", () => {
		expect(planDigits(n("€ 12.677,17", 12677.17), n("€ 1.973,17", 1973.17))).toEqual({
			kind: "swap",
			direction: "down",
		});
	});

	it("un altro numero (un altro periodo, un altro conto) si scambia anche a parità di lunghezza", () => {
		expect(planDigits(n("€ 4.385,40", 4385.4), n("€ 4.373,20", 4373.2), { other: true })).toEqual({
			kind: "swap",
			direction: "down",
		});
	});

	it("il segno che cambia è un altro numero, anche se la lunghezza resta", () => {
		expect(planDigits(n("+ € 5,00", 5), n("− € 5,00", -5))).toEqual({ kind: "swap", direction: "down" });
	});

	it("un simbolo che cambia (un'altra valuta) si scambia intero", () => {
		expect(planDigits(n("€ 12,50", 12.5), n("$ 12,75", 12.75))).toEqual({ kind: "swap", direction: "up" });
	});

	it("un separatore che si sposta a parità di lunghezza si scambia intero", () => {
		// Non accade con `Intl`, ma una cifra che girasse sopra un punto
		// mostrerebbe un numero che nessuno ha scritto.
		expect(planDigits(n("1.234", 1234), n("12.34", 12.34))).toEqual({ kind: "swap", direction: "down" });
	});
});

describe("planDigits — in nessun istante un importo mai esistito", () => {
	/*
	 * Un piano «roll» tocca SOLO cifre, nelle stesse posizioni, e lascia ferme
	 * tutte le altre: si passa solo da cifre vecchie a cifre nuove, mai da un
	 * separatore o da un segno spostato. Applicati tutti, i cambi danno
	 * esattamente il numero nuovo.
	 */
	it("ogni cambio è da cifra a cifra, e applicati tutti danno il numero nuovo", () => {
		const pairs: Array<[string, number, string, number]> = [
			["€ 4.385,40", 4385.4, "€ 4.373,20", 4373.2],
			["€ 100,01", 100.01, "€ 199,99", 199.99],
			["− € 0,50", -0.5, "− € 0,75", -0.75],
			["£ 1,234,567.89", 1234567.89, "£ 1,234,567.98", 1234567.98],
		];
		for (const [a, av, b, bv] of pairs) {
			const plan = planDigits(n(a, av), n(b, bv));
			expect(plan.kind, `${a} → ${b}`).toBe("roll");
			if (plan.kind !== "roll") continue;
			const chars = [...a];
			for (const change of plan.changes) {
				expect(change.from).toMatch(/^[0-9]$/);
				expect(change.to).toMatch(/^[0-9]$/);
				expect(chars[change.index]).toBe(change.from);
				chars[change.index] = change.to;
			}
			expect(chars.join("")).toBe(b);
		}
	});

	it("i cambi vanno da destra a sinistra: la stessa cadenza del prototipo", () => {
		const plan = planDigits(n("€ 100,01", 100.01), n("€ 199,99", 199.99));
		expect(plan.kind === "roll" && plan.changes.map((c) => c.index)).toEqual([7, 6, 4, 3]);
	});
});
