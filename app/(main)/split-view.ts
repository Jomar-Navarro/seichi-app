import { cookies } from "next/headers";
import { SIDEBAR_COOKIE, sidebarVisibleFromCookie } from "@/lib/sidebar";

/**
 * L'elenco e la pagina affiancati da 1280 (#261, D21): Conti con il conto,
 * Obiettivi con l'obiettivo (30h). Le misure e la domanda «si vede l'elenco?»
 * stanno qui una volta sola, o le due sezioni divergerebbero alla prima
 * modifica.
 *
 * Impostazioni resta fuori: si divide già da `lg:` e ha un contenitore suo.
 */

/**
 * Se l'elenco sta accanto alla pagina. Lo decide la barra laterale
 * (`SIDEBAR_COOKIE`): sul telefono il layout non legge niente e la pagina resta
 * quella di prima. Fra 1024 e 1279 l'elenco si legge e resta nascosto: il
 * cookie sa di `lg:`, non di `xl:`.
 */
export async function splitView(): Promise<boolean> {
	return sidebarVisibleFromCookie((await cookies()).get(SIDEBAR_COOKIE)?.value);
}

/**
 * Il layout: l'elenco a sinistra, la pagina a destra, nel contenitore delle
 * altre pagine (1440, centrato). Sotto 1280 è una colonna flex che non aggiunge
 * niente.
 */
export const SPLIT_LAYOUT =
	"flex flex-col flex-1 min-w-0 xl:flex-row xl:items-start xl:gap-12 xl:px-10 xl:pt-9 xl:pb-12 xl:max-w-360 xl:mx-auto xl:w-full";

/** La colonna dell'elenco, larga 400, solo da 1280. */
export const SPLIT_RAIL = "hidden xl:flex flex-col w-100 shrink-0";

/**
 * Il contenitore delle pagine (`stili.md`), con dentro **una colonna di lettura**
 * da 640 dal computer (30e): una pagina con poco contenuto, distesa, sembrava
 * vuota (v2 §14). Il `pb-36` del telefono è per la barra in basso, che da `lg:`
 * non c'è più.
 *
 * Da `xl:` padding, tetto e colonna li toglie: la pagina sta accanto
 * all'elenco nel contenitore del layout, e riempie lo spazio. `min-h-0!` batte
 * la regola di `.app-scale` su `min-h-dvh` (specificità 0,2,0), come in
 * Impostazioni.
 */
export const SPLIT_PAGE =
	"flex flex-col min-h-dvh px-5 pt-8 pb-36 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full xl:min-h-0! xl:p-0 xl:mx-0 xl:max-w-none";
export const SPLIT_COLUMN = "flex flex-col flex-1 w-full lg:max-w-160 lg:mx-auto xl:max-w-none xl:mx-0";
