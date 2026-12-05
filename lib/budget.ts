import type { BudgetPeriod, BudgetStatus } from "@/types";

/**
 * Sopra questa frazione la barra passa in ambra: l'utente ha ancora margine ma
 * conviene che lo sappia. Al 100% diventa rossa (stato "sforato").
 */
export const BUDGET_WARNING_THRESHOLD = 0.8;

/**
 * I periodi ammessi, nell'ordine in cui vanno mostrati.
 *
 * ⚠️ Solo gli ID (Fase 19). Le tre stringhe che ogni periodo portava con sé —
 * l'etichetta del selettore, il suffisso dell'importo ("/ mese") e la finestra
 * mostrata sulla card ("questo mese") — vivono in `t.budgetPeriods[id]`.
 *
 * La FINESTRA in particolare va sulla CARD e non nell'intestazione di sezione,
 * perché i periodi possono essere misti (spesa alimentare settimanale, viaggi
 * annuale) e le card si scorrono orizzontalmente: guardandone una a metà scroll,
 * "€ 10 / € 100" non dice su quale arco di tempo, e l'intestazione è già uscita
 * dal campo visivo.
 */
export const BUDGET_PERIODS: BudgetPeriod[] = ["settimanale", "mensile", "annuale"];

/**
 * Lo stato di un budget. `amount` è già garantito > 0 dal vincolo sulla tabella,
 * ma la guardia resta: una divisione per zero qui produrrebbe `Infinity` e una
 * barra larga quanto lo schermo invece di un errore visibile.
 */
export function budgetStatus(spent: number, amount: number): BudgetStatus {
	if (amount <= 0) return "ok";
	const ratio = spent / amount;
	if (ratio >= 1) return "sforato";
	if (ratio >= BUDGET_WARNING_THRESHOLD) return "soglia";
	return "ok";
}

/**
 * Il tono di un budget: neutro → ambra → rosso. Ne discendono la barra
 * (l'accento) e la cifra spesa (l'inchiostro), che il componente scrive come
 * classi intere (`stili.md`). Una funzione sola per i due, o la barra e la
 * cifra direbbero due stati diversi alla prima modifica.
 *
 * ⚠️ Lo stato "ok" NON usa il colore della categoria, anche se il primo mockup
 * lo faceva. Ogni categoria con un budget è di tipo `spesa`, e tutte le spese
 * hanno colore `aka`: la scala sarebbe diventata rosso → ambra → rosso, cioè
 * illeggibile sotto l'80%.
 *
 * Fino alla 30c erano due funzioni, `budgetColor()` e `budgetInk()`, che
 * restituivano variabili CSS per uno `style` inline.
 */
export function budgetTone(status: BudgetStatus): "kiri" | "kin" | "aka" {
	if (status === "sforato") return "aka";
	if (status === "soglia") return "kin";
	return "kiri";
}
