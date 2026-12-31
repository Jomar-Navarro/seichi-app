import { currencyDecimals } from "@/lib/i18n/format";
import type { TripLimit } from "@/lib/plan";
import type { TripAlert, TripGiftAlert } from "@/lib/trip-alerts";
import type { TripFlight } from "@/lib/trip-flights";
import type { TripSight } from "@/lib/trip-sights";
import type { TripStop } from "@/lib/trip-stops";

/**
 * I conti di un viaggio di gruppo (#305): come si divide una spesa, chi deve quanto a
 * chi, quanti euro proporre. Funzioni pure, senza testo: le usano le schermate.
 *
 * ⚠️ La divisione è una COPIA, per l'anteprima mentre si scrive: la fonte è
 * `save_trip_expense()` nella migration `20261125_trips`, ed è quella che si salva. Le due
 * restano insieme perché `lib/trips.test.ts` e `supabase/tests/viaggi.test.sql` provano
 * gli stessi casi con le stesse cifre: chi ne cambia una cambia anche l'altra.
 *
 * Il modello è in `docs/progetti/viaggi/modello.md`.
 */

/** Dove finisce il centesimo: interi, mai float. Con `BigInt` perché il prodotto di due importi supera 2^53. */
const toUnits = (value: number, decimals: number) => BigInt(Math.round(value * 10 ** decimals));

/** L'importo d'origine ha al massimo due decimali, come `trip_expenses.original_amount`. */
const ORIGINAL_DECIMALS = 2;

export interface Participant {
	id: string;
	/** Solo con gli importi diversi: quanto tocca a questa persona, nella valuta della spesa. */
	original?: number;
}

/**
 * Divide `amount` (nella valuta del profilo) fra i partecipanti, dati nell'ordine del viaggio.
 *
 * Il quoziente intero va a tutti; ciò che avanza, un'unità minore a testa, va prima a chi ha
 * pagato se partecipa e poi in ordine. Se tutti hanno un `original`, le parti sono in
 * proporzione a quello; la somma degli `original` deve già fare l'importo (`unassigned()`).
 */
export function divideExpense(
	amount: number,
	participants: Participant[],
	payerId: string | null,
	homeCurrency: string,
): Map<string, number> {
	const shares = new Map<string, number>();
	if (participants.length === 0) return shares;

	const decimals = currencyDecimals(homeCurrency);
	const total = toUnits(amount, decimals);
	const weights = participants.every((p) => p.original !== undefined)
		? participants.map((p) => toUnits(p.original ?? 0, ORIGINAL_DECIMALS))
		: participants.map(() => BigInt(1));
	const weight = weights.reduce((a, b) => a + b, BigInt(0));
	if (weight <= BigInt(0)) return shares;

	const base = weights.map((w) => (total * w) / weight);
	let left = Number(total - base.reduce((a, b) => a + b, BigInt(0)));

	const first = participants.findIndex((p) => p.id === payerId);
	const order = participants.map((_, i) => i).sort((a, b) => Number(b === first) - Number(a === first) || a - b);
	const extra = new Set<number>();
	for (const i of order) if (left-- > 0) extra.add(i);

	participants.forEach((p, i) => shares.set(p.id, (Number(base[i]) + (extra.has(i) ? 1 : 0)) / 10 ** decimals));
	return shares;
}

/**
 * Quanto manca da assegnare con gli importi diversi, nella valuta della spesa: sopra zero
 * manca, sotto zero avanza, zero si può salvare.
 */
export function unassigned(original: number, parts: number[]): number {
	const units = parts.reduce((sum, part) => sum - toUnits(part, ORIGINAL_DECIMALS), toUnits(original, ORIGINAL_DECIMALS));
	return Number(units) / 10 ** ORIGINAL_DECIMALS;
}

export interface Position {
	id: string;
	/** Sopra zero gli devono, sotto zero deve: `trip_positions.balance`. */
	balance: number;
}

export interface Payment {
	from: string;
	to: string;
	amount: number;
}

