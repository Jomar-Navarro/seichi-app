import { CURRENCY_COUNTRIES, THREE_DECIMAL_COUNTRIES } from "@/lib/currency-countries";
import { INTL_LOCALE, type Locale } from "@/lib/i18n/config";
import { countryName } from "@/lib/places";
import { currencyName, currencyPlural } from "@/lib/trip-money";
import { matchesAll, startsWith, wordsOf, type WordMatch } from "@/lib/word-search";

/**
 * Trovare una valuta dal paese, dal nome o dalla sigla (#344). I nomi li dice `Intl` nella lingua
 * dell'app; le parole di tutti i giorni («Olanda», «Bali») le porta il dizionario
 * (`lib/i18n/dictionaries/currency-words.ts`).
 */

export interface CurrencyRow {
	code: string;
	/** «Yen giapponese». */
	name: string;
	/** Dove si usa: «Giappone». In una ricerca, i soli paesi trovati. */
	countries: string;
}

export interface CurrencyWords {
	/** Come si chiama di solito un paese, o un posto che si dice al suo posto: per sigla, «NL». */
	countries: Partial<Record<string, string>>;
	/** Gli altri nomi di una valuta: per sigla, «CNY». */
	currencies: Partial<Record<string, string>>;
	/** Ciò che si scrive intorno a un nome: «isole Maldive», «the UK». Conta solo se con lui si trova. */
	around: string;
}

interface Country {
	name: string;
	words: string[];
	/** È la sua moneta, e non quella di un altro. */
	own: boolean;
}

interface Entry extends CurrencyRow {
	/** Il nome come sta dentro una frase: senza la maiuscola aggiunta a `name`. */
	said: string;
	words: string[];
	places: Country[];
}

export interface CurrencyBook {
	/** Tutte, in ordine alfabetico. */
	all: Entry[];
	/** Quelle con tre decimali, che non si possono scegliere. */
	missing: Entry[];
	around: string[];
}

const books: Partial<Record<Locale, CurrencyBook>> = {};

/** L'elenco nella lingua dell'app. Si costruisce alla prima apertura: sono quattrocento nomi. */
export function currencyBook(locale: Locale, words: CurrencyWords): CurrencyBook {
	return (books[locale] ??= buildBook(locale, words));
}

function buildBook(locale: Locale, words: CurrencyWords): CurrencyBook {
	const intl = INTL_LOCALE[locale];
	const names = new Intl.DisplayNames(intl, { type: "currency" });
	// «Hong Kong» accanto a «RAS di Hong Kong», «USA» accanto a «Stati Uniti».
	const short = new Intl.DisplayNames(intl, { type: "region", style: "short" });
	const collator = new Intl.Collator(intl);

	const country = (code: string, own: boolean): Country => {
		const name = countryName(code, locale) ?? code;
		// «Bosnia & Herzegovina» per `Intl`, «and» per chi scrive.
		return { name, own, words: wordsOf([name.replace("&", "and"), short.of(code), words.countries[code]].join(" ")) };
	};
	const entries = (table: Record<string, string>): Entry[] =>
		Object.entries(table)
			.map(([code, listed]) => {
				const [own, others = ""] = listed.split(" | ");
				const places = [
					...own.split(" ").map((region) => country(region, true)),
					...others.split(" ").filter(Boolean).map((region) => country(region, false)),
				].sort((a, b) => collator.compare(a.name, b.name));
				const name = names.of(code) ?? code;
				return {
					code,
					name: currencyName(code, locale),
					said: name,
					countries: listNames(places.filter((place) => place.own)),
					words: wordsOf([code, name, currencyPlural(code, locale), words.currencies[code]].join(" ")),
					places,
				};
			})
			.sort((a, b) => collator.compare(a.name, b.name));

	return { all: entries(CURRENCY_COUNTRIES), missing: entries(THREE_DECIMAL_COUNTRIES), around: wordsOf(words.around) };
}

const listNames = (places: readonly Country[]) => places.map((place) => place.name).join(", ");

/** Le righe di queste valute, nell'ordine in cui arrivano: quelle già usate nel viaggio. */
export function currencyRows(book: CurrencyBook, codes: readonly string[]): CurrencyRow[] {
	return codes.flatMap((code) => book.all.find((entry) => entry.code === code) ?? []);
}

export type CurrencySearch =
	| { kind: "rows"; rows: CurrencyRow[] }
	/** L'unica risposta è una valuta che Seichi non può scrivere: si dice quale, e perché. */
	| { kind: "missing"; country: string; currency: string }
	| { kind: "none" };

const sameWord: WordMatch = (word, token) => word === token;

export function searchCurrencies(book: CurrencyBook, query: string): CurrencySearch {
	const tokens = wordsOf(query);
	const found = searchWords(book, tokens);
	return found.kind === "none" ? searchWords(book, tokens.filter((token) => !book.around.includes(token))) : found;
}

/** Prima chi ha le parole scritte per intero («Niger» prima di «Nigeria»), poi chi comincia così. */
function searchWords(book: CurrencyBook, tokens: readonly string[]): CurrencySearch {
	if (tokens.length === 0) return { kind: "none" };
	const found = [...find(book.all, tokens, sameWord), ...find(book.all, tokens, startsWith)];
	const rows = found.filter((row, i) => found.findIndex((other) => other.code === row.code) === i);
	if (rows.length > 0) return { kind: "rows", rows };
	const [missing] = find(book.missing, tokens, startsWith);
	return missing ? { kind: "missing", country: missing.countries, currency: missing.said } : { kind: "none" };
}

/** Il nome della valuta (o la sigla), poi il paese di cui è la moneta, poi chi la usa soltanto. */
function find(entries: readonly Entry[], tokens: readonly string[], matches: WordMatch): Entry[] {
	const ranked: Entry[][] = [[], [], [], []];
	for (const entry of entries) {
		const { countries, words, places } = entry;
		const named = matchesAll(words, tokens, matches);
		const alone = places.filter((place) => matchesAll(place.words, tokens, matches));
		// «Peso Messico»: una parola del nome e una del paese.
		const together = places.filter((place) => matchesAll([...words, ...place.words], tokens, matches));
		const found = named || alone.length > 0 ? alone : together;
		const rank = [named, alone.some((place) => place.own), alone.length > 0, together.length > 0].indexOf(true);
		if (rank >= 0) ranked[rank].push({ ...entry, countries: found.length > 0 ? listNames(found) : countries });
	}
	return ranked.flat();
}
