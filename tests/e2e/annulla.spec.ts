import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { localSupabase } from "./support/env";
import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic } from "./support/seed";

/**
 * «Annulla» al posto della conferma, per le cose piccole (#164).
 *
 * ⚠️ I difetti che custodisce: una riga che sparisce dallo schermo e resta nel
 * database (chiusa la scheda, o usciti, nei cinque secondi), una che sparisce
 * dal database e non si è potuta riavere, e un doppio tocco che ne elimina due.
 *
 * Controprove:
 *   c1 · in `UndoBar` togliere gli ascoltatori di `visibilitychange` e `pagehide`:
 *        cade la scheda chiusa;
 *   c2 · in `UndoBar` togliere l'effetto su `pathname`: cade il cambio di pagina;
 *   c3 · in `UndoBar` togliere `DoubleTapShield`: cade il doppio tocco;
 *   c4 · in `confirm()` non rimettere la riga dopo un errore: cade «non riuscita»;
 *   c5 · in `CategoryManager` eliminare senza `checkCategoryDeletion`: cade la
 *        categoria in uso;
 *   c6 · in `AttachmentPicker` togliere `confirmQueued` da `uploadPending`: cade la
 *        foto tolta prima di salvare;
 *   c7 · in `useSignOut` togliere `settle()`: cade l'uscita;
 *   c8 · barra a `bottom-4`: cade «sopra la barra di navigazione». Da sola: copre
 *        «Salva» e «Home», e nasconderebbe l'esito di c2 e c6.
 */
const PNG_1X1 = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
	"base64",
);

const bar = (page: Page, name: string) => page.getByRole("group", { name });
const undo = (page: Page) => page.getByRole("button", { name: "Annulla", exact: true });
const region = (page: Page) => page.locator(".sr-only[data-dialog-keep-alive]");
/** Lo scudo del doppio tocco se n'è andato: da qui un tocco vale. */
const unshielded = (page: Page) => expect(page.locator("[data-undo-shield]")).toHaveCount(0);

const ids = async (a: TestAccount, table: string) => (await a.rest<{ id: string }[]>("GET", `${table}?select=id`)).map((r) => r.id);

async function receipt(a: TestAccount, method: "GET" | "POST", path: string) {
	const sb = localSupabase();
	return fetch(`${sb.url}/storage/v1/object/receipts/${path}`, {
		method,
		headers: { apikey: sb.publishableKey, Authorization: `Bearer ${a.token}`, ...(method === "POST" ? { "Content-Type": "image/png" } : {}) },
		body: method === "POST" ? new Blob([new Uint8Array(PNG_1X1)]) : undefined,
	});
}

/** Una spesa con la sua ricevuta, riga e file. */
async function withReceipt(a: TestAccount) {
	const s = await seedBasic(a);
	const [tx] = await insertMovements(a, [
		{ type: "spesa", amount: 23, account_id: s.accounts.principale, category_id: s.cat("Ristoranti") },
		{ type: "spesa", amount: 7, account_id: s.accounts.principale, category_id: s.cat("Alimentari") },
	]);
	const path = `${a.id}/${randomUUID()}.png`;
	expect((await receipt(a, "POST", path)).ok).toBe(true);
	await a.rest("POST", "attachments", { user_id: a.id, transaction_id: tx.id, storage_path: path, mime_type: "image/png", size_bytes: PNG_1X1.length });
	return { s, tx, path };
}

async function removeRistoranti(page: Page) {
	await page.getByRole("button", { name: /Ristoranti/ }).first().click();
	await page.getByRole("dialog", { name: "Modifica movimento" }).getByRole("button", { name: "Elimina", exact: true }).click();
}

test("un movimento con ricevuta: annullato è intatto, lasciato andare sparisce col suo file", async ({ page, account }) => {
	const { tx, path } = await withReceipt(account);
	await login(page, account);
	await open(page, "/?conto=");
	const row = page.getByRole("button", { name: /Ristoranti/ });

	await removeRistoranti(page);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(row, "sparisce subito").toHaveCount(0);
	await expect(undo(page)).toBeInViewport();
	await expect(region(page)).toHaveText("Movimento eliminato. Per qualche secondo puoi annullare.");
	const box = (await bar(page, "Movimento eliminato").boundingBox())!;
	const nav = (await page.getByRole("navigation").filter({ has: page.locator("[data-fab]"), visible: true }).boundingBox())!;
	expect(box.y + box.height, "sopra la barra di navigazione").toBeLessThan(nav.y);

	await unshielded(page);
	await undo(page).click();
	await expect(row).toHaveCount(1);
	await expect(region(page)).toHaveText("Movimento ripristinato.");
	await page.mouse.move(5, 5);
	await page.waitForTimeout(5_500);
	expect(await ids(account, "transactions")).toContain(tx.id);
	expect(await ids(account, "attachments")).toHaveLength(1);
	expect((await receipt(account, "GET", path)).ok, "il file c'è ancora").toBe(true);

	await removeRistoranti(page);
	await expect(bar(page, "Movimento eliminato")).toBeVisible();
	await page.waitForTimeout(3_000);
	expect(await ids(account, "transactions"), "non ancora").toContain(tx.id);
	await expect.poll(() => ids(account, "transactions"), { timeout: 8_000 }).not.toContain(tx.id);
	await expect(bar(page, "Movimento eliminato")).toHaveCount(0);
	await expect.poll(async () => (await receipt(account, "GET", path)).ok, "e il file con lui").toBe(false);
	await page.waitForTimeout(800);
	await expect(row, "non ricompare").toHaveCount(0);
});