/**
 * I pagamenti che riportano tutti a zero: chi è più sotto paga chi è più sopra, finché
 * restano debiti. Al più N−1. A parità decide l'ordine dei partecipanti, così l'elenco non
 * cambia da un'apertura all'altra.
 */
export function settleUp(positions: Position[]): Payment[] {
	const open = positions.map((p) => ({ id: p.id, units: Math.round(p.balance * 100) }));
	const payments: Payment[] = [];
	for (;;) {
		// `reduce` con il confronto stretto tiene il primo a parità.
		const debtor = open.reduce((a, b) => (b.units < a.units ? b : a), { id: "", units: 0 });
		const creditor = open.reduce((a, b) => (b.units > a.units ? b : a), { id: "", units: 0 });
		const units = Math.min(-debtor.units, creditor.units);
		if (units <= 0) return payments;
		debtor.units += units;
		creditor.units -= units;
		payments.push({ from: debtor.id, to: creditor.id, amount: units / 100 });
	}
}

/** Una voce già registrata, per ricavarne il cambio. */
export interface RatedExpense {
	currency: string;
	original: number;
	amount: number;
	accountId: string | null;
}

/** Una voce del viaggio, quanto basta a sapere quanti contanti restano. */
export type CashEntry = Pick<TripExpense, "kind" | "account_id" | "to_account_id" | "currency" | "original_amount" | "amount">;

/** I contanti rimasti in un conto, in una valuta estera (#306). */
export interface CashLeft {
	accountId: string;
	currency: string;
	/** Nella loro valuta. Sotto zero se si è speso più di quanto si è segnato. */
	original: number;
	/** Quanto sono costati, nella valuta del profilo, commissioni comprese. */
	amount: number;
}

/**
 * Quanti contanti restano: i cambi arrivati in un conto, meno le spese pagate da lì nella
 * stessa valuta (`modello.md`, § 3). C'è una riga solo dove si è registrato un cambio.
 *
 * ⚠️ È una somma, e l'ordine delle voci non conta: un prelievo segnato in ritardo rimette a
 * posto il resto, e gli euro delle spese già scritte non cambiano.
 */
export function cashLeft(entries: readonly CashEntry[]): CashLeft[] {
	const pools = new Map<string, { accountId: string; currency: string; original: number; cents: number }>();
	const key = (accountId: string, currency: string) => `${accountId} ${currency}`;
	const units = (value: number) => Math.round(value * 100);
	for (const e of entries) {
		if (e.kind !== "cambio" || !e.to_account_id) continue;
		const k = key(e.to_account_id, e.currency);
		const pool = pools.get(k) ?? { accountId: e.to_account_id, currency: e.currency, original: 0, cents: 0 };
		pools.set(k, { ...pool, original: pool.original + units(e.original_amount), cents: pool.cents + units(e.amount) });
	}
	for (const e of entries) {
		const pool = e.kind === "spesa" && e.account_id ? pools.get(key(e.account_id, e.currency)) : undefined;
		if (!pool) continue;
		pool.original -= units(e.original_amount);
		pool.cents -= units(e.amount);
	}
	return [...pools.values()].map(({ accountId, currency, original, cents }) => ({
		accountId,
		currency,
		original: original / 100,
		amount: cents / 100,
	}));
}

/** I contanti da mostrare: una riga per valuta, qualunque sia il conto. Finiti, non c'è niente da dire. */
export function cashByCurrency(cash: readonly CashLeft[]): Omit<CashLeft, "accountId">[] {
	const totals = new Map<string, { units: number; cents: number }>();
	for (const c of cash) {
		const sum = totals.get(c.currency) ?? { units: 0, cents: 0 };
		totals.set(c.currency, { units: sum.units + Math.round(c.original * 100), cents: sum.cents + Math.round(c.amount * 100) });
	}
	return [...totals]
		.filter(([, sum]) => sum.units !== 0)
		.map(([currency, sum]) => ({ currency, original: sum.units / 100, amount: sum.cents / 100 }));
}

