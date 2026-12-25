import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { createTestAccount, deleteUser, type TestAccount } from "./support/accounts";
import { choose, chooseCurrency } from "./support/app";
import { expect, leave, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip, todayNoon } from "./support/seed";

/**
 * Le spese annotate senza rete (#309; scheda `docs/design/schede/viaggi.md` § 3).
 *
 * ⚠️ «Da app chiusa» vuol dire aprire `/` senza rete: il service worker risponde con la sua
 * pagina e l'indirizzo resta quello, com'è toccando l'icona sul telefono.
 *
 * Controprove:
 *   r1 · `OfflineNoteSheet` che non guarda l'esito di `addOfflineNote()`: cade «se il telefono
 *        non la scrive»;
 *   r2 · `AmountKeypad` senza `isTyping()`: cade «da app chiusa», sull'importo che prende il 2
 *        della nota;
 *   r3 · `TripExpenseSheet` senza `noted?.id`: cadono «da app chiusa», sull'id della spesa, e
 *        «una conferma interrotta», sull'annotazione riproposta;
 *   r4 · `noted?.forget()` senza guardare `result.error`: cade «una conferma interrotta»,
 *        sull'annotazione che il server ha rifiutato;
 *   r5 · `isSaved()` sempre falsa in `TripDetailClient`: lo stesso, sull'annotazione riproposta;
 *   r6 · `getOfflineNotes()` che legge le annotazioni di chiunque: cade «un altro account»;
 *   r7 · `ClearOfflineBookmark` tolto da `/welcome` e `/sign`: lo stesso, sulla pagina senza
 *        rete dopo l'uscita;
 *   r8 · il pannello dentro l'avviso di `PwaStatus`: cade «la rete cade con l'app aperta»,
 *        quando la rete torna;
 *   r9 · `|| disconnected` tolto da `PwaStatus`: lo stesso, sull'avviso che sparisce;
 *   r10 · `clearOfflineNotes()` tolta da `DeleteAccountFlow`: cade «con l'account», alla fine;
 *   r11 · la stessa chiamata per ogni errore: lo stesso, sul guasto;
 *   r12 · `squeeze` tolto dal pannello: cade «su un telefono basso»;
 *   r13 · `ClearOfflineBookmark` tolto dalla home: cade «senza un viaggio aperto»;
 *   r14 · «Torna alla home» senza `reload`: lo stesso, sul tocco che non ricarica;
 *   r15 · un importo nella pagina senza rete: cade «da app chiusa», quando si riapre l'app;
 *   r16 · `saveTripExpense()` senza `savedElsewhere`: cade «già salva in un altro viaggio»;
 *   r17 · `AmountKeypad` senza `closest("[inert]")`: cade «in uno scalo»;
 *   r18 · `OfflineNoteSheet` senza `home` ai chip: cade «la pagina senza rete parla della valuta dei conti».
 */
const BOOKMARK = "seichi-offline-bookmark";
const notesKey = (id: string) => `seichi-offline-notes:${id}`;
const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);

const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const note = (page: Page) => page.getByRole("button", { name: "Annota una spesa" });
const toConfirm = (page: Page) => page.getByRole("button", { name: /spes[ae] da confermare/ });

/** Entra con un viaggio aperto: il worker è in funzione, e il telefono sa chi può annotare. */
async function enter(page: Page, account: TestAccount) {
	const s = await seedBasic(account);
	// La cena è di ieri: ciò che si annota è sempre l'ultima spesa.
	const { trip, expense } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await login(page, account);
	await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 30_000 }).toBe(true);
	await expect.poll(() => stored(page, BOOKMARK)).toContain(account.id);
	return { trip, expense };
}

/** L'app si riapre dalla sua icona, senza rete. */
async function reopenOffline(page: Page) {
	await page.context().setOffline(true);
	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Sei offline" })).toBeVisible();
}

type Note = { id: string; amount: number; currency: string; notes: string; at: string };

/** Annotazioni già sul telefono, nella forma di `lib/offline-notes.ts`. */
async function jot(page: Page, account: string, notes: Note[]) {
	await page.evaluate(([key, value]) => localStorage.setItem(key, value), [notesKey(account), JSON.stringify(notes)] as const);
}
const ramen = (day: string): Note => ({ id: randomUUID(), amount: 1200, currency: "JPY", notes: "Ramen", at: `${day}T13:42:00` });
/** Il giorno del browser, che sta a Roma. */
const dayOf = (page: Page, daysAgo = 0) =>
	page.evaluate((n) => {
		const d = new Date();
		d.setDate(d.getDate() - n);
		return d.toLocaleDateString("sv-SE");
	}, daysAgo);

