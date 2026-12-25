import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { SOFTWARE_WEBGL } from "./support/maps";
import { seedBasic } from "./support/seed";
import { POINT, seedRoundTrip, seedStop, seedStopsTrip } from "./support/stops";

/**
 * La mappa delle tappe in movimento (#320, scheda `viaggi-movimento.md` § 4): il mezzo che fa la
 * strada fra due tappe che si seguono, il volo fra due lontane, il percorso che si disegna, e chi
 * tocca che la ferma.
 *
 * Come si misura: l'orologio che la scena legge si ferma e si porta avanti a mano, così «a metà
 * strada» è un istante scelto e non una corsa contro il computer.
 *
 * Controprove:
 *   v1 · `leg` sempre assente in `choose()`: cade «fra due tappe che si seguono»;
 *   v2 · `backwards` sempre falso: cade lo stesso, tornando indietro;
 *   v3 · `prefersReducedMotion()` ignorato in `choose()`: cade «movimento ridotto»;
 *   v4 · `halt()` tolto dall'ascoltatore di `pointerdown`: cade «un dito la ferma»;
 *   v5 · `this.drawn[leg]` sempre a 1 in `draw()`: cade «mostra tutte»;
 *   v6 · `covered` ignorato in `TripMap`: cade «una tappa nuova»;
 *   v7 · `extra.finish()` tolto da `halt()`: cade «un dito la ferma», sull'anello;
 *   v8 · solo la prima tratta in `board()`: cade «un volo scelto dall'elenco», fermo allo scalo;
 *   v9 · `seenPart()` ignorata in `play()`: cade «mostra tutte» coi voli, con un aereo in più;
 *   v10 · `lookOf()` che non conta il bordo: cade lo stesso, sulla misura dell'aereo;
 *   v11 · i nomi solo a giro finito: cade «un volo scelto dall'elenco».
 */
test.use({ timezoneId: "UTC", reducedMotion: "no-preference", launchOptions: SOFTWARE_WEBGL });

const full = (page: Page) => page.getByRole("dialog", { name: "Le tappe sulla mappa" });
const state = (page: Page) => page.locator("[data-map-state]");
const traveler = (page: Page) => page.locator("[data-map-traveler]");
const button = (page: Page, place: string) => page.locator(`[data-map-stop][aria-label*="${place}"]`);

/** Ferma l'orologio della scena, lo porta avanti di `ms`, o con `null` lo lascia andare. */
const clock = (page: Page, ms: number | null) =>
	page.evaluate((ms) => {
		const w = window as unknown as { __clock: number | null };
		w.__clock = ms === null ? null : performance.now() + ms;
	}, ms);

type Frame = { kind: string; x: number; y: number; wide: number; named: number };

/**
 * Che mezzo c'è, dov'è e quanto è grande, e quanti posti dei voli hanno un nome, a ogni passo finché la
 * mappa si muove. Pochi passi: in CI ogni fotogramma lo disegna il processore.
 */
async function film(page: Page) {
	const frames: Frame[] = [];
	for (let i = 0; i < 100; i++) {
		await clock(page, 160);
		const { moving, ...frame } = await page.evaluate(async () => {
			// La scena ha già chiesto il suo: si disegna prima di chi guarda.
			await new Promise((next) => requestAnimationFrame(next));
			const el = document.querySelector("[data-map-traveler]");
			// Il mezzo è una scatola senza misura: si legge dov'è messo.
			const { x, y } = el?.getBoundingClientRect() ?? { x: 0, y: 0 };
			return {
				moving: document.querySelector("[data-map-state]")!.getAttribute("data-map-state") === "moving",
				kind: el?.getAttribute("data-map-traveler") ?? "",
				x,
				y,
				wide: el?.querySelector("svg")?.getBoundingClientRect().width ?? 0,
				named: document.querySelectorAll('[data-map-dot] [data-map-part=label]:not([data-side="none"])').length,
			};
		});
		if (!moving) return frames;
		frames.push(frame);
	}
	throw new Error("La mappa non si ferma mai");
}
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

