import { CURRENCY_COUNTRIES } from "@/lib/currency-countries";
import { currencyDecimals } from "@/lib/i18n/format";
import { landedAt, whereNow } from "@/lib/trip-flights";
import { lastEntry, type Trip, type TripExpense } from "@/lib/trips";

/**
 * Quanto si può spendere al giorno, nella valuta del posto dove si è (#374). È un'indicazione per
 * leggere un prezzo, non un importo: non si salva, e nessun altro numero parte da qui.
 */

/** Le valute di ogni paese: prima la sua, poi quelle di altri che ci si usano. */
const BY_COUNTRY = new Map<string, string[]>();
for (const part of [0, 1]) {
	for (const [currency, countries] of Object.entries(CURRENCY_COUNTRIES)) {
		for (const country of countries.split("|")[part]?.trim().split(" ") ?? []) {
			BY_COUNTRY.set(country, [...(BY_COUNTRY.get(country) ?? []), currency]);
		}
	}
}

type Rated = Pick<TripExpense, "kind" | "date" | "currency" | "original_amount" | "amount">;
type Place = Pick<Trip, "currency" | "stops" | "flights"> & { expenses: readonly Rated[] };

/** Un rimborso è sempre nella mia valuta: non dice né dove si spende né a che cambio. */
const inCurrency = (entries: readonly Rated[], currencies: readonly string[], today: string) =>
	lastEntry(
		entries.filter((e) => e.kind !== "rimborso" && currencies.includes(e.currency)),
		today,
	);

/** Il paese dove si spende adesso. `null` = non si sa: prima, fra due tappe, o in un posto senza un punto sulla mappa. */
function countryNow({ stops, flights }: Place, homeCurrency: string, clock: string): string | null {
	const here = whereNow(stops, flights, clock);
	// La sera del ritorno si è a casa, e a casa non c'è una tappa.
	if (here === null) return landedAt(stops, flights, clock)?.country ?? null;
	if (here.kind === "stop") return stops[here.index].country;
	const { from, to, departs_at, arrives_at } = here.flight;
	// In volo si pensa a dove si atterra. In aeroporto, prima, si è ancora lì: a uno scalo i prezzi sono
	// i suoi. Se lì si spende la mia valuta, come partendo da casa, serve di più quella dove si va.
	const ahead = clock < departs_at && clock < arrives_at;
	const waiting = ahead && from.country !== null && !BY_COUNTRY.get(from.country)?.includes(homeCurrency);
	return waiting ? from.country : to.country;
}

/**
 * La valuta del posto dove si è, dal paese della tappa o del volo; quella del viaggio finché non si
 * sa. `null` quando non c'è niente da tradurre: è già la mia, o Seichi non la scrive (il dinaro
 * giordano ha tre decimali).
 *
 * In un paese che ne usa più d'una vince quella già spesa; poi quella del viaggio, la mia, la sua.
 */
export function currencyHere(trip: Place, homeCurrency: string, clock: string): string | null {
	const country = countryNow(trip, homeCurrency, clock);
	const used = country === null ? [trip.currency] : (BY_COUNTRY.get(country) ?? []);
	const spent = inCurrency(trip.expenses, used, clock.slice(0, 10))?.currency;
	const currency = spent ?? [trip.currency, homeCurrency].find((code) => used.includes(code)) ?? used[0];
	return currency === undefined || currency === homeCurrency ? null : currency;
}

/** Due importi che valgono lo stesso, uno nella valuta del posto e uno nella mia. */
export interface Rate {
	original: number;
	amount: number;
}

/**
 * Il cambio vero dell'ultima voce in quella valuta, soldi cambiati o spesa; `null` se non ce n'è una.
 *
 * Una voce da pochi centesimi non lo dice: € 0,06 sono fra 0,055 e 0,065, l'8% in più o in meno, e qui
 * si moltiplica per tutto ciò che resta. Da 50 centesimi in su l'arrotondamento pesa l'1% al massimo.
 */
export function lastRate(entries: readonly Rated[], currency: string, home: string, today: string): (Rate & { kind: "cambio" | "spesa" }) | null {
	const enough = 50 / 10 ** currencyDecimals(home);
	const entry = inCurrency(entries.filter((e) => e.amount >= enough), [currency], today);
	return entry ? { original: entry.original_amount, amount: entry.amount, kind: entry.kind === "cambio" ? "cambio" : "spesa" } : null;
}

/**
 * Quanto al giorno, nella valuta del posto. Da ciò che resta e non dalla cifra in euro, che è già
 * arrotondata; e per difetto anche qui, o i giorni sommati supererebbero il budget.
 */
export function perDayHere(left: number, days: number, { original, amount }: Rate, currency: string): number {
	const scale = 10 ** currencyDecimals(currency);
	// 8.000 esatti possono uscire 7.999,9999999: per difetto diventerebbero 7.999.
	return Math.floor(((left * original * scale) / (amount * days)) * (1 + 1e-12)) / scale;
}
