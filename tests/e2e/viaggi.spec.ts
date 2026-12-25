import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { analisiFlow, choose, chooseCurrency, doubleTap, field, homeFlow } from "./support/app";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip, todayNoon } from "./support/seed";

/**
 * Le spese di un viaggio e il gruppo (#305, #306, #312; scheda `docs/design/schede/viaggi.md`). I numeri sono
 * quelli del «caso di prova» di `docs/progetti/viaggi/modello.md`, ridotto alla cena.
 *
 * Controprove:
 *   s1 · `proposeAmount()` che restituisce sempre `null`: il primo test cade su «come
 *        l'ultima spesa»;
 *   s2 · `valid` senza `shares !== null`: «importi diversi» cade sul bottone spento;
 *   s3 · `useOpenMovement()` che apre sempre `openEditModal`: cade «un movimento apre la sua spesa»;
 *   s4 · `closePanel()` che non toglie `?spesa=`: lo stesso test cade sull'indirizzo;
 *   s5 · il `redirect` tolto da `/conti/[id]`: cade «il conto collegato porta al viaggio»;
 *   s6 · `confirmed` che è solo `accountId !== null`: cade «il conto archiviato»;
 *   s7 · `TripSheet` senza `if (!mounted.current) return`: cade «chiuso mentre salva»;
 *   s8 · `pickCurrency()` che butta via la valuta lasciata: cadono «una terza valuta» e, al
 *        secondo tocco, «uno scalo»;
 *   s9 · `proposeAmount()` che non guarda i contanti: cade «i contanti cambiati»;
 *   s10 · `isDuplicatePress()` tolta da `AmountKeypad`: cade «un tocco doppio»;
 *   s11 · `written.saved && fromCash` tolto da `TripExpenseSheet`: cade «una spesa spostata sui contanti»;
 *   s12 · `setMethod()` che va sempre alla proposta: cade «andare e tornare dai contanti»;
 *   s13 · `from.accountId !== to.accountId` fra le condizioni del cambio: cade «euro in contanti»;
 *   s14 · `split` che non guarda `alone`: cade «rimasti soli»;
 *   s15 · `useArmed()` sempre vera: cade «chi ha delle spese», sul doppio tocco;
 *   s16 · `currenciesInPlay()` che parte sempre dalla valuta del viaggio: cadono «uno scalo»,
 *        sulla spesa che deve partire in yuan, e «i contanti di due valute»;
 *   s17 · i contanti di `cashLeft()` raggruppati per conto e non anche per valuta: cade «i
 *        contanti di due valute», sulla riga degli yen;
 *   s18 · `flex flex-wrap` al posto della `ChipRow` delle valute: cade «su un telefono basso»,
 *        sui chip alla stessa altezza;
 *   s19 · `ChoiceMenu` con `maxHeight: MAX_HEIGHT` fisso: cade «su un telefono basso»,
 *        sull'elenco che esce dal bordo alto;
 *   s20 · `AmountKeypad` che ascolta i tasti anche da inerte: cadono «uno scalo», sul tasto
 *        premuto col pannello aperto, e «la valuta si trova dal paese», su Backspace;
 *   s21 · `useTripPay()` che prende la prima voce per data, future comprese: cade «un albergo
 *        segnato per dopo», su «Contanti»;
 *   s22 · la riga delle valute senza `lg:flex-wrap`: cade «sul computer le valute vanno a capo».
 */
/** La riga della pagina che apre il pannello di gruppo, e quella dei contanti. */
const group = (page: Page) => page.getByRole("button", { name: /^Con il gruppo/ });
const cashRow = (page: Page) => page.getByRole("button", { name: /^Contanti/ });
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const addExpense = (page: Page) => page.getByRole("button", { name: "Aggiungi spesa" }).filter({ visible: true });
const flat = (text: string) => text.replace(/\s+/g, " ");

test("dal viaggio nuovo alla cena divisa per tre, e la spesa dopo propone gli euro", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);

	// Sul telefono si entra da Conti.
	await open(page, "/conti");
	await page.getByRole("link", { name: "Nessun viaggio in corso" }).click();
	await page.getByRole("button", { name: "Nuovo viaggio" }).click();
	const trip = sheet(page, "Nuovo viaggio");
	await trip.getByLabel("Dove vai", { exact: true }).fill("Giappone");
	await chooseCurrency(page, field(trip, "Valuta del posto"), "giappone", "Yen giapponese");
	await expect(field(trip, "Valuta del posto")).toContainText("Yen giapponese · JPY");
	await trip.getByRole("button", { name: "Aggiungi", exact: true }).click();
	await trip.getByLabel("Nome di chi parte con te").fill("Anna");
	await page.keyboard.press("Enter");
	// Un nome scritto e non aggiunto vale lo stesso.
	await trip.getByLabel("Nome di chi parte con te").fill("Marco");
	await trip.getByRole("button", { name: "Crea viaggio" }).click();
	await expect(page).toHaveURL(/\/viaggi\/[0-9a-f-]{36}$/);
	await expect(page.getByRole("heading", { level: 1, name: "Giappone" })).toBeVisible();
	await expect(page.getByText(/Tu, Anna, Marco/)).toBeVisible();

	await addExpense(page).click();
	const first = sheet(page, "Nuova spesa");
	await page.keyboard.type("10200");
	await expect(first.getByText("Quanto ti è costata lo scrivi dopo")).toBeVisible();
	await first.getByRole("button", { name: "Continua" }).click();
	// Senza un cambio da cui partire gli euro si scrivono, e finché mancano non si salva.
	await expect(first.getByRole("button", { name: "Salva spesa" })).toBeDisabled();
	await first.getByLabel("Importo in euro").fill("60");
	await expect(first.getByText(/20,00 a testa/)).toBeVisible();
	await choose(first, "Categoria", "Ristoranti");
	await first.getByLabel("Nota", { exact: true }).fill("Cena");
	await first.getByRole("button", { name: "Salva spesa" }).click();
	await expect(first).toHaveCount(0);

	await expect(group(page)).toContainText(/€ 40,\d\dti devono/);
	const row = page.getByRole("button", { name: /Cena/ });
	await expect(row).toContainText("Pagato da te · in 3");
	// A destra la mia parte, sotto l'importo di cui è una parte.
	await expect(row).toContainText("€ 20,00");
	await expect(row).toContainText("di JPY 10.200");
	const spese = await account.rest<{ amount: number; account_id: string }[]>(
		"GET",
		"transactions?type=eq.spesa&trip_expense_id=not.is.null&select=amount,account_id",
	);
	expect(spese, "nei movimenti solo la mia parte").toHaveLength(1);
	expect(Number(spese[0].amount)).toBe(20);

	// La seconda, con lo stesso cambio: bastano «Continua» e «Salva spesa».
	await addExpense(page).click();
	await page.keyboard.type("1700");
	await expect(first.getByText("come l'ultima spesa")).toBeVisible();
	await expect(first.getByText("€ 10,00")).toBeVisible();
	await first.getByRole("button", { name: "Continua" }).click();
	await first.getByRole("button", { name: "Salva spesa" }).click();
	await expect(first).toHaveCount(0);
	await expect(group(page)).toContainText(/€ 46,\d\dti devono/);
	const expenses = await account.rest<{ category_id: string; account_id: string }[]>(
		"GET",
		"trip_expenses?original_amount=eq.1700&select=category_id,account_id",
	);
	expect(expenses).toEqual([{ category_id: s.cat("Ristoranti"), account_id: s.accounts.principale }]);
});

