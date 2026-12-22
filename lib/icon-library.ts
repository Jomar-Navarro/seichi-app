/**
 * La libreria delle icone di categorie e obiettivi (#147): solo ID, nessun
 * componente. La leggono anche le server action, che così controllano un id
 * senza importare duecento disegni.
 *
 *   · i disegni stanno in `lib/icon-map.ts`;
 *   · le parole (nome e parole chiave) in `lib/i18n/dictionaries/icons.ts`.
 *
 * ⚠️ Un id finisce in `categories.icon`, cioè nel database: è NOSTRO, e non il
 * nome dell'export di Lucide, che cambia fra le versioni (`Bike` oggi è un alias
 * di `PersonCycling`). Se Lucide rinomina un'icona cambia l'import in
 * `icon-map.ts`, non il dato. Per lo stesso motivo un id non si toglie: si
 * sposta fra i `RETIRED_ICONS`.
 */

/** Le icone che il selettore offre, per tema e nell'ordine in cui si mostrano. */
export const ICON_THEMES = {
	casa: [
		"Home", "KeyRound", "Sofa", "Bed", "Bath", "WashingMachine", "Refrigerator", "Heater", "Lightbulb",
		"Zap", "Droplet", "Flame", "Wrench", "Hammer", "PaintRoller", "Broom", "PlantPot",
	],
	cibo: [
		"ShoppingCart", "ShoppingBasket", "Utensils", "Coffee", "Croissant", "Pizza", "Hamburger", "Soup",
		"BowlChopsticks", "Salad", "ChefHat", "Apple", "Fish", "Beef", "IceCream", "Cookie", "Wine", "Beer", "Cocktail",
	],
	trasporti: [
		"Car", "Fuel", "EvCharger", "Parking", "Bus", "Train", "Tram", "Taxi", "Motorbike", "Scooter", "Bicycle",
		"Truck", "Ship",
	],
	salute: [
		"HeartPulse", "Stethoscope", "Pill", "Syringe", "Bandage", "Hospital", "TestTube", "Toothbrush", "Brain",
		"Glasses", "Wheelchair", "Scissors", "Perfume", "Cigarette",
	],
	sport: [
		"Dumbbell", "Football", "Basketball", "Volleyball", "TennisBall", "Shuttlecock", "BoxingGlove", "Running",
		"Swimming", "IceSkate", "SportShoe", "Trophy",
	],
	svago: [
		"Smile", "Music", "Gamepad2", "Play", "Clapperboard", "Popcorn", "Ticket", "Drama", "Palette", "Guitar",
		"Mic", "Camera", "Puzzle", "Dice", "FishingRod",
	],
	viaggi: [
		"Plane", "Globe", "Luggage", "Map", "Compass", "Backpack", "Hotel", "Tent", "Caravan", "PalmTree",
		"Parasol", "MountainSnow", "Sunrise",
	],
	animali: ["PawPrint", "Dog", "Cat", "Bird", "Rabbit", "Turtle", "Bone"],
	famiglia: ["Baby", "Users", "Couple", "ToyBrick", "RockingChair", "Heart", "HandHeart", "Church"],
	lavoro: [
		"Briefcase", "Handshake", "GraduationCap", "School", "BookOpen", "Newspaper", "Pencil", "Calculator",
		"Languages", "Presentation", "Building", "Store", "Tractor", "Gavel", "FileText",
	],
	tecnologia: [
		"Smartphone", "Phone", "Laptop", "Monitor", "Tv", "Headphones", "Radio", "Wifi", "Cloud", "Mail", "Code", "Bot",
	],
	abbigliamento: ["Shirt", "Jacket", "Handbag", "ShoppingBag", "Hat", "Watch", "Gem"],
	finanza: [
		"Wallet", "Banknote", "Coins", "CircleDollarSign", "HandCoins", "PiggyBank", "Vault", "CreditCard", "Receipt",
		"Percent", "Euro", "Bitcoin", "Landmark", "TrendingUp", "LineChart", "BarChart2", "CandlestickChart",
		"PieChart", "Layers", "Shield", "Umbrella", "Scale", "Contract", "ArrowDownLeft", "ArrowDownToLine", "Repeat",
	],
	eventi: ["Gift", "PartyPopper", "Cake", "Balloon", "Rose", "CalendarHeart", "ChristmasTree", "Sparkles"],
	altro: [
		"Star", "Award", "Target", "Flag", "Tag", "Package", "Bell", "Leaf", "Recycle", "Sun", "Snowflake", "Rocket",
		"Lock", "LifeBuoy",
	],
} as const;

