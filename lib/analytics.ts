import { dbInstant, endOfDayInMonth, toLocalISODate } from "@/lib/dates";
import { capitalize, formatDate } from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { alCentesimo, partiDi, totaliDaRighe, type FlowTotals, type Share } from "@/lib/totals";
import { periodWindow, type TransactionPeriod } from "@/lib/transaction-utils";

/**
 * Le finestre temporali di `/analisi`.
 *
 * ⚠️ Sta qui perché ha DUE lettori: la pagina e il report stampabile (23b), che
 * il periodo lo riceve dalla query string e deve validarlo. È la stessa ragione
 * per cui `TRANSACTION_PERIODS` è uscita da `Filterbar` nella 23a — e vale la
 * stessa avvertenza: `getAnalyticsData` su un periodo che non riconosce non
 * lascia passare tutto, **ripiega sul mese**. Su una schermata si vedrebbe dal
 * titolo; dentro un documento stampato diventerebbe un foglio che dichiara un
 * arco di tempo e ne mostra un altro.
 */
/*
 * ⚠️ "tutto" è arrivato per ULTIMO, e per una ragione che vale registrare:
 * l'export CSV della 23a lo accettava già (`TRANSACTION_PERIODS`) mentre
 * l'analisi no. Le due liste restano diverse di proposito — qui finestre di
 * CALENDARIO, là finestre MOBILI (7g, 30g, 3m) — ma la stessa fase offriva
 * l'intera storia in un formato e non nell'altro.
 */
export const ANALYTICS_PERIODS = ["settimana", "mese", "anno", "tutto"] as const;

export type AnalyticsPeriod = (typeof ANALYTICS_PERIODS)[number];

export function isAnalyticsPeriod(value: string | undefined): value is AnalyticsPeriod {
	return (ANALYTICS_PERIODS as readonly string[]).includes(value ?? "");
}

/**
 * Il nome del periodo: «novembre 2026», «ultimi 7 giorni», «2026», «tutto lo
 * storico». La pagina lo scrive dopo «Flusso ·», il report come titolo, con la
 * maiuscola (`capitalize`).
 *
 * ⚠️ Una funzione sola: fino alla 30j erano due, e la stessa settimana si
 * chiamava «ultimi 7 giorni» sulla pagina e «Ultima settimana» sul foglio.
 *
 * @param now l'istante dei numeri (`getAnalyticsData().asOf`), non un secondo
 *   `new Date()`: a cavallo del mese scriverebbe «dicembre» sopra i totali di
 *   novembre.
 */
export function periodLabel(periodo: AnalyticsPeriod, now: Date, locale: Locale, t: Dictionary): string {
	if (periodo === "settimana" || periodo === "tutto") return t.analytics.flowPeriods[periodo];
	if (periodo === "anno") return String(now.getFullYear());
	return formatDate(now, locale, { month: "long", year: "numeric" });
}

/**
 * La finestra di Movimenti uguale a quella di Analisi (30j, D14). Le parti del
 * flusso aprono la lista su questo periodo, e i confini vengono dalla stessa
 * `periodWindow()`: le righe sommano il numero appena toccato.
 */
export const TRANSACTION_PERIOD_OF: Record<AnalyticsPeriod, TransactionPeriod> = {
	settimana: "7d",
	mese: "mese",
	anno: "anno",
	tutto: "tutto",
};

/** Ciò che serve di un movimento per il flusso e per il grafico. */
export interface AnalyticsRow {
	type: string;
	amount: number;
	date: string;
}

/** I tipi che fanno il flusso: ogni altro è denaro spostato, non entrato né uscito. */
export const FLOW_TYPES = ["entrata", "spesa", "abbonamento"] as const;

/** Da quando a quando: `from` compreso, `to` escluso. */
export interface Span {
	from: Date;
	to: Date;
}

/** Un periodo del grafico: dove comincia, e i suoi due totali. */
export interface TrendPoint {
	start: Date;
	entrate: number;
	uscite: number;
}

export interface FlowSummary {
	totals: FlowTotals;
	/**
	 * Il flusso meno quello dello stesso tratto prima, in denaro (D25). `null`
	 * su «tutto»: prima di tutto non c'è niente con cui confrontarsi.
	 */
	difference: number | null;
	/** Il tratto con cui ci si è confrontati: le categorie usano lo stesso (#168). */
	compared: Span | null;
	trend: TrendPoint[];
	/** Quale punto del grafico contiene `now`: quello che si legge all'apertura. */
	currentPoint: number;
}

