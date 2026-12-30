import type { Page } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * `/pianifica` (#146), l'elenco col pannello. Il mese sta nell'indirizzo: qui è fisso, così gli
 * scenari non dipendono dal giorno in cui girano. Lontano: un mese cominciato mostra l'effettivo.
 *
 * Controprove (che cosa togliere per vederli rossi):
 *   c1 · il primo mese: in `PlanPageClient` montare il pannello di aggiunta solo dentro il ramo
 *        con le righe: «Inizia da zero» non apre niente;
 *   c2 · importo e frase viva: in `PlanRowSheet` passare `rows` senza `withRow` a `planSummary`:
 *        la frase non cambia scrivendo;
 *   c3 · togliere: in `removePlanRow` restituire `done()` senza il `delete`: la riga resta;
 *   c4 · oltre le entrate: in `planSummary` lasciare `over` sempre falso;
 *   c5 · la copia: in `copyPreviousPlan` togliere il controllo sulle righe esistenti E mettere id
 *        casuali al posto di `copyId`: la seconda copia raddoppia;
 *   c6 · lettura fallita: in `loadMonthPlan` restituire righe vuote al posto di `{ error }`;
 *   c7 · risposta persa: in `PlanAddSheet` chiamare `newUuid()` a ogni salvataggio;
 *   c8 · la porta in home: togliere la `CommandRow` da `app/(main)/page.tsx`;
 *   c9 · la barra laterale: togliere la voce da `NAV_ITEMS`.
 */

test.use({ hasTouch: true });

const MARCH = "/pianifica?mese=2097-03";
const APRIL = "/pianifica?mese=2097-04";

async function addFree(page: Page, door: string, name: string, amount: string) {
	await page.getByRole("button", { name: door, exact: true }).click();
	const sheet = page.getByRole("dialog");
	await sheet.getByRole("button", { name: "Scrivi un nome" }).click();
	await sheet.getByLabel("Nome", { exact: true }).fill(name);
	await sheet.getByLabel("Importo previsto").fill(amount);
	await sheet.getByRole("button", { name: "Aggiungi al piano" }).click();
}

/** Un'entrata di 2000 e la voce «Alimentari» di 500,50. */
async function buildPlan(page: Page) {
	await page.getByRole("button", { name: "Inizia da zero" }).click();
	const sheet = page.getByRole("dialog");
	await sheet.getByRole("button", { name: "Scrivi un nome" }).click();
	await sheet.getByLabel("Nome", { exact: true }).fill("Paga");
	await sheet.getByLabel("Importo previsto").fill("2000");
	await sheet.getByRole("button", { name: "Aggiungi al piano" }).click();
	await expect(sheet).toHaveCount(0);

	await page.getByRole("button", { name: "Aggiungi una voce", exact: true }).click();
	await sheet.getByRole("button", { name: "Alimentari" }).click();
	await sheet.getByLabel("Importo previsto").fill("500,50");
	// Coi centesimi: è la stessa cifra della card.
	await expect(sheet.getByText(/Ti resterebbero/)).toContainText(/1\.?499,50/);
	await sheet.getByRole("button", { name: "Aggiungi al piano" }).click();
	await expect(sheet).toHaveCount(0);
}

test("il primo piano: si comincia da zero, si cambia, si toglie, si sfora", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, MARCH);

	await expect(page.getByRole("heading", { name: "Marzo non ha ancora un piano" })).toBeVisible();
	await buildPlan(page);
	await expect(page.getByText("Ti resterebbero", { exact: true })).toBeVisible();
	await expect(page.getByText("75% delle entrate")).toBeVisible();

	const row = page.getByRole("button", { name: /Alimentari/ });
	await row.click();
	const sheet = page.getByRole("dialog");
	await sheet.getByLabel("Importo previsto").fill("2400");
	await expect(sheet.getByText(/Superi le entrate di/)).toContainText("400,00");
	await sheet.getByRole("button", { name: "Salva nel piano" }).click();
	await expect(sheet).toHaveCount(0);
	await expect(page.getByText("Superi le entrate di", { exact: true })).toBeVisible();

	await row.click();
	await sheet.getByRole("button", { name: "Togli Alimentari dal piano" }).click();
	await sheet.getByRole("button", { name: "Togli dal piano", exact: true }).click();
	await expect(sheet).toHaveCount(0);
	await expect(row).toHaveCount(0);
});

test("copiare il mese prima, due volte, non raddoppia", async ({ page, account, context }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, MARCH);
	await buildPlan(page);

	await open(page, APRIL);
	// La seconda scheda resta sul mese vuoto: è il secondo tocco, arrivato dopo.
	const other = await context.newPage();
	await open(other, APRIL);

	await page.getByRole("button", { name: /Copia il piano di marzo/ }).click();
	await expect(page.getByRole("button", { name: /Alimentari/ })).toHaveCount(1);
	await other.getByRole("button", { name: /Copia il piano di marzo/ }).click();
	await expect(other.getByRole("button", { name: /Alimentari/ })).toHaveCount(1);
	await page.reload();
	await expect(page.getByRole("button", { name: /Alimentari/ })).toHaveCount(1);
});

test("una lettura fallita non è un mese senza piano", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	// La lettura è sul server, e `page.route()` non la raggiunge: il guasto si provoca con un
	// mese che `planMonth()` accetta e Postgres no (l'anno zero).
	await open(page, "/pianifica?mese=0000-01");

	await expect(page.getByRole("button", { name: "Riprova" })).toBeVisible();
	await expect(page.getByText("Non è stato possibile caricare il piano.")).toBeVisible();
	await expect(page.getByRole("button", { name: "Inizia da zero" })).toHaveCount(0);
});

test("la risposta persa non raddoppia la riga", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, MARCH);
	await buildPlan(page);

	let lost = 0;
	await page.route("**/*", async (route) => {
		const request = route.request();
		if (request.method() !== "POST" || !request.headers()["next-action"] || lost++ > 0) return route.fallback();
		await route.fetch(); // il server scrive
		// e la risposta si perde. Non con `abort()`: caduta la rete, Next ripete l'action da sé.
		await route.fulfill({ status: 500, contentType: "text/plain", body: "persa" });
	});

	await addFree(page, "Aggiungi una voce", "Palestra", "40");
	const sheet = page.getByRole("dialog");
	await expect(sheet.getByRole("alert")).toBeVisible();
	await sheet.getByRole("button", { name: "Aggiungi al piano" }).click();
	await expect(sheet).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole("button", { name: /Palestra/ })).toHaveCount(1);
});

test("la porta in home", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/");

	await page.getByRole("link", { name: /Pianifica/ }).click();
	await page.waitForURL((u) => u.pathname === "/pianifica" && /^\?mese=\d{4}-\d{2}$/.test(u.search));
});

test("@desktop la voce nella barra laterale", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/");

	await page.getByRole("navigation").getByRole("link", { name: "Pianifica" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Pianifica" })).toBeVisible();
});