test("importi diversi: finché la somma non torna non si salva", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, expense } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: /Cena di gruppo/ }).click();
	const edit = sheet(page, "Modifica spesa");
	await edit.getByRole("button", { name: "Importi diversi" }).click();
	await edit.getByLabel("La parte di Anna").fill("5100");
	await edit.getByLabel("La parte di Marco").fill("5100");
	// La somma torna, ma io ho la spunta e nessuna parte: si dice cosa manca.
	await expect(edit.getByText("Scrivi la tua parte, o togli la spunta.")).toBeVisible();
	await expect(edit.getByRole("button", { name: "Salva modifiche" })).toBeDisabled();
	await edit.getByLabel("La tua parte").fill("2550,5");
	await expect(edit.getByRole("alert")).toBeVisible();
	await edit.getByLabel("La tua parte").fill("2550");
	await expect(edit.getByRole("alert")).toHaveCount(0);
	await edit.getByLabel("La parte di Marco").fill("");
	await expect(edit.getByText("Mancano JPY 2550 da assegnare.")).toBeVisible();
	await edit.getByLabel("La parte di Marco").fill("1550");
	const save = edit.getByRole("button", { name: "Salva modifiche" });
	await expect(edit.getByText("Mancano JPY 1000 da assegnare.")).toBeVisible();
	await expect(save).toBeDisabled();
	await edit.getByLabel("La parte di Marco").fill("2550");
	await expect(edit.getByText("Assegnati tutti i JPY 10.200.")).toBeVisible();
	await save.click();
	await expect(edit).toHaveCount(0);
	const shares = await account.rest<{ amount: number }[]>("GET", `trip_shares?expense_id=eq.${expense}&select=amount&order=amount`);
	expect(shares.map((x) => Number(x.amount))).toEqual([15, 15, 30]);
	await expect(group(page)).toContainText(/€ 45,\d\dti devono/);
});

test("i rimborsi pareggiano, e solo allora il viaggio si chiude e si riapre", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	const close = page.getByRole("button", { name: /Chiudi il viaggio/ });
	await expect(close).toBeDisabled();
	await expect(close).toContainText("Restano € 40,00 da pareggiare");

	for (const who of ["Anna", "Marco"]) {
		await group(page).click();
		await sheet(page, "Con il gruppo").getByRole("button", { name: `${who} → Tu` }).click();
		const refund = sheet(page, "Rimborso");
		await refund.getByRole("button", { name: "Salva rimborso" }).click();
		await expect(refund).toHaveCount(0);
	}
	await expect(group(page)).toContainText("Siete pari");
	// Nel pannello i conti tornano: pagato 60, mia parte 20, e i 40 già resi.
	await group(page).click();
	await expect(sheet(page, "Con il gruppo")).toContainText("Ti hanno già reso€ 40,00");
	await expect(sheet(page, "Con il gruppo").getByRole("heading", { name: "Per pareggiare" })).toHaveCount(0);
	await page.keyboard.press("Escape");
	await expect(sheet(page, "Con il gruppo")).toHaveCount(0);
	// Un rimborso non è un'entrata: la mia parte resta 20, e il conto torna a 1480.
	const [balance] = await account.rest<{ balance: number }[]>("GET", `account_balances?id=eq.${s.accounts.principale}&select=balance`);
	expect(Number(balance.balance)).toBe(1480);

	await close.click();
	await expect(page.getByText("Viaggio chiuso: si legge, non si cambia.")).toBeVisible();
	await expect(addExpense(page)).toHaveCount(0);
	await expect(page.getByRole("button", { name: /Cena di gruppo/ })).toHaveCount(0);
	await page.getByRole("button", { name: /Riapri il viaggio/ }).click();
	await expect(addExpense(page)).toBeVisible();
});

test("un movimento apre la sua spesa, e da lì si cambia", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, expense } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await page.getByRole("button", { name: /Cena di gruppo/ }).filter({ visible: true }).click();
	const edit = sheet(page, "Modifica spesa");
	await expect(edit).toBeVisible();
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}\\?spesa=${expense}$`));
	await edit.getByLabel("Nota", { exact: true }).fill("Izakaya");
	await edit.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(edit).toHaveCount(0);
	// L'istruzione è eseguita: ricaricando, il pannello non torna.
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}$`));
	await page.reload();
	await expect(page.getByRole("button", { name: /Izakaya/ })).toBeVisible();
	await expect(edit).toHaveCount(0);
	// Movimenti ricorda la sua lista (#148): deve averla buttata.
	await page.getByRole("link", { name: "Movimenti" }).filter({ visible: true }).click();
	await expect(page.getByRole("button", { name: /Izakaya/ }).filter({ visible: true })).toBeVisible();

	// E si elimina, con i suoi movimenti.
	await open(page, `/viaggi/${trip}?spesa=${expense}`);
	await edit.getByRole("button", { name: "Elimina", exact: true }).click();
	await edit.getByRole("button", { name: "Elimina spesa" }).click();
	await expect(edit).toHaveCount(0);
	await expect(page.getByText("Ancora nessuna spesa")).toBeVisible();
	expect(await account.rest("GET", "transactions?trip_expense_id=not.is.null&select=id")).toEqual([]);
});