/** Le spese del viaggio oltre alla cena. */
async function saved(account: TestAccount, dinner: string) {
	const rows = await account.rest<{ id: string; original_amount: number; currency: string; amount: number; notes: string | null; date: string }[]>(
		"GET",
		`trip_expenses?id=neq.${dinner}&select=id,original_amount,currency,amount,notes,date`,
	);
	return rows.map((r) => ({ ...r, original_amount: Number(r.original_amount), amount: Number(r.amount) }));
}

test("da app chiusa e senza rete si annota, e tornata la rete si salva una volta sola", async ({ page, context, account }) => {
	const { trip, expense: dinner } = await enter(page, account);
	await reopenOffline(page);
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	await expect(panel.getByText("Resta solo su questo telefono")).toBeVisible();
	// Indietro chiude il pannello, e la pagina resta.
	await page.goBack();
	await expect(panel).toHaveCount(0);

	await note(page).click();
	await page.keyboard.type("1200");
	await panel.getByLabel("Nota", { exact: true }).click();
	await page.keyboard.type("Ramen 2");
	await expect(panel.locator('[data-amount="typed"]'), "le cifre della nota restano nella nota").toHaveText(/^JPY\s*1200$/);
	await panel.getByRole("button", { name: "Annota", exact: true }).dblclick();
	await expect(panel).toHaveCount(0);

	await expect(page.getByText("1 spesa annotata")).toBeVisible();
	// ⚠️ La pagina si apre senza PIN: a chi riapre l'app dice quante, e nient'altro.
	await reopenOffline(page);
	await expect(page.getByText("1 spesa annotata")).toBeVisible();
	await expect(page.getByText("Da confermare quando torni in rete")).toBeVisible();
	expect(await page.locator("body").innerText()).not.toMatch(/200|JPY|Ramen|€|Giappone/);
	const [{ id }] = JSON.parse((await stored(page, notesKey(account.id)))!) as Note[];

	await context.setOffline(false);
	await open(page, `/viaggi/${trip}`);
	await expect(toConfirm(page)).toContainText("1 spesa da confermare");
	await toConfirm(page).click();
	const expense = sheet(page, "Nuova spesa");
	await expect(expense.getByText(/^Giappone · annotata (oggi|ieri) alle \d{1,2}:\d\d$/)).toBeVisible();
	// 1200 × 60 / 10.200, il cambio della cena.
	await expect(expense.getByText("€ 7,06 · come l'ultima spesa")).toBeVisible();
	await expect(expense.getByLabel("Nota", { exact: true })).toHaveValue("Ramen 2");
	await expense.getByRole("button", { name: "Salva spesa" }).dblclick();
	await expect(expense).toHaveCount(0);

	await expect(page.getByRole("button", { name: /^Ramen 2/ })).toBeVisible();
	await expect(toConfirm(page)).toHaveCount(0);
	expect(await stored(page, notesKey(account.id))).toBeNull();
	expect(await saved(account, dinner)).toEqual([
		expect.objectContaining({ id, original_amount: 1200, currency: "JPY", amount: 7.06, notes: "Ramen 2" }),
	]);
});

test("più di una passano dall'elenco: una si elimina, l'altra nasce nel suo giorno", async ({ page, account }) => {
	const { trip, expense: dinner } = await enter(page, account);
	const yesterday = await dayOf(page, 1);
	await jot(page, account.id, [
		{ id: randomUUID(), amount: 12.5, currency: "EUR", notes: "", at: `${await dayOf(page)}T11:05:00` },
		ramen(yesterday),
	]);
	await open(page, `/viaggi/${trip}`);
	await expect(toConfirm(page)).toContainText("2 spese da confermare");
	await toConfirm(page).click();
	const list = sheet(page, "Da confermare");
	const noNote = list.getByRole("button", { name: /^Senza nota/ });
	await expect(noNote).toContainText(/Oggi, 11:05€\s12,50/);
	const ramenRow = list.getByRole("button", { name: /^Ramen/ });
	await expect(ramenRow).toContainText(/Ieri, 13:42JPY 1200/);

	const expense = sheet(page, "Nuova spesa");
	await noNote.click();
	const remove = expense.getByRole("button", { name: "Elimina annotazione" });
	await remove.click();
	await expect(expense.getByRole("button", { name: "Annulla" })).toBeVisible();
	expect(JSON.parse((await stored(page, notesKey(account.id)))!), "nessuno ha ancora confermato").toHaveLength(2);
	await remove.click();
	// Da dove si era arrivati, con quella che resta.
	await expect(list.getByText("Finché non la salvi resta solo su questo telefono.")).toBeVisible();
	await expect(noNote).toHaveCount(0);

	await ramenRow.click();
	await expect(expense.getByText("Giappone · annotata ieri alle 13:42", { exact: true })).toBeVisible();
	await expense.getByRole("button", { name: "Indietro" }).click();
	await ramenRow.click();
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);
	await expect(toConfirm(page)).toHaveCount(0);
	const rows = await saved(account, dinner);
	expect(rows.map((r) => [r.notes, r.date.slice(0, 10)])).toEqual([["Ramen", yesterday]]);
});