/** I contanti da cui esce una spesa, se bastano: allora il suo prezzo viene da loro. */
export function cashFor(cash: readonly CashLeft[], original: number, currency: string, accountId: string | null): CashLeft | null {
	const pool = cash.find((c) => c.accountId === accountId && c.currency === currency);
	return pool && pool.amount > 0 && pool.original >= original ? pool : null;
}

/**
 * L'ultima voce nella stessa valuta e dallo stesso conto, che ne dà il cambio: la carta e i
 * contanti hanno costi diversi. `expenses` dalla più recente.
 */
export function lastRated<E extends RatedExpense>(expenses: readonly E[], currency: string, accountId: string | null): E | undefined {
	return expenses.find((e) => e.currency === currency && e.accountId === accountId);
}

/**
 * Gli euro da proporre per una spesa. Dai contanti rimasti in quel conto, se bastano: la
 * loro parte di ciò che sono costati, così spesi tutti gli euro tornano. Se no dal cambio
 * dell'ultima voce (`lastRated()`). Se no da `todayRate`, quanto vale oggi un'unità di quella
 * valuta nella mia (#308): è l'unico che non viene da ciò che ho pagato, quindi per ultimo.
 *
 * `null` quando non c'è niente da cui ricavarli: il campo resta vuoto e si chiede, perché un
 * cambio inventato finirebbe nel budget come un fatto. Se la valuta è già quella del profilo
 * l'importo è lo stesso.
 */
export function proposeAmount(
	original: number,
	currency: string,
	accountId: string | null,
	expenses: RatedExpense[],
	homeCurrency: string,
	cash: readonly CashLeft[] = [],
	todayRate: number | null = null,
): number | null {
	if (currency === homeCurrency) return original;
	const rate =
		cashFor(cash, original, currency, accountId) ??
		lastRated(expenses, currency, accountId) ??
		(todayRate === null ? null : { original: 1, amount: todayRate });
	if (!rate) return null;
	const scale = 10 ** currencyDecimals(homeCurrency);
	const proposed = Math.round((original * rate.amount * scale) / rate.original) / scale;
	// Una spesa minuscola può valere meno di un centesimo, e zero non si può salvare.
	return proposed > 0 ? proposed : null;
}

/**
 * «L'ultima» voce, quella da cui si riparte scrivendone una (#307): la più recente che non sia
 * dopo `today` (`YYYY-MM-DD` del client), perché un albergo segnato col giorno del check-in
 * resterebbe il primo dell'elenco fino a quel giorno. Se sono tutte future, come prenotando prima
 * di partire, vale la prima. `entries` dalla più recente.
 *
 * Il confronto è per giorno: `sameDayInstant()` salva un istante il cui prefisso è il giorno scelto.
 */
export function lastEntry<E extends Pick<TripExpense, "date">>(entries: readonly E[], today: string): E | undefined {
	return entriesToDate(entries, today)[0];
}

/** Le voci fino a `today` compreso; se sono tutte future, tutte. Nello stesso ordine. */
export function entriesToDate<E extends Pick<TripExpense, "date">>(entries: readonly E[], today: string): readonly E[] {
	const past = entries.filter((e) => e.date.slice(0, 10) <= today);
	return past.length > 0 ? past : entries;
}

/**
 * Le valute a portata di tocco scrivendo una spesa (#307). Davanti quella proposta: è quella
 * dell'ultima voce (`lastEntry()`), cambi compresi, perché chi ha appena cambiato dei soldi sta per spenderli.
 * Poi quella del viaggio, le altre già usate e la mia. `entries` dalla più recente.
 *
 * Un rimborso non conta: è sempre nella mia valuta, anche nel paese dove si spende in un'altra.
 */
export function currenciesInPlay(
	entries: readonly Pick<TripExpense, "kind" | "currency" | "date">[],
	tripCurrency: string,
	homeCurrency: string,
	today: string,
): string[] {
	const used = entries.filter((e) => e.kind !== "rimborso");
	const first = lastEntry(used, today)?.currency ?? tripCurrency;
	return [...new Set([first, tripCurrency, ...used.map((e) => e.currency), homeCurrency])];
}

