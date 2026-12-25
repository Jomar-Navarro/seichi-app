import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
	addOfflineNote,
	clearOfflineNotes,
	currentTrip,
	getOfflineBookmark,
	getOfflineNotes,
	isUnderWay,
	noteTime,
	noteTrip,
	noteWhen,
	parseBookmark,
	parseNotes,
	removeOfflineNotes,
	setOfflineBookmark,
	subscribeOffline,
	withNote,
	withoutNotes,
	type OfflineBookmark,
	type OfflineNote,
	type OpenTrip,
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
const market = note({ id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", amount: 12.5, currency: "EUR", notes: "Mercato", outside: true });

const trip = (over: Partial<OpenTrip> = {}): OpenTrip => ({
	id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd",
	currency: "JPY",
	start_date: "2026-11-03",
	end_date: "2026-11-16",
	...over,
});
const mark: OfflineBookmark = { account: A, home: "EUR", trip: trip() };

describe("l'archivio delle annotazioni (#309)", () => {
	it("rilegge ciò che ha scritto, dalla più recente", () => {
		const raw = withNote(withNote(null, note()), taxi);
		expect(parseNotes(raw)).toEqual([taxi, note()]);
	});

	it("dice quale è fuori dal viaggio, e chi non lo dice è di un viaggio (#351)", () => {
		expect(parseNotes(withNote(withNote(null, note()), market)).map((n) => n.outside)).toEqual([true, undefined]);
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
		["un posto che non si conosce", { ...note(), outside: "casa" }],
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
	it.each([
		["in viaggio", trip()],
		["in un viaggio che non sa quando finisce", trip({ end_date: null })],
		["senza viaggi aperti", null],
	])("dice di chi è, e in quali valute: %s", (_, trip) => {
		expect(parseBookmark(JSON.stringify({ ...mark, trip }))).toEqual({ ...mark, trip });
	});

	it.each([
		null,
		"{",
		"[]",
		"7",
		JSON.stringify({ ...mark, account: "io" }),
		JSON.stringify({ ...mark, trip: trip({ currency: "ZZZ" }) }),
		JSON.stringify({ ...mark, trip: trip({ start_date: "ieri" }) }),
		// La forma della #309: la home la riscrive alla prima visita.
		JSON.stringify({ account: A, trip: "JPY", home: "EUR" }),
		// Una valuta di viaggio che non è una valuta dell'app.
		JSON.stringify({ ...mark, home: "THB" }),
	])("rovinato (%s), non c'è", (raw) => {
		expect(parseBookmark(raw)).toBeNull();
	});

	it("con più viaggi aperti si è in quello partito per ultimo, poi nel primo che parte", () => {
		const open = [["THB", "2026-12-20"], ["JPY", "2026-11-03"], ["GBP", "2026-09-01"], ["NOK", "2027-02-01"]].map(
			([currency, start_date]) => trip({ currency, start_date }),
		);
		expect(currentTrip(open, "2026-11-13")?.currency).toBe("JPY");
		expect(currentTrip(open, "2026-11-03")?.currency).toBe("JPY");
		expect(currentTrip(open, "2026-08-31")?.currency).toBe("GBP");
		expect(currentTrip([], "2026-11-13")).toBeNull();
	});

	it("uno finito e mai chiuso non vince su quello in corso, anche se è partito dopo", () => {
		const long = trip({ start_date: "2026-11-01", end_date: "2026-11-30" });
		const weekend = trip({ id: B, currency: "GBP", start_date: "2026-11-10", end_date: "2026-11-12" });
		expect(currentTrip([long, weekend], "2026-11-11")).toBe(weekend);
		expect(currentTrip([long, weekend], "2026-11-20")).toBe(long);
		expect(currentTrip([long, weekend], "2026-12-05"), "finiti tutti, quello partito per ultimo").toBe(weekend);
	});

	it.each([
		["2026-11-02", false],
		["2026-11-03", true],
		["2026-11-16", true],
		["2026-11-17", false],
	])("si è in viaggio dal primo all'ultimo giorno compresi: %s", (today, expected) => {
		expect(isUnderWay(trip(), today)).toBe(expected);
		expect(isUnderWay(trip({ end_date: null }), today), "senza un ritorno, da quando si parte").toBe(today >= "2026-11-03");
	});
});

describe("dove si conferma un'annotazione (#351)", () => {
	it.each([
		["del viaggio aperto in cui è nata", { trip: B }, [A, B], A, B],
		["di un viaggio chiuso, con un altro aperto", { trip: B }, [A], A, null],
		["fuori dal viaggio", { outside: true as const }, [A], A, null],
		["di prima, che non dice quale: quello in cui si è", {}, [A, B], B, B],
		["di prima, e quello in cui si era si è chiuso", {}, [A], B, A],
		["di prima, e non ce n'è più di aperti", {}, [], B, null],
	])("%s", (_, over, open, current, expected) => {
		expect(noteTrip(note(over), open, current)).toBe(expected);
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
