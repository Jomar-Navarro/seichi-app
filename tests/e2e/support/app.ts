import type { Locator, Page } from "@playwright/test";
import { expect, money } from "./fixtures";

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
 * Due tocchi nello stesso punto di `button`, a `at` della sua larghezza: il secondo cade su
 * `lands`, il comando comparso al suo posto, che appena comparso non lo prende (#319).
 *
 * ⚠️ Che ci cada davvero si controlla: se il pannello cambiasse forma il punto finirebbe nel
 * vuoto, e lo scenario resterebbe verde senza aver provato niente.
 */
export async function doubleTap(page: Page, button: Locator, at: number, lands: Locator) {
	await button.scrollIntoViewIfNeeded();
	const from = (await button.boundingBox())!;
	const x = from.x + from.width * at;
	const y = from.y + from.height / 2;
	await page.mouse.dblclick(x, y);
	await expect(lands).toBeVisible();
	const to = (await lands.boundingBox())!;
	const inside = x > to.x && x < to.x + to.width && y > to.y && y < to.y + to.height;
	expect(inside, "il secondo tocco è caduto sul comando comparso").toBe(true);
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
 * Una valuta scelta nel pannello «Scegli la valuta» (#344): `trigger` lo apre,
 * `query` si scrive nella ricerca, si tocca la riga che comincia con `name`.
 */
export async function chooseCurrency(page: Page, trigger: Locator, query: string, name: string) {
	await trigger.click();
	const panel = page.getByRole("dialog", { name: "Scegli la valuta" });
	await panel.getByLabel("Cerca", { exact: true }).fill(query);
	await panel.getByRole("button", { name: new RegExp(`^${name}`) }).click();
	await expect(panel).toHaveCount(0);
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