export type IconTheme = keyof typeof ICON_THEMES;
export type IconId = (typeof ICON_THEMES)[IconTheme][number];

/**
 * Id validi che il selettore non offre più, con l'icona che nella griglia ha
 * quasi lo stesso disegno. Una categoria che ne ha uno lo tiene, col disegno di
 * sempre, finché non se ne sceglie un altro.
 */
export const RETIRED_ICONS = {
	UtensilsCrossed: "Utensils",
	Building2: "Landmark",
	BarChart3: "BarChart2",
} as const satisfies Record<string, IconId>;

/** Gli id con cui sono nati gli obiettivi: sono scritti nel database, e restano validi. */
const ALIASES = {
	plane: "Plane",
	car: "Car",
	home: "Home",
	heart: "Heart",
	"graduation-cap": "GraduationCap",
	shield: "Shield",
	star: "Star",
	"trending-up": "TrendingUp",
} as const satisfies Record<string, IconId>;

export const ICON_THEME_IDS = Object.keys(ICON_THEMES) as IconTheme[];
export const ICON_IDS: readonly IconId[] = ICON_THEME_IDS.flatMap((theme) => [...ICON_THEMES[theme]]);

const OFFERED = new Set<string>(ICON_IDS);

/**
 * L'id della libreria per un valore del database, o `null` se non lo conosce.
 * Un id ritirato diventa quello che gli somiglia: serve a dirne il nome e a
 * segnarlo come scelto, non a disegnarlo (`resolveIcon`).
 *
 * `Object.hasOwn` e non `in`: il valore arriva da fuori, e `"constructor"` è in
 * ogni oggetto.
 */
export function canonicalIcon(value: unknown): IconId | null {
	if (typeof value !== "string") return null;
	if (OFFERED.has(value)) return value as IconId;
	if (Object.hasOwn(ALIASES, value)) return ALIASES[value as keyof typeof ALIASES];
	if (Object.hasOwn(RETIRED_ICONS, value)) return RETIRED_ICONS[value as keyof typeof RETIRED_ICONS];
	return null;
}

/** Un id che si mostra ancora, col suo disegno, e che non si propone più. */
export function isRetiredIcon(value: string): boolean {
	return Object.hasOwn(RETIRED_ICONS, value);
}

/** Il controllo delle server action: una POST diretta può mandare qualunque stringa. */
export function isIconId(value: unknown): value is string {
	return canonicalIcon(value) !== null;
}

/**
 * Le icone che i pannelli propongono prima di aprire la libreria intera: il caso
 * comune resta a un tocco. La prima è quella di una categoria nuova.
 */
