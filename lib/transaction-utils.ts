import {
	capitalize,
	formatDate as formatDateIntl,
	formatMoney,
	parseDate,
	relativeDayLabel,
} from "@/lib/i18n/format";
import type { Locale } from "@/lib/i18n/config";
import { daysBetweenISO } from "@/lib/dates";

/**
 * Quante righe per pagina nella lista movimenti (#9).
 *
 * ⚠️ Sta QUI e non accanto a `getTransactions()` per un motivo che il
 * compilatore non spiega e la build sì: da un file `"use server"` si possono
 * esportare **solo funzioni async**. Una costante esportata da lì fa fallire
 * `next build` con *"Only async functions are allowed to be exported in a
 * 'use server' file"* — e né `tsc` né il lint la vedono.
 *
 * Serve a DUE punti che devono restare d'accordo: la server action, che per
 * sapere se esiste una pagina successiva ne chiede una in più, e la pagina, che
 * decide quante chiederne. Se divergessero, il sintomo sarebbe un pulsante
 * "carica altri" che non carica niente — o che sparisce con righe ancora da
 * mostrare.
 */
export const TRANSACTIONS_PAGE_SIZE = 50;

/**
 * Quante righe può guardare la RICERCA (#9).
 *
 * La ricerca non è paginata — filtra lato client su categoria, note e nome
 * conto, che stanno su altre tabelle — quindi carica il periodo intero. Senza un
 * tetto quello è un `select` illimitato, e **PostgREST ne ha uno suo**: su
 * questo progetto *Settings → Data API → Max rows* vale **1000**. Superato,
 * l'API tronca **senza dire niente**: la ricerca guarderebbe le prime mille
 * righe e dichiarerebbe "nessun movimento" per una che sta alla millesima
 * seconda.
 *
 * ⚠️ Il tetto qui è DELIBERATAMENTE più basso di quello di PostgREST, e non per
 * prudenza: `getTransactions` scopre se c'è dell'altro chiedendo **una riga in
 * più**, e a ridosso del limite esterno quella riga verrebbe tagliata insieme
 * alle altre — `hasMore` risulterebbe falso proprio nel caso in cui deve essere
 * vero. Il meccanismo che rende visibile il troncamento si romperebbe
 * esattamente dove serve.
 *
 * Il troncamento resta possibile, ma **smette di essere silenzioso**: la pagina
 * dice che ha guardato le prime N e invita a restringere il periodo. È la regola
 * della 17a — un numero (o una lista) sbagliato che sembra giusto è peggio di
 * uno dichiarato incompleto.
 */
export const SEARCH_SCAN_LIMIT = 500;

/**
 * Le finestre temporali del filtro movimenti.
 *
 * ⚠️ Sta qui e non dentro `Filterbar` perché ha un SECONDO lettore: l'export
 * (Fase 23a) valida con questo elenco il parametro che arriva dalla query
 * string. Scritta a mano due volte, la lista sarebbe la terza occasione di
 * divergere in questo file — dopo `categoryTypeFor`, che è nato proprio così.
 *
 * ⚠️ E la validazione all'ingresso dell'export non è cerimonia: su un periodo che
 * non riconosce `periodWindow()` non filtra. Una lista lo mostrerebbe nel chip;
 * un file scaricato direbbe un periodo nel nome e ne conterrebbe un altro.
 *
 * «7d», «mese» e «anno» sono le finestre di Analisi e della home (D14): le parti
 * del flusso aprono Movimenti filtrato su un tipo e su quel periodo, e le righe
 * che si vedono devono sommare il numero appena toccato. «30 giorni» non lo
 * farebbe: il 24 novembre comprende una settimana di ottobre.
 */
export const TRANSACTION_PERIODS = ["7d", "30d", "mese", "3m", "anno", "tutto"] as const;

export type TransactionPeriod = (typeof TRANSACTION_PERIODS)[number];

/**
 * Da quando a quando va un periodo: `from` compreso, `to` escluso, `null` dove
 * non c'è un confine.
 *
 * ⚠️ La leggono la lista dei movimenti e `getAnalyticsData()`, ed è il punto:
 * scritta due volte, i «7 giorni» di Movimenti erano otto giorni di calendario
 * (partivano da sette giorni fa) e quelli di Analisi sette. Nessuno se n'era
 * accorto finché un numero di Analisi non è diventato la porta di quella lista
 * (30j).
 *
 * Le finestre che Analisi mostra sono chiuse anche in fondo: un movimento datato
 * la settimana prossima non è negli «ultimi 7 giorni», né il suo numero lo
 * conta. «30d» e «3m» restano aperte: lì un movimento futuro si vede, e nessun
 * numero le prende a riferimento.
 *
 * `now` è l'orologio del processo (UTC su Vercel), come per i mesi della home:
 * fra mezzanotte e le 2 il giorno è ancora quello prima, nelle due schermate.
 */