async function center(page: Page, selector: string) {
	const box = (await page.locator(selector).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
const pin = (page: Page, place: string) => center(page, `[data-map-stop][aria-label*="${place}"] [data-map-part=disc]`);

/** La mappa di Tokyo, Kyoto e Osaka, ferma; con `flights` ci si arriva e si torna in volo. */
async function japan(page: Page, account: TestAccount, flights = false) {
	await page.addInitScript(() => {
		const w = window as unknown as { __clock: number | null };
		w.__clock = null;
		const now = performance.now.bind(performance);
		performance.now = () => w.__clock ?? now();
	});
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	await seedStop(account, id, "Tokyo", 2, -3, { ...POINT.tokyo });
	await seedStop(account, id, "Kyoto", -3, -8, { arrival_mode: "treno", ...POINT.kyoto });
	await seedStop(account, id, "Osaka", -8, -10, { arrival_mode: "auto", ...POINT.osaka });
	if (flights) await seedRoundTrip(account, id, 3, -10);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await expect(page.locator("[data-trip-map]")).toHaveAttribute("data-trip-map", "ready", { timeout: 20_000 });
}
async function expand(page: Page) {
	await page.getByRole("button", { name: "Apri la mappa a tutto schermo" }).click();
	await expect(full(page)).toBeVisible();
	await expect(state(page)).toHaveAttribute("data-map-state", "still");
}

test("fra due tappe che si seguono il mezzo fa la strada, avanti e indietro; fra due lontane la mappa ci vola", async ({ page, account }) => {
	await japan(page, account);
	await expand(page);
	await button(page, "Tokyo").click();
	await expect(state(page)).toHaveAttribute("data-map-state", "still");
	// La prima scelta è un volo: nessun mezzo.
	await expect(button(page, "Tokyo")).toHaveAttribute("data-chosen", "");

	for (const [to, from] of [["Kyoto", "Tokyo"], ["Tokyo", "Kyoto"]]) {
		await clock(page, 0);
		// Il numero è fuori dallo schermo, come dall'elenco del computer: il gesto è lo stesso.
		await button(page, to).evaluate((el: HTMLElement) => el.click());
		await clock(page, 700);
		await expect(traveler(page)).toHaveAttribute("data-map-traveler", "treno");
		await expect(state(page)).toHaveAttribute("data-map-state", "moving");
		await expect(button(page, to)).not.toHaveAttribute("data-chosen");
		// A metà strada: fra i due numeri, e in vista. Il mezzo è una scatola senza misura: si legge dov'è messo.
		await expect.poll(async () => {
			const [a, b] = [await pin(page, from), await pin(page, to)];
			const at = await traveler(page).evaluate((el) => el.getBoundingClientRect().x);
			return at > Math.min(a.x, b.x) + 20 && at < Math.max(a.x, b.x) - 20 && at > 0 && at < innerWidthOf(page);
		}).toBe(true);
		await clock(page, 1200);
		await expect(traveler(page)).toHaveCount(0);
		await expect(state(page)).toHaveAttribute("data-map-state", "still");
		await expect(button(page, to)).toHaveAttribute("data-chosen", "");
		await clock(page, null);
	}

	// Tokyo e Osaka non si seguono.
	await clock(page, 0);
	await button(page, "Osaka").evaluate((el: HTMLElement) => el.click());
	await clock(page, 300);
	await expect(state(page)).toHaveAttribute("data-map-state", "moving");
	await expect(traveler(page)).toHaveCount(0);
	await clock(page, 700);
	await expect(state(page)).toHaveAttribute("data-map-state", "still");
	await expect(button(page, "Osaka")).toHaveAttribute("data-chosen", "");
});
const innerWidthOf = (page: Page) => page.viewportSize()!.width;

test("«mostra tutte»: la strada si ridisegna una tratta alla volta, ognuna col suo mezzo", async ({ page, account }) => {
	await japan(page, account);
	await expand(page);
	const road = () => page.locator("[data-map-part=road] path").last().evaluate((path: SVGPathElement) => path.getTotalLength());
	const whole = await road();
	expect(whole).toBeGreaterThan(150);
	await clock(page, 0);
	await full(page).getByRole("button", { name: "Mostra tutte le tappe" }).click();
	await expect.poll(road).toBeLessThan(5);
	await clock(page, 60 + 450);
	await expect(traveler(page)).toHaveAttribute("data-map-traveler", "treno");
	const half = await road();
	expect(half).toBeGreaterThan(20);
	expect(half).toBeLessThan(whole - 20);
	// 450 ms che restano del treno, 90 di pausa, e l'auto è per strada.
	await clock(page, 450 + 90 + 280);
	await expect(traveler(page)).toHaveAttribute("data-map-traveler", "auto");
	await clock(page, 1000);
	await expect(traveler(page)).toHaveCount(0);
	expect(await road()).toBeCloseTo(whole, 0);
});

test("«mostra tutte» coi voli: si comincia dall'aereo che arriva dal bordo, e si finisce con quello che esce", async ({ page, account }) => {
	await japan(page, account, true);
	await expand(page);
	await clock(page, 0);
	await full(page).getByRole("button", { name: "Mostra tutte le tappe" }).click();
	const frames = await film(page);
	// Un mezzo dopo l'altro. Le strade che da qui non si vedono, fra Roma e Helsinki, non prendono tempo.
	const kinds = frames.map(({ kind }) => kind);
	expect(kinds.filter((kind, i) => kind && kind !== kinds[i - 1])).toEqual(["aereo", "treno", "auto", "aereo"]);
	const empty = kinds.map((kind) => (kind ? "x" : " ")).join("").split("x");
	expect(Math.max(...empty.map((steps) => steps.length))).toBeLessThan(4);
	const [tokyo, osaka] = [await pin(page, "Tokyo"), await pin(page, "Osaka")];
	const planes = frames.filter(({ kind }) => kind === "aereo");
	const [enters, leaves] = [planes[0], planes.at(-1)!];
	// Sul bordo, o un passo più in là: mai da dove la strada comincia, a migliaia di pixel.
	for (const { x, y } of [enters, leaves]) {
		expect(Math.min(x, y)).toBeGreaterThan(-40);
		expect(Math.min(x, y)).toBeLessThan(120);
	}
	expect(Math.min(...planes.map((spot) => far(spot, tokyo)))).toBeLessThan(30);
	expect(Math.min(...planes.map((spot) => far(spot, osaka)))).toBeLessThan(30);
	// Sul bordo è già in viaggio: grande com'è a metà strada, non come quando parte da un numero.
	const largest = Math.max(...planes.map(({ wide }) => wide));
	for (const { wide } of [enters, leaves]) expect(wide).toBeGreaterThan(0.8 * largest);
});

test("un volo scelto dall'elenco: l'aereo lo fa, e dopo lo scalo va avanti fino a dove si dorme @desktop", async ({ page, account }) => {
	await japan(page, account, true);
	const dot = (place: string) => center(page, `[data-map-dot]:has-text("${place}") [data-map-part=disc]`);
	await clock(page, 0);
	await page.locator("ol > li > button").filter({ hasText: "Roma → Helsinki" }).click();
	await expect(state(page)).toHaveAttribute("data-map-state", "moving");
	const planes = (await film(page)).filter(({ kind }) => kind === "aereo");
	// I nomi di casa e dello scalo ci sono da quando l'aereo parte, non a giro finito.
	expect(planes[0].named).toBe(2);
	const near = (spot: { x: number; y: number }) => planes.findIndex((plane) => far(plane, spot) < 30);
	const [home, layover, tokyo] = [near(await dot("Roma")), near(await dot("Helsinki")), near(await pin(page, "Tokyo"))];
	expect(home).toBe(0);
	expect(layover).toBeGreaterThan(home);
	expect(tokyo).toBeGreaterThan(layover);
});

test("un dito la ferma dov'è, e il mezzo non resta per strada", async ({ page, account }) => {
	await japan(page, account);
	await expand(page);
	await button(page, "Tokyo").click();
	await expect(state(page)).toHaveAttribute("data-map-state", "still");
	// L'anello va con l'orologio del documento, che qui non si ferma: lo si tiene a metà viaggio, dove non si vede.
	const ring = page.locator("[data-map-part=ring] > span");
	const seen = () => ring.evaluate((el) => getComputedStyle(el).opacity);
	await ring.evaluate((el) => {
		const animate = el.animate.bind(el);
		el.animate = (...how) => {
			const animation = animate(...how);
			animation.pause();
			animation.currentTime = 800;
			return animation;
		};
	});
	await clock(page, 0);
	await button(page, "Kyoto").evaluate((el: HTMLElement) => el.click());
	await clock(page, 700);
	await expect(traveler(page)).toHaveCount(1);
	expect(await seen()).toBe("0");
	const { width, height } = page.viewportSize()!;
	await page.mouse.move(width / 2, height * 0.2);
	await page.mouse.down();
	await expect(traveler(page)).toHaveCount(0);
	await expect(state(page)).toHaveAttribute("data-map-state", "still");
	// Ciò che accompagnava il viaggio finisce con lui: l'anello è già sulla tappa d'arrivo.
	expect(await seen()).toBe("1");
	await page.mouse.up();
	// La tappa scelta resta quella: si è fermato il viaggio, non la scelta.
	await expect(button(page, "Kyoto")).toHaveAttribute("data-chosen", "");
});

test("una tappa nuova compare sulla mappa quando il pannello si chiude, e la sua strada si disegna", async ({ page, account, maps }) => {
	await japan(page, account);
	maps.places = [{ name: "Hiroshima", latitude: 34.38527, longitude: 132.45528, feature_code: "PPLA", country_code: "JP", admin1: "Hiroshima" }];
	const before = await pin(page, "Osaka");
	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	await page.getByRole("combobox", { name: "Dove" }).pressSequentially("Hiro");
	await page.getByRole("option").filter({ hasText: "Giappone" }).first().click();
	// Ogni stato della mappa, e se in quel momento c'era un pannello davanti.
	await page.evaluate(() => {
		const w = window as unknown as { __seen: { moving: boolean; pins: number; covered: boolean }[] };
		w.__seen = [];
		const root = document.querySelector("[data-map-state]")!;
		new MutationObserver(() =>
			w.__seen.push({
				moving: root.getAttribute("data-map-state") === "moving",
				pins: root.querySelectorAll("[data-map-stop]").length,
				covered: document.querySelector("[role=dialog]") !== null,
			}),
		).observe(root, { attributes: true, attributeFilter: ["data-map-state"] });
	});
	await page.getByRole("dialog").getByRole("button", { name: "Salva tappa" }).click();
	await expect(page.locator("[data-map-stop]")).toHaveCount(4);
	await expect(state(page)).toHaveAttribute("data-map-state", "still");
	const seen = await page.evaluate(() => (window as unknown as { __seen: { moving: boolean; pins: number; covered: boolean }[] }).__seen);
	expect(seen.filter((s) => s.moving)).toEqual([{ moving: true, pins: 4, covered: false }]);
	// La mappa si è allargata a ovest: Osaka si è spostata a destra, e Hiroshima sta alla sua sinistra.
	const osaka = await pin(page, "Osaka");
	expect(osaka.x).toBeGreaterThan(before.x + 20);
	expect((await pin(page, "Hiroshima")).x).toBeLessThan(osaka.x - 20);
});

test.describe("movimento ridotto", () => {
	test.use({ reducedMotion: "reduce" });
	test("la mappa cambia di colpo, e nessun mezzo passa", async ({ page, account }) => {
		await japan(page, account);
		await page.evaluate(() => {
			const w = window as unknown as { __states: string[] };
			w.__states = [];
			const root = document.querySelector("[data-map-state]")!;
			new MutationObserver(() => w.__states.push(root.getAttribute("data-map-state")!)).observe(root, { attributes: true, attributeFilter: ["data-map-state"], subtree: true, childList: true });
		});
		await expand(page);
		await button(page, "Tokyo").click();
		await expect(button(page, "Tokyo")).toHaveAttribute("data-chosen", "");
		await button(page, "Kyoto").evaluate((el: HTMLElement) => el.click());
		await expect(button(page, "Kyoto")).toHaveAttribute("data-chosen", "");
		const at = await pin(page, "Kyoto");
		expect(at.x).toBeGreaterThan(60);
		expect(at.x).toBeLessThan(innerWidthOf(page) - 60);
		await full(page).getByRole("button", { name: "Mostra tutte le tappe" }).click();
		await expect(full(page).getByRole("heading", { name: "3 tappe sulla mappa" })).toBeVisible();
		await full(page).getByRole("button", { name: "Torna alle tappe" }).click();
		await expect(full(page)).toHaveCount(0);
		const states = await page.evaluate(() => (window as unknown as { __states: string[] }).__states);
		expect(states).not.toContain("moving");
	});
});