/**
 * Fin dove servono le righe: il periodo, quello con cui si confronta e, sul
 * mese, gli altri cinque del grafico. `null` dove non c'è un confine.
 */
export function analyticsReadWindow(periodo: AnalyticsPeriod, now: Date): { from: Date | null; to: Date | null } {
	const { to } = periodWindow(TRANSACTION_PERIOD_OF[periodo], now);
	const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
	if (periodo === "settimana") return { from: new Date(y, m, d - 13), to };
	if (periodo === "mese") return { from: new Date(y, m - 5, 1), to };
	if (periodo === "anno") return { from: new Date(y - 1, 0, 1), to };
	return { from: null, to: null };
}

/** Le righe di una finestra; un confine `null` non taglia. */
function between<T extends { date: string }>(rows: readonly T[], from: Date | null, to: Date | null): T[] {
	return rows.filter((r) => {
		// `dbInstant()` legge la data come la legge il database, che ha scelto le
		// righe con gli stessi confini (`numeri.md`).
		const at = dbInstant(r.date);
		return (!from || at >= from.getTime()) && (!to || at < to.getTime());
	});
}

/** I periodi del grafico: sette giorni, sei mesi, dodici mesi, o un anno alla volta. */
function trendSpans(periodo: AnalyticsPeriod, rows: readonly AnalyticsRow[], now: Date): { start: Date; end: Date }[] {
	const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
	const spans = (count: number, edge: (i: number) => Date) =>
		Array.from({ length: count }, (_, i) => ({ start: edge(i), end: edge(i + 1) }));

	if (periodo === "settimana") return spans(7, (i) => new Date(y, m, d - 6 + i));
	if (periodo === "mese") return spans(6, (i) => new Date(y, m - 5 + i, 1));
	if (periodo === "anno") return spans(12, (i) => new Date(y, i, 1));
	/*
	 * ⚠️ Dal primo all'ultimo anno con un movimento, e sempre quello in corso.
	 * Da una data fissa il grafico si riempirebbe di anni vuoti; fermandosi a
	 * quest'anno, l'affitto di gennaio registrato a dicembre starebbe nella lista
	 * di Movimenti («Tutto» lì non ha confini) e non nel numero che la apre.
	 */
	const years = rows.map((r) => new Date(dbInstant(r.date)).getFullYear());
	const first = years.reduce((min, year) => Math.min(min, year), y);
	const last = years.reduce((max, year) => Math.max(max, year), y);
	return spans(last - first + 1, (i) => new Date(first + i, 0, 1));
}

/**
 * Dove comincia il tratto con cui ci si confronta: fin lì serve leggere le spese
 * per il confronto per categoria. `null` su «tutto», che non ha un prima.
 */
export function comparisonStart(periodo: AnalyticsPeriod, now: Date): Date | null {
	const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
	if (periodo === "settimana") return new Date(y, m, d - 13);
	if (periodo === "mese") return new Date(y, m - 1, 1);
	if (periodo === "anno") return new Date(y - 1, 0, 1);
	return null;
}

/**
 * Il tratto con cui ci si confronta.
 *
 * ⚠️ Mese e anno sono IN CORSO, e si confrontano a parità di giorni (#121,
 * deciso con Jomar il 2026-10-01). Il 2 del mese, con l'affitto già uscito e lo
 * stipendio non ancora arrivato, un mese appena iniziato stava accanto a uno
 * intero.
 *
 * ⚠️ «Fin dove arriva il flusso» è l'ULTIMO giorno con un movimento, se è oltre
 * oggi (review della #121). Il form accetta date future: con lo stipendio già
 * registrato al 27 il flusso lo comprende, e un confronto fermato a oggi sarebbe
 * fatto su un altro numero. Attenua anche l'orologio del server in UTC: un
 * movimento registrato «oggi» porta il proprio giorno.
 */
