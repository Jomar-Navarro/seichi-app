import type { Page } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * `/pianifica` (#146), la tabella. Il mese sta nell'indirizzo: qui è fisso.
 *
 * Controprove (che cosa togliere per vederli rossi):
 *   t1 · di fila: in `PlanAmountCell` non chiamare `onCommit`: dopo il ricaricamento tornano i
 *        valori di prima;
 *   t2 · non salvato: in `PlanPageClient` togliere il `catch` di `save`: la frase non compare;
 *   t3 · doppio clic: in `TrashButton` togliere il confronto con `ARM_MS`: la riga se ne va;
 *   t4 · aggiungere: in `pick` non chiamare `save` per una categoria: la riga non resta;
 *   t5 · la forma: togliere `@min-[560px]:hidden` in `PlanGroup`: a 1024 si vedono tutte e due;
 *   t6 · la riga senza nome: in `TableRow` togliere `typeAnchor` dal `onBlur`: sparisce mentre si
 *        sceglie il tipo; togliere `onPointerUp`: resta dopo il secondo clic nel campo;
 *   t7 · non salvato: in `change` passare sempre `t.plan.notSaved`: del nome direbbe l'importo.
 */

const MARCH = "/pianifica?mese=2097-03";

/** I salvataggi del piano conclusi, o un ricaricamento li taglia. Non il login: la sua POST può finire dopo `login()`. */
function watchSaves(page: Page) {
	const seen = { done: 0 };
	page.on("requestfinished", (request) => {
		if (request.headers()["next-action"] && new URL(request.url()).pathname === "/pianifica") seen.done += 1;
	});
	return seen;
}

/** Un'entrata «Paga» di 2000 dal mese vuoto, poi la tabella. */
async function start(page: Page) {
	await page.getByRole("button", { name: "Inizia da zero" }).click();
	const sheet = page.getByRole("dialog");
	await sheet.getByRole("button", { name: "Scrivi un nome" }).click();
	await sheet.getByLabel("Nome", { exact: true }).fill("Paga");
	await sheet.getByLabel("Importo previsto").fill("2000");
	await sheet.getByRole("button", { name: "Aggiungi al piano" }).click();
	await expect(sheet).toHaveCount(0);
}

async function addCategory(page: Page) {
	await page.getByRole("button", { name: "Aggiungi una voce", exact: true }).click();
	await page.getByRole("option", { name: "Alimentari" }).click();
	await expect(amount(page, "Alimentari")).toBeFocused();
}

const nameField = (page: Page) => page.getByRole("textbox", { name: "Nome della voce" });

async function pickFree(page: Page) {
	await page.getByRole("button", { name: "Aggiungi una voce", exact: true }).click();
	await page.getByRole("option", { name: "Scrivi un nome" }).click();
	await expect(nameField(page)).toBeFocused();
}

async function addFree(page: Page, name: string) {
	await pickFree(page);
	await nameField(page).fill(name);
	await nameField(page).press("Enter");
	return nameField(page);
}

const amount = (page: Page, name: string) => page.getByRole("textbox", { name: `${name}, importo previsto` });

test("@desktop si compila di fila con Tab, e ciò che si scrive resta", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	const saves = watchSaves(page);
	await open(page, MARCH);
	await start(page);
	await addCategory(page);

	await amount(page, "Paga").fill("3000");
	// Il cestino, «Aggiungi un'entrata», poi l'importo della voce.
	for (let i = 0; i < 3; i++) await page.keyboard.press("Tab");
	await expect(amount(page, "Alimentari")).toBeFocused();
	await page.keyboard.press("ControlOrMeta+a");
	await page.keyboard.type("750");
	await page.keyboard.press("Tab");

	await expect(page.getByText("75% delle entrate")).toBeVisible();
	// L'entrata dal pannello, la categoria, i due importi.
	await expect.poll(() => saves.done).toBeGreaterThanOrEqual(4);
	await open(page, MARCH);
	// A riposo coi centesimi; col fuoco il numero da scrivere, già selezionato.
	await expect(amount(page, "Paga")).toHaveValue(/^3\.?000,00$/);
	await expect(amount(page, "Alimentari")).toHaveValue("750,00");
	await amount(page, "Alimentari").focus();
	await expect(amount(page, "Alimentari")).toHaveValue("750");
	await page.keyboard.type("5");
	await expect(amount(page, "Alimentari")).toHaveValue("5");
});

