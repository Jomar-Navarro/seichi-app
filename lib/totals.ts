/**
 * Che cosa sono «uscite» e «flusso», in un posto solo.
 *
 * Due forme di ingresso per la stessa definizione: i TOTALI PER TIPO già
 * aggregati da `dashboard_totals()` (la home, il coach) e le RIGHE di
 * transazione (`totaliDaRighe()`, `/analisi`), che passano dalle stesse due
 * funzioni. Fino alla 30j le righe avevano una somma loro, `sommaUscite()` in
 * `app/(main)/action.ts`, che univa spese e abbonamenti.
 *
 * ⚠️ Perché in `lib/` e non accanto a `getDashboardTotals()`: da un file
 * `"use server"` si possono esportare **solo funzioni async**. Una funzione
 * sincrona lì fa fallire `next build` con *"Only async functions are allowed to
 * be exported"*, e né `tsc` né il lint lo vedono — la stessa trappola già
 * registrata per `TRANSACTIONS_PAGE_SIZE` nella 21c.
 *
 * ⚠️ Uscite sono `spesa` e `abbonamento`, non «tutto ciò che non è entrata».
 * `/analisi` sommava così, quindi anche `risparmio` e `investimento`: con i conti
 * quel denaro è ancora tuo, solo altrove, e contarlo come uscita lo fa sembrare
 * speso. Finché la home aveva la stessa formula non si vedeva; quando la 20a
 * l'ha corretta lì, le due schermate hanno dato due flussi per lo stesso mese.
 */

/**
 * Le USCITE di un periodo: spese variabili **più** abbonamenti.
 *
 * ⚠️ Gli abbonamenti ci sono, e non è un dettaglio: affitto e utenze sono
 * categorie `abbonamento`, quindi un totale che li ignora dice «ti restano X»
 * mentre X deve ancora uscire. È la regola della 17a — *"spese variabili", mai
 * "spese totali"* — e la ragione per cui il sottotitolo della home dice
 * "uscite" e non "spese".
 */
export function usciteDaTotali(spese: number, abbonamenti: number): number {
	return spese + abbonamenti;
}

/**
 * Il FLUSSO di un periodo: entrate − uscite.
 *
 * ⚠️ Risparmi e investimenti NON si sottraggono. Investire e risparmiare non è
 * *consumare*, è **spostare**: con i conti quel denaro è ancora tuo, solo
 * altrove, e sottrarlo lo farebbe sembrare speso — la premessa dell'intera Fase
 * 20a, quella per cui `saldoTotale` è stato cancellato dalla home.
 */
export function flussoDaTotali(
	entrate: number,
	spese: number,
	abbonamenti: number,
): number {
	// Al centesimo: 300,30 − (100,10 + 200,20) fa −5,7e-14, e la home scriveva
	// «− € 0,00» in rosso sotto un mese in pari.
	return alCentesimo(entrate - usciteDaTotali(spese, abbonamenti));
}

/** Le tre parti del flusso (D14), con ciò che se ne ricava. */
export interface FlowTotals {
	entrate: number;
	spese: number;
	abbonamenti: number;
	/** spese + abbonamenti. */
	uscite: number;
	flusso: number;
}

/**
 * Le parti del flusso, e il flusso, da righe di transazione (30j).
 *
 * Le parti sono tre e non due perché `/analisi` le mostra separate, come la home
 * (D14), e il KPI, il confronto e il grafico devono muoversi insieme: vengono
 * tutti da qui. Ogni altro tipo (risparmio, investimento, trasferimento,
 * disinvestimento) non conta: è denaro spostato.
 */
export function totaliDaRighe(rows: readonly { type: string; amount: number }[]): FlowTotals {
	const somma = (tipo: string) =>
		alCentesimo(rows.reduce((acc, r) => (r.type === tipo ? acc + r.amount : acc), 0));
	const entrate = somma("entrata");
	const spese = somma("spesa");
	const abbonamenti = somma("abbonamento");
	return {
		entrate,
		spese,
		abbonamenti,
		uscite: alCentesimo(usciteDaTotali(spese, abbonamenti)),
		flusso: flussoDaTotali(entrate, spese, abbonamenti),
	};
}

/**
 * Il DISPONIBILE di un mese: entrate − uscite fisse previste.
 *
 * ⚠️ La sottrazione è banale, ed è proprio per questo che va scritta una volta
 * sola: `getAvailableThisMonth()` e lo snapshot del coach la fanno entrambi, e
 * ricopiata sarebbe l'ennesima definizione concorrente — la classe di difetto
 * che questo progetto ha già pagato quattro volte. Averla qui permette al coach
 * di non richiamare la server action solo per rifare un `-`.
 *
 * ⚠️ Non si chiama «stipendio meno fisse»: l'app non sa quale `entrata` sia lo
 * stipendio. E il risultato può essere NEGATIVO — all'inizio del mese è la
 * norma, perché lo stipendio non è ancora arrivato.
 */
export function disponibileDaTotali(entrate: number, usciteFisse: number): number {
	return entrate - usciteFisse;
}

