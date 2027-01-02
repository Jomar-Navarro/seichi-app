import type { Page } from "@playwright/test";
import { choose } from "./support/app";
import { expect, money, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/*
 * Un estratto Trade Republic sintetico, con la forma di quello vero (`pytr`).
 * La cassa è `amount + fee + tax` (Fase 21): l'acquisto esce per 501, la
 * vendita rientra per 199.
 */
const HEADER =
	"date,type,asset_class,name,amount,fee,tax,description,transaction_id,counterparty_name,counterparty_iban,payment_reference";
const CSV = [
	HEADER,
	"2026-01-10,BUY,FUND,Vanguard FTSE All-World,-500.000000,-1.000000,,Buy trade,e2e-buy,,,",
	"2026-02-01,SELL,FUND,Vanguard FTSE All-World,200.000000,-1.000000,,Sell trade,e2e-sell,,,",
].join("\n");

/** Sceglie il file e il conto, e arriva al passo dei gruppi. */
async function toGroups(page: Page, csv: string) {
	await open(page, "/impostazioni/importa");
	await page.locator('input[type="file"]').setInputFiles({
		name: "trade-republic.csv",
		mimeType: "text/csv",
		buffer: Buffer.from(csv, "utf8"),
	});
	await expect(page.getByText(/^Estratto Trade Republic/)).toBeVisible();
	await choose(page, "Conto dell'estratto", "Trade Republic");
	await page.getByRole("button", { name: "Continua" }).click();
}

/** La card di un gruppo, col nome che si legge: il titolo e la riga sotto. */
const group = (page: Page, name: string) => page.getByRole("group", { name, exact: true });

/**
 * Un estratto Trade Republic importato con acquisti e vendite sulla stessa
 * categoria: la posizione si compensa, e /investimenti mostra il netto.
 *
 * ⚠️ Il difetto che custodisce (#118): le vendite prendono IN PRESTITO una
 * categoria degli investimenti (#52), e il client lo sapeva — la tendina le
 * offriva — mentre il server confrontava il tipo della categoria col tipo
 * NUDO del movimento: `investimento !== disinvestimento`, e l'INTERO import
 * falliva. L'unico modo di importare le vendite era senza categoria, cioè
 * senza compensare la posizione: lo scopo stesso della #52.
 *
 * Controprova: in `importTransactions()` confrontare la categoria con
 * `d.target` invece che con `categoryTypeFor(d.target)`.
 */
test("acquisti e vendite Trade Republic si compensano sulla categoria", async ({ page, account }) => {
	const s = await seedBasic(account);
	await account.rest("POST", "accounts", { user_id: account.id, name: "Trade Republic", type: "investimento", initial_balance: 0 });
	await login(page, account);
	await toGroups(page, CSV);

	await choose(group(page, "Acquisti e piani d'accumulo ETF"), "Categoria", "ETF");
	await choose(group(page, "Vendite ETF"), "Categoria", "ETF");
	await page.getByRole("button", { name: "Continua" }).click();
	await page.getByRole("button", { name: "Importa", exact: true }).click();
	// La schermata finale, non l'assenza dell'errore: un'assenza è vera anche
	// un istante prima che l'errore arrivi.
	await expect(page.getByText("Import completato")).toBeVisible();
	await expect(page.getByText("2 movimenti importati")).toBeVisible();

	expect(
		await account.rest<{ type: string; amount: number; category_id: string }[]>("GET", "transactions?select=type,amount,category_id&order=type"),
	).toEqual([
			{ type: "disinvestimento", amount: 199, category_id: s.cat("ETF") },
			{ type: "investimento", amount: 501, category_id: s.cat("ETF") },
		]);

	// Capitale versato NETTO: 501 − 199.
	await open(page, "/investimenti?conto=");
	await expect(page.getByText("€ 302,00").filter({ visible: true }).first()).toBeVisible();
});

/**
 * Gli acquisti si decidono per tipologia (#102). In un gruppo solo, Bitcoin e un
 * ETF prendevano per forza la stessa categoria, e /investimenti mostrava una
 * posizione «ETF» con dentro crypto.
 *
 * Controprova: in `parseTradeRepublic()` togliere `assetKey` dal `groupId`.
 */
test("ogni tipologia di acquisti prende la sua categoria, e la vendita compensa la sua", async ({ page, account }) => {
	const s = await seedBasic(account);
	await account.rest("POST", "accounts", { user_id: account.id, name: "Trade Republic", type: "investimento", initial_balance: 0 });
	const [bitcoin] = await account.rest<{ id: string }[]>("POST", "categories", {
		user_id: account.id,
		name: "Monete",
		icon: "TrendingUp",
		color: "ao",
		type: "investimento",
	});
	await login(page, account);
	await toGroups(
		page,
		[
			HEADER,
			"2026-01-10,BUY,FUND,Vanguard FTSE All-World,-500.000000,-1.000000,,,tipi-etf,,,",
			"2026-01-11,BUY,CRYPTO,Bitcoin,-50.000000,-1.000000,,,tipi-crypto,,,",
			"2026-01-12,BUY,STOCK,Walt Disney,-30.000000,,,,tipi-azioni,,,",
			"2026-01-13,BUY,BOND,Btp Italia,-20.000000,,,,tipi-altro,,,",
			"2026-02-01,SELL,CRYPTO,Bitcoin,11.000000,-1.000000,,,tipi-vendita,,,",
		].join("\n"),
	);

	// Quattro card, che insieme fanno il totale del gruppo unico di prima.
	const totals: number[] = [];
	for (const type of ["ETF", "Crypto", "Azioni", "Altro"]) {
		const card = group(page, `Acquisti e piani d'accumulo ${type}`);
		totals.push(Math.abs(money(await card.getByText("€").first().innerText())));
	}
	expect(totals).toEqual([501, 51, 30, 20]);

	await choose(group(page, "Acquisti e piani d'accumulo ETF"), "Categoria", "ETF");
	await choose(group(page, "Acquisti e piani d'accumulo Crypto"), "Categoria", "Monete");
	await choose(group(page, "Vendite Crypto"), "Categoria", "Monete");
	await page.getByRole("button", { name: "Continua" }).click();
	await page.getByRole("button", { name: "Importa", exact: true }).click();
	await expect(page.getByText("5 movimenti importati")).toBeVisible();

	expect(
		await account.rest("GET", "transactions?select=amount,category_id,investment_type&order=amount.desc"),
	).toEqual([
		{ amount: 501, category_id: s.cat("ETF"), investment_type: "etf" },
		{ amount: 51, category_id: bitcoin.id, investment_type: "crypto" },
		{ amount: 30, category_id: null, investment_type: "azioni" },
		{ amount: 20, category_id: null, investment_type: "altro" },
		{ amount: 10, category_id: bitcoin.id, investment_type: "crypto" },
	]);

	// La vendita ha tolto dalla posizione delle crypto, e da nessun'altra: 51 − 10.
	await open(page, "/investimenti?conto=");
	await expect(page.getByText("€ 41,00").filter({ visible: true }).first()).toBeVisible();
	await expect(page.getByText("€ 501,00").filter({ visible: true }).first()).toBeVisible();
});

/**
 * «{n} gruppi da decidere» porta al gruppo che manca (#102): prima lo contava,
 * in fondo a una lista lunga, senza dire quale.
 *
 * Controprove:
 *   c1 · `block: "end"` in `showUndecided()`: una card più in basso cade sotto la
 *        barra di navigazione;
 *   c2 · `lastShown` mai scritto: il secondo tocco riporta alla prima card.
 */
test("il conteggio dei gruppi da decidere porta a ognuno, a turno", async ({ page, account }) => {
	await seedBasic(account);
	await account.rest("POST", "accounts", { user_id: account.id, name: "Trade Republic", type: "investimento", initial_balance: 0 });
	await login(page, account);
	const names = ["Anna", "Bruno", "Carla", "Dario"];
	await toGroups(
		page,
		[
			HEADER,
			...names.map((n, i) => `2026-01-1${i},TRANSFER_INSTANT_INBOUND,,,100.000000,,,Bonifico,giro-${n},${n},,`),
			...Array.from({ length: 8 }, (_, i) => `2026-02-0${i + 1},CARD_TRANSACTION,,Negozio ${i + 1},-5.000000,,,,carta-${i},,,`),
		].join("\n"),
	);

	const counter = page.getByRole("button", { name: /da decidere$/ });
	const card = (n: string) => page.getByRole("group", { name: new RegExp(`${n}$`) });
	const nav = page.getByRole("navigation", { name: "Navigazione principale" }).filter({ visible: true });

	/** Dal fondo della pagina, dove sta il comando, alla card attesa: intera e sopra la barra. */
	const jumpTo = async (n: string) => {
		await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
		await expect(card(n), `${n} è fuori vista prima del tocco`).not.toBeInViewport();
		await counter.click();
		await expect(card(n)).toBeFocused();
		await expect(card(n), "l'anello dice quale, anche dopo un tocco").toHaveCSS("outline-style", "solid");
		await expect(card(n)).toBeInViewport({ ratio: 1 });
		const box = (await card(n).boundingBox())!;
		const bar = (await nav.boundingBox())!;
		expect(box.y + box.height, `${n} sta sopra la barra di navigazione`).toBeLessThanOrEqual(bar.y);
	};

	await expect(counter).toHaveText("4 gruppi da decidere");
	expect((await counter.boundingBox())!.height, "un bersaglio da dito").toBeGreaterThanOrEqual(44);
	for (const n of names) await jumpTo(n);
	// Finito il giro, ricomincia.
	await jumpTo("Anna");

	// Deciso quello mostrato, si va avanti.
	await choose(card("Anna"), "Conto di partenza", "Revolut");
	await expect(counter).toHaveText("3 gruppi da decidere");
	await jumpTo("Bruno");

	for (const n of names.slice(1)) await choose(card(n), "Conto di partenza", "Revolut");
	await expect(page.getByRole("button", { name: "Continua" })).toBeEnabled();
	await expect(counter, "deciso tutto, il comando se ne va").toHaveCount(0);
});