test("dalla home la spesa nuova, e il conto collegato porta al viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, account: linked } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, "/");
	const row = page.getByRole("region", { name: "Viaggi" });
	await expect(row).toContainText("Ti devono € 40,00");
	// L'occhio copre anche lei.
	await page.getByRole("button", { name: "Mostra o nascondi gli importi" }).click();
	await expect(row).not.toContainText("40,00");
	await row.getByRole("link", { name: "Aggiungi spesa" }).click();
	await expect(sheet(page, "Nuova spesa")).toBeVisible();

	await open(page, `/conti/${linked}`);
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}$`));
});

test("chi ha delle spese non si toglie, e il viaggio si elimina con tutto", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: "Modifica", exact: true }).click();
	const edit = sheet(page, "Modifica viaggio");
	await edit.getByRole("button", { name: "Togli Anna" }).click();
	await expect(edit.getByText("Chi ha già delle spese nel viaggio non si può togliere.")).toBeVisible();
	await expect(edit.getByRole("button", { name: "Togli Anna" })).toBeVisible();
	// Un doppio tocco non conferma, e non richiude la domanda: a destra il secondo cade sul
	// bottone rosso, a sinistra su «Annulla».
	const remove = edit.getByRole("button", { name: /Elimina viaggio/ });
	const cancel = edit.getByRole("button", { name: "Annulla" });
	await doubleTap(page, remove, 0.2, cancel);
	await expect(edit.getByText(/Va via 1 voce del viaggio/)).toBeVisible();
	await cancel.click();
	await doubleTap(page, remove, 0.7, edit.getByRole("button", { name: "Elimina viaggio", exact: true }));
	await expect(cancel).toBeEnabled();
	expect(await account.rest("GET", "trips?select=id"), "nessuno ha ancora confermato").toHaveLength(1);
	await edit.getByRole("button", { name: "Elimina viaggio" }).click();
	await expect(page).toHaveURL(/\/viaggi$/);
	await expect(page.getByText("Ancora nessun viaggio")).toBeVisible();
	expect(await account.rest("GET", "trips?select=id")).toEqual([]);
	expect(await account.rest("GET", "transactions?trip_expense_id=not.is.null&select=id")).toEqual([]);
});

test("il conto archiviato non si propone, e finché i conti non arrivano non si salva", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await account.rest("PATCH", `accounts?id=eq.${s.accounts.principale}`, { archived: true });
	await login(page, account);
	await open(page, `/viaggi/${trip}`);

	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route("**/rest/v1/accounts*", async (route) => {
		await held;
		await route.continue();
	});
	await addExpense(page).click();
	const sheetNew = sheet(page, "Nuova spesa");
	await page.keyboard.type("1700");
	await sheetNew.getByRole("button", { name: "Continua" }).click();
	// Non 10, che è già la proposta: riscriverla non sarebbe un importo mio.
	await sheetNew.getByLabel("Importo in euro").fill("11");
	const save = sheetNew.getByRole("button", { name: "Salva spesa" });
	await expect(save, "il conto proposto non è ancora confermato").toBeDisabled();
	release();
	await expect(save).toBeEnabled();
	await save.click();
	await expect(sheetNew).toHaveCount(0);
	const [saved] = await account.rest<{ account_id: string }[]>("GET", "trip_expenses?original_amount=eq.1700&select=account_id");
	expect(saved.account_id).not.toBe(s.accounts.principale);
});

test("il pannello del viaggio chiuso mentre salva non chiude la spesa aperta dopo", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: "Modifica", exact: true }).click();
	const edit = sheet(page, "Modifica viaggio");
	await edit.getByLabel("Dove vai", { exact: true }).fill("Giappone d'autunno");

	let release = () => {};
	const held = new Promise<void>((resolve) => (release = resolve));
	await page.route(`**/viaggi/${trip}*`, async (route) => {
		if (route.request().method() === "POST") await held;
		await route.continue();
	});
	await edit.getByRole("button", { name: "Salva modifiche" }).click();
	await edit.getByRole("button", { name: "Chiudi", exact: true }).click();
	await expect(edit).toHaveCount(0);
	await addExpense(page).click();
	const expense = sheet(page, "Nuova spesa");
	await page.keyboard.type("1700");
	const answered = page.waitForResponse((r) => r.request().method() === "POST" && r.url().includes(`/viaggi/${trip}`));
	release();
	await (await answered).finished();
	// Il salvataggio è arrivato a schermo, e la spesa è ancora lì con il suo importo.
	await expect(page.getByRole("heading", { level: 1, name: "Giappone d'autunno", includeHidden: true })).toHaveCount(1);
	await expect(expense.getByText("€ 10,00")).toBeVisible();
});

test("correggendo una spesa in una terza valuta si torna sempre alla sua", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const id = randomUUID();
	await account.rest("POST", "rpc/save_trip_expense", {
		p_expense_id: id,
		p_trip_id: trip,
		p_kind: "spesa",
		p_date: todayNoon(),
		p_payer_id: people[0],
		p_original_amount: 120,
		p_currency: "CNY",
		p_amount: 15,
		p_split: "uguali",
		p_shares: people.map((person_id) => ({ person_id })),
		p_account_id: s.accounts.principale,
		p_category_id: s.cat("Ristoranti"),
		p_notes: "Scalo",
	});
	await login(page, account);
	await open(page, `/viaggi/${trip}?spesa=${id}`);
	const edit = sheet(page, "Modifica spesa");
	await edit.getByRole("button", { name: /Cambia importo/ }).click();
	await edit.getByRole("button", { name: "Scrivi in yen giapponesi" }).click();
	await edit.getByRole("button", { name: "Scrivi in euro" }).click();
	await edit.getByRole("button", { name: "Scrivi in yuan cinesi" }).click();
	// Il cambio proposto è quello di questa spesa, e lo dice.
	await expect(edit.getByText("€ 15,00", { exact: true })).toBeVisible();
	await expect(edit.getByText("al cambio di questa spesa", { exact: true })).toBeVisible();
});

/*
 * Uno scalo (#307): la cena in yen (10.200 JPY = € 60,00) c'è già, poi due spese in yuan.
 *
 *   in yuan   120,50 CNY = € 15,00, scritti a mano          → 5,00 a testa
 *   in yuan   241,00 CNY, il doppio: proposti € 30,00       → 10,00 a testa
 *   in yen    241 JPY al cambio della cena: 241 × 60 / 10.200 = € 1,42 (solo a schermo)
 *
 * Speso in tutto 60 + 15 + 30 = 105; la mia parte 20 + 5 + 10 = 35; ho pagato tutto io, quindi
 * Anna e Marco mi devono 35 a testa.
 */
test("uno scalo in un'altra valuta: yen e yuan nello stesso viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);

	await addExpense(page).click();
	const expense = sheet(page, "Nuova spesa");
	const typed = expense.locator('[data-amount="typed"]');
	const comma = expense.getByRole("button", { name: ",", exact: true });
	const toYen = expense.getByRole("button", { name: "Scrivi in yen giapponesi" });
	const toYuan = expense.getByRole("button", { name: "Scrivi in yuan cinesi" });
	await expect(typed).toHaveText(/^JPY\s*0$/);
	await expect(comma, "in yen non ci sono centesimi").toHaveCount(0);
	await expense.getByRole("button", { name: "Altra valuta" }).click();
	// Con il pannello aperto un tasto non scrive nell'importo dietro. L'importo si cerca senza
	// ruoli: sotto un pannello il passo è inerte.
	const currencies = sheet(page, "Scegli la valuta");
	await expect(currencies).toBeVisible();
	await page.keyboard.press("5");
	await expect(page.locator('[data-amount="typed"]')).toHaveText(/^JPY\s*0$/);
	await currencies.getByRole("button", { name: /^Yuan cinese/ }).click();
	await expect(currencies).toHaveCount(0);
	await expect(typed).toHaveText(/^CNY\s*0$/);
	await page.keyboard.type("120");
	await comma.click();
	await page.keyboard.type("50");
	await expect(typed).toHaveText(/^CNY\s*120,50$/);
	// Di yuan non c'è un cambio da cui partire.
	await expect(expense.getByText("Quanto ti è costata lo scrivi dopo")).toBeVisible();
	await expense.getByRole("button", { name: "Continua" }).click();
	await expense.getByLabel("Importo in euro").fill("15");
	await expect(expense.getByText(/5,00 a testa/)).toBeVisible();
	await expense.getByLabel("Nota", { exact: true }).fill("Scalo");
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);
	await expect(page.getByRole("button", { name: /Scalo/ })).toContainText("di CNY 120,50");
	await expect(page.getByRole("button", { name: /Cena di gruppo/ })).toContainText("di JPY 10.200");

	// La spesa dopo parte già in yuan, col cambio dell'ultima.
	await addExpense(page).click();
	await expect(typed, "la valuta dell'ultima spesa").toHaveText(/^CNY\s*0$/);
	await page.keyboard.type("241");
	await expect(expense.getByText("€ 30,00", { exact: true })).toBeVisible();
	await expect(expense.getByText("come l'ultima spesa")).toBeVisible();

	// Un tocco per gli yen, col loro cambio; un altro nello stesso punto torna indietro.
	const from = (await toYen.boundingBox())!;
	const at = { x: from.x + from.width / 2, y: from.y + from.height / 2 };
	await page.mouse.click(at.x, at.y);
	await expect(typed).toHaveText(/^JPY\s*241$/);
	await expect(comma).toHaveCount(0);
	await expect(expense.getByText("€ 1,42", { exact: true })).toBeVisible();
	await expect(toYuan).toBeVisible();
	// Che ci sia il chip degli yuan, lì, si controlla: nel vuoto il tocco non proverebbe niente.
	const to = (await toYuan.boundingBox())!;
	expect(at.x > to.x && at.x < to.x + to.width && at.y > to.y && at.y < to.y + to.height, "il chip degli yuan è sotto il dito").toBe(true);
	await page.mouse.click(at.x, at.y);
	await expect(typed).toHaveText(/^CNY\s*241$/);
	await expect(comma).toHaveCount(1);
	await expect(expense.getByText("€ 30,00", { exact: true })).toBeVisible();

	await expense.getByRole("button", { name: "Continua" }).click();
	await expect(expense.getByLabel("Importo in euro")).toHaveValue("30");
	await expense.getByLabel("Nota", { exact: true }).fill("Aeroporto");
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);
	await expect(page.getByRole("button", { name: /Aeroporto/ })).toContainText("di CNY 241,00");

	await expect(group(page)).toContainText(/€ 70,00ti devono/);
	await group(page).click();
	const accounts = flat(await sheet(page, "Con il gruppo").innerText());
	expect(accounts).toContain("Speso in tutto € 105,00");
	expect(accounts).toContain("La tua parte € 35,00");
	expect(accounts).toContain("Hai pagato tu € 105,00");
	await expect(page.getByRole("button", { name: /Anna → Tu/ })).toContainText("35,00");
	await expect(page.getByRole("button", { name: /Marco → Tu/ })).toContainText("35,00");
	const positions = await account.rest<{ paid: number; owed: number; balance: number }[]>(
		"GET",
		`trip_positions?trip_id=eq.${trip}&select=paid,owed,balance&order=position`,
	);
	expect(positions.map((p) => [Number(p.paid), Number(p.owed), Number(p.balance)])).toEqual([
		[105, 35, 70],
		[0, 35, -35],
		[0, 35, -35],
	]);
	const saved = await account.rest<{ currency: string; original_amount: number; amount: number }[]>(
		"GET",
		"trip_expenses?currency=eq.CNY&select=currency,original_amount,amount&order=original_amount",
	);
	expect(saved.map((e) => [Number(e.original_amount), Number(e.amount)])).toEqual([
		[120.5, 15],
		[241, 30],
	]);
});

/*
 * I contanti di due valute nello stesso conto (#307): € 200,00 per 32.000 JPY (1 € = 160), poi
 * € 100,00 per 800 CNY (1 € = 8). Una spesa di 200 CNY costa 200 × 100 / 800 = € 25,00: restano
 * 600 CNY costati € 75,00, gli yen non si muovono, e nel conto ci sono 200 + 75 = € 275,00.
 */
test("i contanti di due valute restano separati", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await login(page, account);
	await open(page, `/viaggi/${trip}`);

	const exchange = sheet(page, "Ho cambiato dei soldi");
	const change = async (given: string, received: string, currency?: string) => {
		await cashRow(page).first().click();
		if (currency) await chooseCurrency(page, field(exchange, "Valuta ricevuta"), "yuan", currency);
		await exchange.getByLabel("Quanto hai dato").fill(given);
		await exchange.getByLabel("Quanto hai ricevuto").fill(received);
		await exchange.getByRole("button", { name: "Salva cambio" }).click();
		await expect(exchange).toHaveCount(0);
	};
	await change("200", "32000");
	await expect(cashRow(page)).toContainText("JPY 32.000");
	await change("100", "800", "Yuan cinese");
	const yen = cashRow(page).filter({ hasText: "JPY" });
	const yuan = cashRow(page).filter({ hasText: "CNY" });
	await expect(yen).toContainText("JPY 32.000");
	await expect(yen).toContainText("200,00");
	await expect(yuan).toContainText("CNY 800,00");
	await expect(yuan).toContainText("100,00");
	await expect(cashRow(page)).toHaveCount(2);

	// L'ultimo cambio è in yuan: la spesa parte da lì.
	await addExpense(page).click();
	const expense = sheet(page, "Nuova spesa");
	await expect(expense.locator('[data-amount="typed"]'), "la valuta dell'ultimo cambio").toHaveText(/^CNY\s*0$/);
	await page.keyboard.type("200");
	await expense.getByRole("button", { name: "Continua" }).click();
	await expense.getByRole("button", { name: "Contanti", exact: true }).click();
	await expect(expense.getByText("€ 25,00 · dai tuoi contanti")).toBeVisible();
	await expect(expense.getByText("Dopo ti restano CNY 600,00.")).toBeVisible();
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);

	await expect(yuan).toContainText("CNY 600,00");
	await expect(yuan).toContainText("75,00");
	await expect(yen).toContainText("JPY 32.000");
	await expect(yen).toContainText("200,00");
	const [{ balance }] = await account.rest<{ balance: number }[]>("GET", "account_balances?type=eq.contanti&select=balance");
	expect(Number(balance)).toBe(275);
});

type Seeded = Awaited<ReturnType<typeof seedBasic>>;

/** Una spesa di oggi in un'altra valuta, già registrata. */
const spentIn = (account: TestAccount, s: Seeded, trip: string, people: string[], currency: string) =>
	account.rest("POST", "rpc/save_trip_expense", {
		p_expense_id: randomUUID(),
		p_trip_id: trip,
		p_kind: "spesa",
		p_date: todayNoon(),
		p_payer_id: people[0],
		p_original_amount: 120,
		p_currency: currency,
		p_amount: 15,
		p_split: "uguali",
		p_shares: people.map((person_id) => ({ person_id })),
		p_account_id: s.accounts.principale,
		p_category_id: s.cat("Ristoranti"),
	});

/*
 * Tre valute su un telefono basso: i chip stanno su una riga che scorre, sopra gli importi
 * rapidi, e «Altra valuta» si tocca anche quando esce dal bordo (#307).
 */
test("su un telefono basso i chip delle valute stanno su una riga che scorre", async ({ page, account }) => {
	await page.setViewportSize({ width: 375, height: 667 });
	const s = await seedBasic(account);
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await spentIn(account, s, trip, people, "CNY");
	// Tante categorie quante ne servono per una tendina più alta del posto che ha.
	await account.rest(
		"POST",
		"categories",
		Array.from({ length: 10 }, (_, i) => ({ user_id: account.id, name: `Voce ${i}`, icon: "Utensils", color: "aka", type: "spesa" })),
	);
	await login(page, account);
	await open(page, `/viaggi/${trip}?spesa=nuova`);
	const expense = sheet(page, "Nuova spesa");
	const typed = expense.locator('[data-amount="typed"]');
	await expect(typed).toHaveText(/^CNY\s*0$/);
	const other = expense.getByRole("button", { name: "Altra valuta" });
	const chips = [
		expense.getByRole("button", { name: "Scrivi in yen giapponesi" }),
		expense.getByRole("button", { name: "Scrivi in euro" }),
		other,
	];
	// Gli importi rapidi sono una riga: basta il primo pixel di uno.
	const quick = (await expense.getByRole("button", { name: "100", exact: true }).boundingBox())!;
	const first = (await chips[0].boundingBox())!;
	for (const chip of chips) {
		const box = (await chip.boundingBox())!;
		expect.soft(box.y, "una riga sola").toBe(first.y);
		expect.soft(box.y + box.height, "il chip finisce sopra gli importi rapidi").toBeLessThanOrEqual(quick.y);
	}

	// L'ultima è oltre il bordo, e scorrendo la riga si vede tutta.
	const row = other.locator("..");
	await expect(other).not.toBeInViewport({ ratio: 1 });
	await row.evaluate((el) => el.scrollTo({ left: el.scrollWidth }));
	await expect(other).toBeInViewport({ ratio: 1 });

	// Lasciata fuori a metà, si tocca vicino al bordo basso, col mouse: ciò che sta sopra in quel
	// punto prende il tocco, e una riga che scorresse sotto il dito lo manderebbe altrove.
	await row.evaluate((el) => el.scrollTo({ left: 0 }));
	const edge = (await row.boundingBox())!;
	const start = (await other.boundingBox())!;
	await row.evaluate((el, by) => el.scrollBy({ left: by }), start.x + start.width / 2 - (edge.x + edge.width));
	const half = (await other.boundingBox())!;
	expect(half.x + half.width, "esce dal bordo").toBeGreaterThan(edge.x + edge.width);
	await page.mouse.click(edge.x + edge.width - 4, half.y + half.height - 3);
	const currencies = sheet(page, "Scegli la valuta");
	await expect(currencies).toBeVisible();
	await expect(page.locator('[data-amount="typed"]')).toHaveText(/^CNY\s*0$/);
	await currencies.getByRole("button", { name: "Chiudi" }).click();
	await expect(currencies).toHaveCount(0);

	// Una tendina lunga sta tutta nella finestra, e scorrendo si arriva alla prima voce. Si aspetta
	// la fine del movimento con cui nasce, o il riquadro è ancora più piccolo di com'è.
	await page.keyboard.type("5");
	await expense.getByRole("button", { name: "Continua" }).click();
	const category = field(expense, "Categoria");
	await category.evaluate((el) => el.scrollIntoView({ block: "center" }));
	await category.click();
	const list = page.getByRole("listbox");
	await list.evaluate((el) => Promise.all(document.getAnimations().map((a) => a.finished)).then(() => el.scrollTo(0, 0)));
	const frame = (await list.boundingBox())!;
	expect(frame.y, "il bordo alto").toBeGreaterThanOrEqual(0);
	expect(frame.y + frame.height, "il bordo basso").toBeLessThanOrEqual(667);
	expect(frame.height, "l'elenco è più lungo del posto che ha").toBeLessThan(await list.evaluate((el) => el.scrollHeight));
	await expect(list.getByRole("option").first()).toBeInViewport({ ratio: 1 });
});

/* La valuta dal paese (#344). */
test("la valuta si trova dal paese, e una con tre decimali si dice", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await login(page, account);
	await open(page, `/viaggi/${trip}?spesa=nuova`);
	const expense = sheet(page, "Nuova spesa");
	await expense.getByRole("button", { name: "Altra valuta" }).click();
	const currencies = sheet(page, "Scegli la valuta");
	const search = currencies.getByLabel("Cerca", { exact: true });
	const inTrip = currencies.getByRole("heading", { name: "In questo viaggio" });
	const euro = currencies.getByRole("button", { name: /^Euro/ });
	const rows = currencies.locator("button[aria-pressed]");
	await expect(inTrip).toBeVisible();

	await search.fill("finla");
	// Il tastierino sotto ascolta i tasti: Backspace deve restare del campo.
	await search.press("Backspace");
	await expect(search).toHaveValue("finl");
	await expect(rows).toHaveCount(1);
	await expect(euro).toContainText("Finlandia");

	await search.fill("tunisia");
	await expect(currencies.getByText("Tunisia: dinaro tunisino", { exact: true })).toBeVisible();
	await expect(rows).toHaveCount(0);

	await currencies.getByRole("button", { name: "Svuota la ricerca" }).click();
	await expect(inTrip).toBeVisible();
	await expect(search, "svuotata, si continua a scrivere").toBeFocused();

	// Ritoccare la valuta già scelta è uscire: gli euro scritti a mano restano.
	await currencies.getByRole("button", { name: "Chiudi" }).click();
	await page.keyboard.type("1000");
	await expense.getByRole("button", { name: "Continua" }).click();
	await expense.getByLabel("Importo in euro").fill("7,77");
	await expense.getByRole("button", { name: /Cambia importo/ }).click();
	await expense.getByRole("button", { name: "Altra valuta" }).click();
	await currencies.getByRole("button", { name: /^Yen giapponese/ }).first().click();
	await expense.getByRole("button", { name: "Continua" }).click();
	await expect(expense.getByLabel("Importo in euro")).toHaveValue("7,77");

	// Nel cambio di contanti la valuta dei propri conti non si può scegliere, e si dice perché.
	await open(page, `/viaggi/${trip}`);
	await cashRow(page).first().click();
	const exchange = sheet(page, "Ho cambiato dei soldi");
	await field(exchange, "Valuta ricevuta").click();
	await search.fill("italia");
	await expect(currencies.getByText("È la valuta dei tuoi conti: scegli quella che hai ricevuto.", { exact: true })).toBeVisible();
	await expect(rows).toHaveCount(0);
});

/** Col mouse una riga che scorre non si scorre, e «Altra valuta» resterebbe fuori (#307). */
test("@desktop sul computer le valute vanno a capo", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	await spentIn(account, s, trip, people, "CNY");
	await spentIn(account, s, trip, people, "USD");
	await login(page, account);
	await open(page, `/viaggi/${trip}?spesa=nuova`);
	const expense = sheet(page, "Nuova spesa");
	await expect(expense.getByRole("button", { name: /^Scrivi in / })).toHaveCount(3);
	await expect(expense.getByRole("button", { name: "Altra valuta" })).toBeInViewport({ ratio: 1 });
});

/*
 * Oggi si è pagato in contanti; l'albergo di fra cinque giorni, già segnato, sulla carta. La
 * spesa nuova riparte da oggi: valuta e conto, non quelli dell'albergo (#307).
 */
test("un albergo segnato per dopo non decide valuta né Carta o Contanti", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	const [cash] = await account.rest<{ id: string }[]>("POST", "accounts", [
		{ user_id: account.id, name: "Busta", type: "contanti", initial_balance: 300 },
	]);
	const add = (date: string, original: number, currency: string, amount: number, from: string) =>
		account.rest("POST", "rpc/save_trip_expense", {
			p_expense_id: randomUUID(),
			p_trip_id: trip,
			p_kind: "spesa",
			p_date: date,
			p_payer_id: people[0],
			p_original_amount: original,
			p_currency: currency,
			p_amount: amount,
			p_split: "uguali",
			p_shares: people.map((person_id) => ({ person_id })),
			p_account_id: from,
			p_category_id: s.cat("Ristoranti"),
		});
	await add(todayNoon(), 1700, "JPY", 10, cash.id);
	await add(todayNoon(-5), 90, "EUR", 90, s.accounts.revolut);
	await login(page, account);
	await open(page, `/viaggi/${trip}?spesa=nuova`);
	const expense = sheet(page, "Nuova spesa");
	await expect(expense.locator('[data-amount="typed"]')).toHaveText(/^JPY\s*0$/);
	await page.keyboard.type("1700");
	await expense.getByRole("button", { name: "Continua" }).click();
	await expect(expense.getByRole("button", { name: "Contanti", exact: true })).toHaveAttribute("aria-pressed", "true");
	await expect(expense.getByText("Conto: Busta")).toBeVisible();
});

/*
 * Il «caso di prova» del modello (§ 2), con le cinque spese: le stesse cifre in quattro
 * pagine. Due schermate non possono rispondere diversamente alla stessa domanda.
 */
test("il caso di prova dà le stesse cifre in home, Conti, Analisi e nel viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	// La cena c'è già: 60,00 pagata da me per tre.
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const [me, anna, marco] = people;
	const add = (notes: string, payer: string, original: number, currency: string, amount: number, who: string[]) =>
		account.rest("POST", "rpc/save_trip_expense", {
			p_expense_id: randomUUID(),
			p_trip_id: trip,
			p_kind: "spesa",
			p_date: todayNoon(),
			p_payer_id: payer,
			p_original_amount: original,
			p_currency: currency,
			p_amount: amount,
			p_split: "uguali",
			p_shares: who.map((person_id) => ({ person_id })),
			p_account_id: payer === me ? s.accounts.principale : null,
			p_category_id: s.cat("Ristoranti"),
			p_notes: notes,
		});
	await add("Alloggio", anna, 540, "EUR", 540, people);
	await add("Treno", marco, 15300, "JPY", 90, people);
	await add("Museo", me, 6800, "JPY", 40, [me, anna]);
	await add("Pranzo", me, 1700, "JPY", 10, [me]);
	await login(page, account);

	await open(page, `/viaggi/${trip}`);
	await expect(group(page)).toContainText(/€ 150,00devi/);
	await group(page).click();
	const accounts = flat(await sheet(page, "Con il gruppo").innerText());
	expect(accounts).toContain("Speso in tutto € 740,00");
	expect(accounts).toContain("La tua parte € 260,00");
	expect(accounts).toContain("Hai pagato tu € 110,00");
	expect(accounts).toContain("Devi al gruppo € 150,00");
	await expect(page.getByRole("button", { name: /Tu → Anna/ })).toContainText("150,00");
	await expect(page.getByRole("button", { name: /Marco → Anna/ })).toContainText("140,00");
	await page.keyboard.press("Escape");
	await expect(sheet(page, "Con il gruppo")).toHaveCount(0);
	// Le ultime tre, e il resto a richiesta.
	await expect(page.getByRole("button", { name: /Alloggio/ })).toHaveCount(0);
	await page.getByRole("button", { name: "Vedi tutte e 5" }).click();
	await expect(page.getByRole("button", { name: /Pranzo/ })).toContainText("Solo per te");
	// In euro non c'è un importo d'origine da ripetere.
	await expect(page.getByRole("button", { name: /Alloggio/ })).not.toContainText("EUR");

	// Le uscite sono la mia parte: 260, non i 110 che ho pagato né i 740 del gruppo.
	await open(page, "/?conto=");
	expect(await homeFlow(page)).toBe(-260);
	const home = (await page.getByRole("region", { name: "Saldo e flusso" }).innerText()).replace(/\s+/g, "");
	expect(home, "1800 meno la mia parte").toContain("€1540,00");
	await expect(page.getByRole("region", { name: "Viaggi" })).toContainText("Devi € 150,00");
	await open(page, "/analisi?conto=");
	expect(await analisiFlow(page)).toBe(-260);

	await open(page, "/conti");
	const conti = flat(await page.locator("body").innerText());
	expect(conti, "dal conto sono usciti i 110 pagati").toMatch(/Conto principale € 1\.?390,00/);
	expect(conti).toMatch(/Giappone .*€ 150,00 devi al gruppo/);
});

/*
 * L'esempio del modello (§ 3): 200 € per 32.000 yen, commissioni comprese. Il saldo del conto
 * dei contanti è un calcolo indipendente dagli euro rimasti mostrati nel viaggio.
 */
test("i contanti cambiati danno il prezzo alle spese, e un prelievo non è una spesa", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const balance = async () => {
		const rows = await account.rest<{ balance: number }[]>("GET", "account_balances?type=eq.contanti&select=balance");
		expect(rows, "un conto «Contanti» solo").toHaveLength(1);
		return Number(rows[0].balance);
	};
	await login(page, account);
	await open(page, `/viaggi/${trip}`);

	const exchange = sheet(page, "Ho cambiato dei soldi");
	const change = async (given: string, received: string) => {
		await cashRow(page).click();
		await exchange.getByLabel("Quanto hai dato").fill(given);
		await exchange.getByLabel("Quanto hai ricevuto").fill(received);
	};
	await change("200", "32000");
	await expect(exchange.getByText("1 € = 160 JPY")).toBeVisible();
	await expect(exchange.getByText("I contanti li tiene Seichi in un conto «Contanti», fra i tuoi conti.")).toBeVisible();
	await exchange.getByRole("button", { name: "Salva cambio" }).click();
	await expect(exchange).toHaveCount(0);
	const left = cashRow(page);
	await expect(left).toContainText("JPY 32.000");
	await expect(left).toContainText("200,00");
	expect(await balance()).toBe(200);

	// Una spesa da 8.000 pagata coi contanti: 50 €, e lo dice.
	const spend = async (amount: string) => {
		await addExpense(page).click();
		await page.keyboard.type(amount);
		await sheet(page, "Nuova spesa").getByRole("button", { name: "Continua" }).click();
		await sheet(page, "Nuova spesa").getByRole("button", { name: "Contanti", exact: true }).click();
	};
	const expense = sheet(page, "Nuova spesa");
	await spend("8000");
	await expect(expense.getByText("Dopo ti restano JPY 24.000.")).toBeVisible();
	await expect(expense.getByText("€ 50,00 · dai tuoi contanti")).toBeVisible();
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);
	await expect(left).toContainText("JPY 24.000");
	await expect(left).toContainText("150,00");
	expect(await balance()).toBe(150);

	// Un secondo cambio, a un altro tasso, si mescola e non tocca la spesa già scritta.
	await change("100", "17000");
	await exchange.getByRole("button", { name: "Salva cambio" }).click();
	await expect(exchange).toHaveCount(0);
	await expect(left).toContainText("JPY 41.000");
	await expect(left).toContainText("250,00");
	const [first] = await account.rest<{ amount: number }[]>("GET", "trip_expenses?original_amount=eq.8000&select=amount");
	expect(Number(first.amount)).toBe(50);

	// Più dei contanti segnati: avvisa e non blocca.
	await spend("50000");
	await expect(expense.getByText("Restano JPY 41.000: forse manca un cambio da segnare.")).toBeVisible();
	await expect(expense.getByRole("button", { name: "Salva spesa" })).toBeEnabled();
	await expense.getByRole("button", { name: "Chiudi", exact: true }).click();
	await expect(expense).toHaveCount(0);

	// Gli ultimi: zero contanti, zero euro, e la riga torna un invito.
	await spend("41000");
	await expect(expense.getByText("€ 250,00 · dai tuoi contanti")).toBeVisible();
	await expense.getByRole("button", { name: "Salva spesa" }).click();
	await expect(expense).toHaveCount(0);
	await expect(left).toContainText("Segna un cambio o un prelievo");
	expect(await balance()).toBe(0);

	// I due cambi hanno spostato 300 €, e nelle uscite c'è solo la mia parte delle tre spese.
	await open(page, "/?conto=");
	expect(await homeFlow(page)).toBeCloseTo(-(20 + 16.67 + 83.34), 2);

	// Un cambio si riapre dalla sua riga, e si elimina.
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: "Vedi tutte e 5" }).click();
	await page.getByRole("button", { name: /Soldi cambiati/ }).first().click();
	const edit = sheet(page, "Modifica cambio");
	await edit.getByRole("button", { name: "Elimina", exact: true }).click();
	await edit.getByRole("button", { name: "Elimina cambio" }).click();
	await expect(edit).toHaveCount(0);
	await expect(left).toContainText("Forse manca un cambio da segnare");
});

test("una spesa spostata sui contanti prende il loro prezzo, e ciò che si scrive a mano resta", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const [cash] = await account.rest<{ id: string }[]>("POST", "accounts", [
		{ user_id: account.id, name: "Busta", type: "contanti", initial_balance: 0 },
	]);
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await cashRow(page).click();
	const exchange = sheet(page, "Ho cambiato dei soldi");
	await exchange.getByLabel("Quanto hai dato").fill("200");
	await exchange.getByLabel("Quanto hai ricevuto").fill("32000");
	await exchange.getByRole("button", { name: "Salva cambio" }).click();
	await expect(exchange).toHaveCount(0);

	// Più dei contanti, e nessuna spesa fatta da lì: il prezzo viene dal cambio, e lo dice.
	await addExpense(page).click();
	const fresh = sheet(page, "Nuova spesa");
	await page.keyboard.type("50000");
	await fresh.getByRole("button", { name: "Continua" }).click();
	await fresh.getByRole("button", { name: "Contanti", exact: true }).click();
	// Un conto di contanti c'è già: si usa quello.
	await expect(fresh.getByText("Conto: Busta")).toBeVisible();
	await expect(fresh.getByLabel("Importo in euro")).toHaveValue("312,50");
	await expect(fresh.getByText("Dall'ultimo cambio di contanti. Se è diverso, correggilo.")).toBeVisible();
	await fresh.getByRole("button", { name: "Chiudi", exact: true }).click();
	await expect(fresh).toHaveCount(0);

	// 10.200 JPY segnati sulla carta a 60 €: coi contanti ne valgono 63,75.
	await page.getByRole("button", { name: /Cena/ }).click();
	const edit = sheet(page, "Modifica spesa");
	const euros = edit.getByLabel("Importo in euro");
	await expect(euros).toHaveValue("60");
	await edit.getByRole("button", { name: "Contanti", exact: true }).click();
	await expect(euros).toHaveValue("63,75");
	await euros.fill("60");
	await expect(euros, "ciò che si scrive a mano resta").toHaveValue("60");
	await edit.getByRole("button", { name: "Chiudi", exact: true }).click();
	await expect(edit).toHaveCount(0);

	await page.getByRole("button", { name: /Cena/ }).click();
	await edit.getByRole("button", { name: "Contanti", exact: true }).click();
	await edit.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(edit).toHaveCount(0);
	await expect(cashRow(page)).toContainText("JPY 21.800");
	const [{ balance }] = await account.rest<{ balance: number }[]>("GET", `account_balances?id=eq.${cash.id}&select=balance`);
	expect(Number(balance)).toBe(136.25);
});

test("andare e tornare dai contanti lascia la spesa sulla sua carta", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, expense, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	// Una spesa più recente, da un'altra carta: è lei la proposta.
	await account.rest("POST", "rpc/save_trip_expense", {
		p_expense_id: randomUUID(),
		p_trip_id: trip,
		p_kind: "spesa",
		p_date: todayNoon(-1),
		p_payer_id: people[0],
		p_original_amount: 1700,
		p_currency: "JPY",
		p_amount: 10,
		p_split: "uguali",
		p_shares: people.map((person_id) => ({ person_id })),
		p_account_id: s.accounts.revolut,
		p_category_id: s.cat("Ristoranti"),
	});
	await login(page, account);
	await open(page, `/viaggi/${trip}?spesa=${expense}`);
	const edit = sheet(page, "Modifica spesa");
	await expect(edit.getByText("Conto: Conto principale")).toBeVisible();
	await edit.getByRole("button", { name: "Contanti", exact: true }).click();
	await expect(edit.getByText(/I contanti li tiene Seichi/)).toBeVisible();
	await edit.getByRole("button", { name: "Carta", exact: true }).click();
	await expect(edit.getByText("Conto: Conto principale")).toBeVisible();
});

test("euro in contanti dati per yen in contanti: lo stesso conto, e si corregge", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const [cash] = await account.rest<{ id: string }[]>("POST", "accounts", [
		{ user_id: account.id, name: "Busta", type: "contanti", initial_balance: 300 },
	]);
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await cashRow(page).click();
	const exchange = sheet(page, "Ho cambiato dei soldi");
	await exchange.getByLabel("Quanto hai dato").fill("200");
	await exchange.getByLabel("Quanto hai ricevuto").fill("32000");
	// Il primo «Cambia» è sotto ciò che ho dato.
	await exchange.getByRole("button", { name: "Cambia" }).first().click();
	await choose(exchange, "Conto", "Busta");
	await exchange.getByRole("button", { name: "Salva cambio" }).click();
	await expect(exchange).toHaveCount(0);
	const read = () => account.rest("GET", "trip_expenses?kind=eq.cambio&select=account_id,to_account_id,original_amount");
	expect(await read()).toEqual([{ account_id: cash.id, to_account_id: cash.id, original_amount: 32000 }]);
	await expect(cashRow(page)).toContainText("JPY 32.000");

	await page.getByRole("button", { name: /Soldi cambiati/ }).click();
	const edit = sheet(page, "Modifica cambio");
	await edit.getByLabel("Quanto hai ricevuto").fill("31000");
	await edit.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(edit).toHaveCount(0);
	expect(await read()).toEqual([{ account_id: cash.id, to_account_id: cash.id, original_amount: 31000 }]);
});

test("rimasti soli, una spesa divisa a importi si corregge ancora", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, expense, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await account.rest("POST", "rpc/save_trip_expense", {
		p_expense_id: expense,
		p_trip_id: trip,
		p_kind: "spesa",
		p_date: todayNoon(),
		p_payer_id: people[0],
		p_original_amount: 30,
		p_currency: "EUR",
		p_amount: 30,
		p_split: "diverse",
		p_shares: [{ person_id: people[0], original_amount: 30 }],
		p_account_id: s.accounts.principale,
		p_category_id: s.cat("Ristoranti"),
		p_notes: "Cena di gruppo",
	});
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: "Modifica", exact: true }).click();
	const settings = sheet(page, "Modifica viaggio");
	for (const who of ["Anna", "Marco"]) await settings.getByRole("button", { name: `Togli ${who}` }).click();
	await settings.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(settings).toHaveCount(0);
	await page.getByRole("button", { name: /Cena di gruppo/ }).click();
	const edit = sheet(page, "Modifica spesa");
	await edit.getByRole("button", { name: /Cambia importo/ }).click();
	await page.keyboard.press("Backspace");
	await page.keyboard.press("Backspace");
	await page.keyboard.type("35");
	await edit.getByRole("button", { name: "Continua" }).click();
	await edit.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(edit).toHaveCount(0);
	const [{ amount }] = await account.rest<{ amount: number }[]>("GET", `trip_shares?expense_id=eq.${expense}&select=amount`);
	expect(Number(amount)).toBe(35);
});

test("un tocco doppio sul tastierino scrive una cifra sola, due tocchi veri due", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, `/viaggi/${trip}?spesa=nuova`);
	const typed = sheet(page, "Nuova spesa").locator('[data-amount="typed"]');
	const five = sheet(page, "Nuova spesa").getByRole("button", { name: "5", exact: true });
	const click = () => five.evaluate((el) => el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 })));
	await five.evaluate((el) => {
		for (let i = 0; i < 2; i++) el.dispatchEvent(new MouseEvent("click", { bubbles: true, detail: 1 }));
	});
	await expect(typed).toHaveText(/JPY\s*5$/);
	await page.waitForTimeout(150);
	await click();
	await expect(typed).toHaveText(/JPY\s*55$/);
});
