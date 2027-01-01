import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { localSql } from "./support/db";
import { expect, login, money, open, test } from "./support/fixtures";
import { insertMovements, seedBasic, todayNoon } from "./support/seed";

/**
 * Analisi sul modello approvato (30j, scheda `analisi.md`): il flusso con le sue
 * parti e il confronto, entrate e uscite a colonne, le spese per categoria.
 *
 * Controprove:
 *   c1 · in `getTransactions()` far partire la finestra un giorno prima: il
 *        primo test cade su «la lista aperta da Spese (settimana)»; farlo in
 *        `periodWindow()`: cade su «Spese (settimana)»; togliere `&conto=` da
 *        `FlowParts`: cade su «il conto guardato, nella lista»;
 *   c2 · in `flowSummary()` confrontare col mese prima INTERO: il secondo cade su
 *        «a parità di giorni»;
 *   c3 · togliere `setChosen` da `AnalyticsFrame`: il terzo cade su «il chip è
 *        attivo al tocco»; rimettere il periodo nella `key` del Suspense: cade su
 *        «lo scheletro non si è mai visto»; `push` al posto di `replace`: cade su
 *        «Indietro esce da Analisi»;
 *        Nel periodo scelto subito dopo un conto, e viceversa: scrivere
 *        nell'indirizzo `period` e `accountId` al posto di `chosen` fa cadere
 *        «il conto e il periodo scelti insieme»;
 *   c4 · in `Column` togliere il ramo dello zero: il quarto cade su «uno zero
 *        tiene il suo posto»; non leggere `hovered`: cade su «col mouse basta
 *        passarci sopra»;
 *   c5 · sommare gli abbonamenti in `spesePerCategoria`: il quinto cade
 *        sull'elenco, dove compare Spotify;
 *   c6 · restituire zeri al posto dell'errore da `getAnalyticsData()`: il sesto
 *        cade su «un errore non è un mese vuoto»;
 *   c7 · filtrare per conto la lettura di «c'è qualcosa prima?»: il settimo cade
 *        su «un conto nuovo non è il tuo primo mese»;
 *   c8 · togliere `periodo=` dal `redirect()` della pagina: l'ottavo cade su «il
 *        periodo resta»;
 *   c10 · contare gli abbonamenti in `spesePerGiorno()`: il calendario cade su «la
 *        somma dei giorni è la parte Spese del vetro»; togliere `tabIndex`: cade su
 *        «il calendario è una fermata sola»;
 *   c11 · in `categorieAConfronto()` confrontare col mese prima intero: le categorie
 *        a confronto cadono su «a parità di giorni»;
 *   c9 · dividere il vetro con `lg:` e non con la sua larghezza: l'ultimo cade su
 *        «a 1280 le parti stanno sotto la cifra».
 */

const flow = (page: Page) => page.getByRole("region", { name: "Flusso" });
const trend = (page: Page) => page.getByRole("region", { name: /^Entrate e uscite/ });
const columns = (page: Page) => page.getByRole("group", { name: /^Entrate e uscite/ }).getByRole("button");

/** La cifra del vetro: fra il simbolo e il numero c'è un margine, non uno spazio. */
const figure = (amount: string) => new RegExp(`€${amount}`);

/** «Spese − 350,00»: le parti non hanno il simbolo, l'ha già detto il flusso. */
async function part(page: Page, name: string) {
	const text = await flow(page).getByRole("link", { name: new RegExp(`^${name}`) }).innerText();
	const digits = text.match(/[\d.]+,\d{2}/);
	return digits ? Number(digits[0].replace(/\./g, "").replace(",", ".")) : Number.NaN;
}

/** Il giorno 1 di un mese a mezzogiorno, `back` mesi fa. */
function firstOfMonth(back = 0) {
	const d = new Date();
	return new Date(d.getFullYear(), d.getMonth() - back, 1, 12).toISOString().slice(0, 19);
}

const monthName = (back: number) => {
	const d = new Date();
	return new Intl.DateTimeFormat("it-IT", { month: "long" }).format(new Date(d.getFullYear(), d.getMonth() - back, 1));
};

