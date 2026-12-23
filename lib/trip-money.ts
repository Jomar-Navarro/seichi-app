import { currencyDecimals, currencySymbol, formatNumber } from "@/lib/i18n/format";
import { INTL_LOCALE, type Locale } from "@/lib/i18n/config";

/**
 * Le valute di un viaggio, e come si scrivono (#305).
 *
 * ⚠️ Non è `CURRENCIES`: quello è l'elenco delle valute in cui si può tenere un account, e
 * ognuna è un impegno su tutta l'app. Qui una valuta serve a scrivere quanto c'era sullo
 * scontrino, e Seichi non ne sa nient'altro (due elenchi, deciso il 2026-12-22).
 */
export const TRIP_CURRENCIES = [
	"AED", "ALL", "AMD", "ARS", "AUD", "AZN", "BAM", "BRL", "BTN", "CAD", "CHF", "CLP", "CNY",
	"COP", "CRC", "CUP", "CZK", "DKK", "DOP", "EGP", "EUR", "GBP", "GEL", "GTQ", "HKD", "HUF",
	"IDR", "ILS", "INR", "ISK", "JMD", "JPY", "KES", "KGS", "KHR", "KRW", "KZT", "LAK", "LKR",
	"MAD", "MDL", "MKD", "MMK", "MNT", "MOP", "MUR", "MVR", "MXN", "MYR", "MZN", "NAD", "NGN",
	"NOK", "NPR", "NZD", "PEN", "PHP", "PKR", "PLN", "PYG", "QAR", "RON", "RSD", "SAR", "SCR",
	"SEK", "SGD", "THB", "TRY", "TWD", "TZS", "UAH", "UGX", "USD", "UYU", "UZS", "VND", "XAF",
	"XOF", "XPF", "ZAR", "ZMW",
] as const;

export function isTripCurrency(value: unknown): value is string {
	return typeof value === "string" && (TRIP_CURRENCIES as readonly string[]).includes(value);
}

/** Le voci del selettore, nella lingua dell'app e in ordine alfabetico: «Yen giapponese · JPY». */
export function tripCurrencyOptions(locale: Locale): { value: string; label: string }[] {
	const names = new Intl.DisplayNames(INTL_LOCALE[locale], { type: "currency" });
	const collator = new Intl.Collator(INTL_LOCALE[locale]);
	return TRIP_CURRENCIES.map((code) => {
		const name = names.of(code) ?? code;
		return { value: code, label: `${name.charAt(0).toLocaleUpperCase(INTL_LOCALE[locale])}${name.slice(1)} · ${code}` };
	}).sort((a, b) => collator.compare(a.label, b.label));
}

/**
 * Un importo nella valuta d'origine: «JPY 10.200». ⚠️ Col codice e non col simbolo: «¥» è
 * insieme lo yen e lo yuan, e «$» sette valute, e in un viaggio possono starci tutte e due
 * (`modello.md`, § 3).
 */
export function formatOriginal(value: number, currency: string, locale: Locale): string {
	const digits = currencyDecimals(currency);
	return `${currency} ${formatNumber(value, locale, { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

/**
 * Il cambio vero, dai due importi della ricevuta: «1 € = 160 JPY». Se una unità della mia
 * valuta ne compra meno di una, si legge al contrario: «1 GBP = 1,18 €».
 */
export function formatRate(amount: number, original: number, currency: string, home: string, locale: Locale): string {
	const digits = (value: number) => formatNumber(value, locale, { maximumSignificantDigits: 5 });
	const symbol = currencySymbol(home, locale);
	return original >= amount
		? `1 ${symbol} = ${digits(original / amount)} ${currency}`
		: `1 ${currency} = ${digits(amount / original)} ${symbol}`;
}

/**
 * Le date di un viaggio: «3–16 novembre», «28 ottobre – 4 novembre»; senza ritorno la sola
 * partenza, e il «Dal» lo mette il chiamante. L'anno si scrive se non è quello di `today` (il giorno del
 * browser; `null` sul server, e allora si tace come per l'anno in corso), e una volta sola se è lo stesso.
 * `month: "short"` per la riga di un elenco: «3–8 nov».
 */
export function tripDates(start: string, end: string | null, locale: Locale, today: string | null, month: "long" | "short" = "long"): string {
	const year = today !== null && [start, end ?? start].some((d) => d.slice(0, 4) !== today.slice(0, 4));
	const write = (iso: string, withYear: boolean) =>
		new Intl.DateTimeFormat(INTL_LOCALE[locale], {
			day: "numeric",
			month,
			...(withYear ? { year: "numeric" as const } : {}),
		}).format(new Date(`${iso}T12:00:00`));
	if (!end || end === start) return write(start, year);
	// A mano e non con `formatRange()`: in italiano scrive «03–16 novembre», con lo zero.
	const sameMonth = start.slice(0, 7) === end.slice(0, 7);
	const from = sameMonth ? `${Number(start.slice(8))}–` : `${write(start, year && start.slice(0, 4) !== end.slice(0, 4))} – `;
	return from + write(end, year);
}

/** La valuta in una frase, al plurale: «Importo in euro», «Scrivi in dollari statunitensi». */
export function currencyPlural(currency: string, locale: Locale): string {
	return (
		new Intl.NumberFormat(INTL_LOCALE[locale], { style: "currency", currency, currencyDisplay: "name" })
			.formatToParts(2)
			.find((part) => part.type === "currency")?.value ?? currency
	);
}
