import { isUuid } from "./accounts";
import { isStorableAmount } from "./amount";
import { daysBetweenISO, isISODate, toLocalISODate } from "./dates";
import { isCurrency, type Currency, type Locale } from "./i18n/config";
import { formatDate, relativeDayLabel } from "./i18n/format";
import { isStorableNotes } from "./notes";
import { isTripCurrency } from "./trip-money";

/**
 * Le spese annotate senza rete, in viaggio (#309) e fuori (#351).
 *
 * Safari non ha Background Sync, quindi niente parte da solo: l'annotazione resta in
 * `localStorage`, su quel telefono, finché la si conferma nel pannello della spesa o del movimento.
 *
 * ⚠️ Stanno in chiaro, come il PIN (`lib/app-lock.ts`): chi le mostra decide quanto. La pagina
 * senza rete si apre senza PIN, e ne dice solo il numero.
 */

export interface OfflineNote {
	/** ⚠️ È l'id della spesa, o del movimento, che nascerà: chi salva riscrive la stessa riga, e una conferma ripetuta non ne fa due. */
	id: string;
	/** Nella valuta scritta: il cambio si dice alla conferma. */
	amount: number;
	currency: string;
	/** Vuota se non c'è. */
	notes: string;
	/** Quando, da `noteTime()`. */
	at: string;
	/** Fuori dal viaggio: diventa un movimento. Chi non lo dice è di un viaggio: prima della #351 lo erano tutte. */
	outside?: true;
	/** L'id del viaggio in cui è stata annotata. Non lo dicono quelle scritte prima della #351. */
	trip?: string;
}

/** Quanto basta di un viaggio aperto a scegliere quello in cui si è. */
export interface OpenTrip {
	id: string;
	currency: string;
	start_date: string;
	/** `null` se non si sa ancora quando finisce. */
	end_date: string | null;
}

/**
 * Chi può annotare, e in quali valute: la pagina senza rete non ha una sessione a cui
 * chiederlo.
 */
export interface OfflineBookmark {
	account: string;
	/** La valuta del profilo. */
	home: Currency;
	/** Il viaggio in cui si è (`currentTrip()`); `null` se non ce n'è di aperti, e si annota soltanto fuori. */
	trip: OpenTrip | null;
}

/**
 * `YYYY-MM-DDTHH:MM:SS`, l'ora che segna il telefono, senza fuso: la colazione annotata in
 * Giappone e confermata a casa resta di quel giorno. `new Date()` la rilegge come ora locale.
 */
export function noteTime(d: Date): string {
	return `${toLocalISODate(d)}T${d.toTimeString().slice(0, 8)}`;
}

/** Quando è stata annotata, da leggere: «oggi», «ieri» o «sabato 12 novembre», e l'ora. */
export function noteWhen(at: string, today: string, locale: Locale): { day: string; time: string } {
	const date = new Date(at);
	const daysAgo = daysBetweenISO(at.slice(0, 10), today);
	return {
		day:
			daysAgo === 0 || daysAgo === 1
				? relativeDayLabel(-daysAgo, locale)
				: formatDate(date, locale, { weekday: "long", day: "numeric", month: "long" }),
		time: formatDate(date, locale, { hour: "numeric", minute: "2-digit" }),
	};
}

/* ------------------------------------------------------------- funzioni pure --- */

function entries(raw: string | null): unknown[] {
	try {
		const list: unknown = JSON.parse(raw ?? "[]");
		return Array.isArray(list) ? list : [];
	} catch {
		return [];
	}
}

const idOf = (entry: unknown) => (entry as { id?: unknown } | null)?.id;

function isNote(entry: unknown): entry is OfflineNote {
	if (typeof entry !== "object" || entry === null) return false;
	const { id, amount, currency, notes, at, outside, trip } = entry as Record<string, unknown>;
	return (
		typeof id === "string" &&
		isUuid(id) &&
		// ⚠️ Prima la valuta: `isStorableAmount()` ne chiede i decimali a `Intl`, che su un codice inventato solleva.
		isTripCurrency(currency) &&
		isStorableAmount(amount, currency) &&
		typeof notes === "string" &&
		isStorableNotes(notes) &&
		typeof at === "string" &&
		isISODate(at.slice(0, 10)) &&
		/^T([01]\d|2[0-3])(:[0-5]\d){2}$/.test(at.slice(10)) &&
		(outside === undefined || outside === true) &&
		(trip === undefined || (typeof trip === "string" && isUuid(trip)))
	);
}

/** Le annotazioni di un archivio, dalla più recente: ciò che è rovinato o di forma sconosciuta si salta. */
export function parseNotes(raw: string | null): OfflineNote[] {
	return entries(raw).filter(isNote);
}

/**
 * L'archivio con un'annotazione in più, in cima. Lo stesso `id` non ne fa due. Una voce che
 * non si sa leggere resta dov'è: una scheda rimasta alla versione vecchia non butta ciò che ha
 * scritto una più nuova.
 */
export function withNote(raw: string | null, note: OfflineNote): string {
	return JSON.stringify([note, ...entries(raw).filter((entry) => idOf(entry) !== note.id)]);
}