function comparisonSpan(periodo: AnalyticsPeriod, current: readonly AnalyticsRow[], now: Date): Span | null {
	const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
	const from = comparisonStart(periodo, now);
	if (!from) return null;
	if (periodo === "settimana") return { from, to: new Date(y, m, d - 6) };

	const last = new Date(current.reduce((max, r) => Math.max(max, dbInstant(r.date)), new Date(y, m, d).getTime()));
	if (periodo === "mese") return { from, to: endOfDayInMonth(from.getFullYear(), from.getMonth(), last.getDate()) };
	return { from, to: endOfDayInMonth(y - 1, last.getMonth(), last.getDate()) };
}

/**
 * Il flusso del periodo con le sue parti, quanto è cambiato e il suo andamento.
 *
 * Ogni numero passa da `totaliDaRighe()`: la cifra in cima, il confronto e le
 * colonne si muovono insieme, e sono la stessa definizione della home.
 *
 * @param rows le righe di `analyticsReadWindow()`, dei soli `FLOW_TYPES`.
 * @param now l'orologio del SERVER, come i mesi della home: le due pagine
 *   mostrano lo stesso flusso, a un tocco di distanza.
 */
export function flowSummary(periodo: AnalyticsPeriod, rows: readonly AnalyticsRow[], now: Date): FlowSummary {
	const { from, to } = periodWindow(TRANSACTION_PERIOD_OF[periodo], now);
	const current = between(rows, from, to);
	const totals = totaliDaRighe(current);

	const compared = comparisonSpan(periodo, current, now);
	const previous = compared && totaliDaRighe(between(rows, compared.from, compared.to)).flusso;

	const spans = trendSpans(periodo, rows, now);
	return {
		totals,
		difference: previous === null ? null : alCentesimo(totals.flusso - previous),
		compared,
		trend: spans.map(({ start, end }) => {
			const { entrate, uscite } = totaliDaRighe(between(rows, start, end));
			return { start, entrate, uscite };
		}),
		currentPoint: spans.findIndex(({ start, end }) => now >= start && now < end),
	};
}

/** Come si chiama una colonna del grafico: sotto di lei, e nella riga di lettura. */
export interface TrendLabels {
	/** «nov», «mar», «2026». */
	short: string;
	/** Dove le colonne sono tante e lo schermo stretto: «N», «26». */
	mini: string;
	/** «Novembre», «Martedì 24 novembre», «2026». */
	long: string;
}

/**
 * I nomi delle colonne, dallo stesso istante con cui sono state sommate: se li
 * calcolasse il browser, a mezzanotte scriverebbe «mer» sopra i totali di martedì.
 */
export function trendLabels(periodo: AnalyticsPeriod, start: Date, locale: Locale): TrendLabels {
	const name = (options: Intl.DateTimeFormatOptions) => formatDate(start, locale, options);
	if (periodo === "tutto") {
		const year = String(start.getFullYear());
		return { short: year, mini: year.slice(-2), long: year };
	}
	if (periodo === "settimana") {
		const short = name({ weekday: "short" });
		return { short, mini: short, long: capitalize(name({ weekday: "long", day: "numeric", month: "long" })) };
	}
	return {
		short: name({ month: "short" }),
		mini: capitalize(name({ month: "narrow" })),
		long: capitalize(name({ month: "long" })),
	};
}

/** Un giorno del calendario delle spese. */
export interface DaySpending {
	/** `YYYY-MM-DD`. */
	date: string;
	total: number;
}

/**
 * Le spese del mese di `now`, giorno per giorno, zeri compresi (#168).
 *
 * ⚠️ Solo le SPESE, come le categorie lì accanto: la somma dei giorni è la parte
 * «Spese» del vetro. Un giorno con l'affitto fra gli abbonamenti resta vuoto.
 *
 * ⚠️ Il giorno si legge come lo leggono i confini del mese (`dbInstant()`, nel
 * fuso del processo): con due letture diverse un movimento alla mezzanotte del
 * primo starebbe nel totale e in nessun giorno.
 */
export function spesePerGiorno(rows: readonly AnalyticsRow[], now: Date): DaySpending[] {
	const { from, to } = periodWindow("mese", now);
	const byDay = new Map<string, AnalyticsRow[]>();
	for (const row of between(rows, from, to)) {
		const date = toLocalISODate(new Date(dbInstant(row.date)));
		const found = byDay.get(date);
		if (found) found.push(row);
		else byDay.set(date, [row]);
	}
	const [y, m] = [now.getFullYear(), now.getMonth()];
	return Array.from({ length: new Date(y, m + 1, 0).getDate() }, (_, i) => {
		const date = toLocalISODate(new Date(y, m, i + 1));
		return { date, total: totaliDaRighe(byDay.get(date) ?? []).spese };
	});
}

