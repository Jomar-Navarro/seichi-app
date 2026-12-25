/**
 * Le valute in cui si scrive una spesa di viaggio, e i paesi dove si usano (#344): quelle in corso
 * secondo i dati CLDR 49 (`currencyData.json`), senza le isole dove non vive nessuno.
 *
 * Prima della barra i paesi di cui è la moneta, che si leggono nella riga; dopo, quelli che usano
 * la moneta di un altro, che si trovano cercandoli.
 *
 * Se ne aggiungono, non se ne tolgono: una spesa scritta in una valuta che qui non c'è più non si
 * potrebbe correggere (`isTripCurrency()`, nelle action).
 */
export const CURRENCY_COUNTRIES = {
	AED: "AE", AFN: "AF", ALL: "AL", AMD: "AM", AOA: "AO", ARS: "AR", AUD: "AU | CC CX KI NF NR TV", AWG: "AW",
	AZN: "AZ", BAM: "BA", BBD: "BB", BDT: "BD", BIF: "BI", BMD: "BM", BND: "BN", BOB: "BO", BRL: "BR", BSD: "BS",
	BTN: "BT", BWP: "BW", BYN: "BY", BZD: "BZ", CAD: "CA", CDF: "CD", CHF: "CH LI", CLP: "CL", CNY: "CN", COP: "CO",
	CRC: "CR", CUP: "CU", CVE: "CV", CZK: "CZ", DJF: "DJ", DKK: "DK | FO GL", DOP: "DO", DZD: "DZ", EGP: "EG",
	ERN: "ER", ETB: "ET",
	EUR: "AT BE BG CY DE EE ES FI FR GR HR IE IT LT LU LV MT NL PT SI SK | AD AX BL EA GF GP IC MC ME MF MQ PM RE SM VA XK YT",
	FJD: "FJ", FKP: "FK", GBP: "GB | GG IM JE TA", GEL: "GE", GHS: "GH", GIP: "GI", GMD: "GM", GNF: "GN", GTQ: "GT",
	GYD: "GY", HKD: "HK", HNL: "HN", HTG: "HT", HUF: "HU", IDR: "ID", ILS: "IL | PS", INR: "IN | BT", IQD: "IQ",
	IRR: "IR", ISK: "IS", JMD: "JM", JPY: "JP", KES: "KE", KGS: "KG", KHR: "KH", KMF: "KM", KPW: "KP", KRW: "KR",
	KYD: "KY", KZT: "KZ", LAK: "LA", LBP: "LB", LKR: "LK", LRD: "LR", LSL: "LS", MAD: "MA | EH", MDL: "MD", MGA: "MG",
	MKD: "MK", MMK: "MM", MNT: "MN", MOP: "MO", MRU: "MR", MUR: "MU", MVR: "MV", MWK: "MW", MXN: "MX", MYR: "MY",
	MZN: "MZ", NAD: "NA", NGN: "NG", NIO: "NI", NOK: "NO | SJ", NPR: "NP", NZD: "NZ | CK NU PN TK", PAB: "PA",
	PEN: "PE", PGK: "PG", PHP: "PH", PKR: "PK", PLN: "PL", PYG: "PY", QAR: "QA", RON: "RO", RSD: "RS", RUB: "RU",
	RWF: "RW", SAR: "SA", SBD: "SB", SCR: "SC", SDG: "SD", SEK: "SE", SGD: "SG", SHP: "SH | AC", SLE: "SL", SOS: "SO",
	SRD: "SR", SSP: "SS", STN: "ST", SYP: "SY", SZL: "SZ", THB: "TH", TJS: "TJ", TMT: "TM", TOP: "TO", TRY: "TR",
	TTD: "TT", TWD: "TW", TZS: "TZ", UAH: "UA", UGX: "UG",
	USD: "US | AS BQ EC FM GU HT MH MP PA PR PW SV TC TL VG VI ZW",
	UYU: "UY", UZS: "UZ", VES: "VE", VND: "VN", VUV: "VU", WST: "WS", XAF: "CF CG CM GA GQ TD",
	XCD: "AG DM GD KN LC VC | AI MS", XCG: "CW SX", XOF: "BF BJ CI GW ML NE SN TG", XPF: "NC PF WF", YER: "YE",
	ZAR: "ZA | LS NA", ZMW: "ZM", ZWG: "ZW",
} as const;

/**
 * Fuori dall'elenco: hanno tre decimali e le colonne ne tengono due (`numeric(10,2)`), quindi un
 * importo si perderebbe per strada. La ricerca le conosce per dirlo.
 */
export const THREE_DECIMAL_COUNTRIES = { BHD: "BH", JOD: "JO | PS", KWD: "KW", LYD: "LY", OMR: "OM", TND: "TN" } as const;
