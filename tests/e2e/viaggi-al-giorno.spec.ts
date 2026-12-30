import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip, todayNoon } from "./support/seed";
import { day, POINT, seedStop, seedStopsTrip } from "./support/stops";

/**
 * Quanto al giorno, nella valuta del posto dove si è (#374). Quale valuta e quale cambio lo provano le
 * funzioni pure (`lib/trip-here.test.ts`); qui ciò che si legge, e quando il cambio di oggi si chiede.
 *
 * Controprove:
 *   d1 · `last` sempre `null`: cade «col cambio dell'ultima voce», sul cambio;
 *   d2 · il cambio di oggi chiesto anche con una voce (`last === null` tolto): cade lo stesso, sulla richiesta;
 *   d3 · la riga che non aspetta (`rate === null` da solo): cade «il vetro non cresce»;
 *   d4 · la riga tolta finché non si sa il giorno del browser: cade «il vetro non cresce»;
 *   d5 · `todayRate === null` tolto: cade «se il cambio non arriva»;
 *   d6 · la valuta sempre quella del viaggio: cadono «in un altro paese» e «dove si spende la mia valuta»;
 *   d7 · un cambio non arrivato che non si richiede: cade «tornando all'app».
 */
const glass = (page: Page) => page.getByRole("region", { name: "Puoi ancora spendere", exact: true }).filter({ visible: true });
const flat = (text: string) => text.replace(/\s+/g, " ");
const reads = (page: Page) => expect.poll(async () => flat(await glass(page).innerText()));

/** Mezzogiorno del giorno da cui si contano gli altri: intorno a mezzanotte il browser ne avrebbe un altro. */
test.beforeEach(({ page }) => page.clock.setFixedTime(new Date(`${day(0)}T12:00:00`)));

const budget = (a: TestAccount, trip: string) =>
	a.rest("POST", "rpc/save_trip_plan_row", { p_trip_id: trip, p_id: randomUUID(), p_side: "soldi", p_amount: 900, p_per_day: false, p_category_id: null, p_label: "Budget" });

/** In viaggio da tre giorni, e oggi compreso ne restano cinque: 900 euro fanno 180 al giorno. */
async function inJapan(a: TestAccount) {
	const s = await seedBasic(a);
	const trip = await seedStopsTrip(a, s.accounts.principale, 3, -4);
	await budget(a, trip);
	return trip;
}

/** Le richieste del cambio di oggi che partono dal browser, coi loro parametri. */
function ratesFromPage(page: Page) {
	const asked: string[] = [];
	page.on("request", (r) => {
		const url = new URL(r.url());
		if (url.pathname === "/api/cambio") asked.push(url.search);
	});
	return asked;
}

/** I cambi di oggi, senza passare dal servizio. */
const answerRates = (page: Page, rates: Record<string, number>, before: Promise<void> = Promise.resolve()) =>
	page.route("**/api/cambio?*", async (route) => {
		await before;
		await route.fulfill({ json: { rate: rates[new URL(route.request().url()).searchParams.get("da") ?? ""] ?? null } });
	});

