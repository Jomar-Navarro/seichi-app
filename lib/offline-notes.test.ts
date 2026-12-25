import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	addOfflineNote,
	clearOfflineNotes,
	currentTripCurrency,
	getOfflineBookmark,
	getOfflineNotes,
	noteTime,
	noteWhen,
	parseBookmark,
	parseNotes,
	removeOfflineNotes,
	setOfflineBookmark,
	subscribeOffline,
	withNote,
	withoutNotes,
	type OfflineNote,
} from "./offline-notes";

const A = "11111111-1111-4111-8111-111111111111";
const B = "22222222-2222-4222-8222-222222222222";

const note = (over: Partial<OfflineNote> = {}): OfflineNote => ({
	id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
	amount: 1200,
	currency: "JPY",
	notes: "Ramen",
	at: "2026-11-13T07:00:12",
	...over,
});
const taxi = note({ id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb", amount: 12.5, currency: "EUR", notes: "" });

describe("l'archivio delle annotazioni (#309)", () => {
	it("rilegge ciò che ha scritto, dalla più recente", () => {
		const raw = withNote(withNote(null, note()), taxi);
		expect(parseNotes(raw)).toEqual([taxi, note()]);
	});

	it("lo stesso id non ne fa due", () => {
		const raw = withNote(withNote(null, note()), note({ amount: 1300 }));
		expect(parseNotes(raw)).toEqual([note({ amount: 1300 })]);
	});

	it("toglie solo quelle dette, e senza più niente non lascia l'archivio", () => {
		const raw = withNote(withNote(null, note()), taxi);
		expect(parseNotes(withoutNotes(raw, [taxi.id]))).toEqual([note()]);
		expect(withoutNotes(raw, [taxi.id, note().id])).toBeNull();
		expect(withoutNotes(null, [taxi.id])).toBeNull();
	});

	it.each([null, "", "{", "42", "null", '"testo"', "{}"])("un archivio rovinato (%s) è vuoto, e ci si scrive ancora", (raw) => {
		expect(parseNotes(raw)).toEqual([]);
		expect(parseNotes(withNote(raw, note()))).toEqual([note()]);
	});

	it.each<[string, unknown]>([
		["niente", null],
		["un numero", 7],
		["un oggetto vuoto", {}],
		["un id che non è un uuid", { ...note(), id: "1" }],
		["una valuta che non c'è", { ...note(), currency: "ZZZ" }],
		["una valuta che non è un testo", { ...note(), currency: 3 }],
		["un importo scritto come testo", { ...note(), amount: "1200" }],
		["zero", { ...note(), amount: 0 }],
		["un importo negativo", { ...note(), amount: -5 }],
		["mezzo yen", { ...note(), amount: 12.5 }],
		["un importo che il database non scrive", { ...note(), amount: 1e9 }],
		["una nota troppo lunga", { ...note(), notes: "a".repeat(256) }],
		["una nota che manca", { ...note(), notes: undefined }],
		["un giorno che non esiste", { ...note(), at: "2026-02-31T07:00:12" }],
		["un'ora che non esiste", { ...note(), at: "2026-11-13T25:00:12" }],
		["un giorno senza ora", { ...note(), at: "2026-11-13" }],
	])("salta una voce di forma sconosciuta (%s) senza buttarla", (_, odd) => {
		const raw = JSON.stringify([odd, taxi]);
		expect(parseNotes(raw)).toEqual([taxi]);
		// Chi la sa leggere la ritrova, anche dopo che questa versione ha scritto e tolto.
		const more = note({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc" });
		expect(withoutNotes(withNote(raw, more), [more.id, taxi.id])).toBe(JSON.stringify([odd]));
	});

	it("l'ora è quella che segna il telefono, senza fuso", () => {
		const d = new Date(2026, 10, 3, 7, 5, 9);
		expect(noteTime(d)).toBe("2026-11-03T07:05:09");
		expect(new Date(noteTime(d)).getTime()).toBe(d.getTime());
		expect(parseNotes(withNote(null, note({ at: noteTime(d) })))).toHaveLength(1);
	});

	it.each([
		["2026-11-13", "oggi"],
		["2026-11-14", "ieri"],
		["2026-11-15", "venerdì 13 novembre"],
		// Annotata a Tokyo e confermata prima di mezzanotte in Italia: per il telefono è domani.
		["2026-11-12", "venerdì 13 novembre"],
	])("il %s si legge «%s», con la sua ora", (today, day) => {
		expect(noteWhen("2026-11-13T07:05:12", today, "it")).toEqual({ day, time: "7:05" });
	});
});

describe("il segnalibro (#309)", () => {
	it("dice di chi è, e in quali valute", () => {
		const mark = { account: A, trip: "JPY", home: "EUR" };
		expect(parseBookmark(JSON.stringify(mark))).toEqual(mark);
	});

	it.each([
		null,
		"{",
		"[]",
		"7",
		JSON.stringify({ account: "io", trip: "JPY", home: "EUR" }),
		JSON.stringify({ account: A, trip: "ZZZ", home: "EUR" }),
		// Una valuta di viaggio che non è una valuta dell'app.
		JSON.stringify({ account: A, trip: "JPY", home: "THB" }),
	])("rovinato (%s), non c'è", (raw) => {
		expect(parseBookmark(raw)).toBeNull();
	});

	it("con più viaggi aperti la valuta è quella dell'ultimo partito, poi del primo che parte", () => {
		const trip = (currency: string, start_date: string) => ({ currency, start_date });
		const open = [trip("THB", "2026-12-20"), trip("JPY", "2026-11-03"), trip("GBP", "2026-09-01"), trip("NOK", "2027-02-01")];
		expect(currentTripCurrency(open, "2026-11-13")).toBe("JPY");
		expect(currentTripCurrency(open, "2026-11-03")).toBe("JPY");
		expect(currentTripCurrency(open, "2026-08-31")).toBe("GBP");
		expect(currentTripCurrency([], "2026-11-13")).toBeNull();
	});
});

describe("sul telefono (#309)", () => {
	let disk: Map<string, string>;
	let full: boolean;

	beforeEach(() => {
		disk = new Map();
		full = false;
		vi.stubGlobal("window", new EventTarget());
		vi.stubGlobal("localStorage", {
			getItem: (key: string) => disk.get(key) ?? null,
			removeItem: (key: string) => disk.delete(key),
			setItem: (key: string, value: string) => {
				if (full) throw new DOMException("pieno", "QuotaExceededError");
				disk.set(key, value);
			},
		});
	});
	afterEach(() => vi.unstubAllGlobals());

	it("ogni account vede e cancella solo le sue", () => {
		addOfflineNote(A, note());
		addOfflineNote(B, taxi);
		expect(getOfflineNotes(A)).toEqual([note()]);
		expect(getOfflineNotes(B)).toEqual([taxi]);
		removeOfflineNotes(A, [taxi.id]);
		expect(getOfflineNotes(B)).toEqual([taxi]);
		clearOfflineNotes(A);
		expect(getOfflineNotes(A)).toEqual([]);
		expect(getOfflineNotes(B)).toEqual([taxi]);
	});

	it("lo stesso oggetto finché non cambia niente, e avvisa chi ascolta", () => {
		addOfflineNote(A, note());
		expect(getOfflineNotes(A)).toBe(getOfflineNotes(A));

		const listener = vi.fn();
		const stop = subscribeOffline(listener);
		const before = getOfflineNotes(A);
		addOfflineNote(A, taxi);
		expect(listener).toHaveBeenCalledTimes(1);
		expect(getOfflineNotes(A)).not.toBe(before);
		// Un'altra scheda.
		window.dispatchEvent(new Event("storage"));
		expect(listener).toHaveBeenCalledTimes(2);
		stop();
		window.dispatchEvent(new Event("storage"));
		removeOfflineNotes(A, [taxi.id]);
		expect(listener).toHaveBeenCalledTimes(2);
	});

	it("se il telefono non la lascia scrivere lo dice, e le altre restano", () => {
		addOfflineNote(A, note());
		full = true;
		expect(addOfflineNote(A, taxi)).toBe(false);
		expect(getOfflineNotes(A)).toEqual([note()]);
	});

	it("il segnalibro si scrive, si riscrive e si toglie; riscritto uguale non avvisa nessuno", () => {
		const mark = { account: A, trip: "JPY", home: "EUR" } as const;
		setOfflineBookmark(mark);
		expect(getOfflineBookmark()).toEqual(mark);

		const listener = vi.fn();
		const stop = subscribeOffline(listener);
		setOfflineBookmark({ ...mark });
		expect(listener).not.toHaveBeenCalled();
		setOfflineBookmark({ ...mark, account: B });
		expect(getOfflineBookmark()?.account).toBe(B);
		setOfflineBookmark(null);
		expect(getOfflineBookmark()).toBeNull();
		expect(disk.size).toBe(0);
		stop();
	});
});