export function periodWindow(periodo: string | undefined, now: Date): { from: Date | null; to: Date | null } {
	const [y, m, d] = [now.getFullYear(), now.getMonth(), now.getDate()];
	switch (periodo) {
		case "7d":
			return { from: new Date(y, m, d - 6), to: new Date(y, m, d + 1) };
		case "mese":
			return { from: new Date(y, m, 1), to: new Date(y, m + 1, 1) };
		case "anno":
			return { from: new Date(y, 0, 1), to: new Date(y + 1, 0, 1) };
		case "30d":
			return { from: new Date(y, m, d - 30), to: null };
		case "3m":
			return { from: new Date(y, m - 3, d), to: null };
		default:
			return { from: null, to: null };
	}
}

/**
 * Di quale TIPO sono le categorie che un movimento di questo tipo può usare.
 *
 * Coincide col tipo del movimento per tutti tranne uno: un `disinvestimento` usa
 * le categorie dell'INVESTIMENTO che liquida — vendi "ETF", non "disinvestimento
 * ETF" — o le due righe non si compenserebbero sulla stessa posizione, che è
 * l'intero scopo della #52. `categories_type_check` infatti non ammette
 * `disinvestimento`.
 *
 * ⚠️ Serve in TRE punti — il form transazione, l'anteprima dell'import e il
 * filtro della lista movimenti — e nei primi due era scritta a mano. Il terzo è
 * quello che ha reso visibile il problema: senza, filtrando per
 * "Disinvestimenti" la tendina categoria si svuotava, perché cercava categorie
 * di un tipo che non può esistere. È la "migrazione a campione" che questo
 * progetto documenta dalla Fase 18 — una regola applicata dove ci si è pensato
 * e non dove serviva.
 *
 * ⚠️ `trasferimento` NON è qui, e la differenza è sostanziale: quello la
 * categoria non ce l'ha affatto (un CHECK la vieta), quindi non c'è un tipo da
 * restituire. Chi lo gestisce lo fa a monte, non chiedendo categorie affatto.
 */
export function categoryTypeFor(transactionType: string): string {
	return transactionType === "disinvestimento" ? "investimento" : transactionType;
}

/**
 * I tre gruppi del primo passo del pannello (30d, scheda §3), con gli stessi
 * nomi della home: i primi tre cambiano il flusso del mese, i secondi tre sono
 * «Messi da parte», il trasferimento sposta denaro e basta.
 *
 * ⚠️ Ogni tipo di `TRANSACTION_TYPES` sta in un gruppo, una volta sola: lo
 * controlla un test. Un ottavo tipo dimenticato qui sparirebbe dal pannello
 * senza un errore.
 */
export const TYPE_GROUPS = [
	{ key: "flow", types: ["spesa", "entrata", "abbonamento"] },
	{ key: "setAside", types: ["risparmio", "investimento", "disinvestimento"] },
	{ key: "between", types: ["trasferimento"] },
] as const;

export const TIPO_COLOR: Record<string, string> = {
	entrata:      "var(--color-midori)",
	spesa:        "var(--color-aka)",
	risparmio:    "var(--color-kin)",
	investimento: "var(--color-ao)",
	// ⚠️ Stesso blu dell'investimento: il colore nomina il DOMINIO, non la
	// direzione, che la portano il segno e l'icona. Vedi `TRANSACTION_TYPES`.
	disinvestimento: "var(--color-ao)",
	abbonamento:  "var(--color-murasaki)",
	// Neutro: vedi la nota su `TRANSACTION_TYPES` in `types/index.ts`. Un
	// trasferimento non afferma nulla sul denaro, si limita a spostarlo.
	trasferimento: "var(--color-kiri)",
};

/**
 * Gli stessi ruoli di TIPO_COLOR, ma per il TESTO.
 *
 * TIPO_COLOR resta per riempimenti, pastiglie e icone, dove l'accento pieno
 * serve a risaltare. Per gli importi serve invece leggibilità: in tema chiaro
 * gli accenti stanno sotto la soglia WCAG AA, e "spesa" e "risparmio"
 * (#b47358 e #ae8b49) sono per giunta quasi lo stesso marrone — proprio i due
 * numeri che non devono mai essere confusi.
 */
