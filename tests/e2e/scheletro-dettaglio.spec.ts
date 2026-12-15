import type { Page, Route } from "@playwright/test";
import { expect, login, money, open, test } from "./support/fixtures";
import type { TestAccount } from "./support/accounts";
import { insertMovements, seedBasic } from "./support/seed";

/**
 * Lo scheletro del dettaglio di un conto e di un obiettivo (29d, #282): toccata
 * la riga, la pagina mostra subito titolo e cifra che la riga già sa, mentre il
 * server risponde. Su quella cifra e quel titolo atterrerà il viaggio, quindi
 * la pagina vera deve stare nello stesso rettangolo.
 *
 * Come si trattiene la risposta (senza `openHeld()`, che serve ai caricamenti
 * completi): al tocco il browser fa una fetch del payload RSC. Misurato su
 * `next start`, per il conto (`/conti/<id>`):
 *
 * - due PREFETCH, al montaggio della lista, con `next-router-prefetch: 1`
 *   (`?_rsc=…`, uno con `next-router-segment-prefetch: /_tree`, uno con
 *   `next-router-state-tree`). Si lasciano passare: portano lo scheletro del
 *   `loading.tsx` nella cache del router;
 * - al TOCCO, un GET dello stesso URL con `rsc: 1` e `next-router-state-tree`,
 *   SENZA `next-router-prefetch`: è l'unico da trattenere;
 * - poi due POST (server action della pagina), che non c'entrano.
 *
 * Il filtro è quindi «GET, `rsc: 1`, niente `next-router-prefetch`». Un
 * caricamento completo dello stesso URL (senza `rsc`) passa sempre.
 *
 * Controprove (modifica temporanea, poi ripristinata):
 *   c1 · in `AccountDetailSkeleton` togliere l'anteprima (`known = null`): i
 *        test 1 e 3 cadono su «il titolo è il nome del conto»;
 *   c2 · in `GoalDetailSkeleton` lo stesso: il 2 e il 4 cadono;
 *   c3 · togliere `preview.id === id` da `AccountDetailSkeleton`: il 5 cade su
 *        «lo scheletro non mostra il nome dell'altro conto»;
 *   c4 · togliere il «Modifica» invisibile da `GoalDetailSkeleton` (o da
 *        `AccountDetailSkeleton`): il 3 / il 4 cadono sulla larghezza del titolo.
 */

type Held = { seen: Promise<void>; release: () => void };

/**
 * Trattiene la risposta RSC del tocco su `path` (vedi sopra). `seen` si
 * risolve quando una richiesta è davvero ferma: senza, un tocco che non
 * partisse passerebbe per «scheletro visibile».
 */
async function hold(page: Page, path: string): Promise<Held> {
	let release!: () => void;
	let seen!: () => void;
	const gate = new Promise<void>((r) => (release = r));
	const seenP = new Promise<void>((r) => (seen = r));
	await page.route(
		(url) => url.pathname === path,
		async (route: Route) => {
			const h = route.request().headers();
			if (route.request().method() === "GET" && h["rsc"] === "1" && !h["next-router-prefetch"]) {
				seen();
				await gate;
			}
			await route.continue();
		},
	);
	return { seen: seenP, release };
}

async function box(page: Page, selector: string) {
	const b = await page.locator(selector).first().boundingBox();
	if (!b) throw new Error(`nessun rettangolo per ${selector}`);
	return b;
}

const TITLE = "h1";
const AMOUNT = '[data-journey-target="amount"]';

/** I due rettangoli della testata: titolo e cifra. */
async function head(page: Page) {
	await page.evaluate(() => document.fonts.ready);
	return { title: await box(page, TITLE), amount: await box(page, AMOUNT) };
}

function sameBox(a: { x: number; y: number; width: number; height: number }, b: typeof a, what: string) {
	// Tolleranza di 1 px: i rettangoli sono frazionari (lezione 11).
	for (const k of ["x", "y", "width", "height"] as const) {
		expect(Math.abs(a[k] - b[k]), `${what}: ${k} ${a[k]} contro ${b[k]}`).toBeLessThanOrEqual(1);
	}
}

const LONG_GOAL = "Viaggio di nozze in Giappone con tutta la famiglia";

async function longGoal(account: TestAccount, principale: string) {
	const [goal] = await account.rest<{ id: string }[]>("POST", "categories", {
		user_id: account.id,
		name: LONG_GOAL,
		icon: "car",
		color: "kin",
		type: "risparmio",
		target_amount: 1000,
	});
	await insertMovements(account, [{ type: "risparmio", amount: 150, account_id: principale, category_id: goal.id }]);
	return goal.id;
}

async function amountOf(page: Page) {
	return money((await page.locator(AMOUNT).first().innerText()).replace(/\s+/g, " "));
}

