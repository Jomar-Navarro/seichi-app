import { describe, expect, it } from "vitest";

import {
	avanzamentoObiettivo,
	disponibileDaTotali,
	flussoDaTotali,
	progressoTraguardi,
	saldoContiAttivi,
	totaliDaRighe,
	usciteDaTotali,
} from "./totals";

/*
 * Le definizioni che quattro schermate devono condividere (home, /analisi, il
 * report, il coach). Banali, ed è il punto: la classe di difetto che questo
 * progetto ha pagato quattro volte è una definizione riscritta altrove.
 */
describe("totals", () => {
	it("le uscite sono spese variabili PIÙ abbonamenti: l'affitto c'è", () => {
		expect(usciteDaTotali(1240, 51.9)).toBe(1291.9);
	});

	it("il flusso non sottrae risparmi e investimenti: non sono consumati", () => {
		// La firma è la garanzia: risparmi e investimenti non sono nemmeno un parametro.
		expect(flussoDaTotali.length).toBe(3);
		expect(flussoDaTotali(2400, 1240, 51.9)).toBeCloseTo(1108.1, 10);
	});

	it("un mese in pari è zero, non un residuo col segno", () => {
		// 300,30 − (100,10 + 200,20) in virgola mobile fa −5,7e-14: la home
		// scriveva «− € 0,00» in rosso.
		expect(Object.is(flussoDaTotali(300.3, 100.1 + 200.2, 0), 0)).toBe(true);
	});

	it("le parti del flusso dalle righe: solo entrate, spese e abbonamenti", () => {
		// Ogni tipo ha una cifra che nessun'altra somma può imitare.
		const rows = [
			{ type: "entrata", amount: 2000 },
			{ type: "entrata", amount: 150.5 },
			{ type: "spesa", amount: 300.1 },
			{ type: "spesa", amount: 0.2 },
			{ type: "abbonamento", amount: 63.97 },
			{ type: "risparmio", amount: 7000 },
			{ type: "investimento", amount: 11000 },
			{ type: "trasferimento", amount: 13000 },
			{ type: "disinvestimento", amount: 17000 },
		];
		expect(totaliDaRighe(rows)).toEqual({
			entrate: 2150.5,
			spese: 300.3,
			abbonamenti: 63.97,
			uscite: 364.27,
			flusso: 1786.23,
		});
		expect(totaliDaRighe([])).toEqual({ entrate: 0, spese: 0, abbonamenti: 0, uscite: 0, flusso: 0 });
	});

	it("righe e totali danno lo stesso flusso", () => {
		const t = totaliDaRighe([
			{ type: "entrata", amount: 300.3 },
			{ type: "spesa", amount: 100.1 },
			{ type: "abbonamento", amount: 200.2 },
		]);
		expect(t.flusso).toBe(flussoDaTotali(t.entrate, t.spese, t.abbonamenti));
		expect(Object.is(t.flusso, 0)).toBe(true);
	});

	it("il disponibile può essere negativo: lo stipendio non è ancora arrivato", () => {
		expect(disponibileDaTotali(0, 51.9)).toBe(-51.9);
		expect(disponibileDaTotali(5907.58, 51.9)).toBeCloseTo(5855.68, 10);
	});
	it("il saldo somma solo i conti attivi, al centesimo", () => {
		const conti = [
			{ balance: 3214.6, archived: false },
			{ balance: 85, archived: false },
			{ balance: 6400, archived: false },
			{ balance: 12.4, archived: true },
		];
		// L'archiviato resta fuori: è la prova che la somma non lo conta.
		expect(saldoContiAttivi(conti)).toBe(9699.6);
		// Il residuo della virgola mobile non diventa «-0,00».
		expect(Object.is(saldoContiAttivi([{ balance: 100.1, archived: false }, { balance: 200.2, archived: false }, { balance: -300.3, archived: false }]), 0)).toBe(true);
		expect(saldoContiAttivi([])).toBe(0);
	});
});

describe("obiettivi", () => {
	const g = (saved_amount: number, target_amount: number | null) => ({ saved_amount, target_amount });

	it("la parte di un obiettivo, e quanto manca al centesimo", () => {
		expect(avanzamentoObiettivo(g(1200, 3000))).toEqual({ ratio: 0.4, percent: 40, raggiunto: false, manca: 1800 });
		expect(avanzamentoObiettivo(g(100.1, 300.3))?.manca).toBe(200.2);
	});

	it("99% finché il traguardo non è raggiunto davvero", () => {
		expect(avanzamentoObiettivo(g(996, 1000))).toMatchObject({ percent: 99, raggiunto: false, manca: 4 });
		expect(avanzamentoObiettivo(g(999.99, 1000))).toMatchObject({ percent: 99, raggiunto: false, manca: 0.01 });
		expect(avanzamentoObiettivo(g(1000, 1000))).toMatchObject({ percent: 100, raggiunto: true, manca: 0 });
	});

	it("oltre il traguardo la barra resta piena e non manca niente", () => {
		expect(avanzamentoObiettivo(g(1500, 1000))).toEqual({ ratio: 1, percent: 100, raggiunto: true, manca: 0 });
	});

	it("senza traguardo non c'è una parte: null, non 0%", () => {
		expect(avanzamentoObiettivo(g(60, null))).toBeNull();
		expect(avanzamentoObiettivo(g(60, 0))).toBeNull();
	});

	it("il totale dei traguardi: i dati della scheda fanno 47%, senza gli obiettivi senza traguardo", () => {
		const goals = [g(1200, 3000), g(2500, 5000), g(320, 900), g(80, 400), g(600, 600)];
		expect(progressoTraguardi(goals)?.percent).toBe(47);
		expect(progressoTraguardi([...goals, g(5000, null)])?.percent).toBe(47);
		expect(progressoTraguardi([g(60, null)])).toBeNull();
		expect(progressoTraguardi([])).toBeNull();
	});

	it("un obiettivo superato non copre quello accanto ancora a zero", () => {
		expect(progressoTraguardi([g(2000, 1000), g(0, 1000)])).toEqual({ ratio: 0.5, percent: 50 });
	});

	it("100% dei traguardi solo se sono raggiunti tutti", () => {
		expect(progressoTraguardi([g(10000, 10000), g(96, 100)])?.percent).toBe(99);
		expect(progressoTraguardi([g(1000, 1000), g(700, 600)])).toEqual({ ratio: 1, percent: 100 });
	});
});
