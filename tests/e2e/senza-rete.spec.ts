import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import type { TestAccount } from "./support/accounts";
import { choose, field } from "./support/app";
import { expect, open, test } from "./support/fixtures";
import { BOOKMARK, dayOf, enterOnPhone, jot, market, note, notesKey, ramen, reopenOffline, sheet, stored, toConfirm, type Note } from "./support/offline";
import { insertMovements, seedBasic, seedTrip, todayNoon } from "./support/seed";

/**
 * Una spesa annotata senza rete fuori dai viaggi, e la riga in home (#351; scheda
 * `docs/design/schede/viaggi.md` § 3). Le spese del viaggio: `viaggi-senza-rete.spec.ts`.
 *
 * Controprove:
 *   h1 · la home senza `WriteOfflineBookmark`: cade «senza un viaggio aperto», all'ingresso;
 *   h2 · `saveTransaction()` senza l'id dell'annotazione: lo stesso, sull'id del movimento;
 *   h3 · `&& !noted` tolto da `repeatable`: lo stesso, su «Ripeti»;
 *   h4 · `currency = currencies[0]` in `OfflineNoteSheet`: cade «si dice dove va», sugli euro;
 *   h5 · `TripDetailClient` che non toglie quelle annotate fuori: lo stesso, sulla riga rimasta nel viaggio;
 *   h6 · `initialPanel()` senza `asked`: lo stesso, sul pannello che non si apre;
 *   h7 · `isUnderWay()` sempre vera: cade «prima di partire»;
 *   h8 · `toList` non passata a `openNotedMovement()`: cade «dall'elenco»;
 *   h9 · `jotted?.forget()` prima di guardare `result.error`: cade «una conferma interrotta»,
 *        sull'annotazione che il server ha rifiutato;
 *   h10 · `saved={[]}` in home: lo stesso, sull'annotazione riproposta;
 *   h11 · `insert` al posto di `upsert`: lo stesso, sulla conferma ripetuta;
 *   h12 · `foreign` sempre `null`: cade «di un viaggio chiuso», sull'importo;
 *   h13 · `noteTrip()` che guarda solo se un viaggio è aperto: cade «con un altro viaggio aperto»;
 *   h14 · `saveTransaction()` senza `savedInTrip`: cade «già salva dall'altra parte», sul primo avviso;
 *   h15 · `saveTripExpense()` senza `savedAsMovement`: lo stesso, sul secondo;
 *   h16 · `TripDetailClient` che toglie solo quelle annotate fuori: cade «con un altro viaggio aperto», sull'ultima riga.
 */
type Row = { id: string; type: string; amount: number; notes: string | null; date: string };
const movements = async (account: TestAccount, filter = "") =>
	(await account.rest<Row[]>("GET", `transactions?select=id,type,amount,notes,date&trip_expense_id=is.null${filter}&order=date,id`)).map((r) => ({
		...r,
		amount: Number(r.amount),
	}));
const jotted = async (page: Page, account: TestAccount) => JSON.parse((await stored(page, notesKey(account.id))) ?? "[]") as Note[];