test("cambiare pagina conferma, e la lista ricordata di Movimenti non la mostra", async ({ page, account }) => {
	const { tx } = await withReceipt(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await removeRistoranti(page);
	await expect(undo(page)).toBeVisible();
	await unshielded(page);
	await page.getByRole("link", { name: "Home" }).filter({ visible: true }).first().click();
	await expect(page).toHaveURL(/\/$|\/\?/);
	// ⚠️ Meno di `UNDO_MS`: con l'attesa di norma basterebbe la scadenza, e lo scenario sarebbe verde a vuoto.
	await expect(undo(page)).toHaveCount(0, { timeout: 1_500 });
	await expect.poll(() => ids(account, "transactions"), { timeout: 1_500 }).not.toContain(tx.id);
	await page.getByRole("link", { name: "Movimenti" }).filter({ visible: true }).first().click();
	await expect(page.getByRole("button", { name: /Alimentari/ }).first()).toBeVisible();
	await expect(page.getByRole("button", { name: /Ristoranti/ })).toHaveCount(0);
});

test("chiudere la scheda conferma, file compreso", async ({ page, account }) => {
	const { tx, path } = await withReceipt(account);
	await login(page, account);
	await open(page, "/?conto=");
	await removeRistoranti(page);
	await expect(undo(page)).toBeVisible();
	await page.close({ runBeforeUnload: true });
	await expect.poll(() => ids(account, "transactions"), { timeout: 4_000 }).not.toContain(tx.id);
	await expect.poll(async () => (await receipt(account, "GET", path)).ok).toBe(false);
});

test("uscire conferma, prima che la sessione finisca @desktop", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	await page.getByText("Ristoranti", { exact: true }).filter({ visible: true }).first().locator("..").getByRole("button", { name: "Elimina" }).click();
	await expect(undo(page)).toBeVisible();
	await unshielded(page);
	// Solo sul computer: sul telefono «Esci» sta nell'indice, e arrivarci conferma già.
	await page.getByRole("button", { name: "Esci", exact: true }).filter({ visible: true }).first().click();
	await expect(page).toHaveURL(/\/welcome$/);
	expect(await ids(account, "categories")).not.toContain(s.cat("Ristoranti"));
});

test("non riuscita, la riga torna e si dice il motivo", async ({ page, account }) => {
	const { tx } = await withReceipt(account);
	await login(page, account);
	await open(page, "/?conto=");
	await removeRistoranti(page);
	await unshielded(page);
	await page.route("**/*", (route) =>
		route.request().headers()["next-action"] ? route.fulfill({ status: 500, body: "" }) : route.fallback(),
	);
	await bar(page, "Movimento eliminato").getByRole("button", { name: "Chiudi" }).click();
	await expect(bar(page, "Movimento non eliminato")).toBeInViewport();
	await expect(page.getByRole("button", { name: /Ristoranti/ })).toHaveCount(1);
	expect(await ids(account, "transactions")).toContain(tx.id);
	await bar(page, "Movimento non eliminato").getByRole("button", { name: "Chiudi" }).click();
	await expect(bar(page, "Movimento non eliminato")).toHaveCount(0);
});

test("un doppio tocco ne elimina una sola, e la seconda eliminazione conferma la prima", async ({ page, account }) => {
	const s = await seedBasic(account);
	const rule = { user_id: account.id, account_id: s.accounts.principale, type: "abbonamento", frequency: "mensile", start_date: "2099-01-01", next_run: "2099-01-01", category_id: s.cat("Spotify") };
	await account.rest("POST", "recurring_rules", [5, 6, 7].map((amount) => ({ ...rule, amount })));
	await login(page, account);
	await open(page, "/impostazioni/ricorrenti");
	const remove = page.getByRole("button", { name: "elimina", exact: true }).filter({ visible: true });
	await expect(remove).toHaveCount(3);
	await remove.first().dblclick();
	await expect(bar(page, "Ricorrenza eliminata")).toContainText("I movimenti già creati restano.");
	await expect(remove).toHaveCount(2);
	expect(await ids(account, "recurring_rules"), "nessuna confermata dal secondo tocco").toHaveLength(3);

	await unshielded(page);
	await remove.first().click();
	await expect(remove).toHaveCount(1);
	await expect.poll(() => ids(account, "recurring_rules")).toHaveLength(2);
	await unshielded(page);
	await undo(page).click();
	await expect(remove).toHaveCount(2);
	await page.waitForTimeout(5_500);
	expect(await ids(account, "recurring_rules")).toHaveLength(2);
});

