import type { Page } from "@playwright/test";
import { choose, field, newMovement } from "./support/app";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip, todayNoon } from "./support/seed";

/**
 * Un viaggio non falsa il resto dell'app (#305): una cena da € 60,00 pagata da me per tre
 * vale € 20,00 nelle Spese, e il conto collegato non si comporta come un conto qualunque.
 *
 * Il difetto che custodisce: ogni lettore di `accounts` e di `transactions` scritto prima
 * dei viaggi li tratterebbe come gli altri (`docs/progetti/viaggi/modello.md`, § 6).
 *
 * Controprove:
 *   c1 · togliere `hideTripTwins` dalle chiamate di Movimenti: il primo test cade su «una
 *        riga sola»;
 *   c2 · `activeAccounts()` senza `isOwnAccount`: cade su «2 conti attivi»;
 *   c3 · togliere `.is("trip_expense_id", null)` da `updateTransaction()` e da
 *        `deleteTransaction()`: il secondo test cade sul messaggio (i dati li difende il
 *        database, `viaggi.test.sql`);
 *   c4 · togliere il filtro da `fetchAccounts()`: il terzo cade su «il conto non si propone»;
 *   c5 · togliere il controllo da `updatePreferences()`: cade sul messaggio della valuta;
 *   c8 · togliere `isOwnAccount` dal controllo del conto nella home: «non è un conto da
 *        guardare» cade.
 */
const rows = (page: Page) => page.getByRole("button", { name: /Cena di gruppo/ }).filter({ visible: true });

test("la cena per tre entra nei numeri con la sola mia parte", async ({ page, account }) => {
	const s = await seedBasic(account); // Conto principale 1500, Revolut 300
	await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);

	// Saldo: 1800 meno i miei 20. I 40 che il gruppo mi deve sono ancora miei.
	await open(page, "/?conto=");
	const hero = page.getByRole("region", { name: "Saldo e flusso" });
	await expect(hero.getByText("Saldo · 2 conti attivi", { exact: true })).toBeVisible();
	const text = (await hero.innerText()).replace(/\s+/g, "");
	expect(text).toContain("€1780,00");
	expect(text, "nelle uscite solo la mia parte").toContain("20,00");
	expect(text).not.toContain("60,00");

	// Movimenti, su tutti i conti: una riga sola, la mia parte.
	await open(page, "/transazioni?conto=");
	await expect(rows(page), "una riga sola").toHaveCount(1);
	await expect(rows(page)).toContainText("20,00");

	// Guardando il conto da cui ho pagato, i 60 usciti da lì: è il suo estratto.
	await open(page, `/transazioni?conto=${s.accounts.principale}`);
	await expect(rows(page)).toHaveCount(1);
	await expect(rows(page)).toContainText("60,00");
});

test("un movimento di viaggio non si cambia e non si elimina da Movimenti", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { expense } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const saved = () =>
		account.rest<unknown[]>("GET", `transactions?trip_expense_id=eq.${expense}&select=id,type,amount,notes&order=type`);
	const before = await saved();
	expect(before).toHaveLength(2);
	await login(page, account);

	await open(page, `/transazioni?conto=${s.accounts.principale}`);
	await rows(page).click();
	const movement = page.getByRole("dialog", { name: "Modifica movimento" });
	await movement.getByRole("button", { name: "Elimina", exact: true }).click();
	await movement.getByRole("button", { name: "Elimina movimento" }).click();
	await expect(movement.getByText("Questo movimento fa parte di un viaggio: si cambia dalla spesa del viaggio.")).toBeVisible();
	expect(await saved()).toEqual(before);

	// E nemmeno si modifica: è un'altra action, con la sua condizione.
	await page.reload();
	await rows(page).click();
	await movement.getByLabel("Descrizione").fill("Cena cambiata");
	await movement.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(movement.getByText("Questo movimento fa parte di un viaggio: si cambia dalla spesa del viaggio.")).toBeVisible();
	expect(await saved()).toEqual(before);
});

test("il conto del viaggio non è un conto da guardare", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { account: tripAccount } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);
	const hero = page.getByRole("region", { name: "Saldo e flusso" });

	// Dall'indirizzo e dal cookie: la home torna su tutti i conti.
	await open(page, `/?conto=${tripAccount}`);
	await expect(hero.getByText("Saldo · 2 conti attivi", { exact: true })).toBeVisible();
	await page.context().addCookies([{ name: "seichi-account", value: tripAccount, url: new URL(page.url()).origin }]);
	await open(page, "/");
	await expect(hero.getByText("Saldo · 2 conti attivi", { exact: true })).toBeVisible();
});

