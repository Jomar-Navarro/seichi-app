import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, todayNoon } from "./support/seed";

/**
 * Obiettivi e Analisi da 1280 (#261, scheda `computer.md` §6): le pagine
 * riempiono lo schermo del computer invece di lasciarne metà vuota.
 *
 * Controprove:
 *   c1 · togliere `RecentMovements` da `app/(main)/risparmi/page.tsx`: il primo
 *        test cade su «la colonna dei versamenti accanto alla lista»;
 *   c2 · togliere l'altezza da `xl:` al grafico di `FlowColumns`: il secondo
 *        cade su «il grafico è alto il 45% della finestra».
 */

test("@desktop accanto agli obiettivi i versamenti recenti, e il tocco apre il movimento", async ({ page, account }) => {
	const s = await seedBasic(account);
	await account.rest("POST", "transactions", {
		user_id: account.id,
		account_id: s.accounts.principale,
		to_account_id: s.accounts.revolut,
		category_id: s.cat("Vacanza"),
		type: "risparmio",
		amount: 150,
		date: todayNoon(),
	});
	await login(page, account);
	await open(page, "/risparmi");

	const side = page.getByRole("region", { name: "Versamenti recenti" });
	await expect(side, "la colonna dei versamenti accanto alla lista").toBeVisible();
	// Il giorno e la destinazione nel sottotitolo, il segno della lista di Movimenti.
	const row = side.getByRole("button", { name: /Vacanza/ });
	await expect(row).toContainText("→ Revolut");
	await expect(row).toContainText("150,00");
	await row.click();
	await expect(page.getByRole("dialog", { name: "Modifica movimento" })).toBeVisible();
});

test("@desktop il grafico di Analisi è alto il 45% della finestra", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/analisi?periodo=mese&conto=");

	const chart = page.locator(".recharts-responsive-container").first();
	await expect(chart).toBeVisible();
	const height = await chart.evaluate((e) => e.getBoundingClientRect().height);
	const viewport = page.viewportSize()!.height;
	// 45% di 900 è 405: un pixel di tolleranza per gli arrotondamenti.
	expect(Math.abs(height - viewport * 0.45), "il grafico è alto il 45% della finestra").toBeLessThanOrEqual(1);
});