test("@desktop un salvataggio non riuscito rimette l'importo di prima e lo dice", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	const saves = watchSaves(page);
	await open(page, MARCH);
	await start(page);
	await addCategory(page);
	await amount(page, "Alimentari").fill("500,50");
	await amount(page, "Alimentari").press("Enter");
	const name = await addFree(page, "Palestra");
	await expect.poll(() => saves.done).toBeGreaterThanOrEqual(4);

	await page.route("**/*", (route) => {
		const request = route.request();
		if (request.method() !== "POST" || !request.headers()["next-action"]) return route.fallback();
		return route.fulfill({ status: 500, contentType: "text/plain", body: "persa" });
	});
	await amount(page, "Alimentari").fill("900");
	await amount(page, "Alimentari").press("Tab");

	await expect(page.getByText("Non salvato: è tornato l'importo di prima. Riprova.")).toBeVisible();
	await expect(amount(page, "Alimentari")).toHaveValue("500,50");

	// Del nome dice il nome: l'importo non è mai cambiato.
	await name.fill("Piscina");
	await name.press("Enter");
	await expect(page.getByText("Non salvato: la riga è tornata com'era. Riprova.")).toBeVisible();
	await expect(name).toHaveValue("Palestra");
});

test("@desktop togliere vuole due tocchi, e un doppio clic svelto non toglie", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, MARCH);
	await start(page);
	await addCategory(page);

	const trash = page.getByRole("button", { name: "Togli Alimentari dal piano" });
	await trash.dblclick();
	await expect(trash).toHaveText("Conferma");
	await expect(amount(page, "Alimentari")).toBeVisible();
	// La conferma prende il secondo tocco solo dopo `ARM_MS`.
	await page.waitForTimeout(500);
	await trash.click();
	await expect(amount(page, "Alimentari")).toHaveCount(0);
});

test("@desktop si aggiungono una categoria e una riga libera", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	const saves = watchSaves(page);
	await open(page, MARCH);
	await start(page);
	await addCategory(page);

	await page.getByRole("button", { name: "Aggiungi una voce", exact: true }).click();
	// Ciò che è già nel piano non si ripropone.
	await expect(page.getByRole("option", { name: "Scrivi un nome" })).toBeVisible();
	await expect(page.getByRole("option", { name: "Alimentari" })).toHaveCount(0);
	await page.keyboard.press("Escape");

	await addFree(page, "Palestra");
	await expect.poll(() => saves.done).toBeGreaterThanOrEqual(3);

	await open(page, MARCH);
	await expect(nameField(page)).toHaveValue("Palestra");
	await expect(amount(page, "Palestra")).toHaveValue("0,00");
	await expect(amount(page, "Alimentari")).toBeVisible();
});

test("@desktop una riga senza nome aspetta chi sceglie prima il tipo, e se la si lascia sparisce", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, MARCH);
	await start(page);

	await pickFree(page);
	await page.getByRole("button", { name: "Tipo: Spesa" }).click();
	await expect(page.getByRole("option", { name: "Risparmio" })).toBeVisible();
	// Fuori dalla tabella: nel suo contenitore certi browser la poserebbero altrove.
	await expect(page.locator("[data-plan-table] [role=listbox]")).toHaveCount(0);
	await page.getByRole("option", { name: "Risparmio" }).click();
	await expect(page.getByRole("button", { name: "Tipo: Risparmio" })).toBeFocused();

	await nameField(page).click();
	await nameField(page).click();
	await page.getByRole("heading", { name: "Pianifica" }).click();
	await expect(nameField(page)).toHaveCount(0);
});

test("@desktop la forma segue il posto: tabella a 1024, elenco a 390, mai tutte e due", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await page.setViewportSize({ width: 1024, height: 800 });
	await open(page, MARCH);
	await start(page);

	const table = page.getByRole("table", { name: "Entrate" });
	const row = page.getByRole("button", { name: /^Paga/ });
	await expect(table).toBeVisible();
	await expect(row).toBeHidden();

	await page.setViewportSize({ width: 390, height: 800 });
	await expect(row).toBeVisible();
	await expect(table).toBeHidden();
});