test("una conferma interrotta: rifiutata l'annotazione resta, già salva non si ripropone", async ({ page, account }) => {
	const { trip, expense: dinner } = await enter(page, account);
	const jotted = ramen(await dayOf(page));
	await jot(page, account.id, [jotted]);
	await open(page, `/viaggi/${trip}`);
	await toConfirm(page).click();
	const expense = sheet(page, "Nuova spesa");
	const save = expense.getByRole("button", { name: "Salva spesa" });

	// Il server dice di no: la categoria scelta l'ha eliminata un altro dispositivo.
	await choose(expense, "Categoria", "Alimentari");
	await account.rest("DELETE", "categories?name=eq.Alimentari");
	await save.click();
	await expect(expense.getByRole("alert")).toBeVisible();
	expect(await stored(page, notesKey(account.id)), "senza il sì del server resta sul telefono").toContain(jotted.id);

	// Il server salva, ma la risposta non arriva mai, e l'app si chiude nell'attesa.
	await choose(expense, "Categoria", "Ristoranti");
	let written = () => {};
	const answered = new Promise<void>((resolve) => (written = resolve));
	await page.route(`**/viaggi/${trip}`, async (route) => {
		if (route.request().method() !== "POST") return route.fallback();
		await route.fetch();
		written();
	});
	await save.click();
	await answered;
	expect(await stored(page, notesKey(account.id))).toContain(jotted.id);

	await open(page, `/viaggi/${trip}`);
	await expect(page.getByRole("button", { name: /^Ramen/ }), "la spesa è già nel viaggio").toBeVisible();
	await expect.poll(() => stored(page, notesKey(account.id))).toBeNull();
	await expect(toConfirm(page)).toHaveCount(0);
	expect((await saved(account, dinner)).map((r) => r.id)).toEqual([jotted.id]);
});

test("già salva in un altro viaggio aperto lo si dice, e qui si toglie solo l'annotazione", async ({ page, account }) => {
	const s = await seedBasic(account);
	const first = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	const second = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await login(page, account);
	// La conferma nel primo viaggio è riuscita, ma la risposta si è persa.
	await jot(page, account.id, [{ ...ramen(await dayOf(page)), id: first.expense }]);
	await open(page, `/viaggi/${second.trip}`);
	await toConfirm(page).click();
	const expense = sheet(page, "Nuova spesa");
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense.getByRole("alert")).toHaveText("È già salvata in un altro viaggio: qui puoi eliminare l'annotazione.");

	const remove = expense.getByRole("button", { name: "Elimina annotazione" });
	await remove.click();
	await remove.click();
	await expect(expense).toHaveCount(0);
	expect(await stored(page, notesKey(account.id))).toBeNull();
	const rows = await account.rest<{ trip_id: string; notes: string }[]>("GET", `trip_expenses?id=eq.${first.expense}&select=trip_id,notes`);
	expect(rows, "la spesa del primo viaggio è intatta").toEqual([{ trip_id: first.trip, notes: "Cena di gruppo" }]);
});

test("un altro account sullo stesso telefono non le vede, e chi le ha scritte le ritrova", async ({ page, context, account }) => {
	const { trip } = await enter(page, account);
	await jot(page, account.id, [ramen(await dayOf(page))]);

	// Dopo l'uscita la pagina senza rete non sa più di nessuno.
	await open(page, "/impostazioni");
	await page.getByRole("button", { name: "Esci" }).filter({ visible: true }).first().click();
	await page.waitForURL(/\/welcome$/);
	await reopenOffline(page);
	await expect(page.getByText("Saldi e movimenti tornano con la rete.", { exact: true })).toBeVisible();
	await expect(page.getByText(/annotata/)).toHaveCount(0);
	await expect(note(page)).toHaveCount(0);
	await context.setOffline(false);

	const other = await createTestAccount();
	try {
		const theirs = await enter(page, other);
		await open(page, `/viaggi/${theirs.trip}`);
		await expect(page.getByRole("heading", { level: 1, name: "Giappone" })).toBeVisible();
		await expect(toConfirm(page)).toHaveCount(0);
		await reopenOffline(page);
		await expect(note(page)).toBeVisible();
		await expect(page.getByText(/annotata/)).toHaveCount(0);
		await context.setOffline(false);
	} finally {
		await leave(page);
		await deleteUser(other.id);
	}

	await context.clearCookies();
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await expect(toConfirm(page)).toContainText("1 spesa da confermare");
});