/**
 * Mette davanti la valuta scelta, e quella lasciata al suo posto: un secondo tocco nello stesso
 * punto torna indietro. Una valuta mai usata si aggiunge, e quella lasciata resta la più vicina.
 */
export function pickCurrency(currencies: readonly string[], next: string): string[] {
	if (!currencies.includes(next)) return [next, ...currencies];
	return currencies.map((code, i) => (i === 0 ? next : code === next ? currencies[0] : code));
}

/** Un movimento nato da un viaggio, quanto basta a riconoscerlo in un estratto conto. */
export interface TripMovement {
	account_id: string;
	to_account_id: string | null;
	/** Il timestamp di `transactions.date`. */
	date: string;
	amount: number;
}

/** La banca registra una spesa con la carta anche qualche giorno dopo; il giorno prima è il fuso. */
const TWIN_DAYS_BEFORE = 1;
const TWIN_DAYS_AFTER = 3;
const dayNumber = (iso: string) => Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000;

/**
 * Le righe di un estratto che sembrano spese di viaggio già registrate: stesso conto, stesso
 * verso, stesso importo, e un giorno compatibile. Restituisce i loro indici.
 *
 * ⚠️ È un sospetto, non un verdetto, e serve ad avvisare: i movimenti scritti dall'app non
 * hanno una `import_key`, quindi la deduplica dell'import non li vede (#305). Ogni movimento
 * vale per una riga sola, o due caffè uguali si accuserebbero a vicenda.
 */
export function likelyTripTwins(
	rows: readonly { date: string; amount: number; direction: "uscita" | "entrata" }[],
	movements: readonly TripMovement[],
	accountId: string,
): Set<number> {
	/*
	 * Dal più vecchio, da entrambe le parti: ogni riga prende il movimento che scade prima, e
	 * così se ne abbinano quanti è possibile. Nell'ordine del file una riga si prenderebbe il
	 * movimento che serviva alla successiva.
	 */
	const free = [...movements].sort((a, b) => a.date.localeCompare(b.date));
	const twins = new Set<number>();
	const byDate = rows.map((row, index) => ({ row, index })).sort((a, b) => a.row.date.localeCompare(b.row.date));
	byDate.forEach(({ row, index }) => {
		const at = free.findIndex((m) => {
			const late = dayNumber(row.date) - dayNumber(m.date);
			return (
				(row.direction === "uscita" ? m.account_id : m.to_account_id) === accountId &&
				Math.round(m.amount * 100) === Math.round(row.amount * 100) &&
				late >= -TWIN_DAYS_BEFORE &&
				late <= TWIN_DAYS_AFTER
			);
		});
		if (at < 0) return;
		free.splice(at, 1);
		twins.add(index);
	});
	return twins;
}

/** Un viaggio nell'elenco. `balance` è la mia posizione: sopra zero mi devono. */
export interface TripSummary {
	id: string;
	name: string;
	start_date: string;
	end_date: string | null;
	balance: number;
	/** La mia parte delle spese: `trip_positions.owed`. */
	spent: number;
	/** Quanto ho deciso di spendere (#312); `null` = non l'ho detto. */
	budget: number | null;
	/** Il conto collegato è archiviato: non c'è un'altra colonna che lo dica. */
	closed: boolean;
}

/** Una persona del viaggio, da `trip_positions`. `name` è `null` solo sulla mia riga. */
export interface TripPerson {
	person_id: string;
	name: string | null;
	is_me: boolean;
	paid: number;
	owed: number;
	balance: number;
}

/** Una voce del viaggio, con le sue parti. */
export interface TripExpense {
	id: string;
	kind: "spesa" | "rimborso" | "cambio";
	date: string;
	notes: string | null;
	category_id: string | null;
	payer_id: string;
	payee_id: string | null;
	account_id: string | null;
	to_account_id: string | null;
	split: "uguali" | "diverse" | null;
	original_amount: number;
	currency: string;
	/** Nella valuta del profilo: è l'importo che conta. */
	amount: number;
	categories: { name: string; icon: string | null; color: string | null } | null;
	/** Il tipo del conto da cui ho pagato: «Contanti» si dice nella riga. */
	paid_from: { type: string | null } | null;
	trip_shares: { person_id: string; amount: number; original_amount: number | null }[];
}

