/**
 * Il contenitore di una sottopagina di Impostazioni, in un posto solo.
 *
 * Sul telefono e sul tablet è quello di sempre: una colonna alta almeno lo
 * schermo, `pb-34` per la `BottomNav` fissa, da `lg:` larga 672 al centro.
 *
 * Da `xl:` la sottopagina sta nel pannello a destra dell'elenco (#261, D21):
 * il padding e il tetto li dà il layout di Impostazioni, il contenuto riempie
 * lo spazio accanto all'elenco, e l'altezza è quella del contenuto. (Il primo
 * giro lo fermava a 560: a 3440 Jomar l'ha visto vuoto.) Così «Aggiungi ricorrente» e
 * il «Continua» di Importa seguono ciò che confermano, invece di restare in
 * fondo alla finestra dietro uno spaziatore (D18).
 *
 * ⚠️ `xl:min-h-0!` con il punto esclamativo: `.app-scale .min-h-dvh` in
 * `globals.css` (lo zoom, D22) ha due classi di specificità e batterebbe
 * l'utility.
 */
export const SETTINGS_SUBPAGE =
	"flex flex-col min-h-dvh px-5 pt-7 pb-34 lg:max-w-2xl lg:mx-auto lg:w-full xl:min-h-0! xl:p-0 xl:mx-0 xl:max-w-none";