/** I gradini di intensità del calendario, oltre al giorno senza spese. */
export type HeatLevel = 0 | 1 | 2 | 3 | 4;

/**
 * Quanto è intenso un giorno rispetto al più caro del mese.
 *
 * ⚠️ Sulla RADICE della parte, non sulla parte: con una spesa grossa una volta
 * sola (il dentista da 600) ogni altro giorno cadrebbe nel primo gradino, e il
 * calendario direbbe una cosa sola. Così i gradini cominciano a 1/16, 1/4 e 9/16
 * del massimo. Quanto si è speso lo dice la cifra, non il colore.
 */
export function heatLevel(total: number, max: number): HeatLevel {
	if (total <= 0 || max <= 0) return 0;
	return Math.min(4, Math.max(1, Math.ceil(4 * Math.sqrt(total / max)))) as HeatLevel;
}

/** Ciò che serve di una spesa per sapere in quale categoria è finita. */
export interface SpendingRow {
	category_id: string | null;
	amount: number;
	categories: { name: string; icon: string } | null;
}

export interface CategorySpending {
	/** `null` = le spese senza categoria: nome e icona sono `null`. */
	category_id: string | null;
	name: string | null;
	icon: string | null;
	total: number;
	share: Share;
	/**
	 * Quanto in più o in meno del tratto prima, in denaro come il flusso (D25).
	 * `null` = non c'è un prima con cui confrontarsi.
	 */
	difference: number | null;
}

/**
 * Le spese del periodo divise per categoria, dalla più grande.
 *
 * ⚠️ Una spesa SENZA categoria non si scarta (#121): la categoria è facoltativa,
 * e la parte «Spese» del flusso, qui accanto, la conta.
 *
 * Per CATEGORIA, non per nome: con una categoria chiamata davvero «Senza
 * categoria» le due voci si fondevano.
 *
 * ⚠️ Una categoria in cui questo periodo non si è speso non ha una riga, anche se
 * prima ne aveva: l'elenco dice dove vanno le spese di ADESSO. Le differenze
 * quindi non sommano quella del totale, e la pagina non lo afferma.
 *
 * @param before le spese del tratto prima (`FlowSummary.compared`), o `null`.
 */
export function spesePerCategoria(
	rows: readonly SpendingRow[],
	before: readonly SpendingRow[] | null = null,
): CategorySpending[] {
	const byCategory = new Map<string | null, Omit<CategorySpending, "share" | "category_id" | "difference">>();
	for (const row of rows) {
		const found = byCategory.get(row.category_id) ?? {
			name: row.categories?.name ?? null,
			icon: row.categories?.icon ?? null,
			total: 0,
		};
		found.total += row.amount;
		byCategory.set(row.category_id, found);
	}

	const previous = new Map<string | null, number>();
	for (const row of before ?? []) previous.set(row.category_id, (previous.get(row.category_id) ?? 0) + row.amount);

	const categories = [...byCategory].map(([category_id, c]) => ({
		category_id,
		...c,
		total: alCentesimo(c.total),
		difference: before && alCentesimo(c.total - (previous.get(category_id) ?? 0)),
	}));
	const share = partiDi(categories.map((c) => c.total));
	return categories.map((c) => ({ ...c, share: share(c.total) })).sort((a, b) => b.total - a.total);
}

/**
 * Le categorie di un periodo col loro confronto (#168), dalle righe lette da
 * `comparisonStart()` in poi.
 *
 * ⚠️ Il tratto prima è quello del FLUSSO (`FlowSummary.compared`), non uno
 * ricalcolato sulle sole spese: con lo stipendio già registrato al 27 il vetro si
 * confronta fino al 27, e due confronti nella stessa pagina direbbero «lo stesso
 * periodo» di due periodi diversi.
 */
export function categorieAConfronto<T extends SpendingRow & { date: string }>(
	periodo: AnalyticsPeriod,
	rows: readonly T[],
	compared: Span | null,
	now: Date,
): CategorySpending[] {
	const { from, to } = periodWindow(TRANSACTION_PERIOD_OF[periodo], now);
	return spesePerCategoria(between(rows, from, to), compared && between(rows, compared.from, compared.to));
}
