import type { Locator, Page } from "@playwright/test";
import { money } from "./fixtures";

/**
 * I gesti che più scenari ripetono, scritti una volta: se l'interfaccia
 * cambia, si corregge qui e non in dieci test che divergono.
 */

/** Il modale del movimento, aperto dal FAB e portato oltre il passo dell'importo. */
export async function newMovement(page: Page, typeLabel: string, amount: string) {
	await page.locator("[data-fab]").first().click();
	await page.getByRole("button", { name: new RegExp(`^${typeLabel}`) }).first().click();
	// Il passo dell'importo legge anche la tastiera fisica (28d): niente tasti
	// a schermo da cercare, ed è lo stesso gesto di chi lo usa dal computer.
	await page.keyboard.type(amount);
	await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();
}

/**
 * Il bottone di un campo a scelta, trovato dalla sua ETICHETTA («Conto»,
 * «Conto di arrivo»): porta il valore scelto o il segnaposto, e la tendina è
 * sua sorella nello stesso contenitore. Vale per il `Select` compatto e per il
 * `SelectField` della v2 (pannello del movimento, 30d).
 */
export function field(scope: Page | Locator, label: string) {
	return scope.getByText(label, { exact: true }).filter({ visible: true }).first().locator("..").getByRole("button").first();
}

/**
 * Una scelta in un campo a scelta, nella pagina o dentro una card: le voci del
 * `Select` compatto sono bottoni in una tendina `absolute`, quelle del
 * `SelectField` opzioni di un `listbox` (`ChoiceMenu`).
 */
export async function choose(scope: Page | Locator, label: string, option: string) {
	const trigger = field(scope, label);
	await trigger.click();
	const box = trigger.locator("..");
	await box
		.locator("div.absolute")
		.getByRole("button", { name: option, exact: true })
		.or(box.getByRole("listbox").getByRole("option", { name: option, exact: true }))
		.click();
}

/**
 * La cifra del Flusso in home: la riga subito sotto l'etichetta «Flusso · mese»
 * nel vetro (Fase 30b). Non per colore: un flusso a zero è neutro, come il
 * saldo.
 */
export async function homeFlow(page: Page) {
	const label = page.getByRole("region", { name: "Saldo e flusso" }).getByText(/^Flusso · /);
	const text = await label.locator("xpath=following-sibling::p[1]").innerText();
	return money(text);
}

/** La cifra del Flusso in /analisi: la riga subito sotto l'etichetta, nel vetro (30j). */
export async function analisiFlow(page: Page) {
	const label = page.getByRole("region", { name: "Flusso" }).getByText(/^Flusso · /);
	const text = await label.locator("xpath=following-sibling::p[1]").innerText();
	return money(text);
}
