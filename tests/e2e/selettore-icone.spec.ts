import type { Page } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic } from "./support/seed";

/**
 * La scelta dell'icona di categorie e obiettivi (#147): una libreria sola,
 * non più legata al tipo, con la ricerca.
 *
 * Controprove:
 *   c1 · in `GoalSheet`, tornare alle otto icone di prima (`["Plane", …]
 *        .includes(goal.icon)` al posto di `isIconId`): cade il terzo, il
 *        salvadanaio diventa un aereo;
 *   c2 · togliere `isIconId` da `updateCategory`: cade il quarto, l'icona
 *        inventata finisce nel database;
 *   c3 · in `CategorySheet`, inizializzare `chosenIcon` con la prima proposta
 *        invece che con `null`: cade il secondo, il risparmio nuovo nasce col
 *        carrello;
 *   c4 · togliere l'effetto di `ChipRow`: cade il secondo, il tipo scelto sta
 *        fuori dal bordo;
 *   c5 · togliere `min-h-…` dalla griglia di `IconLibrary`: cade il primo, il
 *        pannello si accorcia mentre si cerca;
 *   c7 · rimettere `top-0` alla testata di `IconLibrary`: cade lo scenario
 *        della testata, le icone ricompaiono sopra di lei;
 *   c6 · in `CategorySheet` chiamare `newUuid()` a ogni salvataggio: cade quello del
 *        limite, le categorie sono due;
 *   c8 · in `IconPicker`, togliere `drawing={value}`: cade quello dell'icona ritirata;
 *   c9 · togliere `data-sheet-title`, `isStuck`, o l'effetto che riporta in
 *        cima: cade la sua riga in quello della ricerca a metà elenco;
 *   c10 · togliere `unsureBudget`: cade quello della risposta persa.
 */

const row = (page: Page, name: string) =>
	page.getByText(name, { exact: true }).filter({ visible: true }).first().locator("..");

test("un'icona di un altro tema si cerca, si sceglie e arriva in ogni lista", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [
		{ type: "spesa", amount: 42, account_id: s.accounts.principale, category_id: s.cat("Ristoranti") },
	]);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	await row(page, "Ristoranti").getByRole("button", { name: "Modifica" }).click();

	const sheet = page.getByRole("dialog", { name: "Modifica categoria" });
	await expect(sheet.getByRole("button", { name: "Posate" })).toHaveAttribute("aria-pressed", "true");
	await sheet.getByLabel("Nome").fill("Trattorie");

	// Indietro chiude la libreria e solo lei: ciò che c'è scritto nel modulo resta.
	const library = page.getByRole("dialog", { name: "Scegli un'icona" });
	await sheet.getByRole("button", { name: "Tutte le icone" }).click();
	await expect(library.getByRole("heading", { name: "Animali" })).toBeVisible();
	await page.goBack();
	await expect(library).toHaveCount(0);
	await expect(sheet.getByLabel("Nome")).toHaveValue("Trattorie");

	await sheet.getByRole("button", { name: "Tutte le icone" }).click();
	const search = library.getByRole("textbox", { name: "Cerca" });
	const height = async () => (await library.boundingBox())!.height;
	const full = await height();
	await search.fill("xyzzy");
	await expect(library.getByText("Nessuna icona per «xyzzy»").last()).toBeVisible();
	expect(await height(), "il pannello non si accorcia mentre si cerca").toBe(full);
	await library.getByRole("button", { name: "Svuota la ricerca" }).click();
	await expect(library.getByRole("heading", { name: "Animali" })).toBeVisible();
	await search.fill("CAFFE");
	await expect(library.getByRole("button", { name: "Caffè", exact: true })).toBeVisible();
	await search.fill("gatti");
	await library.getByRole("button", { name: "Gatto", exact: true }).click();

	await expect(library, "una scelta chiude la libreria").toHaveCount(0);
	await expect(sheet.getByRole("button", { name: "Gatto" }), "e si vede nel modulo").toHaveAttribute("aria-pressed", "true");
	await expect(sheet.getByRole("button", { name: "Posate" })).toHaveAttribute("aria-pressed", "false");
	await sheet.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(sheet).toHaveCount(0);

	const [saved] = await account.rest<{ name: string; icon: string }[]>(
		"GET",
		`categories?id=eq.${s.cat("Ristoranti")}&select=name,icon`,
	);
	expect(saved).toEqual({ name: "Trattorie", icon: "Cat" });

	for (const path of ["/impostazioni/categorie", "/transazioni?conto=", "/?conto="]) {
		await open(page, path);
		await expect(page.locator("svg.lucide-cat").filter({ visible: true }).first(), path).toBeVisible();
	}
});

