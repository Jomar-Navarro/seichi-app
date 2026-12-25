import type { CurrencyWords } from "@/lib/currency-search";
import type { Locale } from "@/lib/i18n/config";

/**
 * Le parole con cui si cerca una valuta (#344), oltre ai nomi che dice già `Intl`: come si chiama
 * di solito un paese, e i posti che si dicono al suo posto. Poche: è un aiuto, non un atlante.
 *
 * A parte da `t`, come le parole delle icone (`icons.ts`): `t` viaggia in ogni pagina, queste
 * servono solo dove si sceglie una valuta. Tutte e due le lingue insieme, così la ricerca va anche
 * senza rete.
 */
const it: CurrencyWords = {
	countries: {
		AE: "Dubai, Abu Dhabi",
		AZ: "Azerbaijan",
		BH: "Bahrain",
		CD: "Repubblica Democratica del Congo, Zaire",
		CG: "Repubblica del Congo",
		CV: "Capoverde",
		CZ: "Repubblica Ceca",
		DO: "Santo Domingo",
		EG: "Sharm el Sheikh",
		ES: "Baleari",
		FJ: "Fiji",
		FO: "Faroe, Far Oer, Faer Oer",
		GB: "Inghilterra, Gran Bretagna, Scozia, Galles, Irlanda del Nord",
		ID: "Bali, Giava, Lombok",
		KE: "Kenia",
		KG: "Kirghizstan, Kyrgyzstan",
		KZ: "Kazakhstan",
		LC: "Santa Lucia",
		MD: "Moldova",
		MO: "Macau",
		MY: "Malesia",
		NL: "Olanda",
		PF: "Tahiti, Bora Bora",
		PR: "Puerto Rico, Porto Rico",
		PT: "Madeira, Azzorre",
		RW: "Rwanda",
		SZ: "Swaziland",
		TH: "Tailandia",
		TZ: "Zanzibar",
		US: "America, Hawaii",
		ZA: "Sud Africa",
	},
	currencies: {
		CNY: "renminbi, RMB",
		EUR: "Europa, eurozona",
		GBP: "sterlina inglese, sterline inglesi",
		ILS: "shekel",
		KRW: "won coreano, won coreani",
		USD: "dollaro americano, dollari americani",
	},
	around: "isola, isole, regno, repubblica, stato, di, del, della, delle",
};

const en: CurrencyWords = {
	countries: {
		AE: "Dubai, Abu Dhabi",
		BL: "Saint Barthélemy",
		CD: "Democratic Republic of the Congo, DRC, Zaire",
		CG: "Republic of the Congo",
		CI: "Ivory Coast",
		CV: "Cabo Verde",
		CZ: "Czech Republic",
		DO: "Santo Domingo",
		EG: "Sharm el Sheikh",
		ES: "Balearic Islands",
		FK: "Falklands",
		GB: "England, Great Britain, Scotland, Wales, Northern Ireland",
		ID: "Bali, Java, Lombok",
		KN: "Saint Kitts",
		LC: "Saint Lucia",
		MF: "Saint Martin",
		MO: "Macau",
		NL: "Holland",
		PF: "Tahiti, Bora Bora",
		PM: "Saint Pierre",
		PT: "Madeira, Azores",
		SH: "Saint Helena",
		SZ: "Swaziland",
		TL: "East Timor",
		TR: "Turkey",
		TZ: "Zanzibar",
		US: "United States of America, USA, Hawaii",
		VC: "Saint Vincent",
	},
	currencies: {
		CNY: "renminbi, RMB",
		EUR: "Europe, eurozone",
		GBP: "sterling",
		USD: "American",
	},
	around: "the, island, islands, kingdom, republic, state, of",
};

export const CURRENCY_WORDS: Record<Locale, CurrencyWords> = { it, en };