export const TIPO_INK: Record<string, string> = {
	entrata:      "var(--ink-midori)",
	spesa:        "var(--ink-aka)",
	risparmio:    "var(--ink-kin)",
	investimento: "var(--ink-ao)",
	disinvestimento: "var(--ink-ao)",
	abbonamento:  "var(--ink-murasaki)",
	/*
	 * ⚠️ `--text-primary` e non `--ink-kiri`, ed è l'unico inchiostro che non
	 * corrisponde al proprio accento.
	 *
	 * `--ink-kiri` è il neutro di RIPIEGO — serve a dire "questa cosa non ha un
	 * tipo" (una categoria senza tipo, la sesta fetta dei grafici) e per farlo è
	 * volutamente più spento del testo intorno. Un trasferimento invece un tipo
	 * ce l'ha eccome: è una scelta esplicita dell'utente, e il suo importo è una
	 * cifra come le altre. Smorzarlo lo farebbe leggere come un dato incompleto.
	 *
	 * È lo stesso ragionamento con cui la 20a ha reso NEUTRO — non spento —
	 * l'importo del saldo nel carosello della home.
	 */
	trasferimento: "var(--text-primary)",
};

/*
 * `TIPO_LABEL` stava qui e dalla Fase 19 non esiste più: le etichette dei tipi
 * vivono in `t.types` (plurale, "Entrate") e `t.typesSingular` ("Entrata").
 * Questo modulo distribuisce colori e aritmetica delle date — cose che non
 * cambiano con la lingua — e teneva accanto le uniche tre stringhe che invece
 * cambiavano. Stessa separazione applicata a `lib/password.ts`, `lib/budget.ts`
 * e `lib/recurring.ts`.
 *
 * Anche `numberFormatter` è sparito: era un `Intl.NumberFormat("it-IT")`
 * costruito all'import, quindi impossibile da spostare su un altro locale.
 * Al suo posto `formatMoney`/`formatNumber` in `lib/i18n/format.ts`.
 */

/**
 * "Oggi", "Ieri", oppure la data — per le righe delle liste.
 *
 * Le due parole non stanno nel dizionario: `Intl.RelativeTimeFormat` con
 * `numeric: "auto"` le produce in qualsiasi lingua, ed è la stessa via già usata
 * da `formatRelativeTime` per le notifiche. Due voci in meno da tradurre a mano,
 * e nessun rischio che "Ieri" e "ieri" divergano fra i due punti dell'app che
 * le mostrano.
 *
 * ⚠️ L'oggi arriva dal chiamante (`useClientToday()`), mai da `new Date()`: un
 * client component si rende anche sul server, che è in UTC. A Roma dopo
 * mezzanotte il server scriveva «Oggi» dove il browser scriveva «Ieri», e
 * l'idratazione falliva. Senza (`null`, sul server) c'è la data, vera ovunque.
 */
export function formatDate(iso: string, locale: Locale, today: string | null): string {
	if (today) {
		const daysAgo = daysBetweenISO(iso.slice(0, 10), today);
		if (daysAgo === 0 || daysAgo === 1) return capitalize(relativeDayLabel(-daysAgo, locale));
	}
	return formatDateIntl(parseDate(iso), locale);
}

/**
 * La freccia fra origine e destinazione: "Corrente → Revolut".
 *
 * Sta qui e non nei dizionari per la stessa ragione del meno tipografico di
 * `formatAmount`: è una convenzione di Seichi, non una parola. Tradurla non
 * significherebbe nulla in nessuna delle due lingue, e averla in un posto solo
 * evita che la lista e il form disegnino la direzione in due modi diversi.
 */
export const DIRECTION_ARROW = "→";

/**
 * Il sottotitolo di una riga di movimento (D9): la nota, e dopo la nota la
 * destinazione, se il denaro si è spostato; senza nota la destinazione da sola,
 * o il conto da cui il denaro è partito. `undefined` = la riga ha una linea sola.
 *
 * ⚠️ La destinazione di un risparmio o di un investimento si dice sempre (20b):
 * quel movimento SPOSTA denaro, e senza scriverlo la riga sembra identica a uno
 * che non lo sposta, mentre i due lasciano saldi diversi.
 *
 * Il conto di partenza solo guardando tutti i conti: con un conto davanti lo
 * direbbe a ogni riga uguale. I conti di un trasferimento li dice già il titolo.
 * Un nome che manca (i conti non sono arrivati) si tace.
 */