test("il conto del viaggio non si propone in un movimento nuovo", async ({ page, account }) => {
	const s = await seedBasic(account);
	await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	await login(page, account);

	await open(page, "/conti");
	// Fra i conti non c'è, e il conteggio lo conferma.
	await expect(page.getByText("Saldo · 2 conti attivi").filter({ visible: true })).toBeVisible();
	await expect(page.getByRole("link", { name: /Giappone/ })).toHaveCount(0);

	await newMovement(page, "Spesa", "5");
	await field(page, "Conto").click();
	await expect(page.getByRole("option", { name: /Revolut/ })).toBeVisible();
	await expect(page.getByRole("option", { name: /Giappone/ }), "il conto non si propone").toHaveCount(0);
});

test("con un viaggio aperto la valuta non cambia", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip, expense } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const currency = async () =>
		(await account.rest<{ currency: string }[]>("GET", `profiles?id=eq.${account.id}&select=currency`))[0].currency;
	const pick = async (name: RegExp) => {
		await page.getByRole("button", { name: /^Valuta/ }).click();
		await page.getByRole("listbox", { name: "Valuta" }).getByRole("option", { name }).click();
	};
	await login(page, account);
	await open(page, "/impostazioni");
	await pick(/Dollaro|USD/);
	await expect(page.getByText(/Con un viaggio aperto la valuta non si può cambiare/)).toBeVisible();
	expect(await currency()).toBe("EUR");

	// Il gemello: chiuso il viaggio, si può.
	await account.rest("POST", "rpc/delete_trip_expense", { p_expense_id: expense });
	await account.rest("POST", "rpc/close_trip", { p_trip_id: trip, p_closed: true });
	await open(page, "/impostazioni");
	await pick(/Dollaro|USD/);
	await expect.poll(currency).toBe("USD");
});

/*
 * La carta riporta la cena il giorno dopo: l'import la scriverebbe una seconda volta, perché
 * i movimenti di un viaggio non hanno una `import_key`. In partenza si salta. Controprove:
 * c6, `tripMovements` sempre vuoto in `analyzeImport()`: cade sull'avviso; c7, `runImport()`
 * che non legge `skip`: cade sulle righe scritte.
 */
test("l'import salta le righe già registrate in un viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const day = (ago: number) => todayNoon(ago).slice(0, 10);
	const csv = [
		"date,type,asset_class,name,amount,fee,tax,description,transaction_id,counterparty_name,counterparty_iban,payment_reference",
		`${day(0)},CARD_TRANSACTION,,Izakaya,-60.000000,,,Card,e2e-cena,,,`,
		`${day(0)},CARD_TRANSACTION,,Izakaya,-12.000000,,,Card,e2e-altro,,,`,
	].join("\n");
	await login(page, account);
	await open(page, "/impostazioni/importa");
	await page.locator('input[type="file"]').setInputFiles({ name: "estratto.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") });
	await expect(page.getByText(/^Estratto Trade Republic/)).toBeVisible();

	// Sul conto con cui non ho pagato non c'è niente da segnalare.
	await choose(page, "Conto dell'estratto", "Revolut");
	await page.getByRole("button", { name: "Continua" }).click();
	await expect(page.getByText("2 movimenti trovati")).toBeVisible();
	const warning = page.getByText("1 riga sembra già registrata in un viaggio.");
	await expect(warning).toHaveCount(0);

	await open(page, "/impostazioni/importa");
	await page.locator('input[type="file"]').setInputFiles({ name: "estratto.csv", mimeType: "text/csv", buffer: Buffer.from(csv, "utf8") });
	await expect(page.getByText(/^Estratto Trade Republic/)).toBeVisible();
	await choose(page, "Conto dell'estratto", "Conto principale");
	await page.getByRole("button", { name: "Continua" }).click();
	await expect(warning).toBeVisible();
	const skip = page.getByRole("checkbox", { name: "Saltala: conterebbe due volte" });
	await expect(skip).toBeChecked();

	await page.getByRole("button", { name: "Continua" }).click();
	await expect(page.getByText("1 movimento da importare")).toBeVisible();
	await expect(page.getByText("1 riga già in un viaggio, saltata")).toBeVisible();
	await page.getByRole("button", { name: "Importa", exact: true }).click();
	await expect(page.getByText("Import completato")).toBeVisible();
	expect(await account.rest("GET", "transactions?import_key=not.is.null&select=amount")).toEqual([{ amount: 12 }]);
});