test("la rete cade con l'app aperta: si annota sul posto, e la rete che torna non porta via niente", async ({ page, context, account }) => {
	const { trip } = await enter(page, account);
	await open(page, `/viaggi/${trip}`);
	// Next prova la rete con una HEAD, e se non fallisce in 200 ms la dà per tornata: qui non risponde mai.
	await page.route(`**/viaggi/${trip}`, (route) => (route.request().method() === "HEAD" ? undefined : route.fallback()));
	const checked = page.waitForRequest((r) => r.method() === "HEAD");
	await context.setOffline(true);
	// Il pannello rende inerte la pagina sotto: senza `includeHidden` l'avviso non c'è mai.
	const notice = page.getByRole("status", { includeHidden: true }).filter({ hasText: "Sei offline" });
	await expect(notice).toContainText("Quello che salvi aspetta la rete, e si perde se chiudi l'app.");
	await checked;
	await page.waitForTimeout(500);
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	const typed = panel.locator('[data-amount="typed"]');
	await page.keyboard.type("680");
	await expect(typed).toHaveText(/^JPY\s*680$/);

	await page.unroute(`**/viaggi/${trip}`);
	await context.setOffline(false);
	await expect(notice).toHaveCount(0);
	await expect(typed).toHaveText(/^JPY\s*680$/);
	await panel.getByRole("button", { name: "Annota", exact: true }).click();
	await expect(panel).toHaveCount(0);
	await expect(toConfirm(page)).toContainText("1 spesa da confermare");
});

test("se il telefono non la scrive lo si dice, e il pannello resta aperto", async ({ page, account }) => {
	await enter(page, account);
	await reopenOffline(page);
	// Lo spazio è finito, o la navigazione è privata.
	await page.evaluate(() => {
		const write = Storage.prototype.setItem;
		Storage.prototype.setItem = () => {
			throw new DOMException("pieno", "QuotaExceededError");
		};
		window.addEventListener("spazio", () => (Storage.prototype.setItem = write));
	});
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	await page.keyboard.type("1200");
	const save = panel.getByRole("button", { name: "Annota", exact: true });
	await save.click();
	await expect(panel.getByRole("alert")).toContainText("Non è annotata");
	// Oltre il tempo della spunta, dopo il quale un pannello riuscito si chiude.
	await page.waitForTimeout(500);
	await expect(panel.locator('[data-amount="typed"]')).toHaveText(/^JPY\s*1200$/);

	await page.evaluate(() => window.dispatchEvent(new Event("spazio")));
	await save.click();
	await expect(panel).toHaveCount(0);
	await expect(page.getByText("1 spesa annotata")).toBeVisible();
});

test("in uno scalo la valuta si trova dal paese anche senza rete, e la ricerca non scrive nell'importo", async ({ page, account }) => {
	await enter(page, account);
	await reopenOffline(page);
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	await page.keyboard.type("3");
	await panel.getByRole("button", { name: "Altra valuta" }).click();
	// Col fuoco su un bottone dell'elenco i tasti sono suoi, non del tastierino sotto.
	await sheet(page, "Scegli la valuta").getByRole("button", { name: "Chiudi" }).focus();
	await page.keyboard.type("5");
	await page.keyboard.press("Enter");
	await expect(sheet(page, "Scegli la valuta")).toHaveCount(0);
	await expect(panel.locator('[data-amount="typed"]')).toHaveText(/^JPY\s*3$/);

	await chooseCurrency(page, panel.getByRole("button", { name: "Altra valuta" }), "cina", "Yuan");
	await expect(panel.locator('[data-amount="typed"]')).toHaveText(/^CNY/);
	await page.keyboard.type("6");
	await panel.getByRole("button", { name: "Annota", exact: true }).click();
	await expect(panel).toHaveCount(0);
	const [jotted] = JSON.parse((await stored(page, notesKey(account.id)))!) as Note[];
	expect([jotted.currency, jotted.amount], "la cifra di prima resta, e si continua da lì").toEqual(["CNY", 36]);
});