test("senza una scelta l'icona segue il tipo, dopo una scelta resta", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	const sheet = page.getByRole("dialog", { name: "Nuova categoria" });

	// Il tipo scelto si vede anche quando è l'ultimo della riga che scorre.
	await page.getByRole("button", { name: "Nuovo abbonamento" }).click();
	await expect(sheet.getByRole("radio", { name: "Abbonamento" })).toBeInViewport({ ratio: 1 });
	await sheet.getByRole("button", { name: "Chiudi" }).click();
	await expect(sheet).toHaveCount(0);

	await page.getByRole("button", { name: "Nuova spesa" }).click();
	const pressed = (name: string) => expect(sheet.getByRole("button", { name, exact: true })).toHaveAttribute("aria-pressed", "true");
	await pressed("Carrello");
	await sheet.getByRole("radio", { name: "Risparmio" }).click();
	await pressed("Salvadanaio");

	// L'ombrello è fra le proposte dei risparmi e non fra quelle delle spese.
	await sheet.getByRole("button", { name: "Ombrello" }).click();
	await sheet.getByRole("radio", { name: "Spesa" }).click();
	await pressed("Ombrello");

	await sheet.getByLabel("Nome").fill("Polizza");
	await sheet.getByRole("button", { name: "Crea categoria" }).click();
	await expect(sheet).toHaveCount(0);
	const created = await account.rest<{ type: string; icon: string }[]>("GET", "categories?name=eq.Polizza&select=type,icon");
	expect(created).toEqual([{ type: "spesa", icon: "Umbrella" }]);
});

test("salvare un obiettivo non ne cambia l'icona, nemmeno se non è fra le proposte", async ({ page, account }) => {
	const s = await seedBasic(account);
	// Il salvadanaio non era fra le otto; `Building2` oggi è ritirata, e resta.
	for (const icon of ["PiggyBank", "Building2"]) {
		await account.rest("PATCH", `categories?id=eq.${s.cat("Vacanza")}`, { icon });
		await login(page, account);
		await open(page, `/risparmi/${s.cat("Vacanza")}`);
		await page.getByRole("button", { name: "Modifica" }).filter({ visible: true }).click();
		const sheet = page.getByRole("dialog", { name: "Modifica obiettivo" });
		await expect(sheet.getByRole("button", { name: "Aereo" })).toHaveAttribute("aria-pressed", "false");
		await sheet.getByRole("button", { name: "Salva modifiche" }).click();
		await expect(sheet).toHaveCount(0);
		const [goal] = await account.rest<{ icon: string }[]>("GET", `categories?id=eq.${s.cat("Vacanza")}&select=icon`);
		expect(goal.icon).toBe(icon);
		await page.context().clearCookies();
	}
});

test("il server rifiuta un'icona che la libreria non ha", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	await row(page, "Ristoranti").getByRole("button", { name: "Modifica" }).click();
	const sheet = page.getByRole("dialog", { name: "Modifica categoria" });
	await expect(sheet.getByRole("button", { name: "Salva modifiche" })).toBeEnabled();

	// La POST di chi scavalca il modulo: la stessa richiesta, con un altro id.
	let forged = 0;
	await page.route("**/impostazioni/categorie", async (route) => {
		const body = route.request().postData();
		if (!body?.includes('"icon":"Utensils"')) return route.continue();
		forged++;
		return route.continue({ postData: body.replace('"icon":"Utensils"', '"icon":"Inventata"') });
	});
	await sheet.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(sheet.getByRole("alert")).toHaveText("Icona non valida");
	expect(forged, "la richiesta è stata davvero cambiata").toBe(1);
	const [cat] = await account.rest<{ icon: string }[]>("GET", `categories?id=eq.${s.cat("Ristoranti")}&select=icon`);
	expect(cat.icon).toBe("Utensils");
});