export function movementDetail(
	tx: { type: string; account_id: string; to_account_id: string | null; notes: string | null },
	accountName: ReadonlyMap<string, string>,
	viewedAccountId?: string | null,
): string | undefined {
	const isTransfer = tx.type === "trasferimento";
	const toName = tx.to_account_id ? accountName.get(tx.to_account_id) : undefined;
	const destination = !isTransfer && toName ? `${DIRECTION_ARROW} ${toName}` : undefined;
	if (tx.notes) return destination ? `${tx.notes} · ${destination}` : tx.notes;
	return destination ?? (isTransfer || viewedAccountId ? undefined : accountName.get(tx.account_id));
}

/** `null` = nessun segno: il movimento non entra né esce. */
export type AmountSign = "+" | "−" | null;

/**
 * Il segno di un movimento dipende da CHI lo guarda.
 *
 * Fino alla 20a la regola stava in una riga (`type === "entrata" ? "+" : "−"`)
 * perché ogni movimento aveva un solo conto e quindi un solo punto di vista.
 * Con i trasferimenti non è più vero: **la stessa riga toglie denaro a un conto
 * e lo dà a un altro**, e affermare che "esce" sarebbe vero solo per metà.
 *
 * Due letture, e sono due domande diverse:
 *
 * - **senza conto selezionato** la lista è il diario di ciò che hai FATTO. Un
 *   trasferimento resta senza segno: non c'è un riferimento rispetto a cui
 *   dirlo, ed è la stessa ragione per cui la sua icona non ha una direzione
 *   dominante.
 * - **con un conto davanti** la lista è il suo ESTRATTO CONTO, e deve
 *   riconciliare col saldo che `/conti` mostra tre tap più in là. Il denaro che
 *   arriva è `+`, quello che parte è `−`, qualunque sia il tipo che lo porta.
 *
 * ⚠️ `disinvestimento` sta accanto a `entrata` nell'ultima riga, e le due cose
 * restano diverse ovunque altro: un'entrata è reddito ed entra nel Flusso, una
 * vendita è capitale proprio che rientra e nel Flusso non ci entra. Qui
 * coincidono perché la domanda è una sola — *questo denaro si aggiunge al
 * conto?* — e per entrambe la risposta è sì. È la stessa coincidenza, per lo
 * stesso motivo, che le mette insieme in `account_balances` (20260817).
 *
 * ⚠️ Il ramo della destinazione viene PRIMA del tipo, e l'ordine è la sostanza:
 * un `risparmio` di 200 € dal Corrente al Libretto è `−` guardando il Corrente e
 * `+` guardando il Libretto. Mettendo prima il tipo, il Libretto mostrerebbe
 * "− € 200" per denaro che vi è appena entrato — una riga che contraddice il
 * saldo scritto sopra di essa.
 */
export function amountSign(
	tx: { type: string; account_id: string; to_account_id: string | null },
	viewedAccountId?: string | null,
): AmountSign {
	if (viewedAccountId && tx.to_account_id === viewedAccountId) return "+";
	if (tx.type === "trasferimento") return viewedAccountId ? "−" : null;
	return tx.type === "entrata" || tx.type === "disinvestimento" ? "+" : "−";
}

/**
 * Importo firmato: "+ € 1.234,00", "− € 12,50", oppure "€ 100,00" senza segno.
 *
 * Il segno è tipografico (U+2212 per il meno) e resta fuori da `Intl`: fa parte
 * della convenzione di Seichi, come il simbolo davanti al numero. Arriva già
 * deciso da `amountSign()` invece di essere ricavato qui dal tipo, perché
 * dedurlo richiede di sapere quale conto si sta guardando — un'informazione che
 * appartiene alla schermata, non al formattatore.
 */
export function formatAmount(amount: number, sign: AmountSign, locale: Locale, currency: string): string {
	const money = formatMoney(Math.abs(amount), {
		locale,
		currency,
		decimals: 2,
	});
	return sign ? `${sign} ${money}` : money;
}

/**
 * Il segno di un numero che può essere sopra o sotto lo zero: il flusso, una
 * differenza. Lo zero non ne ha: «+ € 0,00» direbbe che qualcosa è cresciuto.
 */
export function signOf(value: number): AmountSign {
	return value > 0 ? "+" : value < 0 ? "−" : null;
}

/**
 * Il saldo di un conto (30e): neutro, con il «−» tipografico davanti al simbolo
 * quando è negativo, come ogni altro importo di Seichi (v2 §5). `formatMoney`
 * da solo scriveva «€ -12,40», col trattino di `Intl` dopo il simbolo, accanto
 * al «− € 12,40» del vetro della stessa pagina.
 */
export function formatBalance(amount: number, locale: Locale, currency: string): string {
	return formatAmount(amount, amount < 0 ? "−" : null, locale, currency);
}
