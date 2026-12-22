import { describe, expect, it } from "vitest";

import { ICON_WORDS } from "./i18n/dictionaries/icons";
import {
	canonicalIcon,
	ICON_IDS,
	ICON_THEMES,
	isIconId,
	RETIRED_ICONS,
	searchIcons,
	SUGGESTED_ICONS,
} from "./icon-library";
import { resolveIcon } from "./icon-map";

/*
 * La libreria delle icone (#147). Un id sta scritto in `categories.icon`: se
 * sparisce, una categoria di chi usa l'app diventa un punto senza che niente
 * fallisca. L'elenco qui sotto è quello di prima della #147, copiato a mano
 * apposta: importarlo direbbe solo che la libreria è uguale a sé stessa.
 */
const BEFORE_147 = [
	"ArrowDownLeft", "ArrowDownToLine", "Award", "Baby", "Banknote", "BarChart2", "BarChart3", "Bitcoin", "BookOpen",
	"Briefcase", "Building2", "Car", "CircleDollarSign", "Cloud", "Coffee", "Coins", "CreditCard", "Dumbbell", "Fuel",
	"Gamepad2", "Gem", "Gift", "Globe", "GraduationCap", "HandCoins", "Handshake", "Headphones", "Heart", "HeartPulse",
	"Home", "KeyRound", "Landmark", "Laptop", "Layers", "LineChart", "Mail", "Music", "Newspaper", "PawPrint", "Percent",
	"PieChart", "PiggyBank", "Plane", "Play", "Radio", "Repeat", "Shield", "Shirt", "ShoppingBasket", "ShoppingCart",
	"Smartphone", "Smile", "Sparkles", "Stethoscope", "Sunrise", "Target", "TrendingUp", "Tv", "Umbrella", "Utensils",
	"UtensilsCrossed", "Vault", "Wifi", "Wrench", "Zap",
	// Gli obiettivi.
	"plane", "car", "home", "heart", "graduation-cap", "shield", "star", "trending-up",
];

describe("gli id", () => {
	it("quelli già scritti nel database restano validi, e hanno un disegno", () => {
		expect(BEFORE_147.filter((id) => !isIconId(id) || !resolveIcon(id))).toEqual([]);
	});

	it("ogni icona sta in un tema solo, e la colonna la contiene", () => {
		expect(ICON_IDS.filter((id, i) => ICON_IDS.indexOf(id) !== i)).toEqual([]);
		expect(ICON_IDS.filter((id) => id.length > 50)).toEqual([]);
		expect(ICON_IDS.length).toBe(Object.values(ICON_THEMES).flat().length);
	});

	it("due icone diverse non hanno lo stesso disegno", () => {
		const drawings = ICON_IDS.map((id) => resolveIcon(id));
		expect(drawings).not.toContain(null);
		expect(new Set(drawings).size).toBe(ICON_IDS.length);
	});

	it("un id ritirato non si offre, ma tiene il suo disegno", () => {
		for (const [id, twin] of Object.entries(RETIRED_ICONS)) {
			expect(ICON_IDS).not.toContain(id);
			expect(canonicalIcon(id)).toBe(twin);
			expect(resolveIcon(id)).not.toBe(resolveIcon(twin));
		}
	});

	it("ciò che non è un id si rifiuta, anche se è una proprietà di ogni oggetto", () => {
		for (const value of ["", "Aereo", "PLANE", "constructor", "__proto__", "toString", null, undefined, 7, {}]) {
			expect(isIconId(value), String(value)).toBe(false);
		}
		expect(resolveIcon("constructor")).toBeNull();
		expect(resolveIcon("toString")).toBeNull();
	});

	it("le proposte non si ripetono", () => {
		for (const [context, icons] of Object.entries(SUGGESTED_ICONS)) {
			expect(new Set<string>(icons).size, context).toBe(icons.length);
		}
	});
});

describe("le parole", () => {
	it.each(["it", "en"] as const)("in %s ogni nome è uno solo: due icone con lo stesso non si distinguono a voce", (locale) => {
		const labels = Object.values(ICON_WORDS[locale].icons).map((w) => w.label.toLowerCase());
		expect(labels.filter((l, i) => labels.indexOf(l) !== i)).toEqual([]);
		expect(Object.values(ICON_WORDS[locale].icons).filter((w) => !w.label.trim() || !w.keywords.trim())).toEqual([]);
	});

	it("nessuna icona ha le parole chiave dell'altra lingua", () => {
		const same = ICON_IDS.filter((id) => ICON_WORDS.it.icons[id].keywords === ICON_WORDS.en.icons[id].keywords);
		expect(same).toEqual([]);
	});
});

describe("la ricerca", () => {
	const find = (query: string, locale: "it" | "en" = "it") => searchIcons(query, ICON_WORDS[locale]);

	it("ignora maiuscole e accenti", () => {
		expect(find("caffe")[0]).toBe("Coffee");
		expect(find("CAFFÈ")[0]).toBe("Coffee");
	});

	it("prima il nome, poi le parole chiave", () => {
		// «Cane» è un nome; la zampa e l'osso lo hanno solo fra le parole.
		const dogs = find("cane");
		expect(dogs[0]).toBe("Dog");
		expect(dogs).toContain("PawPrint");
	});

	it("cerca nella lingua dell'app", () => {
		expect(find("dog", "en")[0]).toBe("Dog");
		expect(find("cane", "en")).toEqual([]);
		// Un termine inglese d'uso comune vale anche in italiano.
		expect(find("gym")).toEqual(["Dumbbell"]);
	});

	it("vuole l'inizio di una parola, non un pezzo qualunque", () => {
		// «ape» sta dentro «scarpe» e «terapeuta».
		expect(find("ape").filter((id) => id === "SportShoe" || id === "Brain")).toEqual([]);
	});

	it("con più parole le vuole tutte", () => {
		expect(find("pallone calcio")).toEqual(["Football"]);
	});

	it("trova il plurale, se nessun nome risponde", () => {
		expect(find("cani")).toEqual(expect.arrayContaining(["Dog", "PawPrint"]));
		expect(find("dogs", "en")).toContain("Dog");
		// E solo lui: la canna da pesca e le candele cominciano per «can».
		expect(find("cani")).not.toContain("FishingRod");
		expect(find("cani")).not.toContain("CandlestickChart");
	});

	it("con un nome trovato non aggiunge le parole simili", () => {
		// «corso» sta fra le parole del tocco di laurea.
		expect(find("corsa")).toContain("Running");
		expect(find("corsa")).not.toContain("GraduationCap");
	});

	it("dal nome di un tema arrivano le sue icone", () => {
		expect(find("sport")).toEqual(expect.arrayContaining([...ICON_THEMES.sport]));
	});

	it("vuota o senza risultati, non trova niente", () => {
		expect(find("")).toEqual([]);
		expect(find("  !? ")).toEqual([]);
		expect(find("xyzzy")).toEqual([]);
	});
});