test("toccando un conto, lo scheletro ha già il suo nome e il suo saldo", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/conti");
	await page.waitForLoadState("networkidle");
	const held = await hold(page, `/conti/${s.accounts.principale}`);

	await page.getByRole("link", { name: /Conto principale/ }).click();
	await held.seen;

	await expect(page.locator('[data-skeleton="conto"]')).toBeAttached();
	await expect(page.getByRole("heading", { level: 1 }), "il titolo è il nome del conto").toHaveText("Conto principale");
	expect(await amountOf(page), "la cifra grande è il saldo").toBe(1500);
	await expect(page.getByRole("button", { name: "Modifica" }), "«Modifica» non si raggiunge").toHaveCount(0);
	await expect(page.getByRole("link", { name: "Indietro" }), "la freccia indietro funziona").toBeVisible();

	held.release();
	await expect(page.locator('[data-skeleton="conto"]')).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Modifica" })).toBeVisible();
});

test("toccando un obiettivo, lo scheletro ha già il suo nome e il suo risparmiato", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await longGoal(account, s.accounts.principale);
	await login(page, account);
	await open(page, "/risparmi");
	await page.waitForLoadState("networkidle");
	const held = await hold(page, `/risparmi/${id}`);

	await page.getByRole("link", { name: /Viaggio di nozze/ }).click();
	await held.seen;

	await expect(page.locator('[data-skeleton="obiettivo"]')).toBeAttached();
	await expect(page.getByRole("heading", { level: 1 }), "il titolo è il nome dell'obiettivo").toHaveText(LONG_GOAL);
	expect(await amountOf(page), "la cifra grande è il risparmiato").toBe(150);
	await expect(page.getByRole("button", { name: "Modifica" })).toHaveCount(0);

	held.release();
	await expect(page.locator('[data-skeleton="obiettivo"]')).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Modifica" })).toBeVisible();
});

test("la pagina del conto sta dove stava lo scheletro", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/conti");
	await page.waitForLoadState("networkidle");
	const held = await hold(page, `/conti/${s.accounts.principale}`);

	await page.getByRole("link", { name: /Conto principale/ }).click();
	await held.seen;
	await expect(page.locator('[data-skeleton="conto"]')).toBeAttached();
	const before = await head(page);

	held.release();
	await expect(page.locator('[data-skeleton="conto"]')).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Modifica" })).toBeVisible();
	const after = await head(page);

	sameBox(before.title, after.title, "titolo");
	sameBox(before.amount, after.amount, "cifra");
});

test("la pagina dell'obiettivo, col nome che va a capo, sta dove stava lo scheletro", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await longGoal(account, s.accounts.principale);
	await login(page, account);
	await open(page, "/risparmi");
	await page.waitForLoadState("networkidle");
	const held = await hold(page, `/risparmi/${id}`);

	await page.getByRole("link", { name: /Viaggio di nozze/ }).click();
	await held.seen;
	await expect(page.locator('[data-skeleton="obiettivo"]')).toBeAttached();
	const before = await head(page);
	// Il nome è lungo apposta: sul telefono va a capo, e dove va dipende dalla
	// larghezza che lascia «Modifica».
	expect(before.title.height, "il titolo va a capo").toBeGreaterThan(40);

	held.release();
	await expect(page.locator('[data-skeleton="obiettivo"]')).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Modifica" })).toBeVisible();
	const after = await head(page);

	sameBox(before.title, after.title, "titolo");
	sameBox(before.amount, after.amount, "cifra");
});

test("l'anteprima di un conto non finisce sullo scheletro di un altro", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/conti");
	await page.waitForLoadState("networkidle");
	const heldA = await hold(page, `/conti/${s.accounts.principale}`);
	const heldB = await hold(page, `/conti/${s.accounts.revolut}`);

	// Tocco A: l'anteprima è quella di «Conto principale».
	await page.getByRole("link", { name: /Conto principale/ }).click();
	await heldA.seen;
	await expect(page.getByRole("heading", { level: 1 })).toHaveText("Conto principale");

	// Poi si va a B dal router, nella stessa pagina: lo store sopravvive, come
	// non farebbe un caricamento completo (che lo azzera e renderebbe vuota la
	// prova).
	const hasRouter = await page.evaluate(() => typeof (window as unknown as { next?: { router?: { push?: unknown } } }).next?.router?.push === "function");
	expect(hasRouter, "window.next.router c'è: la navigazione resta client").toBe(true);
	await page.evaluate((path) => (window as unknown as { next: { router: { push(p: string): void } } }).next.router.push(path), `/conti/${s.accounts.revolut}`);
	await heldB.seen;
	await page.waitForURL(`**/conti/${s.accounts.revolut}`);

	await expect(page.locator('[data-skeleton="conto"]')).toBeAttached();
	await expect(page.getByRole("heading", { level: 1 }), "lo scheletro non mostra il nome dell'altro conto").not.toContainText("Conto principale");
	expect(await page.locator("body").innerText(), "né la sua cifra").not.toContain("1.500");

	heldA.release();
	heldB.release();
	await expect(page.getByRole("heading", { level: 1, name: "Revolut" })).toBeVisible();
});