test("se il limite non si salva, riprovare non crea una seconda categoria", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	await page.getByRole("button", { name: "Nuova spesa" }).click();
	const sheet = page.getByRole("dialog", { name: "Nuova categoria" });
	await sheet.getByLabel("Nome").fill("Libri");
	await sheet.getByLabel("Limite di budget (facoltativo)").fill("30");

	// La categoria si scrive, il suo limite trova il server guasto. Un 500 e non
	// una rete che cade: quella Next la riprova da sé, e l'errore non arriva mai.
	let failed = 0;
	await page.route("**/impostazioni/categorie", async (route) => {
		if (failed > 0 || !route.request().postData()?.includes('"categoryId"')) return route.continue();
		failed++;
		return route.fulfill({ status: 500, body: "" });
	});
	await sheet.getByRole("button", { name: "Crea categoria" }).click();
	await expect(sheet.getByRole("alert")).toHaveText("Si è verificato un errore. Riprova.");
	expect(failed).toBe(1);
	await sheet.getByRole("button", { name: "Crea categoria" }).click();
	await expect(sheet).toHaveCount(0);

	const books = await account.rest<{ id: string }[]>("GET", "categories?name=eq.Libri&select=id");
	expect(books, "una sola").toHaveLength(1);
	const budgets = await account.rest<{ amount: number }[]>("GET", `budgets?category_id=eq.${books[0].id}&select=amount`);
	expect(budgets).toEqual([{ amount: 30 }]);
});

test("scorrendo la libreria le icone non ricompaiono sopra la testata", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	for (const size of [{ width: 414, height: 896 }, { width: 1280, height: 800 }]) {
		await page.setViewportSize(size);
		await page.getByRole("button", { name: "Nuova spesa" }).click();
		await page.getByRole("button", { name: "Tutte le icone" }).click();
		const library = page.getByRole("dialog", { name: "Scegli un'icona" });
		await library.getByRole("button", { name: "Stella", exact: true }).scrollIntoViewIfNeeded();
		// Finita l'entrata del pannello, o si misura mentre sale.
		await expect
			.poll(() => library.evaluate((el) => el.getBoundingClientRect().bottom <= innerHeight + 1))
			.toBe(true);

		// Ciò che si vede davvero, punto per punto, dal bordo del pannello al campo.
		const seen = await library.evaluate((dialog) => {
			const box = dialog.getBoundingClientRect();
			const field = dialog.querySelector("input")!.getBoundingClientRect();
			const tiles = new Set<string>();
			let points = 0;
			for (let y = box.top + 2; y < field.top; y += 3)
				for (let x = box.left + 36; x < box.right - 36; x += 12) {
					points++;
					const tile = document.elementFromPoint(x, y)?.closest("button[aria-pressed]");
					if (tile) tiles.add(tile.getAttribute("aria-label")!);
				}
			return { points, tiles: [...tiles], fieldInside: field.top > box.top && field.bottom < box.bottom };
		});
		expect(seen.fieldInside, "la ricerca resta in vista").toBe(true);
		expect(seen.points).toBeGreaterThan(50);
		expect(seen.tiles, `a ${size.width}`).toEqual([]);
		await library.getByRole("button", { name: "Chiudi" }).click();
		await expect(library).toHaveCount(0);
		await page.getByRole("dialog", { name: "Nuova categoria" }).getByRole("button", { name: "Chiudi" }).click();
		await expect(page.getByRole("dialog")).toHaveCount(0);
	}
});