/**
 * Il SALDO dei conti attivi: la somma dei saldi dei conti non archiviati.
 *
 * ⚠️ Lo mostrano la home e `/conti` (30e), con la stessa etichetta «Saldo · N
 * conti attivi» e la stessa spiegazione: fino alla 30e ognuna lo sommava con il
 * suo `reduce`. Gli archiviati restano fuori, ed è per questo che il numero si
 * chiama «Saldo» e non «Saldo totale».
 *
 * I conti dei viaggi aperti ci sono (#305): ciò che mi devono è ancora mio, e ciò che
 * devo non lo è più. Non sono però fra gli «N conti attivi», e la spiegazione li nomina
 * (`balanceNote()`).
 *
 * Arrotondato al centesimo, con `|| 0`: i saldi arrivano come numeri in virgola
 * mobile, e 100,10 + 200,20 − 300,30 non fa zero (`numeri.md`).
 */
export function saldoContiAttivi(accounts: readonly { balance: number; archived: boolean }[]): number {
	const sum = accounts.reduce((total, a) => (a.archived ? total : total + a.balance), 0);
	return alCentesimo(sum);
}

/**
 * Una parte di un totale: il rapporto per la barra, la percentuale da scrivere.
 * `null` dove una parte non c'è (vedi `partiDi()`).
 */
export type Share = { ratio: number; percent: number } | null;

/**
 * La parte di ognuno sul totale, fra 0 e 1 e in percentuale: le righe con la
 * barra (D23) di Investimenti e delle categorie di Analisi.
 *
 * ⚠️ Il totale è quello delle sole parti POSITIVE. Una posizione venduta per più
 * di quanto vi era stato versato è negativa, e si mostra col suo segno; ma
 * dentro al denominatore darebbe percentuali che non sommano a 100 e, con un
 * totale vicino allo zero, valori come 1.400% (21b). La proporzione si calcola
 * su ciò che una proporzione può descrivere.
 *
 * `null` = nessuna parte da disegnare: un totale nullo o negativo, o l'unico
 * positivo, perché un grafico del 100% non dice niente (v2 §9).
 *
 * La percentuale sta fra 1 e 99, come quella degli obiettivi: se le parti sono
 * almeno due, «0%» accanto a un importo e «100%» accanto a un altro sono
 * entrambe false.
 */
export function partiDi(totali: readonly number[]): (totale: number) => Share {
	const positivi = totali.filter((v) => v > 0);
	const base = positivi.reduce((acc, v) => acc + v, 0);
	return (totale) => {
		if (totale <= 0 || positivi.length < 2) return null;
		const ratio = totale / base;
		return { ratio, percent: Math.min(99, Math.max(1, Math.round(ratio * 100))) };
	};
}

/** Le due colonne da cui nasce ogni numero di un obiettivo. */
export interface GoalAmounts {
	saved_amount: number;
	target_amount: number | null;
}

/** Al centesimo, con `|| 0` contro il `-0` (`numeri.md`). */
export const alCentesimo = (x: number) => Math.round(x * 100) / 100 || 0;

/**
 * A che punto è UN obiettivo (30h): la riga della lista e il vetro della sua
 * pagina leggono da qui, o direbbero due percentuali per lo stesso traguardo.
 *
 * `null` senza un traguardo: non c'è una parte da disegnare, e «0%» direbbe
 * che non hai messo via niente.
 *
 * ⚠️ La percentuale si ferma a 99 finché il traguardo non è raggiunto davvero:
 * al 99,6% l'arrotondamento scriverebbe «100%» su un obiettivo mancato (#108).
 * E `raggiunto` si decide sul valore esatto, come il giorno del superamento in
 * `getGoals()`.
 */
export function avanzamentoObiettivo(
	goal: GoalAmounts,
): { ratio: number; percent: number; raggiunto: boolean; manca: number } | null {
	const target = goal.target_amount ?? 0;
	if (target <= 0) return null;
	const raggiunto = goal.saved_amount >= target;
	const ratio = Math.min(1, Math.max(0, goal.saved_amount / target));
	return {
		ratio,
		percent: raggiunto ? 100 : Math.min(99, Math.round(ratio * 100)),
		raggiunto,
		manca: raggiunto ? 0 : alCentesimo(target - goal.saved_amount),
	};
}

/**
 * «46% dei traguardi»: la parte di tutti i traguardi già messa via. La home la
 * scrive sotto «Risparmi», e quella riga apre Obiettivi, che la ripete in cima
 * (30h): lo stesso numero, dalla stessa funzione.
 *
 * ⚠️ Di ogni obiettivo conta al massimo il suo traguardo. Sommando tutto il
 * versato, 2.000 € su un traguardo da 1.000 coprivano anche quello accanto
 * ancora a zero, e la home diceva «100% dei traguardi» con un obiettivo vuoto.
 * Con lo stesso limite a 99 della riga, finché ne manca uno.
 *
 * `null` se nessun obiettivo ha un traguardo.
 */
export function progressoTraguardi(goals: readonly GoalAmounts[]): { ratio: number; percent: number } | null {
	const conTraguardo = goals.filter((g) => (g.target_amount ?? 0) > 0);
	if (conTraguardo.length === 0) return null;
	const totale = conTraguardo.reduce((sum, g) => sum + (g.target_amount ?? 0), 0);
	const messoVia = conTraguardo.reduce((sum, g) => sum + Math.min(g.saved_amount, g.target_amount ?? 0), 0);
	const tutti = conTraguardo.every((g) => g.saved_amount >= (g.target_amount ?? 0));
	const ratio = Math.min(1, Math.max(0, messoVia / totale));
	return { ratio, percent: tutti ? 100 : Math.min(99, Math.round(ratio * 100)) };
}