export const SUGGESTED_ICONS = {
	entrata: [
		"Briefcase", "Banknote", "Landmark", "Award", "Gift", "Coins", "TrendingUp", "ArrowDownToLine", "HandCoins",
		"Percent", "Handshake", "CircleDollarSign",
	],
	spesa: [
		"ShoppingCart", "ShoppingBasket", "Utensils", "Car", "Home", "Zap", "Shirt", "HeartPulse", "GraduationCap",
		"Wifi", "Fuel", "Baby", "PawPrint", "Coffee", "Wrench", "Stethoscope",
	],
	investimento: [
		"TrendingUp", "LineChart", "Landmark", "Bitcoin", "Building", "PieChart", "Layers", "Coins", "BarChart2",
		"Vault", "Globe", "Percent", "CircleDollarSign",
	],
	risparmio: [
		"PiggyBank", "Shield", "Plane", "Home", "GraduationCap", "Heart", "Gem", "Target", "Baby", "Car", "Umbrella",
		"Sunrise", "Sparkles",
	],
	abbonamento: [
		"Repeat", "Tv", "Music", "Smartphone", "Cloud", "Newspaper", "Dumbbell", "Wifi", "Gamepad2", "BookOpen",
		"Mail", "CreditCard", "Radio", "Headphones",
	],
	/** Gli otto di sempre, poi quelli dei risparmi. */
	obiettivo: [
		"Plane", "Car", "Home", "Heart", "GraduationCap", "Shield", "Star", "TrendingUp", "PiggyBank", "Gem",
		"Target", "Baby", "Umbrella", "Sunrise", "Sparkles",
	],
} as const satisfies Record<string, readonly IconId[]>;

export type IconContext = keyof typeof SUGGESTED_ICONS;

/** Le parole di un'icona: il nome del DISEGNO, e ciò che si può cercare per trovarlo. */
export interface IconWords {
	label: string;
	/** Separate da virgole. Non ripetono il nome, che si cerca già. */
	keywords: string;
}

export interface IconDictionary {
	themes: Record<IconTheme, string>;
	icons: Record<IconId, IconWords>;
}

/** Minuscole, senza accenti, e solo parole: «Caffè, bar» → «caffe bar». */
function normalize(text: string): string {
	return text
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.replace(/[^\p{L}\p{N}]+/gu, " ")
		.trim();
}

/**
 * Le icone che rispondono a una ricerca: prima quelle trovate dal nome, poi
 * dalle parole chiave, poi dal tema («sport» le trova tutte).
 *
 * Ogni parola cercata deve essere l'INIZIO di una parola dell'icona. Un pezzo
 * qualunque farebbe rumore: «ape» troverebbe le scarpe.
 *
 * Se nessun NOME risponde si aggiungono le parole che differiscono solo
 * nell'ultima lettera, che in italiano e in inglese è di solito il numero:
 * «cani» trova il cane, «dogs» il dog. Con un nome trovato no, o «corsa»
 * porterebbe con sé ogni «corso». E solo l'ultima lettera: con ogni parola che
 * comincia per «can» arriverebbe la canna da pesca.
 */
export function searchIcons(query: string, words: IconDictionary): IconId[] {
	const tokens = normalize(query).split(" ").filter(Boolean);
	if (tokens.length === 0) return [];
	const [byName, ...others] = matchIcons(tokens, words, startsWith);
	const found = [...byName, ...others.flat()];
	if (byName.length > 0) return found;
	const similar = matchIcons(tokens, words, (word, token) => startsWith(word, token) || sameButLast(word, token));
	return [...new Set([...found, ...similar.flat()])];
}

type WordMatch = (word: string, token: string) => boolean;

const startsWith: WordMatch = (word, token) => word.startsWith(token);
const sameButLast: WordMatch = (word, token) =>
	token.length >= 4 && word.startsWith(token.slice(0, -1)) && word.length <= token.length;

/** Le icone trovate dal nome, quelle dalle parole chiave, quelle dal tema. */
function matchIcons(tokens: string[], words: IconDictionary, matches: WordMatch): [IconId[], IconId[], IconId[]] {
	const ranked: [IconId[], IconId[], IconId[]] = [[], [], []];
	for (const theme of ICON_THEME_IDS) {
		for (const id of ICON_THEMES[theme]) {
			const { label, keywords } = words.icons[id];
			// Dal campo più stretto al più largo: vince il primo che basta da solo.
			const fields = [label, `${label} ${keywords}`, `${label} ${keywords} ${words.themes[theme]}`];
			const rank = fields.findIndex((field) => {
				const fieldWords = normalize(field).split(" ");
				return tokens.every((token) => fieldWords.some((word) => matches(word, token)));
			});
			if (rank !== -1) ranked[rank].push(id);
		}
	}
	return ranked;
}