test("ogni parte del flusso apre i movimenti che la compongono, in tutti i periodi", async ({ page, account }) => {
	const s = await seedBasic(account);
	const today = new Date();
	// Un importo per confine, e ogni somma possibile è diversa: se una lista
	// prende una riga di troppo, il numero dice quale.
	const tomorrow = new Date(today.getFullYear(), today.getMonth(), today.getDate() + 1, 12);
	const lastYear = new Date(today.getFullYear() - 1, 5, 15, 12);
	const spese = [
		{ amount: 10, at: new Date(`${todayNoon(0)}Z`) },
		{ amount: 20, at: new Date(`${todayNoon(6)}Z`) },
		{ amount: 40, at: new Date(`${todayNoon(7)}Z`) },
		{ amount: 80, at: tomorrow },
		{ amount: 160, at: lastYear },
	];
	await insertMovements(account, [
		...spese.map(({ amount, at }) => ({
			type: "spesa",
			amount,
			account_id: s.accounts.principale,
			category_id: s.cat("Alimentari"),
			date: at.toISOString().slice(0, 19),
		})),
		{ type: "spesa", amount: 320, account_id: s.accounts.revolut, category_id: s.cat("Ristoranti") },
		{ type: "entrata", amount: 1000, account_id: s.accounts.principale, category_id: s.cat("Stipendio") },
		{ type: "abbonamento", amount: 5, account_id: s.accounts.principale, category_id: s.cat("Spotify") },
	]);
	await login(page, account);

	const listed = async () => {
		const rows = await page.getByRole("button", { name: /€.[\d.]+,\d{2}$/ }).allInnerTexts();
		return rows.reduce((sum, text) => sum + Math.abs(money(text)), 0);
	};
	const sameMonth = (d: Date) => d.getFullYear() === today.getFullYear() && d.getMonth() === today.getMonth();
	const total = (keep: (d: Date) => boolean) => 320 + spese.filter((r) => keep(r.at)).reduce((n, r) => n + r.amount, 0);
	const expected = {
		settimana: 350,
		mese: total(sameMonth),
		anno: total((d) => d.getFullYear() === today.getFullYear()),
		tutto: 630,
	};

	for (const [period, amount] of Object.entries(expected)) {
		await open(page, `/analisi?periodo=${period}&conto=`);
		expect(await part(page, "Spese"), `Spese (${period})`).toBe(amount);
		await flow(page).getByRole("link", { name: /^Spese/ }).click();
		await page.waitForURL("**/transazioni**");
		await expect.poll(listed, { message: `la lista aperta da Spese (${period})` }).toBe(amount);
	}
	for (const [name, amount] of [["Entrate", 1000], ["Abbonamenti", 5]] as const) {
		await open(page, "/analisi?conto=");
		expect(await part(page, name)).toBe(amount);
		await flow(page).getByRole("link", { name: new RegExp(`^${name}`) }).click();
		await page.waitForURL("**/transazioni**");
		await expect.poll(listed, { message: `la lista aperta da ${name}` }).toBe(amount);
	}

	// Col conto scelto, la lista è di quel conto; e tornando a tutti i conti la
	// porta lo dice, anche se un'altra scheda ne ha ricordato uno nel frattempo.
	await open(page, `/analisi?periodo=settimana&conto=${s.accounts.revolut}`);
	expect(await part(page, "Spese")).toBe(320);
	await flow(page).getByRole("link", { name: /^Spese/ }).click();
	await page.waitForURL("**/transazioni**");
	await expect.poll(listed, { message: "il conto guardato, nella lista" }).toBe(320);

	await open(page, "/analisi?periodo=settimana&conto=");
	const other = await page.context().newPage();
	await open(other, `/?conto=${s.accounts.revolut}`);
	await other.close();
	await flow(page).getByRole("link", { name: /^Spese/ }).click();
	await page.waitForURL("**/transazioni**");
	await expect.poll(listed, { message: "tutti i conti, anche se il conto ricordato è un altro" }).toBe(350);
});

