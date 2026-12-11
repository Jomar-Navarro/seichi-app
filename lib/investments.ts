import { dbInstant } from "./dates";
import { alCentesimo } from "./totals";

/**
 * Il capitale versato e le sue due divisioni, da righe di movimenti (30i).
 * Solo aritmetica: le parole le mette la pagina, la lettura la fa
 * `getInvestments()`.
 */

/** I due tipi di movimento che fanno una posizione: un acquisto e una vendita. */
export const INVESTMENT_MOVEMENT_TYPES = ["investimento", "disinvestimento"] as const;

/**
 * Le tipologie che si conoscono, i valori di `transactions.investment_type`.
 * L'import non scrive mai `obbligazioni`: il file di Trade Republic non le
 * distingue dagli ETF (`lib/import/trade-republic.ts`).
 */
const KNOWN_INVESTMENT_TYPES = ["etf", "azioni", "obbligazioni", "crypto"] as const;

/**
 * La tipologia che non si conosce. `investment_type` la scrive solo l'import: è
 * NULL su un movimento registrato a mano, ed è «altro» quando l'estratto conto
 * non dice quale asset sia. I due casi si contano insieme.
 */
const UNKNOWN_INVESTMENT_TYPE = "altro";

type KnownInvestmentType = (typeof KNOWN_INVESTMENT_TYPES)[number];
/** Ognuna ha il suo nome in `t.investments.types`. */
export type InvestmentType = KnownInvestmentType | typeof UNKNOWN_INVESTMENT_TYPE;

/**
 * ⚠️ La colonna è un `varchar` senza vincolo: ciò che non è in elenco vale
 * «altro», non una tipologia in più col testo del database a schermo.
 */
const investmentType = (value: string | null): InvestmentType =>
	KNOWN_INVESTMENT_TYPES.find((known) => known === value) ?? UNKNOWN_INVESTMENT_TYPE;

/** Ciò che serve di un movimento per sapere quanto è stato versato, e dove. */
export interface InvestmentRow {
	category_id: string | null;
	amount: number;
	type: string;
	investment_type: string | null;
	date: string;
	categories: { name: string; icon: string } | null;
}

/**
 * Una parte di un totale: il rapporto per la barra, la percentuale da scrivere.
 * `null` dove una parte non c'è (vedi `partiDi()`).
 */
export type InvestmentShare = { ratio: number; percent: number } | null;

export interface InvestmentPosition {
	/** `null` = i movimenti senza categoria, una posizione sola (#121): nome e icona sono `null`. */
	category_id: string | null;
	name: string | null;
	icon: string | null;
	/**
	 * La tipologia, **solo se è nota ed è una sola** (#56): su una posizione che
	 * ne mescola più d'una nessuna sarebbe vera, e a dirle tutte è la divisione
	 * per tipologia (#61).
	 */
	investment_type: InvestmentType | null;
	/** Acquisti meno vendite. Negativo se si è venduto per più di quanto versato. */
	total: number;
	share: InvestmentShare;
}

export interface InvestmentByType {
	/** «altro» raccoglie tutto ciò che non si conosce. */
	type: InvestmentType;
	total: number;
	share: InvestmentShare;
}

export interface InvestmentSummary {
	/** Il capitale versato: acquisti meno vendite, mai un valore di mercato. */
	total: number;
	/** I soli acquisti del mese in corso: il numero di «Investimenti» in home. */
	acquistiMese: number;
	/** Dal capitale più grande; le negative in fondo. */
	positions: InvestmentPosition[];
	byType: InvestmentByType[];
}

/** Il verso: un acquisto aggiunge capitale versato, una vendita lo toglie (#52). */
const signed = (row: InvestmentRow) => (row.type === "disinvestimento" ? -row.amount : row.amount);

/**
 * La parte di ognuno sul totale, fra 0 e 1 e in percentuale.
 *
 * ⚠️ Il totale è quello delle sole parti POSITIVE. Una posizione venduta per più
 * di quanto vi era stato versato è negativa, e si mostra col suo segno; ma
 * dentro al denominatore darebbe percentuali che non sommano a 100 e, con un
 * totale vicino allo zero, valori come 1.400% (21b). La proporzione si calcola
 * su ciò che una proporzione può descrivere.
 *
 * `null` = nessuna parte da disegnare: un capitale nullo o negativo, o l'unico
 * positivo, perché un grafico del 100% non dice niente (v2 §9).
 *
 * La percentuale sta fra 1 e 99, come quella degli obiettivi: se le parti sono
 * almeno due, «0%» accanto a un capitale e «100%» accanto a un altro sono
 * entrambe false.
 */
