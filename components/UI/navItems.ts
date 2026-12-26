import { Calculator, List } from "lucide-react";
import {
	ChartNoAxesCombinedIcon,
	HomeIcon,
	LandmarkIcon,
	PiggyBankIcon,
	PlaneIcon,
	SettingsIcon,
	TrendingUpIcon,
} from "@/lib/seichi-icons";

/**
 * Le pagine della navigazione (v2 §10, D11), in un posto solo per la barra in
 * basso e la barra laterale: stesso ordine, stessi nomi, stesse icone. Due
 * elenchi scritti a parte divergevano (fino alla 30b la barra laterale aveva i
 * pallini colorati e la barra in basso no).
 *
 * - `bar`: la voce sta anche nella barra in basso del telefono. Lì sono quattro
 *   più il «+» (Home, Movimenti, «+», Conti, Obiettivi): Investimenti e Analisi
 *   si aprono dalle loro card in home, Impostazioni dal menu del profilo, Viaggi
 *   da Conti, che resta la voce accesa (#305).
 *
 * Gli `href` restano in italiano: sono rotte, non testo. Il nome lo dà il
 * dizionario (`t.nav[key]`).
 */
export const NAV_ITEMS = [
	{ href: "/", icon: HomeIcon, key: "home", bar: true },
	{ href: "/transazioni", icon: List, key: "transactions", bar: true },
	{ href: "/conti", icon: LandmarkIcon, key: "accounts", bar: true },
	{ href: "/risparmi", icon: PiggyBankIcon, key: "goals", bar: true },
	{ href: "/investimenti", icon: TrendingUpIcon, key: "investments", bar: false },
	{ href: "/analisi", icon: ChartNoAxesCombinedIcon, key: "analytics", bar: false },
	{ href: "/pianifica", icon: Calculator, key: "plan", bar: false },
	{ href: "/viaggi", icon: PlaneIcon, key: "trips", bar: false },
	{ href: "/impostazioni", icon: SettingsIcon, key: "settings", bar: false },
] as const;

/**
 * Se la voce `href` descrive la pagina in `pathname`.
 *
 * Per PREFISSO, fermo al confine di segmento (`href + "/"`): così
 * `/impostazioni/categorie` accende Impostazioni e `/conti/<id>` accende Conti,
 * ma una futura `/transazioni-ricorrenti` non accenderebbe Movimenti. La home
 * vale solo esatta, perché `/` è prefisso di tutto.
 */
export function isNavActive(pathname: string, href: string) {
	if (href === "/") return pathname === "/";
	return pathname === href || pathname.startsWith(`${href}/`);
}
