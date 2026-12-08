/**
 * Che cosa sono «uscite» e «flusso» quando si parte dai TOTALI PER TIPO.
 *
 * ⚠️ Esiste già `sommaUscite()` in `app/(main)/action.ts`, e non è un duplicato:
 * quella somma righe di transazione (`{type, amount}[]`), questa parte da totali
 * già aggregati per tipo — cioè da `dashboard_totals()`. Stessa definizione, due
 * forme di ingresso, e vale la pena che ciascuna abbia un nome invece di essere
 * ricopiata a mano dove serve.
 *
 * ⚠️ Perché in `lib/` e non accanto a `getDashboardTotals()`: da un file
 * `"use server"` si possono esportare **solo funzioni async**. Una funzione
 * sincrona lì fa fallire `next build` con *"Only async functions are allowed to
 * be exported"*, e né `tsc` né il lint lo vedono — la stessa trappola già
 * registrata per `TRANSACTIONS_PAGE_SIZE` nella 21c.
 *
 * La storia di questa definizione è documentata in `sommaUscite()`: `/analisi`
 * sommava come uscita ogni tipo diverso da `entrata`, quindi anche `risparmio` e
 * `investimento`. Con i conti quel denaro è ancora tuo — solo altrove — e
 * contarlo come uscita lo fa sembrare speso.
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
	return entrate - usciteDaTotali(spese, abbonamenti);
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
 * Arrotondato al centesimo, con `|| 0`: i saldi arrivano come numeri in virgola
 * mobile, e 100,10 + 200,20 − 300,30 non fa zero (`numeri.md`).
 */
export function saldoContiAttivi(accounts: readonly { balance: number; archived: boolean }[]): number {
	const sum = accounts.reduce((total, a) => (a.archived ? total : total + a.balance), 0);
	return Math.round(sum * 100) / 100 || 0;
}