test("il confronto è in denaro, neutro, e a parità di giorni", async ({ page, account }) => {
	const s = await seedBasic(account);
	const lastMonthEnd = new Date(new Date().getFullYear(), new Date().getMonth(), 0, 12);
	// ⚠️ L'ultimo giorno del mese il tratto confrontato È il mese intero: lì la
	// spesa in fondo conta, e l'atteso cambia con lei.
	const now = new Date();
	const lastDay = now.getDate() >= lastMonthEnd.getDate();
	await insertMovements(account, [
		{ type: "entrata", amount: 1000, account_id: s.accounts.principale, category_id: s.cat("Stipendio"), date: firstOfMonth(0) },
		{ type: "entrata", amount: 700, account_id: s.accounts.principale, category_id: s.cat("Stipendio"), date: firstOfMonth(1) },
		{
			type: "spesa",
			amount: 150,
			account_id: s.accounts.principale,
			category_id: s.cat("Alimentari"),
			date: lastMonthEnd.toISOString().slice(0, 19),
		},
	]);
	await login(page, account);
	await open(page, "/analisi?conto=");

	const line = flow(page).getByText(/rispetto allo stesso periodo del mese scorso/);
	await expect(line, "a parità di giorni").toContainText(lastDay ? /^\+ €.450,00/ : /^\+ €.300,00/);
	await expect(flow(page), "in denaro, mai una percentuale").not.toContainText("%");

	// Il flusso ha il colore del segno, la differenza no: è un'indicazione.
	const color = (e: Element) => getComputedStyle(e).color;
	const title = await page.getByRole("heading", { level: 1 }).evaluate(color);
	expect(await line.locator("span").first().evaluate(color), "il confronto è neutro").toBe(title);
	const number = flow(page).getByText(/^Flusso · /).locator("xpath=following-sibling::p[1]");
	expect(await number.evaluate(color), "il flusso è colorato, come in home").not.toBe(title);

	await open(page, "/analisi?periodo=tutto&conto=");
	await expect(flow(page)).toContainText("tutto lo storico");
	await expect(flow(page).getByText(/rispetto/), "su «tutto» non c'è un prima").toHaveCount(0);
});

test("cambiando periodo il chip è attivo al tocco e i numeri di prima restano", async ({ page, account }) => {
	const s = await seedBasic(account);
	const year = new Date().getFullYear();
	await insertMovements(account, [
		{ type: "spesa", amount: 30, account_id: s.accounts.principale, category_id: s.cat("Alimentari") },
		{ type: "spesa", amount: 900, account_id: s.accounts.principale, category_id: s.cat("Alimentari"), date: `${year - 1}-06-15T12:00:00` },
	]);
	await login(page, account);
	await open(page, "/?conto=");
	await page.getByRole("link", { name: /Analisi/ }).filter({ visible: true }).first().click();
	await page.waitForURL("**/analisi**");
	await expect(flow(page)).toContainText(figure("30,00"));

	let release = () => {};
	const gate = new Promise<void>((resolve) => (release = resolve));
	await page.route("**/analisi?*", async (route) => {
		await gate;
		await route.continue();
	});
	// ⚠️ Lo scheletro, se tornasse, durerebbe un lampo: fra l'involucro della
	// risposta e i dati. Si registra se compare, invece di guardare in un istante.
	await page.evaluate(() => {
		const seen = window as unknown as { skeletonSeen?: boolean };
		new MutationObserver(() => {
			if (document.querySelector('[data-skeleton="analisi"]')) seen.skeletonSeen = true;
		}).observe(document.body, { childList: true, subtree: true });
	});
	const chip = (name: string) => page.getByRole("radio", { name });
	await expect(chip("Mese")).toBeChecked();
	await chip("Tutto").click();
	await expect(chip("Tutto"), "il chip è attivo al tocco").toBeChecked();
	await expect(chip("Mese")).not.toBeChecked();
	// I numeri nuovi non sono arrivati: restano quelli di prima, attenuati.
	const content = page.locator('[aria-busy="true"]');
	await expect(content).toHaveCSS("opacity", "0.5");
	await expect(content, "i numeri di prima restano").toContainText(figure("30,00"));

	release();
	await expect(flow(page)).toContainText(figure("930,00"));
	await expect(page.locator('[aria-busy="true"]')).toHaveCount(0);
	await expect(page).toHaveURL(/periodo=tutto/);
	const skeletonSeen = await page.evaluate(() => (window as unknown as { skeletonSeen?: boolean }).skeletonSeen ?? false);
	expect(skeletonSeen, "lo scheletro non si è mai visto").toBe(false);
	await page.unroute("**/analisi?*");

	// I periodi non sono pagine.
	await chip("Anno").click();
	await expect(flow(page)).toContainText(`Flusso · ${year}`);
	await page.goBack();
	await expect.poll(() => new URL(page.url()).pathname, { message: "Indietro esce da Analisi" }).toBe("/");
});