test("senza un viaggio aperto si annota in euro, e in home si salva una volta sola", async ({ page, context, account }) => {
	await seedBasic(account);
	await enterOnPhone(page, account);
	await reopenOffline(page);
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	await expect(panel.locator('[data-amount="typed"]')).toHaveText(/^€\s*0$/);
	await expect(panel.getByRole("group", { name: "Dove va la spesa" }), "non c'è niente da scegliere").toHaveCount(0);
	await expect(panel.getByRole("button", { name: "Altra valuta" })).toHaveCount(0);
	await page.keyboard.type("12,50");
	await panel.getByLabel("Nota", { exact: true }).fill("Mercato");
	await panel.getByRole("button", { name: "Annota", exact: true }).dblclick();
	await expect(panel).toHaveCount(0);
	await expect(page.getByText("1 spesa annotata")).toBeVisible();
	const [{ id, at }] = await jotted(page, account);

	await context.setOffline(false);
	await open(page, "/");
	await expect(toConfirm(page)).toContainText("1 spesa da confermare");
	await toConfirm(page).click();
	const movement = sheet(page, "Nuovo movimento");
	await expect(movement.getByText(/^Annotato (oggi|ieri) alle \d{1,2}:\d\d$/)).toBeVisible();
	await expect(movement.getByRole("button", { name: /^Cambia l'importo.*€\s12,50$/ })).toBeVisible();
	await expect(movement.getByLabel("Descrizione", { exact: true })).toHaveValue("Mercato");
	await expect(movement.getByRole("switch", { name: "Ripeti" }), "una regola non prende l'id dell'annotazione").toHaveCount(0);
	await choose(movement, "Categoria", "Alimentari");
	await movement.getByRole("button", { name: "Salva movimento" }).dblclick();
	await expect(movement).toHaveCount(0);

	await expect(page.getByRole("button", { name: /^Alimentari/ })).toContainText("Mercato");
	await expect(toConfirm(page)).toHaveCount(0);
	expect(await stored(page, notesKey(account.id))).toBeNull();
	const rows = await movements(account);
	expect(rows).toEqual([expect.objectContaining({ id, type: "spesa", amount: 12.5, notes: "Mercato" })]);
	expect(rows[0].date.slice(0, 10), "nel giorno in cui è stata annotata").toBe(new Date(at).toISOString().slice(0, 10));
});

test("con un viaggio aperto si dice dove va, e ognuna si conferma al suo posto", async ({ page, context, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await enterOnPhone(page, account);
	await expect.poll(() => stored(page, BOOKMARK)).toContain(trip);
	await jot(page, account.id, [ramen(await dayOf(page))]);
	await reopenOffline(page);
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	const typed = panel.locator('[data-amount="typed"]');
	const outside = panel.getByRole("button", { name: "Fuori dal viaggio" });
	await expect(panel.getByRole("button", { name: "Nel viaggio" }), "nei giorni del viaggio si parte da lui").toHaveAttribute("aria-pressed", "true");
	await page.keyboard.type("12");
	await expect(typed).toHaveText(/^JPY\s*12$/);
	await outside.click();
	await expect(typed, "la cifra resta, la valuta è quella dei conti").toHaveText(/^€\s*12$/);
	await expect(panel.getByRole("button", { name: "Altra valuta" })).toHaveCount(0);
	await panel.getByRole("button", { name: "Annota", exact: true }).click();
	await expect(panel).toHaveCount(0);
	expect((await jotted(page, account)).map((n) => [n.amount, n.currency, n.outside])).toEqual([[12, "EUR", true], [1200, "JPY", undefined]]);

	// Dalla home, la spesa del viaggio si conferma nel viaggio.
	await context.setOffline(false);
	await open(page, "/");
	await expect(toConfirm(page)).toContainText("2 spese da confermare");
	await toConfirm(page).click();
	const list = sheet(page, "Da confermare");
	await expect(list.getByRole("region", { name: "Fuori dal viaggio" }).getByRole("button")).toHaveText([/^Senza nota.*€\s12,00$/]);
	await list.getByRole("region", { name: "Nel viaggio" }).getByRole("button", { name: /^Ramen/ }).click();
	await page.waitForURL(new RegExp(`/viaggi/${trip}`));
	const expense = sheet(page, "Nuova spesa");
	await expect(expense.getByText("Giappone · annotata oggi alle 13:42", { exact: true })).toBeVisible();
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);
	await expect(page.getByRole("button", { name: /^Ramen/ })).toBeVisible();
	await expect(toConfirm(page), "quella fuori dal viaggio qui non c'è").toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}$`));

	// L'altra in home, e si può anche buttare.
	await open(page, "/");
	await expect(toConfirm(page)).toContainText("1 spesa da confermare");
	await toConfirm(page).click();
	const movement = sheet(page, "Nuovo movimento");
	const remove = movement.getByRole("button", { name: "Elimina annotazione" });
	await remove.click();
	await expect(movement.getByRole("button", { name: "Annulla" })).toBeVisible();
	expect(await jotted(page, account), "nessuno ha ancora confermato").toHaveLength(1);
	await remove.click();
	await expect(movement).toHaveCount(0);
	await expect(toConfirm(page)).toHaveCount(0);
	expect(await movements(account)).toEqual([]);
});

test("prima di partire una spesa annotata è di solito fuori dal viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await enterOnPhone(page, account);
	await expect.poll(() => stored(page, BOOKMARK)).toContain(trip);
	// Il viaggio comincia domani.
	await page.evaluate(([key, day]) => {
		const bookmark = JSON.parse(localStorage.getItem(key)!);
		localStorage.setItem(key, JSON.stringify({ ...bookmark, trip: { ...bookmark.trip, start_date: day } }));
	}, [BOOKMARK, await dayOf(page, -1)] as const);
	await reopenOffline(page);
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	await expect(panel.getByRole("button", { name: "Fuori dal viaggio" })).toHaveAttribute("aria-pressed", "true");
	await expect(panel.locator('[data-amount="typed"]')).toHaveText(/^€\s*0$/);
	await panel.getByRole("button", { name: "Nel viaggio" }).click();
	await expect(panel.locator('[data-amount="typed"]')).toHaveText(/^JPY\s*0$/);
});

test("dall'elenco si torna all'elenco, e una spesa può diventare un'entrata", async ({ page, account }) => {
	await seedBasic(account);
	await enterOnPhone(page, account);
	const [today, yesterday] = [await dayOf(page), await dayOf(page, 1)];
	const refund = { ...market(yesterday), amount: 30, notes: "Rimborso di Anna" };
	await jot(page, account.id, [market(today), refund]);
	await open(page, "/");
	await toConfirm(page).click();
	const list = sheet(page, "Da confermare");
	await expect(list.getByRole("region"), "senza un viaggio aperto non c'è niente da dividere").toHaveCount(0);
	const movement = sheet(page, "Nuovo movimento");
	await list.getByRole("button", { name: /^Mercato/ }).click();
	await expect(movement.getByText("Annotato oggi alle 12:10", { exact: true })).toBeVisible();
	await movement.getByRole("button", { name: "Indietro" }).click();
	await expect(movement).toHaveCount(0);
	await list.getByRole("button", { name: /^Mercato/ }).click();
	const remove = movement.getByRole("button", { name: "Elimina annotazione" });
	await remove.click();
	await remove.click();
	// Da dove si era arrivati, con quella che resta.
	await expect(list.getByRole("button", { name: /^Mercato/ })).toHaveCount(0);
	await list.getByRole("button", { name: /^Rimborso/ }).click();

	await movement.getByRole("button", { name: /^Cambia l'importo/ }).click();
	await movement.getByRole("button", { name: "Indietro" }).click();
	await movement.getByRole("button", { name: /^Entrata/ }).click();
	await movement.getByRole("button", { name: "Continua" }).click();
	await movement.getByRole("button", { name: "Salva movimento" }).click();
	await expect(movement).toHaveCount(0);
	await expect(toConfirm(page)).toHaveCount(0);
	expect(await movements(account)).toEqual([
		{ id: refund.id, type: "entrata", amount: 30, notes: "Rimborso di Anna", date: expect.stringContaining(yesterday) },
	]);
});

test("una conferma interrotta: rifiutata resta, già salva non si ripropone, ripetuta non ne fa due", async ({ page, account }) => {
	const s = await seedBasic(account);
	await enterOnPhone(page, account);
	const today = await dayOf(page);
	const first = market(today);
	await jot(page, account.id, [first]);
	await open(page, "/");
	await toConfirm(page).click();
	const movement = sheet(page, "Nuovo movimento");
	const save = movement.getByRole("button", { name: "Salva movimento" });

	// Il server dice di no: la categoria scelta l'ha eliminata un altro dispositivo.
	await choose(movement, "Categoria", "Alimentari");
	await account.rest("DELETE", "categories?name=eq.Alimentari");
	await save.click();
	await expect(movement.getByRole("alert")).toBeVisible();
	expect(await jotted(page, account), "senza il sì del server resta sul telefono").toHaveLength(1);

	// Il server salva, ma la risposta non arriva mai, e l'app si chiude nell'attesa.
	await choose(movement, "Categoria", "Ristoranti");
	let written = () => {};
	const answered = new Promise<void>((resolve) => (written = resolve));
	const home = (url: URL) => url.pathname === "/";
	await page.route(home, async (route) => {
		if (route.request().method() !== "POST") return route.fallback();
		await route.fetch();
		written();
	});
	await save.click();
	await answered;
	expect(await jotted(page, account)).toHaveLength(1);
	await open(page, "/");
	await expect(page.getByRole("button", { name: /^Ristoranti/ }), "il movimento c'è già").toContainText("Mercato");
	await expect.poll(() => stored(page, notesKey(account.id))).toBeNull();
	await expect(toConfirm(page)).toHaveCount(0);
	expect((await movements(account)).map((r) => r.id)).toEqual([first.id]);
	await page.unroute(home);

	// Salvato da giorni, la home non lo mostra più: si riscrive la stessa riga.
	await insertMovements(account, Array.from({ length: 5 }, () => ({ type: "spesa", amount: 1, account_id: s.accounts.revolut, date: todayNoon() })));
	await account.rest("PATCH", `transactions?id=eq.${first.id}`, { date: todayNoon(9) });
	await jot(page, account.id, [{ ...first, amount: 13 }]);
	await open(page, "/");
	await toConfirm(page).click();
	await save.click();
	await expect(movement).toHaveCount(0);
	expect(await movements(account, "&account_id=neq." + s.accounts.revolut)).toEqual([expect.objectContaining({ id: first.id, amount: 13 })]);
});

test("la spesa di un viaggio chiuso si può ancora salvare: in un'altra valuta si chiede quanto è costata", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, expense } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await account.rest("POST", "rpc/delete_trip_expense", { p_expense_id: expense });
	await account.rest("POST", "rpc/close_trip", { p_trip_id: trip, p_closed: true });
	await enterOnPhone(page, account);
	expect(JSON.parse((await stored(page, BOOKMARK))!).trip).toBeNull();
	const left = ramen(await dayOf(page));
	await jot(page, account.id, [left]);
	await open(page, "/");
	await toConfirm(page).click();
	const movement = sheet(page, "Nuovo movimento");
	await expect(movement.getByText("Annotata in JPY 1200. Tocca l'importo e scrivi quanto ti è costata in euro.", { exact: true })).toBeVisible();
	const save = movement.getByRole("button", { name: "Salva movimento" });
	await expect(save).toBeDisabled();
	await movement.getByRole("button", { name: /^Cambia l'importo/ }).click();
	await expect(movement.getByText("Annotata in JPY 1200", { exact: true })).toBeVisible();
	await page.keyboard.type("7,06");
	await movement.getByRole("button", { name: "Continua" }).click();
	await expect(field(movement, "Conto")).toContainText("Conto principale");
	await save.click();
	await expect(movement).toHaveCount(0);
	expect(await movements(account)).toEqual([expect.objectContaining({ id: left.id, type: "spesa", amount: 7.06, notes: "Ramen" })]);
});

test("con un altro viaggio aperto, quella di un viaggio chiuso resta un movimento", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await enterOnPhone(page, account);
	const today = await dayOf(page);
	await jot(page, account.id, [{ ...ramen(today), trip: randomUUID() }, ramen(today)]);
	await open(page, "/");
	await toConfirm(page).click();
	const list = sheet(page, "Da confermare");
	await expect(list.getByRole("region", { name: "Nel viaggio" }).getByRole("button")).toHaveCount(1);
	await list.getByRole("region", { name: "Fuori dal viaggio" }).getByRole("button", { name: /^Ramen/ }).click();
	await expect(sheet(page, "Nuovo movimento").getByText(/^Annotata in JPY 1200/)).toBeVisible();
	await expect(page).toHaveURL(/\/$/);

	await open(page, `/viaggi/${trip}`);
	await expect(toConfirm(page), "nei conti di questo non deve finire").toContainText("1 spesa da confermare");
});

test("già salva dall'altra parte lo si dice, e non se ne fanno due", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, expense } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(2));
	await enterOnPhone(page, account);
	const today = await dayOf(page);
	// Le due conferme sono riuscite con la risposta persa, e la home non mostra più ciò che ne è nato.
	const [old] = await insertMovements(account, [{ type: "spesa", amount: 12.5, account_id: s.accounts.principale, date: todayNoon(2) }]);
	await insertMovements(account, Array.from({ length: 5 }, () => ({ type: "spesa", amount: 1, account_id: s.accounts.revolut, date: todayNoon() })));
	const before = await movements(account);

	// Salvata nel viaggio, che intanto si è chiuso.
	await jot(page, account.id, [{ ...market(today), outside: undefined, id: expense, trip: randomUUID() }]);
	await open(page, "/");
	await toConfirm(page).click();
	const movement = sheet(page, "Nuovo movimento");
	await movement.getByRole("button", { name: "Salva movimento" }).click();
	await expect(movement.getByRole("alert")).toHaveText("È già salvata in un viaggio: qui puoi eliminare l'annotazione.");
	expect(await movements(account)).toEqual(before);

	// Salvata fra i movimenti, e il suo viaggio si è riaperto.
	await jot(page, account.id, [{ ...ramen(today), id: old.id, trip }]);
	await open(page, "/");
	await toConfirm(page).click();
	const spent = sheet(page, "Nuova spesa");
	await spent.getByRole("button", { name: "Salva spesa" }).click();
	await expect(spent.getByRole("alert")).toHaveText("È già salvata fra i movimenti: qui puoi eliminare l'annotazione.");
	expect(await account.rest("GET", `trip_expenses?trip_id=eq.${trip}&select=id`)).toEqual([{ id: expense }]);
	expect(await jotted(page, account), "si toglie solo se lo si chiede").toHaveLength(1);
});

test("la rete cade con la home aperta, senza viaggi: si annota sul posto", async ({ page, context, account }) => {
	await seedBasic(account);
	await enterOnPhone(page, account);
	await context.setOffline(true);
	await note(page).click();
	const panel = sheet(page, "Annota una spesa");
	await page.keyboard.type("8");
	await panel.getByRole("button", { name: "Annota", exact: true }).click();
	await expect(panel).toHaveCount(0);
	await expect(toConfirm(page), "compare subito, sulla pagina già aperta").toContainText("1 spesa da confermare");
	await context.setOffline(false);
});