test("una categoria in uso resta, e si dice perché", async ({ page, account }) => {
	await withReceipt(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	const name = page.getByText("Ristoranti", { exact: true }).filter({ visible: true });
	await name.first().locator("..").getByRole("button", { name: "Elimina" }).click();
	const why = page.getByRole("dialog", { name: "Categoria in uso" });
	await expect(why).toContainText("1 movimento");
	await expect(name).toHaveCount(1);
	await expect(undo(page)).toHaveCount(0);
	await why.getByRole("button", { name: "Chiudi" }).click();
	await expect(why).toHaveCount(0);
});

test("da tastiera il fuoco passa ad «Annulla», il tempo si ferma, e annullando torna alla riga", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	const row = page.getByText("Ristoranti", { exact: true }).filter({ visible: true }).first().locator("..");
	await row.getByRole("button", { name: "Elimina" }).focus();
	await page.keyboard.press("Enter");
	await expect(undo(page)).toBeFocused();
	await page.waitForTimeout(6_000);
	await expect(undo(page), "col fuoco sopra non scade").toBeVisible();
	await page.keyboard.press("Enter");
	await expect(undo(page)).toHaveCount(0);
	await expect(row.getByRole("button", { name: "Modifica" })).toBeFocused();
	expect(await ids(account, "categories")).toContain(s.cat("Ristoranti"));
});

test("una ricevuta si toglie dal pannello aperto, e si riprende", async ({ page, account }) => {
	const { path } = await withReceipt(account);
	await login(page, account);
	await open(page, "/?conto=");
	await page.getByRole("button", { name: /Ristoranti/ }).first().click();
	const sheet = page.getByRole("dialog", { name: "Modifica movimento" });
	const thumb = sheet.getByRole("button", { name: "Apri a schermo intero" });
	await sheet.getByRole("button", { name: "Rimuovi" }).click();
	await expect(thumb).toHaveCount(0);
	await expect(undo(page)).toBeInViewport();
	const [b, save] = [(await bar(page, "Ricevuta rimossa").boundingBox())!, (await sheet.getByRole("button", { name: "Salva modifiche" }).boundingBox())!];
	const apart = b.y + b.height <= save.y || b.y >= save.y + save.height || b.x >= save.x + save.width || b.x + b.width <= save.x;
	expect(apart, "«Salva» resta libero").toBe(true);
	await unshielded(page);
	await undo(page).click();
	await expect(thumb).toHaveCount(1);
	await expect(sheet, "il pannello resta aperto").toBeVisible();

	await sheet.getByRole("button", { name: "Rimuovi" }).click();
	await expect.poll(() => ids(account, "attachments"), { timeout: 9_000 }).toHaveLength(0);
	expect((await receipt(account, "GET", path)).ok).toBe(false);
	await expect(thumb).toHaveCount(0);
});

test("una foto tolta prima di salvare non si allega", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	await page.locator("[data-fab]").first().click();
	await page.getByRole("button", { name: /^Spesa/ }).first().click();
	await page.keyboard.type("12");
	await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();
	const wizard = page.getByRole("dialog", { name: "Nuovo movimento" });
	await wizard.getByText("Categoria", { exact: true }).locator("..").getByRole("button").first().click();
	await page.getByRole("option", { name: "Alimentari" }).click();
	await wizard.locator('input[type="file"]').setInputFiles({ name: "scontrino.png", mimeType: "image/png", buffer: PNG_1X1 });
	await wizard.getByRole("button", { name: "Rimuovi" }).click();
	await unshielded(page);
	await wizard.getByRole("button", { name: /^Salva/ }).click();
	await expect(wizard).toHaveCount(0);
	expect(await ids(account, "transactions")).toHaveLength(1);
	expect(await ids(account, "attachments")).toHaveLength(0);
	await expect(undo(page), "non c'è più niente da riavere").toHaveCount(0);
});

test("la route rifiuta ciò che non conosce, e chi non ha una sessione", async ({ page, account, playwright, baseURL }) => {
	const s = await seedBasic(account);
	await login(page, account);
	const data = { kind: "category", id: s.cat("Ristoranti") };
	expect((await page.request.post("/api/elimina", { data: { ...data, kind: "constructor" } })).status()).toBe(400);
	expect((await page.request.post("/api/elimina", { data: { ...data, id: "x" } })).status()).toBe(400);
	expect((await page.request.post("/api/elimina", { form: data })).status()).toBe(415);
	const stranger = await playwright.request.newContext({ baseURL });
	await stranger.post("/api/elimina", { data, maxRedirects: 0 });
	await stranger.dispose();
	expect(await ids(account, "categories")).toContain(s.cat("Ristoranti"));
});