test("un conto e un periodo scelti uno subito dopo l'altro valgono tutti e due", async ({ page, account }) => {
	const s = await seedBasic(account);
	const last = `${new Date().getFullYear() - 1}-06-15T12:00:00`;
	const row = { type: "spesa", category_id: s.cat("Alimentari") };
	await insertMovements(account, [
		{ ...row, amount: 30, account_id: s.accounts.principale },
		{ ...row, amount: 7, account_id: s.accounts.revolut },
		{ ...row, amount: 900, account_id: s.accounts.revolut, date: last },
	]);
	await login(page, account);
	const period = (name: string) => page.getByRole("radio", { name }).click();
	const pick = async (from: string, to: RegExp) => {
		await page.getByRole("button", { name: from }).filter({ visible: true }).click();
		await page.getByRole("button", { name: to }).filter({ visible: true }).last().click();
	};
	// ⚠️ La seconda scelta arriva PRIMA della pagina della prima: la si trattiene.
	const twoChoices = async (choices: () => Promise<void>) => {
		let release = () => {};
		const gate = new Promise<void>((resolve) => (release = resolve));
		await page.route("**/analisi?*", async (route) => {
			await gate;
			// La prima richiesta può essere già stata abbandonata.
			await route.continue().catch(() => {});
		});
		await choices();
		release();
	};

	await open(page, "/analisi?conto=");
	await twoChoices(async () => {
		await period("Tutto");
		await pick("Tutti i conti", /^Revolut/);
	});
	await expect(flow(page), "il conto e il periodo scelti insieme").toContainText(figure("907,00"));
	await expect(page.getByRole("radio", { name: "Tutto" })).toBeChecked();
	await page.unroute("**/analisi?*");

	await open(page, `/analisi?conto=${s.accounts.revolut}`);
	await twoChoices(async () => {
		await pick("Revolut", /^Tutti i conti/);
		await period("Tutto");
	});
	await expect(flow(page), "e nell'altro ordine").toContainText(figure("937,00"));
	await expect(page.getByRole("button", { name: "Tutti i conti" }).filter({ visible: true })).toBeVisible();
	await page.unroute("**/analisi?*");
});

test("il grafico si legge nella riga in cima, al tocco o passandoci sopra", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "entrata", amount: 2100, account_id: s.accounts.principale, category_id: s.cat("Stipendio") },
		{ type: "spesa", amount: 60, account_id: s.accounts.principale, category_id: s.cat("Alimentari") },
		{ type: "abbonamento", amount: 12, account_id: s.accounts.principale, category_id: s.cat("Spotify") },
		{ type: "spesa", amount: 840, account_id: s.accounts.principale, category_id: s.cat("Alimentari"), date: firstOfMonth(2) },
	]);
	await login(page, account);
	await open(page, "/analisi?conto=");

	const reading = trend(page).getByRole("status");
	const named = (back: number) => new RegExp(`^${monthName(back)}`, "i");
	await expect(trend(page), "che cosa è ogni colonna").toContainText("ultimi sei mesi");
	await expect(columns(page)).toHaveCount(6);
	// All'apertura c'è già il mese in corso; le uscite comprendono gli abbonamenti.
	await expect(reading).toHaveText(named(0));
	await expect(reading).toContainText(/Entrate€.2100,00Uscite€.72,00/);
	await expect(columns(page).nth(5)).toHaveAttribute("aria-pressed", "true");

	// Quattro mesi vuoti per due serie, più le entrate del mese della spesa.
	const zeros = trend(page).locator('svg rect[fill="var(--line-strong)"]');
	await expect(zeros, "uno zero tiene il suo posto").toHaveCount(9);

	await columns(page).nth(3).click();
	await expect(reading, "il mese toccato").toHaveText(named(2));
	await expect(reading).toContainText(/Entrate€.0,00Uscite€.840,00/);
	await expect(columns(page).nth(3)).toHaveAttribute("aria-pressed", "true");
	await expect(flow(page), "il resto della pagina non cambia").toContainText(figure("2028,00"));

	await columns(page).nth(5).hover();
	await expect(reading, "col mouse basta passarci sopra").toHaveText(named(0));
	await page.getByRole("heading", { level: 1 }).hover();
	await expect(reading, "e uscendo torna il mese scelto").toHaveText(named(2));

	// Cambiando periodo si ricomincia da oggi.
	await page.getByRole("radio", { name: "Settimana" }).click();
	await expect(columns(page)).toHaveCount(7);
	const today = new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long" }).format(new Date());
	await expect(reading).toHaveText(new RegExp(`^${today}`, "i"));

	// «Anno» si apre sul mese in corso, non su dicembre.
	await page.getByRole("radio", { name: "Anno" }).click();
	await expect(columns(page)).toHaveCount(12);
	await expect(reading).toHaveText(named(0));
});

