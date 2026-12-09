/**
 * Il contenitore delle pagine (`stili.md`), con dentro **una colonna di lettura**
 * da 640 dal computer (30e, scheda §6): Conti ha poco contenuto, e una pagina
 * larga con il saldo in una colonna e tre righe nell'altra sembrava vuota (v2
 * §14). Lo usa anche il dettaglio di un conto (`[id]`). Il `pb-36` del telefono è per la
 * barra in basso, che da `lg:` non c'è più.
 *
 * Da `xl:` padding, tetto e colonna li toglie: la pagina sta accanto alla
 * lista nel contenitore del layout (#261), e riempie lo spazio. `min-h-0!`
 * batte la regola di `.app-scale` su `min-h-dvh` (specificità 0,2,0), come
 * in Impostazioni.
 */
export const CONTI_PAGE = "flex flex-col min-h-dvh px-5 pt-8 pb-36 lg:px-10 lg:pt-9 lg:pb-12 lg:max-w-360 lg:mx-auto lg:w-full xl:min-h-0! xl:p-0 xl:mx-0 xl:max-w-none";
export const CONTI_COLUMN = "flex flex-col flex-1 w-full lg:max-w-160 lg:mx-auto xl:max-w-none xl:mx-0";