function partiDi(totali: readonly number[]): (totale: number) => InvestmentShare {
	const positivi = totali.filter((v) => v > 0);
	const base = positivi.reduce((acc, v) => acc + v, 0);
	return (totale) => {
		if (totale <= 0 || positivi.length < 2) return null;
		const ratio = totale / base;
		return { ratio, percent: Math.min(99, Math.max(1, Math.round(ratio * 100))) };
	};
}

/**
 * Il riepilogo della pagina Investimenti.
 *
 * Il capitale si divide in DUE modi, che non coincidono (#56, #61):
 *
 *   · per POSIZIONE (categoria): quanto è ancora versato su ciascuna;
 *   · per TIPOLOGIA (`investment_type`): su quali asset.
 *
 * ⚠️ Non è la stessa somma fatta due volte. La decisione dell'import è per
 * GRUPPO, mentre `investment_type` sta sulla RIGA, perché il file di Trade
 * Republic distingue l'asset movimento per movimento: una sola categoria «ETF»
 * contiene davvero righe di asset diversi. Aggregando le tipologie per
 * categoria, quelle righe collassavano sulla tipologia della prima. Da qui anche
 * i due denominatori: i totali positivi delle due divisioni sono diversi.
 *
 * @param now l'istante che decide il mese di `acquistiMese`. ⚠️ È l'orologio del
 *   SERVER, non quello del client, e di proposito: il numero è lo stesso di
 *   «Investimenti» in home, che `getDashboardTotals()` somma con questi confini,
 *   e quella riga porta qui. Due orologi darebbero due numeri a un tocco di
 *   distanza, nelle prime ore del mese.
 */
export function riepilogoInvestimenti(rows: readonly InvestmentRow[], now: Date): InvestmentSummary {
	const monthStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
	const monthEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1).getTime();

	let acquistiMese = 0;
	const positions = new Map<string | null, { name: string | null; icon: string | null; types: Set<InvestmentType>; total: number }>();
	const types = new Map<InvestmentType, number>();

	for (const row of rows) {
		const value = signed(row);

		/*
		 * ⚠️ I soli ACQUISTI, senza togliere le vendite: così conta la home. Il
		 * contributo netto è un'altra domanda, e nel mese in cui si vende darebbe
		 * un altro numero. `dbInstant()` legge la data come la legge il database,
		 * che in home fa lo stesso confronto.
		 */
		const at = dbInstant(row.date);
		if (row.type === "investimento" && at >= monthStart && at < monthEnd) acquistiMese += row.amount;

		/*
		 * ⚠️ Un movimento SENZA categoria non si scarta (#121): la home, il budget e
		 * i saldi lo contano, e un import senza categorie lasciava «Investimenti
		 * € 300» in home e «Nessun investimento ancora» qui. Sono una posizione
		 * sola, con `category_id` e nome a `null`.
		 */
		const position = positions.get(row.category_id) ?? {
			name: row.categories?.name ?? null,
			icon: row.categories?.icon ?? null,
			types: new Set<InvestmentType>(),
			total: 0,
		};
		position.total += value;
		/*
		 * ⚠️ Solo le tipologie NOTE, di entrambi i versi: sconosciuta non è diversa.
		 * Il pannello del movimento non la scrive mai, e un acquisto aggiunto a mano
		 * su una posizione importata tutta ETF la farebbe sembrare mista.
		 */
		const type = investmentType(row.investment_type);
		if (type !== UNKNOWN_INVESTMENT_TYPE) position.types.add(type);
		positions.set(row.category_id, position);

		types.set(type, (types.get(type) ?? 0) + value);
	}

	/*
	 * ⚠️ Al centesimo PRIMA di ogni confronto con lo zero (#121): 100,10 + 200,20
	 * − 300,30 fa −5,7e-14, cioè una posizione «venduta per più di quanto hai
	 * versato» con € 0,00 accanto.
	 */
	const positionTotals = [...positions].map(([id, p]) => ({ id, ...p, total: alCentesimo(p.total) }));
	const typeTotals = [...types].map(([type, total]) => ({ type, total: alCentesimo(total) }));
	const partePosizione = partiDi(positionTotals.map((p) => p.total));
	const parteTipologia = partiDi(typeTotals.map((s) => s.total));

	return {
		total: alCentesimo(positionTotals.reduce((acc, p) => acc + p.total, 0)),
		acquistiMese: alCentesimo(acquistiMese),
		positions: positionTotals
			.map((p) => ({
				category_id: p.id,
				name: p.name,
				icon: p.icon,
				// Una tipologia sola, e nota: su una posizione mista nessuna sarebbe vera (#56).
				investment_type: p.types.size === 1 ? [...p.types][0] : null,
				total: p.total,
				share: partePosizione(p.total),
			}))
			.sort((a, b) => b.total - a.total),
		byType: typeTotals
			.map((s) => ({ ...s, share: parteTipologia(s.total) }))
			.sort((a, b) => b.total - a.total),
	};
}