test("un'icona ritirata resta la sua, e il pannello mostra il suo disegno", async ({ page, account }) => {
	const s = await seedBasic(account);
	// Com'è scritta dall'onboarding: `Utensils` è la sua gemella, fra le proposte.
	await account.rest("PATCH", `categories?id=eq.${s.cat("Ristoranti")}`, { icon: "UtensilsCrossed" });
	const icon = async () =>
		(await account.rest<{ icon: string }[]>("GET", `categories?id=eq.${s.cat("Ristoranti")}&select=icon`))[0].icon;
	expect(await icon()).toBe("UtensilsCrossed");
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	await row(page, "Ristoranti").getByRole("button", { name: "Modifica" }).click();
	const sheet = page.getByRole("dialog", { name: "Modifica categoria" });

	const drawing = (el: Element) => el.querySelector("svg")!.innerHTML;
	const listed = await row(page, "Ristoranti").evaluate(drawing);
	const chosen = sheet.locator('button[aria-pressed="true"]').filter({ has: page.locator("svg") });
	await expect(chosen).toHaveCount(1);
	expect(await chosen.evaluate(drawing), "lo stesso disegno della lista").toBe(listed);

	// Toccarla non la cambia, e salvare nemmeno.
	await chosen.click();
	await sheet.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(sheet).toHaveCount(0);
	expect(await icon()).toBe("UtensilsCrossed");
});

test("cercare a metà elenco: il campo si prende, l'elenco non salta, i risultati partono dall'inizio", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	await page.getByRole("button", { name: "Nuova spesa" }).click();
	await page.getByRole("button", { name: "Tutte le icone" }).click();
	const library = page.getByRole("dialog", { name: "Scegli un'icona" });
	const search = library.getByRole("textbox", { name: "Cerca" });
	await library.getByRole("button", { name: "Stella", exact: true }).scrollIntoViewIfNeeded();
	const top = () => search.evaluate((el) => {
		let node = el.parentElement!;
		while (getComputedStyle(node).overflowY !== "auto") node = node.parentElement!;
		return node.scrollTop;
	});
	const before = await top();
	expect(before).toBeGreaterThan(500);

	// La lente, non l'`<input>`: tutta la casella è il bersaglio (`Field`).
	const box = (await search.boundingBox())!;
	await page.mouse.click(box.x - 14, box.y + box.height / 2);
	await expect.soft(search, "la lente porta il fuoco al campo").toBeFocused({ timeout: 2000 });
	await search.focus();
	// Oltre l'attesa di `useScrollFocusedIntoView` (300 ms).
	await page.waitForTimeout(600);
	expect.soft(await top(), "l'elenco non salta").toBe(before);

	await search.fill("c");
	await expect(library.getByRole("heading", { name: "Casa" })).toHaveCount(0);
	expect.soft(await top(), "i risultati si leggono dall'inizio").toBe(0);
});

test("se la risposta del limite si perde, svuotarlo e riprovare lo toglie davvero", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni/categorie");
	await page.getByRole("button", { name: "Nuova spesa" }).click();
	const sheet = page.getByRole("dialog", { name: "Nuova categoria" });
	await sheet.getByLabel("Nome").fill("Libri");
	const limit = sheet.getByLabel("Limite di budget (facoltativo)");
	await limit.fill("30");

	// Il limite si scrive, la risposta non arriva.
	let lost = 0;
	await page.route("**/impostazioni/categorie", async (route) => {
		if (lost > 0 || !route.request().postData()?.includes('"categoryId"')) return route.continue();
		lost++;
		await route.fetch();
		return route.fulfill({ status: 500, body: "" });
	});
	await sheet.getByRole("button", { name: "Crea categoria" }).click();
	await expect(sheet.getByRole("alert")).toBeVisible();
	const amounts = async () => {
		const [cat] = await account.rest<{ id: string }[]>("GET", "categories?name=eq.Libri&select=id");
		return (await account.rest<{ amount: number | null }[]>("GET", `budgets?category_id=eq.${cat.id}&select=amount`)).map((b) => b.amount);
	};
	expect(await amounts(), "il limite c'era arrivato").toEqual([30]);

	await limit.fill("");
	await sheet.getByRole("button", { name: "Crea categoria" }).click();
	await expect(sheet).toHaveCount(0);
	expect(await amounts(), "la lapide").toEqual([null]);
});