test("la pagina senza rete parla della valuta dei conti, non di quella di quando è stata scaricata", async ({ page, account }) => {
	await enter(page, account);
	// La pagina è stata scaricata in euro; i conti adesso sono in franchi.
	await page.evaluate((key) => {
		const bookmark = JSON.parse(localStorage.getItem(key)!);
		localStorage.setItem(key, JSON.stringify({ ...bookmark, home: "CHF" }));
	}, BOOKMARK);
	await reopenOffline(page);
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	await expect(panel.getByRole("button", { name: "Scrivi in franchi svizzeri" })).toBeVisible();
	await panel.getByRole("button", { name: "Altra valuta" }).click();
	const currencies = sheet(page, "Scegli la valuta");
	await currencies.getByLabel("Cerca", { exact: true }).fill("tunisia");
	await expect(
		currencies.getByText("Ha tre decimali e Seichi ne scrive due. Scrivi le spese in franchi svizzeri, per quanto ti sono costate.", { exact: true }),
	).toBeVisible();
});

test("su un telefono basso il tastierino si vede tutto", async ({ page, account }) => {
	await enter(page, account);
	await page.setViewportSize({ width: 375, height: 667 });
	await reopenOffline(page);
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	const zero = (await panel.getByRole("button", { name: "0", exact: true }).boundingBox())!;
	const footer = (await panel.locator("[data-step-footer]").boundingBox())!;
	expect(zero.y + zero.height, "lo zero sta sopra il bottone").toBeLessThanOrEqual(footer.y);
	expect(zero.height).toBeGreaterThanOrEqual(44);
});

test("senza un viaggio aperto non si annota: la spesa non avrebbe dove finire", async ({ page, context, account }) => {
	const { trip, expense } = await enter(page, account);
	await account.rest("POST", "rpc/delete_trip_expense", { p_expense_id: expense });
	await account.rest("POST", "rpc/close_trip", { p_trip_id: trip, p_closed: true });
	await open(page, "/");
	await expect.poll(() => stored(page, BOOKMARK)).toBeNull();
	await reopenOffline(page);
	await expect(page.getByText("Saldi e movimenti tornano con la rete.", { exact: true })).toBeVisible();
	await expect(note(page)).toHaveCount(0);
	// Senza rete il tocco ricarica: in sospeso, al ritorno della rete porterebbe via la pagina con ciò che si scrive.
	const home = page.getByRole("link", { name: "Torna alla home" });
	await Promise.all([page.waitForEvent("domcontentloaded"), home.click()]);
	await expect(page.getByRole("heading", { name: "Sei offline" })).toBeVisible();
	await context.setOffline(false);
	await home.click();
	await expect(page.getByRole("region", { name: "Saldo e flusso" })).toBeVisible();
});

test("con l'account se ne vanno le sue annotazioni, e solo quelle; con un guasto nessuna", async ({ page, account }) => {
	await enter(page, account);
	const someone = randomUUID();
	await jot(page, account.id, [ramen(await dayOf(page))]);
	await jot(page, someone, [ramen(await dayOf(page))]);
	const remove = async () => {
		await open(page, "/impostazioni/elimina");
		await page.getByRole("button", { name: "Continua", exact: true }).click();
		await page.getByPlaceholder("il tuo indirizzo email").fill(account.email);
		await page.locator('input[name="current-password"]').fill(account.password);
		await page.getByRole("button", { name: "Elimina definitivamente" }).click();
	};
	const path = "**/impostazioni/elimina";
	await page.route(path, (route) => (route.request().method() === "POST" ? route.fulfill({ status: 500, body: "" }) : route.fallback()));
	await remove();
	await expect(page.getByText("Non è stato possibile caricare la pagina.")).toBeVisible();
	expect(await stored(page, notesKey(account.id)), "l'account c'è ancora").not.toBeNull();
	await page.unroute(path);

	await remove();
	await page.waitForURL(/\/welcome/);
	expect(await stored(page, notesKey(account.id))).toBeNull();
	expect(await stored(page, notesKey(someone))).not.toBeNull();
});

test.describe("senza JavaScript", () => {
	test.use({ javaScriptEnabled: false });
	test("«Torna alla home» è un link vero", async ({ page }) => {
		await page.goto("/~offline");
		await page.getByRole("link", { name: "Torna alla home" }).click();
		await page.waitForURL(/\/welcome$/);
	});
});