test("le spese per categoria: l'importo, la sua parte, e la somma è quella del vetro", async ({ page, account }) => {
	const s = await seedBasic(account);
	const names = ["Trasporti", "Salute", "Abbigliamento", "Svago"];
	const cats = await account.rest<{ id: string; name: string }[]>(
		"POST",
		"categories",
		names.map((name) => ({ user_id: account.id, name, icon: "Circle", color: "aka", type: "spesa" })),
	);
	const id = (name: string) => cats.find((c) => c.name === name)!.id;
	const row = (category_id: string | null, amount: number) => ({
		type: "spesa",
		amount,
		account_id: s.accounts.principale,
		category_id,
	});
	await insertMovements(account, [
		row(s.cat("Alimentari"), 265.4),
		row(s.cat("Ristoranti"), 131.5),
		row(id("Trasporti"), 96.2),
		row(id("Salute"), 84),
		row(id("Abbigliamento"), 79.9),
		row(id("Svago"), 52.35),
		row(null, 33),
		{ ...row(s.cat("Spotify"), 63.97), type: "abbonamento" },
	]);
	await login(page, account);
	await open(page, "/analisi?conto=");

	const list = page.getByRole("region", { name: "Spese per categoria" });
	await expect(list).toContainText(
		/Alimentari€.265,4036%Ristoranti€.131,5018%Trasporti€.96,2013%Salute€.84,0011%Abbigliamento€.79,9011%/,
	);
	const all = list.getByRole("button", { name: "Mostra tutte le categorie" });
	await expect(list, "le prime cinque").not.toContainText("Svago");
	await all.click();
	await expect(list).toContainText(/Svago€.52,357%Senza categoria€.33,004%/);
	await expect(all, "una volta aperte, il comando non serve più").toHaveCount(0);

	const amounts = (await list.innerText()).match(/€\s?[\d.]+,\d{2}/g)!.map(money);
	expect(amounts).toHaveLength(7);
	const sum = Math.round(amounts.reduce((a, b) => a + b, 0) * 100) / 100;
	expect(sum, "la somma delle righe è la parte Spese del vetro").toBe(742.35);
	expect(await part(page, "Spese")).toBe(742.35);

	// Una sola: niente barra e niente percentuale. Nessuna: la frase del periodo.
	await open(page, `/analisi?conto=${s.accounts.revolut}&periodo=settimana`);
	await expect(list).toContainText("Nessuna spesa questa settimana");
	await insertMovements(account, [{ ...row(s.cat("Alimentari"), 18.5), account_id: s.accounts.revolut }]);
	await open(page, `/analisi?conto=${s.accounts.revolut}&periodo=settimana`);
	await expect(list).toContainText(/Alimentari€.18,50$/);
});

const calendar = (page: Page) => page.getByRole("region", { name: "Spese giorno per giorno" });

