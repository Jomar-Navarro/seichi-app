import type { Page } from "@playwright/test";
import { choose } from "./support/app";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip } from "./support/seed";

/**
 * Le schermate di un viaggio (#305, scheda `docs/design/schede/viaggi.md`). I numeri sono
 * quelli del «caso di prova» di `docs/progetti/viaggi/modello.md`, ridotto alla cena.
 *
 * Controprove:
 *   s1 · `proposeAmount()` che restituisce sempre `null`: il primo test cade su «come
 *        l'ultima spesa»;
 *   s2 · `valid` senza `shares !== null`: «importi diversi» cade sul bottone spento;
 *   s3 · `useOpenMovement()` che apre sempre `openEditModal`: cade «un movimento apre la sua spesa»;
 *   s4 · `closePanel()` che non toglie `?spesa=`: lo stesso test cade sull'indirizzo;
 *   s5 · il `redirect` tolto da `/conti/[id]`: cade «il conto collegato porta al viaggio».
 */
const glass = (page: Page, name: string) => page.getByRole("region", { name, exact: true }).filter({ visible: true });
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
	await trip.getByLabel("Nome", { exact: true }).fill("Giappone");
	await choose(trip, "Valuta del viaggio", "Yen giapponese · JPY");
	await trip.getByRole("button", { name: "Aggiungi", exact: true }).click();
	await trip.getByLabel("Nome di chi parte con te").fill("Anna");
	await page.keyboard.press("Enter");
	// Un nome scritto e non aggiunto vale lo stesso.
	await trip.getByLabel("Nome di chi parte con te").fill("Marco");
	await trip.getByRole("button", { name: "Conto principale" }).click();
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

	await expect.poll(async () => flat(await glass(page, "Ti devono").innerText())).toContain("40");
	const row = page.getByRole("button", { name: /Cena/ });
	await expect(row).toContainText("Pagato da te · in 3");
	await expect(row).toContainText("60,00");
	await expect(row).toContainText("JPY 10.200");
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
	await expect.poll(async () => flat(await glass(page, "Ti devono").innerText())).toContain("46");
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
	await edit.getByLabel("La parte di Tu").fill("2550");
	await edit.getByLabel("La parte di Anna").fill("5100");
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
	await expect.poll(async () => flat(await glass(page, "Ti devono").innerText())).toContain("45");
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
		await page.getByRole("button", { name: `${who} → Tu` }).first().click();
		const refund = sheet(page, "Rimborso");
		await refund.getByRole("button", { name: "Salva rimborso" }).click();
		await expect(refund).toHaveCount(0);
	}
	await expect(glass(page, "Siete pari")).toBeVisible();
	await expect(page.getByRole("heading", { name: "Per pareggiare" })).toHaveCount(0);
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
	await edit.getByRole("button", { name: /Elimina viaggio/ }).click();
	await expect(edit.getByText(/Va via 1 voce del viaggio/)).toBeVisible();
	await edit.getByRole("button", { name: "Elimina viaggio" }).click();
	await expect(page).toHaveURL(/\/viaggi$/);
	await expect(page.getByText("Ancora nessun viaggio")).toBeVisible();
	expect(await account.rest("GET", "trips?select=id")).toEqual([]);
	expect(await account.rest("GET", "transactions?trip_expense_id=not.is.null&select=id")).toEqual([]);
});

test("sul computer il viaggio sta accanto all'elenco @desktop", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	await open(page, "/viaggi");
	const rail = page.getByRole("navigation", { name: "Viaggi" });
	await expect(rail.getByRole("link", { name: /Giappone/ })).toHaveAttribute("aria-current", "page");
	await expect(glass(page, "Ti devono")).toBeVisible();
	// Due colonne: il vetro e «Per pareggiare» partono alla stessa altezza.
	const left = await glass(page, "Ti devono").boundingBox();
	const right = await page.getByRole("heading", { name: "Per pareggiare" }).filter({ visible: true }).boundingBox();
	expect(Math.abs((left?.y ?? 0) - (right?.y ?? 999))).toBeLessThan(30);
	await rail.getByRole("link", { name: /Giappone/ }).click();
	await expect(page).toHaveURL(new RegExp(`/viaggi/${trip}$`));
	await expect(rail).toBeVisible();
});