test("quanto al giorno si legge anche in yen, col cambio dell'ultima voce", async ({ page, account }) => {
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"), todayNoon(1));
	const people = await account.rest<{ id: string; name: string | null; is_me: boolean }[]>("GET", `trip_people?trip_id=eq.${trip}&select=id,name,is_me&order=position`);
	await account.rest("POST", "rpc/save_trip", {
		p_trip_id: trip,
		p_name: "Giappone",
		p_start_date: day(3),
		p_end_date: day(-4),
		p_currency: "JPY",
		p_people: people.filter((p) => !p.is_me).map(({ id, name }) => ({ id, name })),
		p_pay_account_id: s.accounts.principale,
	});
	await budget(account, trip);
	await login(page, account);
	const asked = ratesFromPage(page);
	await open(page, `/viaggi/${trip}`);
	// 10.200 yen a 60 euro: 170. Dei 900 ne restano 880, meno la mia parte.
	await reads(page).toMatch(/€ 176,00 1 € = 170 JPY come l'ultima spesa circa JPY 29\.920$/);

	await page.getByRole("button", { name: /^Contanti/ }).click();
	const exchange = page.getByRole("dialog", { name: "Ho cambiato dei soldi" });
	await exchange.getByLabel("Quanto hai dato").fill("200");
	await exchange.getByLabel("Quanto hai ricevuto").fill("32000");
	await exchange.getByRole("button", { name: "Salva cambio" }).click();
	await expect(exchange).toHaveCount(0);
	await reads(page).toMatch(/€ 176,00 1 € = 160 JPY come l'ultimo cambio circa JPY 28\.160$/);
	expect(asked, "un cambio vero c'è: quello di oggi non si chiede").toEqual([]);
});

test("senza una voce vale il cambio di oggi, e il vetro non cresce quando arriva", async ({ page, account }) => {
	const trip = await inJapan(account);
	await login(page, account);
	const asked = ratesFromPage(page);
	let arrive = () => {};
	await answerRates(page, { JPY: 0.00625 }, new Promise<void>((resolve) => (arrive = resolve)));
	// Da prima che il browser dica che giorno è: anche lì la riga ha già il suo posto.
	await page.addInitScript(() => {
		const heights: number[] = [];
		Object.assign(window, { glassHeights: heights });
		const look = () => {
			const height = document.querySelector<HTMLElement>('section[aria-label="Puoi ancora spendere"]')?.offsetHeight;
			if (height) heights.push(height);
			requestAnimationFrame(look);
		};
		look();
	});
	await open(page, `/viaggi/${trip}`);
	await expect.poll(() => asked).toEqual(["?da=JPY&a=EUR"]);
	await expect(glass(page)).toContainText("€ 180,00");
	await expect(glass(page).getByText("circa"), "finché non arriva non si vede").toBeHidden();
	expect(flat(await glass(page).innerText())).not.toContain("JPY");

	arrive();
	await reads(page).toMatch(/€ 180,00 1 € = 160 JPY cambio di oggi circa JPY 28\.800$/);
	const heights = await page.evaluate(() => (window as unknown as { glassHeights: number[] }).glassHeights);
	expect(heights.length).toBeGreaterThan(5);
	expect([...new Set(heights)]).toHaveLength(1);
});

test("se il cambio non arriva resta la cifra in euro, senza un errore", async ({ page, account }) => {
	const trip = await inJapan(account);
	await login(page, account);
	const answer = page.waitForResponse((r) => r.url().includes("/api/cambio"));
	await open(page, `/viaggi/${trip}`);
	expect(await (await answer).json()).toEqual({ rate: null });
	await expect(glass(page).getByText("circa")).toHaveCount(0);
	await reads(page).toMatch(/Al giorno, fino al \d+ \p{L}+ € 180,00$/u);
	await expect(page.locator("main").getByRole("alert").filter({ hasText: /./ })).toHaveCount(0);
});

test("un cambio che non è arrivato si richiede tornando all'app", async ({ page, account }) => {
	const trip = await inJapan(account);
	await login(page, account);
	const asked = ratesFromPage(page);
	const rates: Record<string, number> = {};
	await answerRates(page, rates);
	await open(page, `/viaggi/${trip}`);
	await expect(glass(page).getByText("circa")).toHaveCount(0);
	expect(asked).toHaveLength(1);

	const back = (minutes: number) =>
		page.clock
			.setFixedTime(new Date(new Date(`${day(0)}T12:00:00`).getTime() + minutes * 60_000))
			.then(() => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange"))));
	rates.JPY = 0.00625;
	await back(5);
	await reads(page).toMatch(/€ 180,00 1 € = 160 JPY cambio di oggi circa JPY 28\.800$/);
	// Arrivato, non si richiede più: la cifra non cambia sotto gli occhi.
	rates.JPY = 0.005;
	await back(10);
	await page.waitForTimeout(500);
	expect(asked).toHaveLength(2);
	await expect(glass(page)).toContainText("1 € = 160 JPY");
});

test("in un altro paese la valuta è la sua, dal giorno della tappa", async ({ page, account }) => {
	const trip = await inJapan(account);
	await seedStop(account, trip, "Tokyo", 3, -1, POINT.tokyo);
	await seedStop(account, trip, "Seoul", -1, -4, { latitude: 37.566, longitude: 126.9784, country: "KR" });
	await login(page, account);
	await answerRates(page, { JPY: 0.00625, KRW: 0.000625 });
	await open(page, `/viaggi/${trip}`);
	await reads(page).toMatch(/€ 180,00 1 € = 160 JPY cambio di oggi circa JPY 28\.800$/);

	// Domani: un giorno in meno, e i won.
	await page.clock.setFixedTime(new Date(`${day(-1)}T12:00:00`));
	await page.reload();
	await reads(page).toMatch(/€ 225,00 1 € = 1\.?600 KRW cambio di oggi circa KRW 360\.000$/);
});

test("dove si spende la mia valuta non compare niente, e non si chiede niente", async ({ page, account }) => {
	const trip = await inJapan(account);
	await seedStop(account, trip, "Roma", 3, -4, POINT.roma);
	await login(page, account);
	const asked = ratesFromPage(page);
	await answerRates(page, { JPY: 0.00625 });
	await open(page, `/viaggi/${trip}`);
	await expect(glass(page)).toContainText("€ 180,00");
	await expect(glass(page).getByText("circa"), "nemmeno il posto tenuto").toHaveCount(0);
	await reads(page).toMatch(/Al giorno, fino al \d+ \p{L}+ € 180,00$/u);
	expect(asked).toEqual([]);

	// Lo stesso viaggio a Tokyo: la riga c'è, e la richiesta anche.
	await account.rest("PATCH", `trip_stops?trip_id=eq.${trip}`, { place: "Tokyo", ...POINT.tokyo });
	await page.reload();
	await reads(page).toMatch(/circa JPY 28\.800$/);
	expect(asked).toEqual(["?da=JPY&a=EUR"]);
});
