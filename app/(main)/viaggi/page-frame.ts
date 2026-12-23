/**
 * Il contenitore delle pagine di Viaggi (`stili.md`): quello di ogni pagina, a tutta larghezza.
 *
 * Non sta accanto all'elenco come Conti e Obiettivi (D21): quella forma è per una pagina con
 * poco contenuto, e un viaggio ha i soldi, il grafico, le spese e i promemoria (#312). Stretto
 * accanto all'elenco, sul computer restava una colonna sola con l'elenco di un viaggio.
 */
export const TRIP_PAGE = "flex flex-col min-h-dvh px-5 pt-8 pb-36 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full";

/** L'elenco è corto: una colonna di lettura. */
export const TRIP_COLUMN = "flex flex-col flex-1 w-full lg:max-w-160 lg:mx-auto";

/** Le tappe (#320): la stessa colonna, finché accanto non c'è una mappa. */
export const TRIP_STOPS_COLUMN = `${TRIP_COLUMN} xl:has-data-trip-map:max-w-none`;