/** Quando viaggia un regalo (#372): si porta all'andata, o si riporta al ritorno. */
export const TRIP_LEGS = ["andata", "ritorno"] as const;
export type TripLeg = (typeof TRIP_LEGS)[number];

/** Una cosa da ricordare, o un regalo (#312). */
export interface TripTask {
	id: string;
	kind: "ricordare" | "regalo";
	title: string;
	/** Solo di un regalo; `null` = non detto, da smistare. */
	leg: TripLeg | null;
	/** Per chi è un regalo: il nome com'era, anche se poi la persona è stata tolta da `giftPeople`. */
	person: string | null;
	/** Quando, `YYYY-MM-DD` e `HH:MM`, nel posto in cui si sarà (#394). L'ora non c'è senza il giorno. */
	due_date: string | null;
	due_time: string | null;
	/** Quanto prima avvisa; `null` = non avvisa. */
	alert: TripAlert | null;
	done: boolean;
}

/** Quanto può essere lungo un promemoria, e il nome di chi riceve un regalo: le colonne di `trip_tasks`. */
export const TASK_TITLE_MAX = 120;
export const TASK_PERSON_MAX = 50;

/** Gli elenchi in cui si leggono i promemoria, nell'ordine della pagina. */
export const TASK_LISTS = ["ricordare", "smistare", ...TRIP_LEGS] as const;
export type TaskList = (typeof TASK_LISTS)[number];

/** L'elenco di un promemoria: la pagina e i suoi conteggi dividono da qui, o un regalo mancherebbe da uno dei due. */
export function taskList(task: Pick<TripTask, "kind" | "leg">): TaskList {
	return task.kind === "ricordare" ? "ricordare" : (task.leg ?? "smistare");
}

/** Una persona a cui si fanno i regali (#372): dell'account, la stessa per ogni viaggio. Non divide le spese. */
export interface GiftPerson {
	id: string;
	name: string;
}

/** «Anna» e «anna» sono la stessa persona, come nel database. */
export const samePerson = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

export interface Trip extends TripSummary {
	currency: string;
	pay_account_id: string | null;
	people: TripPerson[];
	/** Dalla più recente. */
	expenses: TripExpense[];
	limits: TripLimit[];
	/** Nell'ordine in cui si leggono: ogni elenco (`taskList()`) è una parte di questo. */
	tasks: TripTask[];
	/** Gli avvisi degli elenchi di regali, uno per verso al più (#394). */
	giftAlerts: TripGiftAlert[];
	/** Di tutti i viaggi, dalla prima aggiunta. */
	giftPeople: GiftPerson[];
	/** In ordine di data (#319). */
	stops: TripStop[];
	/** I posti da vedere di tutte le tappe (#378), nell'ordine in cui si leggono. */
	sights: TripSight[];
	/** In ordine, voli e coincidenze (#340). */
	flights: TripFlight[];
}

/** Quale spesa aprire arrivando: l'id di una voce o di un'annotazione, che è lo stesso, o `NEW_EXPENSE`. */
export const EXPENSE_PARAM = "spesa";
export const NEW_EXPENSE = "nuova";

/** Da un movimento alla sua spesa: di quale viaggio sia lo sa solo il server (`/viaggi`). */
export function tripExpenseHref(expenseId: string): string {
	return `/viaggi?${EXPENSE_PARAM}=${encodeURIComponent(expenseId)}`;
}

/** Il viaggio con il pannello di una spesa nuova già aperto: vuota, o annotata senza rete (#351). */
export function newTripExpenseHref(tripId: string, noteId: string = NEW_EXPENSE): string {
	return `/viaggi/${tripId}?${EXPENSE_PARAM}=${noteId}`;
}