test("il calendario dice quando si è speso, e la somma dei giorni è quella del vetro (#168)", async ({ page, account }) => {
	const s = await seedBasic(account);
	const now = new Date();
	const first = firstOfMonth(0);
	const row = { type: "spesa", account_id: s.accounts.principale, category_id: s.cat("Alimentari") };
	await insertMovements(account, [
		{ ...row, amount: 200, date: first },
		{ ...row, amount: 12.35, date: first },
		// Senza categoria, e il mese prima: il primo conta, il secondo no.
		{ ...row, amount: 30, category_id: null },
		{ ...row, amount: 999, date: firstOfMonth(1) },
		{ ...row, type: "abbonamento", amount: 63.97, category_id: s.cat("Spotify") },
	]);
	await login(page, account);
	await open(page, "/analisi?conto=");

	const days = calendar(page).getByRole("button");
	await expect(days, "un bottone per giorno").toHaveCount(new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate());
	const names = await days.evaluateAll((all) => all.map((b) => b.getAttribute("aria-label") ?? ""));
	const sum = names.map(money).reduce((a, b) => a + b, 0);
	expect(Math.round(sum * 100) / 100, "la somma dei giorni è la parte Spese del vetro").toBe(242.35);
	expect(await part(page, "Spese")).toBe(242.35);

	// Si apre su oggi; toccando un giorno lo dice la riga in cima.
	const reading = calendar(page).getByRole("status");
	const long = (d: Date) => new Intl.DateTimeFormat("it-IT", { weekday: "long", day: "numeric", month: "long" }).format(d);
	await expect(reading, "si apre su oggi").toHaveText(new RegExp(`^${long(now)}`, "i"));
	await expect(days.nth(now.getDate() - 1)).toHaveAttribute("aria-current", "date");
	await days.first().click();
	await expect(reading).toHaveText(new RegExp(`^${long(new Date(now.getFullYear(), now.getMonth(), 1))}`, "i"));
	await expect(reading).toContainText(now.getDate() === 1 ? /€.242,35/ : /€.212,35/);
	await expect(days.first(), "il giorno più caro ha l'ultimo gradino").toHaveAttribute("data-heat", "4");

	// Da tastiera: una fermata sola, e le frecce fra i giorni.
	await expect(calendar(page).locator('button[tabindex="0"]'), "il calendario è una fermata sola").toHaveCount(1);
	await page.keyboard.press("ArrowDown");
	await expect(days.nth(7), "una settimana dopo").toBeFocused();
	await expect(days.nth(7)).toHaveAttribute("aria-pressed", "true");
	await page.keyboard.press("ArrowUp");
	await page.keyboard.press("ArrowLeft");
	await expect(days.first(), "prima del primo del mese non c'è niente").toBeFocused();

	// Il primo del mese sta sotto il suo giorno della settimana.
	const column = (new Date(now.getFullYear(), now.getMonth(), 1).getDay() + 6) % 7;
	const grid = (await calendar(page).getByRole("group").boundingBox())!;
	const box = (await days.first().boundingBox())!;
	expect(Math.floor(((box.x + box.width / 2 - grid.x) / grid.width) * 7)).toBe(column);

	// Solo sul mese, e solo se c'è una spesa.
	for (const period of ["settimana", "anno", "tutto"]) {
		await open(page, `/analisi?periodo=${period}&conto=`);
		await expect(flow(page)).toBeVisible();
		await expect(calendar(page), `niente calendario (${period})`).toHaveCount(0);
	}
	await open(page, `/analisi?conto=${s.accounts.revolut}`);
	await expect(page.getByText("Nessuna spesa questo mese")).toBeVisible();
	await expect(calendar(page)).toHaveCount(0);
});

test("ogni categoria dice quanto in più o in meno, a parità di giorni (#168)", async ({ page, account }) => {
	const s = await seedBasic(account);
	const now = new Date();
	const lastMonthEnd = new Date(now.getFullYear(), now.getMonth(), 0, 12);
	// Come nel confronto del flusso: l'ultimo giorno del mese il tratto è il mese intero.
	const lastDay = now.getDate() >= lastMonthEnd.getDate();
	const row = { type: "spesa", account_id: s.accounts.principale };
	await insertMovements(account, [
		{ ...row, amount: 120, category_id: s.cat("Alimentari") },
		{ ...row, amount: 50, category_id: s.cat("Ristoranti") },
		{ ...row, amount: 9, category_id: null },
		{ ...row, amount: 100, category_id: s.cat("Alimentari"), date: firstOfMonth(1) },
		{ ...row, amount: 7, category_id: s.cat("Alimentari"), date: lastMonthEnd.toISOString().slice(0, 19) },
		{ ...row, amount: 50, category_id: s.cat("Ristoranti"), date: firstOfMonth(1) },
	]);
	await login(page, account);
	await open(page, "/analisi?conto=");

	const list = page.getByRole("region", { name: "Spese per categoria" });
	await expect(list, "che cos'è quella cifra").toContainText("In più o in meno rispetto allo stesso periodo del mese scorso");
	await expect(list, "a parità di giorni").toContainText(lastDay ? /Alimentari€.120,0067%\+ €.13,00/ : /Alimentari€.120,0067%\+ €.20,00/);
	await expect(list).toContainText(/Ristoranti€.50,0028%Come prima/);
	await expect(list, "anche senza categoria").toContainText(/Senza categoria€.9,005%\+ €.9,00/);

	await open(page, "/analisi?periodo=tutto&conto=");
	await expect(list).toContainText("Alimentari");
	await expect(list, "su «tutto» non c'è un prima").not.toContainText(/In più o in meno|[+−] €/);
});