/** L'archivio senza quelle annotazioni; `null` se non resta niente. */
export function withoutNotes(raw: string | null, ids: readonly string[]): string | null {
	const left = entries(raw).filter((entry) => !ids.includes(idOf(entry) as string));
	return left.length > 0 ? JSON.stringify(left) : null;
}

const isDay = (value: unknown): value is string => typeof value === "string" && isISODate(value);

function isOpenTrip(value: unknown): value is OpenTrip {
	if (typeof value !== "object" || value === null) return false;
	const { id, currency, start_date, end_date } = value as Record<string, unknown>;
	return typeof id === "string" && isUuid(id) && isTripCurrency(currency) && isDay(start_date) && (end_date === null || isDay(end_date));
}

export function parseBookmark(raw: string | null): OfflineBookmark | null {
	try {
		const { account, home, trip } = (JSON.parse(raw ?? "null") ?? {}) as Record<string, unknown>;
		return typeof account === "string" && isUuid(account) && isCurrency(home) && (trip === null || isOpenTrip(trip))
			? { account, home, trip }
			: null;
	} catch {
		return null;
	}
}

/**
 * Il viaggio in cui si è: quello partito per ultimo fra quelli in corso, poi fra tutti, perché uno finito resta
 * aperto finché non lo si chiude. Se devono ancora partire tutti, il primo.
 */
export function currentTrip(trips: readonly OpenTrip[], today: string): OpenTrip | null {
	const byStart = [...trips].sort((a, b) => a.start_date.localeCompare(b.start_date));
	return byStart.findLast((trip) => isUnderWay(trip, today)) ?? byStart.findLast((trip) => trip.start_date <= today) ?? byStart[0] ?? null;
}

/** Se in quel giorno si è in viaggio: prima di partire, e dopo il ritorno, una spesa di solito ne è fuori. */
export function isUnderWay(trip: OpenTrip, today: string): boolean {
	return trip.start_date <= today && (trip.end_date === null || today <= trip.end_date);
}

/**
 * Il viaggio aperto in cui si conferma un'annotazione, dalla home; `null` se diventa un movimento: è fuori dal
 * viaggio, o il suo intanto si è chiuso. Una che non dice quale va in quello in cui si è.
 *
 * ⚠️ Non basta che ce ne sia uno aperto: la spesa di un viaggio chiuso finirebbe nei conti di un altro.
 */
export function noteTrip(note: OfflineNote, open: readonly string[], current: string | undefined): string | null {
	if (note.outside) return null;
	if (note.trip) return open.includes(note.trip) ? note.trip : null;
	return open.find((id) => id === current) ?? open[0] ?? null;
}

/* -------------------------------------------------------------- solo client --- */

/** Una chiave per account: chi entra dopo sullo stesso telefono non le vede, e ognuno ritrova le sue. */
const NOTES_KEY = "seichi-offline-notes:";
const BOOKMARK_KEY = "seichi-offline-bookmark";

const listeners = new Set<() => void>();

/** Per `useSyncExternalStore`: `storage` avvisa le altre schede, `listeners` questa. */
export function subscribeOffline(listener: () => void): () => void {
	listeners.add(listener);
	window.addEventListener("storage", listener);
	return () => {
		listeners.delete(listener);
		window.removeEventListener("storage", listener);
	};
}

/** `localStorage` può lanciare, in navigazione privata o a spazio finito: in lettura è un archivio vuoto. */
function read(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

/** `false` se il telefono non l'ha scritto: chi chiama lo deve dire. */
function write(key: string, value: string | null): boolean {
	try {
		if (value === null) localStorage.removeItem(key);
		else localStorage.setItem(key, value);
	} catch {
		return false;
	}
	listeners.forEach((listener) => listener());
	return true;
}

/** Un valore letto e il testo da cui viene: `useSyncExternalStore` vuole lo stesso oggetto finché il testo non cambia. */
function remembered<T>(parse: (raw: string | null) => T): (key: string) => T {
	let last: { key: string; raw: string | null; value: T } | null = null;
	return (key) => {
		const raw = read(key);
		if (last?.key !== key || last.raw !== raw) last = { key, raw, value: parse(raw) };
		return last.value;
	};
}

const readNotes = remembered(parseNotes);
const readBookmark = remembered(parseBookmark);

export function getOfflineNotes(account: string): readonly OfflineNote[] {
	return readNotes(NOTES_KEY + account);
}

export function addOfflineNote(account: string, note: OfflineNote): boolean {
	const key = NOTES_KEY + account;
	return write(key, withNote(read(key), note));
}

export function removeOfflineNotes(account: string, ids: readonly string[]): boolean {
	const key = NOTES_KEY + account;
	return write(key, withoutNotes(read(key), ids));
}

/** Con l'account si cancellano le sue annotazioni, anche quelle che non si sanno leggere. */
export function clearOfflineNotes(account: string): void {
	write(NOTES_KEY + account, null);
}

export function getOfflineBookmark(): OfflineBookmark | null {
	return readBookmark(BOOKMARK_KEY);
}

export function setOfflineBookmark(bookmark: OfflineBookmark | null): void {
	const raw = bookmark && JSON.stringify(bookmark);
	if (raw !== read(BOOKMARK_KEY)) write(BOOKMARK_KEY, raw);
}
