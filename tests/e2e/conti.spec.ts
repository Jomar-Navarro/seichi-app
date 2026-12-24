import type { Page } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * Due rami dei conti dichiarati e mai provati (#175).
 *
 * 1. «riattiva» un conto archiviato (#62): il ramo non era mai stato
 *    verificato, perché l'account di collaudo non aveva conti archiviati. Una
 *    prova che si autoesclude resta dichiarata finché non la si riprende.
 * 2. il saldo iniziale negativo dal telefono (residuo della #119): il
 *    tastierino decimale di iOS non ha il meno, e un conto in rosso non si
 *    apriva. Ora c'è il comando ± accanto al campo.
 *
 * Controprove:
 *   c1 · in `setAccountArchived()` scrivere sempre `archived: true`: il primo
 *        test cade su «la riga torna fra gli attivi». (Togliere il
 *        `router.refresh()` di `reactivate()` NON lo fa cadere, e non deve: la
 *        action chiama `revalidatePath`, e la risposta di una server action che
 *        rivalida porta già la pagina aggiornata. Quella era la controprova
 *        sbagliata, provata e scartata il 2026-11-22.)
 *   c2 · togliere il comando ± da `AccountSheet`: il secondo test cade al
 *        primo tocco su «Saldo negativo»;
 *   c3 · togliere `onPointerDown` dal comando: il secondo test cade su «il
 *        fuoco resta nel campo» — sul telefono la tastiera si chiuderebbe a
 *        ogni tocco.
 */

/**
 * Il saldo nel vetro della home (30b): «€ 1800,00» → 1800. L'etichetta deve
 * dire «Saldo · {conteggio}»; il primo importo del vetro è il saldo, il
 * flusso viene dopo.
 */
async function homeBalance(page: Page, count: string) {
	const hero = page.getByRole("region", { name: "Saldo e flusso" });
	await expect(hero.getByText(`Saldo · ${count}`, { exact: true })).toBeVisible();
	const text = (await hero.innerText()).replace(/\s+/g, " ");
	const m = /€ ?(-?[\d.]+) ?,(\d{2})/.exec(text);
	if (!m) throw new Error(`nessun importo nel vetro del saldo: ${text}`);
	return Number(m[1].replace(/\./g, "") + "." + m[2]);
}

test("un conto archiviato si riattiva: torna nel saldo, nel selettore e fra gli attivi", async ({ page, account }) => {
	const s = await seedBasic(account); // Conto principale 1500, Revolut 300
	// L'archiviazione è il preparativo, non la prova: il percorso dal dettaglio
	// del conto ha lo scenario suo, qui sotto.
	await account.rest("PATCH", `accounts?id=eq.${s.accounts.revolut}`, { archived: true });
	await login(page, account);

	// Prima: Revolut è fuori dal saldo e dal selettore.
	await open(page, "/?conto=");
	expect(await homeBalance(page, "1 conto attivo")).toBe(1500);
	await page.getByRole("button", { name: /Tutti i conti/ }).first().click();
	await expect(page.getByRole("button", { name: /Revolut/ })).toHaveCount(0);

	await open(page, "/conti");
	const archivedSection = page.getByRole("region", { name: "Archiviati" });
	await expect(archivedSection).toBeVisible();
	await archivedSection.getByRole("button", { name: "Riattiva" }).click();

	// La pagina lo dice: la sezione degli archiviati sparisce e il conteggio sale.
	await expect(archivedSection, "la riga torna fra gli attivi").toHaveCount(0);
	await expect(page.getByText("Saldo · 2 conti attivi")).toBeVisible();
	await expect(page.locator(".sr-only[data-dialog-keep-alive]")).toHaveText("Conto riattivato.");
	const [row] = await account.rest<{ archived: boolean }[]>("GET", `accounts?id=eq.${s.accounts.revolut}&select=archived`);
	expect(row.archived).toBe(false);

	// E torna nel saldo e nel selettore della home.
	await open(page, "/?conto=");
	expect(await homeBalance(page, "2 conti attivi")).toBe(1800);
	await page.getByRole("button", { name: /Tutti i conti/ }).first().click();
	await expect(page.getByRole("button", { name: /Revolut/ }).first()).toBeVisible();
});

test("un saldo iniziale negativo si scrive col comando ±, senza il tasto meno", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/conti");

	await page.getByRole("button", { name: "Nuovo conto" }).filter({ visible: true }).first().click();
	const sheet = page.getByRole("dialog", { name: "Nuovo conto" });
	await sheet.getByPlaceholder("Es. Conto corrente, Contanti…").fill("Carta di credito");

	// Solo cifre e virgola, come dal tastierino decimale di iOS: il meno non c'è.
	const balance = sheet.locator('input[inputmode="decimal"]');
	await balance.fill("120,50");
	const sign = sheet.getByRole("button", { name: "Saldo negativo" });
	await expect(sign).toHaveAttribute("aria-pressed", "false");
	await sign.click();
	await expect(balance).toHaveValue("-120,50");
	await expect(sign).toHaveAttribute("aria-pressed", "true");
	// Il fuoco resta nel campo: sul telefono la tastiera non si chiude. Con un
	// mouse VERO, premuto e tenuto: un `pointerdown` sintetico non sposta mai
	// il fuoco, e la prova passerebbe senza aver guardato.
	await balance.focus();
	await sign.hover();
	await page.mouse.down();
	await expect(balance, "il fuoco resta nel campo").toBeFocused();
	await page.mouse.up(); // il click: torna al positivo
	await expect(balance).toHaveValue("120,50");
	await sign.click();
	await expect(balance).toHaveValue("-120,50");

	// Il gemello: un secondo tocco torna al positivo, un terzo al negativo.
	await sign.click();
	await expect(balance).toHaveValue("120,50");
	await sign.click();

	await sheet.getByRole("button", { name: "Salva conto" }).click();
	await expect(sheet).toHaveCount(0);
	const rows = await account.rest<{ name: string; initial_balance: number }[]>(
		"GET",
		"accounts?select=name,initial_balance&name=eq.Carta%20di%20credito",
	);
	expect(rows).toHaveLength(1);
	expect(Number(rows[0].initial_balance)).toBe(-120.5);
});

/**
 * Lo swipe è uscito (30e, D15): Modifica e Archivia stanno nel conto. Il
 * percorso nuovo, dalla riga della lista fino al database, e il ritorno con
 * «Riattiva» dal vetro del conto archiviato ([cambia cosa fa] della scheda).
 *
 * Controprove:
 *   c4 · togliere `action` dal `PageHeader` di `AccountDetailClient`: cade su
 *        «Modifica» — senza swipe non resta un'altra porta;
 *   c5 · togliere il blocco `account.archived` dal vetro del conto: cade su
 *        «Riattiva» nel dettaglio.
 */
test("un conto si archivia dal suo dettaglio e si riattiva da lì", async ({ page, account }) => {
	const s = await seedBasic(account); // Conto principale 1500, Revolut 300
	const archived = async () =>
		(await account.rest<{ archived: boolean }[]>("GET", `accounts?id=eq.${s.accounts.revolut}&select=archived`))[0]
			.archived;
	await login(page, account);
	await open(page, "/conti");

	// Tutta la riga apre il conto: niente «›», niente gesto da scoprire.
	await page.getByRole("link", { name: /Revolut/ }).click();
	await expect(page).toHaveURL(new RegExp(`/conti/${s.accounts.revolut}$`));
	await expect(page.getByRole("heading", { level: 1, name: "Revolut" })).toBeVisible();
	await expect(page.getByText("Saldo iniziale € 300,00")).toBeVisible();

	await page.getByRole("button", { name: "Modifica", exact: true }).click();
	const sheet = page.getByRole("dialog", { name: "Modifica conto" });
	// La riga del comando porta con sé la frase che dice cosa fa.
	await sheet.getByRole("button", { name: /Archivia il conto/ }).click();
	// Il primo tocco chiede conferma, col nome del conto, al posto di «Salva conto».
	await expect(sheet.getByText("Archiviare «Revolut»?")).toBeVisible();
	await expect(sheet.getByText("Sparirà dai selettori. I suoi movimenti e il suo storico restano.")).toBeVisible();
	await expect(sheet.getByRole("button", { name: "Salva conto" })).toHaveCount(0);
	// Niente è ancora successo: il conto resta attivo finché non si conferma.
	expect(await archived()).toBe(false);
	await sheet.getByRole("button", { name: "Archivia il conto", exact: true }).click();
	await expect(sheet).toHaveCount(0);
	await expect.poll(archived).toBe(true);

	// Il vetro del conto lo dice, e offre la via di ritorno.
	await expect(page.getByText("Archiviato: fuori dal saldo.")).toBeVisible();
	await page.getByRole("button", { name: "Riattiva" }).click();
	await expect(page.getByText("Archiviato: fuori dal saldo."), "la riga dell'archiviato sparisce").toHaveCount(0);
	await expect.poll(archived).toBe(false);
});

/**
 * Da 1280 la lista sta accanto al conto (#261, scheda `computer.md` §5). In
 * `/conti` a destra c'è il conto guardato, senza cambiare l'indirizzo: l'URL
 * è un'istruzione, il cookie una memoria.
 *
 * Controprove:
 *   c6 · in `defaultAccount()` ignorare il cookie (solo il primo attivo): cade
 *        su «il conto guardato a destra». Il cookie punta al conto che NON è
 *        il primo: sul primo la prova resta verde anche senza cookie;
 *   c7 · non passare `current` da `AccountRow` a `ListRow`: cade su «la riga
 *        del conto aperto è la voce attiva»;
 *   c8 · togliere `backHiddenOnSplit` dal `PageHeader` di
 *        `AccountDetailClient`: cade su «niente freccia accanto alla lista».
 */
test("@desktop da 1280 la lista sta accanto al conto, e /conti apre il conto guardato", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	const rail = page.getByRole("navigation", { name: "Conti" });

	// Senza cookie, il primo attivo della lista. Il cookie va sull'ALTRO: sul
	// primo, cookie e ripiego darebbero lo stesso conto e la prova non
	// distinguerebbe (la prima stesura di c6 restava verde così).
	await open(page, "/conti");
	const first = (await rail.locator('a[href^="/conti/"]').first().innerText()).startsWith("Revolut") ? "Revolut" : "Conto principale";
	await expect(page.getByRole("heading", { level: 1, name: first })).toBeVisible();
	const [other, otherId, firstId] =
		first === "Revolut"
			? ["Conto principale", s.accounts.principale, s.accounts.revolut]
			: ["Revolut", s.accounts.revolut, s.accounts.principale];

	await page.context().addCookies([{ name: "seichi-account", value: otherId, url: new URL(page.url()).origin }]);
	await open(page, "/conti");
	await expect(page.getByRole("heading", { level: 1, name: other }), "il conto guardato a destra").toBeVisible();
	expect(new URL(page.url()).pathname).toBe("/conti");
	await expect(rail.locator('[aria-current="page"]'), "la riga del conto aperto è la voce attiva").toHaveText(new RegExp(other));

	await rail.getByRole("link", { name: new RegExp(first) }).click();
	await page.waitForURL(`**/conti/${firstId}`);
	await expect(page.getByRole("heading", { level: 1, name: first })).toBeVisible();
	await expect(rail.locator('[aria-current="page"]')).toHaveText(new RegExp(first));
	await expect(page.getByRole("link", { name: "Indietro" }).filter({ visible: true }), "niente freccia accanto alla lista").toHaveCount(0);

	// Un link vecchio: la frase a destra, la lista resta, nessuna voce attiva.
	await open(page, "/conti/00000000-0000-4000-8000-000000000000");
	await expect(page.getByText("Conto non trovato.")).toBeVisible();
	await expect(rail).toBeVisible();
	await expect(rail.locator('[aria-current="page"]')).toHaveCount(0);
});

/**
 * Trovato nella code review della #267: in `/conti`, da 1280 e senza cookie, a
 * destra c'è il primo conto attivo. Archiviato dal pannello, «il primo
 * attivo» diventava un altro conto, e quello archiviato spariva con la sua
 * «Riattiva». Ora si va al suo indirizzo.
 *
 * Controprova:
 *   c9 · non passare `afterArchiveHref` da `AccountDetailClient`: cade su
 *        «resta a destra il conto archiviato».
 */
test("@desktop archiviato da /conti, il conto resta a destra con Riattiva", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	const rail = page.getByRole("navigation", { name: "Conti" });

	await open(page, "/conti");
	const first = (await rail.locator('a[href^="/conti/"]').first().innerText()).startsWith("Revolut") ? "Revolut" : "Conto principale";
	const firstId = first === "Revolut" ? s.accounts.revolut : s.accounts.principale;
	await expect(page.getByRole("heading", { level: 1, name: first })).toBeVisible();

	await page.getByRole("button", { name: "Modifica", exact: true }).click();
	const sheet = page.getByRole("dialog", { name: "Modifica conto" });
	await sheet.getByRole("button", { name: /Archivia il conto/ }).click();
	await sheet.getByRole("button", { name: "Archivia il conto", exact: true }).click();
	await expect(sheet).toHaveCount(0);

	// Prima il conto, poi l'indirizzo: senza la correzione il rosso dice cosa
	// si vede, invece di aspettare una navigazione che non arriva.
	await expect(page.getByText("Archiviato: fuori dal saldo."), "resta a destra il conto archiviato").toBeVisible();
	await expect(page.getByRole("heading", { level: 1, name: first })).toBeVisible();
	await page.waitForURL(`**/conti/${firstId}`);
	await expect(rail.locator('[aria-current="page"]')).toHaveText(new RegExp(first));
});