/**
 * Le letture di questo account falliscono, e solo le sue: gli altri test girano
 * in parallelo sullo stesso database.
 */
function breakReads(account: TestAccount) {
	const name = `e2e_letture_${account.id.replace(/-/g, "_")}`;
	localSql(`
		create function public.${name}(uid uuid) returns boolean language plpgsql as $$
		begin
			if uid = '${account.id}' then raise exception 'e2e: letture bloccate'; end if;
			return true;
		end $$;
		grant execute on function public.${name}(uuid) to authenticated;
		create policy ${name} on public.transactions as restrictive for select to authenticated
			using (public.${name}(user_id));
	`);
	return () => localSql(`drop policy if exists ${name} on public.transactions; drop function if exists public.${name}(uuid);`);
}

test("se la lettura fallisce restano titolo e periodo, e Riprova riparte", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "spesa", amount: 30, account_id: s.accounts.principale, category_id: s.cat("Alimentari") },
	]);
	await login(page, account);

	const restore = breakReads(account);
	try {
		await open(page, "/analisi?periodo=anno&conto=");
		await expect(page.getByText("Non è stato possibile caricare le analisi."), "un errore non è un mese vuoto").toBeVisible();
		await expect(flow(page)).toHaveCount(0);
		await expect(page.getByRole("heading", { level: 1, name: "Analisi" })).toBeVisible();
		await expect(page.getByRole("radio", { name: "Anno" })).toBeChecked();
		await expect(page.getByRole("radio")).toHaveCount(4);
	} finally {
		restore();
	}
	await page.getByRole("button", { name: "Riprova" }).click();
	await expect(flow(page)).toContainText(figure("30,00"));
});

test("il primo mese lo dice, invece di confrontarsi con un tempo che non c'era", async ({ page, account }) => {
	const s = await seedBasic(account);
	const today = { type: "spesa", amount: 2.2, account_id: s.accounts.revolut, category_id: s.cat("Alimentari") };
	await insertMovements(account, [today]);
	await login(page, account);

	for (const [period, phrase] of [["settimana", "La tua prima settimana"], ["mese", "Il tuo primo mese"], ["anno", "Il tuo primo anno"]]) {
		await open(page, `/analisi?periodo=${period}&conto=`);
		await expect(flow(page)).toContainText(phrase);
		await expect(flow(page)).not.toContainText("rispetto");
	}

	// L'anno scorso usavi Seichi, da un altro conto: per Revolut il confronto con
	// zero è vero, e «il tuo» parla di te.
	await insertMovements(account, [
		{ ...today, account_id: s.accounts.principale, date: `${new Date().getFullYear() - 1}-06-15T12:00:00` },
	]);
	await open(page, `/analisi?conto=${s.accounts.revolut}`);
	await expect(flow(page), "un conto nuovo non è il tuo primo mese").toContainText(
		/− €.2,20 rispetto allo stesso periodo del mese scorso/,
	);
});

