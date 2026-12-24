import { describe, expect, it } from "vitest";

import { en } from "./i18n/dictionaries/en";
import { it as itDict } from "./i18n/dictionaries/it";
import { groupTotal, tripSummary, type SummaryTrip } from "./trip-summary";

/*
 * Il riepilogo da mandare in chat (#308), sul «caso di prova» di `docs/progetti/viaggi/modello.md`
 * § 2. Il testo si confronta intero: è ciò che legge chi non ha Seichi, e l'ordine ne fa parte.
 */

/** Il viaggio del modello, con le posizioni di me, Anna e Marco: le cambiano solo i rimborsi. */
const japan = ([me, anna, marco]: [number, number, number], expenses: SummaryTrip["expenses"] = []): SummaryTrip => ({
	name: "Giappone",
	start_date: "2026-11-03",
	end_date: "2026-11-16",
	people: [
		{ person_id: "io", name: null, is_me: true, paid: 110, owed: 260, balance: me },
		{ person_id: "anna", name: "Anna", is_me: false, paid: 540, owed: 250, balance: anna },
		{ person_id: "marco", name: "Marco", is_me: false, paid: 90, owed: 230, balance: marco },
	],
	expenses,
});
const refund = (payer_id: string, payee_id: string, amount: number) => ({ kind: "rimborso" as const, payer_id, payee_id, amount });
const spent = (payer_id: string, amount: number) => ({ kind: "spesa" as const, payer_id, payee_id: null, amount });

const IT = { myName: "Sara", today: "2026-11-20", t: itDict, locale: "it", currency: "EUR" } as const;
const EN = { ...IT, t: en, locale: "en" } as const;
/** I blocchi del messaggio, dopo l'intestazione e le parti. */
const after = (text: string) => text.split("\n\n").slice(2);

describe("tripSummary", () => {
	it("il caso di prova: totale, parti, chi deve quanto a chi", () => {
		const expenses = [spent("io", 10), spent("io", 40), spent("marco", 90), spent("io", 60), spent("anna", 540)];
		expect(tripSummary(japan([-150, 290, -140], expenses), IT)).toBe(`Giappone, 3–16 novembre
Speso in tutto € 740,00

La parte di ognuno
Anna € 250,00, ha pagato € 540,00
Marco € 230,00, ha pagato € 90,00
Sara € 260,00, ha pagato € 110,00

Per pareggiare
Marco → Anna € 140,00
Sara → Anna € 150,00`);
	});

	it("i rimborsi già fatti si elencano, dal più vecchio", () => {
		const trip = japan([-100, 200, -100], [refund("io", "anna", 50), spent("io", 10), refund("marco", "anna", 40)]);
		expect(after(tripSummary(trip, IT))).toEqual([
			"Rimborsi già fatti\nMarco → Anna € 40,00\nSara → Anna € 50,00",
			"Per pareggiare\nMarco → Anna € 100,00\nSara → Anna € 100,00",
		]);
	});

	it("a conti pari lo dice, al posto di «Per pareggiare»", () => {
		const trip = japan([0, 0, 0], [refund("marco", "anna", 140), refund("io", "anna", 150)]);
		expect(after(tripSummary(trip, IT))).toEqual(["Rimborsi già fatti\nSara → Anna € 150,00\nMarco → Anna € 140,00", "Siamo pari."]);
	});

	it("senza un nome nel profilo chi scrive è «Io», e chi riceve «me»", () => {
		const trip = japan([-290, 290, 0], [refund("marco", "io", 140)]);
		expect(tripSummary(trip, { ...IT, myName: null })).toBe(`Giappone, 3–16 novembre
Speso in tutto € 740,00

La parte di ognuno
Anna € 250,00, ha pagato € 540,00
Marco € 230,00, ha pagato € 90,00
Io € 260,00, ho pagato € 110,00

Rimborsi già fatti
Marco → me € 140,00

Per pareggiare
Io → Anna € 290,00`);
	});

	it("se un altro del gruppo si chiama come me sono «Io», e si capisce chi paga chi", () => {
		const text = tripSummary(japan([-290, 290, 0]), { ...IT, myName: " anna" });
		expect(text).toContain("\nIo € 260,00, ho pagato € 110,00\n");
		expect(after(text)).toEqual(["Per pareggiare\nIo → Anna € 290,00"]);
	});

	it("senza la data di ritorno dice da quando", () => {
		const trip = { ...japan([-150, 290, -140]), end_date: null };
		expect(tripSummary(trip, IT)).toMatch(/^Giappone, dal 3 novembre\nSpeso in tutto/);
		expect(tripSummary(trip, EN)).toMatch(/^Giappone, from 3 November\nSpent in all/);
	});

	it("in inglese", () => {
		const trip = { ...japan([-290, 290, 0], [refund("marco", "io", 140)]), name: "Japan" };
		expect(tripSummary(trip, { ...EN, myName: null })).toBe(`Japan, 3–16 November
Spent in all € 740.00

Each person's share
Anna € 250.00, paid € 540.00
Marco € 230.00, paid € 90.00
Me € 260.00, paid € 110.00

Repayments already made
Marco → me € 140.00

To settle up
Me → Anna € 290.00`);
		expect(after(tripSummary(japan([0, 0, 0]), EN))).toEqual(["We are all even."]);
	});
});

describe("groupTotal", () => {
	it("somma in centesimi", () => {
		expect(groupTotal([{ paid: 0.1 }, { paid: 0.2 }])).toBe(0.3);
	});
});