test("un conto che non è tuo porta a tutti i conti, e il periodo resta", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "spesa", amount: 30, account_id: s.accounts.principale, category_id: s.cat("Alimentari") },
	]);
	await login(page, account);
	await open(page, `/analisi?periodo=anno&conto=${randomUUID()}`);
	await expect(page, "il periodo resta").toHaveURL(/\/analisi\?periodo=anno&conto=$/);
	// Il redirect parte a pagina già cominciata, e Next lo fa con un secondo documento: `open()` ha aspettato il primo.
	// Un tocco prima che si svegli questo va perso (#389).
	await page.waitForLoadState("load");
	await expect(flow(page)).toContainText(figure("30,00"));

	// E dal chip: scegliere un conto non cambia il periodo.
	await page.getByRole("button", { name: "Tutti i conti" }).filter({ visible: true }).click();
	await page.getByRole("button", { name: /^Revolut/ }).filter({ visible: true }).click();
	await expect(page).toHaveURL(new RegExp(`periodo=anno.*conto=${s.accounts.revolut}|conto=${s.accounts.revolut}.*periodo=anno`));
	await expect(flow(page)).toContainText(figure("0,00"));
	await expect(page.getByRole("radio", { name: "Anno" })).toBeChecked();
});

test("il report ha le stesse colonne, ferme e senza comandi", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "entrata", amount: 2000, account_id: s.accounts.principale, category_id: s.cat("Stipendio") },
		{ type: "spesa", amount: 300, account_id: s.accounts.principale, category_id: s.cat("Alimentari") },
	]);
	await login(page, account);
	await open(page, "/analisi?periodo=anno&conto=");
	await page.getByRole("link", { name: "Report" }).click();
	await page.waitForURL(/\/analisi\/report\?periodo=anno&conto=$/);

	await expect(page.getByRole("heading", { name: String(new Date().getFullYear()) })).toBeVisible();
	await expect(page.getByText(/€.1700,00/)).toBeVisible();
	// Le due colonne del mese in corso, e nessun bottone oltre a Stampa.
	await expect(page.locator('svg path[fill="var(--color-midori)"]')).toHaveCount(1);
	await expect(page.locator('svg path[fill="var(--color-aka)"]')).toHaveCount(1);
	await expect(page.getByRole("button", { name: /entrate/i })).toHaveCount(0);
});

test("sul computer due colonne, e il vetro si divide solo quando ci sta @desktop", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "entrata", amount: 12150, account_id: s.accounts.principale, category_id: s.cat("Stipendio") },
		{ type: "spesa", amount: 742.35, account_id: s.accounts.principale, category_id: s.cat("Alimentari") },
	]);
	await login(page, account);
	await open(page, "/analisi?conto=");

	const spending = page.getByRole("region", { name: "Spese per categoria" });
	const box = async (l: ReturnType<typeof flow>) => (await l.boundingBox())!;
	const glass = await box(flow(page));
	const side = await box(spending);
	expect(side.x, "due colonne").toBeGreaterThan(glass.x + glass.width);
	expect(Math.round(side.width)).toBe(400);
	expect(Math.abs(side.y - glass.y), "in cima tutte e due").toBeLessThan(2);
	await expect(page.getByRole("link", { name: "Indietro" }).filter({ visible: true })).toHaveCount(0);

	const number = flow(page).getByText(/^Flusso · /).locator("xpath=following-sibling::p[1]");
	const income = flow(page).getByRole("link", { name: /^Entrate/ });
	expect((await box(income)).x, "a 1440 le parti stanno accanto alla cifra").toBeGreaterThan(
		(await box(number)).x + (await box(number)).width,
	);

	// ⚠️ A 1280 il vetro è più stretto che a 1024: una cosa sotto l'altra.
	await page.setViewportSize({ width: 1280, height: 900 });
	expect((await box(income)).y, "a 1280 le parti stanno sotto la cifra").toBeGreaterThan((await box(number)).y + 40);
	const amount = income.getByText(/12\.150,00/);
	expect((await box(amount)).height, "le parti stanno su una riga, a 1280").toBeLessThan(24);
	const narrow = await box(flow(page));
	const last = await box(flow(page).getByRole("link", { name: /^Abbonamenti/ }).locator("span").first());
	expect(last.x + last.width, "e dentro il vetro").toBeLessThan(narrow.x + narrow.width - 20);

	// A 1200 una colonna sola, nell'ordine del telefono.
	await page.setViewportSize({ width: 1200, height: 900 });
	expect((await box(spending)).y).toBeGreaterThan((await box(trend(page))).y);
});
