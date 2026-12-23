import type { Page, Route } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";
import { seedStop, seedStopsTrip } from "./support/stops";

/**
 * Le tappe in movimento (#326, scheda `viaggi-movimento.md` § 3): l'elenco che c'è già al tocco,
 * il cambio di città che parte da solo una volta, una tappa nuova, due che si scambiano.
 *
 * Come si misura: un registratore avvolge `Element.prototype.animate` dentro la pagina, e segna
 * che pezzo si muove, da dove e quando. Niente attese a tempo: ciò che dura un istante lo dice
 * il registro.
 *
 * Controprove:
 *   m1 · `setTripPreview` tolto da `TripStopsSection`: cade «al tocco l'elenco c'è già»;
 *   m2 · `flight.startedAt ??= now` che riparte sempre: cade lo stesso, sulla seconda metà;
 *   m3 · `citySeen()` sempre falsa: cade «una volta sola»;
 *   m4 · `cityChange()` senza il confronto col primo giorno: cade «mai il giorno dopo»;
 *   m5 · `arm()` che non ascolta il tocco: cade «un tocco lo fa finire»;
 *   m6 · `prefersReducedMotion()` ignorato in `enterStops`: cade «movimento ridotto»;
 *   m7 · `covered` ignorato in `useStopsChange`: cade «una tappa nuova»;
 *   m8 · `placeIn()` con il rettangolo a schermo: cade «una tappa nuova», su Tokyo che si sposta;
 *   m9 · `fly()` tolto da `returnToTrip`: cade «Indietro»;
 *   m10 · `appZoom()` a 1 per i nomi, o `layoutRect()` col rettangolo a schermo per i numeri: cade
 *     «sul computer».
 * `watchSystemBack()` non ha uno scenario: il gesto di iOS non si simula.
 */
test.use({ timezoneId: "UTC", reducedMotion: "no-preference" });

interface Move {
	/** Di che tappa, e che pezzo: `number`, `name`, `row`… */
	place: string | null;
	part: string;
	from: Record<string, unknown>;
	/** Un pannello era ancora aperto. */
	covered: boolean;
	/** Da quanto era cominciata, quando è stata ripresa. */
	resumed: number;
}

/** Il registratore, prima di ogni pagina. */
async function record(page: Page) {
	await page.addInitScript(() => {
		const w = window as unknown as { __moves: Move[]; __clock: number | null };
		w.__moves = [];
		// L'orologio dell'app si può fermare: quanto ci mette la pagina ad arrivare non deve decidere l'esito.
		w.__clock = null;
		const now = performance.now.bind(performance);
		performance.now = () => w.__clock ?? now();
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (this: Element, frames, options) {
			const animation = animate.call(this, frames, options);
			const row = this.closest("ol > li, [data-row-key]");
			const isList = this.querySelector(":scope > ol") !== null;
			if (isList || this.closest("ol, section") || this.hasAttribute("data-stop-traveler")) {
				const move: Move = {
					place: row?.querySelector("[data-row-name]")?.textContent ?? null,
					part: this.hasAttribute("data-stop-traveler")
						? "traveler"
						: this.hasAttribute("data-row-name")
							? "name"
							: isList
								? "list"
								: (this.getAttribute("data-stop-part") ?? (this.tagName === "LI" ? "stop" : this.tagName.toLowerCase())),
					from: { ...(Array.isArray(frames) ? frames[0] : frames) },
					covered: document.querySelector("[role=dialog]") !== null,
					resumed: 0,
				};
				w.__moves.push(move);
				// La ripresa si scrive subito dopo, nello stesso compito.
				queueMicrotask(() => (move.resumed = Number(animation.currentTime ?? 0)));
			}
			return animation;
		};
	});
}

const moves = (page: Page) => page.evaluate(() => (window as unknown as { __moves: Move[] }).__moves);
/** Ferma l'orologio dell'app, o lo porta avanti di `ms`. */
const clock = (page: Page, ms = 0) =>
	page.evaluate((ms) => {
		(window as unknown as { __clock: number }).__clock = performance.now() + ms;
	}, ms);
/** Una tappa si apre: gli effetti dell'elenco sono già girati, e ciò che doveva partire è nel registro. */
async function openedStop(page: Page, place: string) {
	await rows(page).filter({ hasText: place }).click();
	await expect(page.getByRole("dialog", { name: place })).toBeVisible();
}
const forget = (page: Page) => page.evaluate(() => void ((window as unknown as { __moves: Move[] }).__moves = []));
const rows = (page: Page) => page.locator("ol > li > button");
const traveler = (page: Page) => page.locator("[data-stop-traveler]");
const shift = (move: Move) => Number(/translate\w?\((?:[-\d.]+px, )?([-\d.]+)px\)/.exec(String(move.from.transform))?.[1] ?? Number.NaN);

/** Niente che corre, e niente rimasto: né il mezzo, né le copie, né la lista che non ritaglia più. */
async function settled(page: Page) {
	// Gli aloni dello sfondo sono animazioni CSS, e non si fermano mai.
	const running = () => document.getAnimations().filter((a) => a.playState === "running" && !(a instanceof CSSTransition) && !(a instanceof CSSAnimation)).length;
	await expect.poll(() => page.evaluate(running)).toBe(0);
	const left = await page.evaluate(() => {
		const card = document.querySelector("ol")!.parentElement!;
		return {
			extra: card.children.length,
			overflow: card.style.overflow,
			numbers: [...document.querySelectorAll('ol [data-stop-part="number"]')].map((n) => n.querySelectorAll("[aria-hidden]").length),
		};
	});
	expect(left.extra).toBeLessThanOrEqual(2);
	expect(left.overflow).toBe("");
	expect(left.numbers.every((n) => n === 0)).toBe(true);
}

/** Tokyo fino a oggi, Kyoto da oggi, Osaka dopo. */
async function arriving(account: TestAccount, rest: Record<string, string> = { arrival_mode: "treno" }) {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 5, -9);
	await seedStop(account, id, "Tokyo", 5, 0, { lodging: "Appartamento a Ueno" });
	await seedStop(account, id, "Kyoto", 0, -4, { lodging: "Hotel vicino alla stazione", ...rest });
	await seedStop(account, id, "Osaka", -4, -7);
	return id;
}

test("al tocco l'elenco c'è già, i numeri vengono dalla pagina del viaggio e non ripartono quando arriva quella vera", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 5, -9);
	await seedStop(account, id, "Tokyo", 5, -2);
	await seedStop(account, id, "Kyoto", -2, -5);
	await seedStop(account, id, "Osaka", -5, -7);
	await record(page);
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	// Lo scheletro si scarica prima del tocco: toccando subito, resterebbe dietro la risposta trattenuta.
	await page.waitForLoadState("networkidle");

	let release!: () => void;
	const gate = new Promise<void>((r) => (release = r));
	await page.route(
		(url) => url.pathname === `/viaggi/${id}/tappe`,
		async (route: Route) => {
			const h = route.request().headers();
			if (h["rsc"] === "1" && !h["next-router-prefetch"]) await gate;
			await route.continue();
		},
	);

	const source = page.getByRole("region", { name: "Tappe" }).locator('[data-stop-part="number"]').first();
	await source.scrollIntoViewIfNeeded();
	const was = (await source.boundingBox())!;
	await forget(page);
	await clock(page);
	await page.getByRole("region", { name: "Tappe" }).getByRole("link", { name: /Tokyo/ }).click();
	// Il server non ha ancora risposto: le tappe si leggono, ma non si aprono.
	await expect(page.locator("ol > li")).toHaveText([/^1Tokyo/, /^2Kyoto/, /^3Osaka/]);
	await expect(rows(page)).toHaveCount(0);

	const first = await moves(page);
	const flown = first.filter((m) => m.part === "number");
	expect(flown.map((m) => m.place)).toEqual(["Tokyo", "Kyoto"]);
	const now = (await page.locator('ol [data-stop-part="number"]').first().evaluate((el) => {
		for (const a of el.getAnimations()) a.finish();
		return el.getBoundingClientRect().toJSON();
	})) as { y: number };
	expect(Math.abs(shift(flown[0]) - (was.y - now.y))).toBeLessThan(2);
	expect(first.filter((m) => m.part === "name").map((m) => m.place)).toEqual(["Tokyo", "Kyoto"]);
	// Osaka non era in quella pagina: prende corpo dov'è.
	expect(first.some((m) => m.place === "Osaka" && m.part === "row")).toBe(true);

	await forget(page);
	await clock(page, 300);
	release();
	await expect(rows(page)).toHaveCount(3);
	// La pagina vera arriva dopo 300 ms, e il volo riprende da lì.
	const resumed = (await moves(page)).filter((m) => m.part === "number");
	expect(resumed.map((m) => [m.place, Math.round(m.resumed)])).toEqual([
		["Tokyo", 300],
		["Kyoto", 300],
	]);
	await settled(page);
});

test("il giorno in cui si arriva il mezzo fa la strada, una volta sola, e le parole sono già quelle di oggi", async ({ page, account }) => {
	const id = await arriving(account);
	await record(page);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await expect(traveler(page)).toHaveAttribute("data-stop-traveler", "treno");
	await expect(rows(page).nth(1)).toHaveText(/^2Kyoto.*Hotel vicino alla stazione\s*notte 1 di 4$/);
	await expect(rows(page).nth(1)).toHaveAttribute("aria-current", "step");
	await expect(traveler(page)).toHaveCount(0);
	await settled(page);

	await forget(page);
	await page.reload();
	await openedStop(page, "Osaka");
	expect((await moves(page)).filter((m) => m.part === "traveler")).toEqual([]);
});

test("mai il giorno dopo, e mai sulla prima tappa", async ({ page, account }) => {
	const s = await seedBasic(account);
	const later = await seedStopsTrip(account, s.accounts.principale, 6, -9);
	await seedStop(account, later, "Tokyo", 6, 1);
	await seedStop(account, later, "Kyoto", 1, -4, { arrival_mode: "treno" });
	const first = await seedStopsTrip(account, s.accounts.principale, 0, -9);
	await seedStop(account, first, "Seul", 0, -3, { arrival_mode: "aereo" });
	await seedStop(account, first, "Busan", -3, -5);
	await record(page);
	await login(page, account);
	for (const [id, place] of [
		[later, "Kyoto"],
		[first, "Seul"],
	]) {
		await open(page, `/viaggi/${id}/tappe`);
		await expect(page.locator('ol [aria-current="step"]')).toHaveCount(1);
		await openedStop(page, place);
		expect((await moves(page)).filter((m) => m.part === "traveler")).toEqual([]);
	}
});

test("un tocco lo fa finire: il numero di oggi è pieno, il mezzo sparisce e il tocco vale", async ({ page, account }) => {
	const id = await arriving(account, { arrival_mode: "aereo" });
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await expect(traveler(page)).toHaveCount(1);
	// Ferme: se il tocco non le finisse, da sole non finirebbero mai.
	await page.evaluate(() => {
		for (const a of document.getAnimations()) if (!(a instanceof CSSAnimation) && !(a instanceof CSSTransition)) a.pause();
	});
	const fill = rows(page).nth(1).locator('[data-stop-part="fill"]');
	expect(await fill.evaluate((el) => getComputedStyle(el).opacity)).toBe("0");
	await rows(page).nth(1).click();
	await expect(page.getByRole("dialog", { name: "Kyoto" })).toBeVisible();
	await expect(traveler(page)).toHaveCount(0);
	expect(await fill.evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
});

test("una tappa nuova: l'elenco fa posto quando il foglio scende, e le seguenti cambiano numero", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -9);
	await seedStop(account, id, "Tokyo", 2, -3);
	await seedStop(account, id, "Osaka", -6, -9);
	await record(page);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await expect(rows(page)).toHaveCount(2);
	await forget(page);

	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	const fresh = page.getByRole("dialog", { name: "Nuova tappa" });
	await fresh.getByLabel("Dove", { exact: true }).fill("Kyoto");
	await fresh.getByRole("button", { name: "Treno" }).click();
	await fresh.getByRole("button", { name: "Salva tappa" }).click();
	await expect(rows(page)).toHaveText([/^1Tokyo/, /^2Kyoto/, /3Osaka/]);
	await expect.poll(async () => (await moves(page)).some((m) => m.place === "Kyoto" && m.part === "road")).toBe(true);
	const seen = await moves(page);
	expect(seen.every((m) => !m.covered)).toBe(true);
	// Fa posto chi sta sotto, di quanto è alta la tappa nuova; Tokyo sta ferma, anche se la pagina
	// dietro il foglio era ancora rimpicciolita.
	const moved = seen.filter((m) => m.part === "stop");
	expect(moved.map((m) => m.place)).toEqual(["Osaka"]);
	expect(seen.some((m) => m.place === "Osaka" && m.part === "digit")).toBe(true);
	await settled(page);
	const tops = await rows(page).evaluateAll((all) => all.map((el) => el.getBoundingClientRect().top));
	expect(Math.abs(shift(moved[0]) + (tops[2] - tops[1]))).toBeLessThan(2);
	await expect(rows(page)).toHaveText([/^1Tokyo/, /^2Kyoto/, /^3Osaka/]);

	// Togliere una tappa non muove niente, come nelle altre liste.
	await forget(page);
	await rows(page).nth(1).click();
	const kyoto = page.getByRole("dialog", { name: "Kyoto" });
	await kyoto.getByRole("button", { name: "Modifica" }).click();
	const edit = page.getByRole("dialog", { name: "Modifica tappa" });
	await edit.getByRole("button", { name: /^Elimina tappa/ }).click();
	await expect(edit.getByRole("button", { name: "Annulla" })).toBeVisible();
	await edit.getByRole("button", { name: "Elimina tappa", exact: true }).click();
	await expect(edit).toHaveCount(0);
	await expect(rows(page)).toHaveText([/^1Tokyo/, /^2Osaka/]);
	expect((await moves(page)).filter((m) => m.part === "stop" || m.part === "digit")).toEqual([]);
});

test("Indietro: i numeri rientrano nella pagina del viaggio", async ({ page, account }) => {
	const id = await arriving(account);
	await record(page);
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	await page.getByRole("region", { name: "Tappe" }).getByRole("link", { name: /Osaka/ }).click();
	await expect(rows(page)).toHaveCount(3);
	await settled(page);
	await forget(page);
	await page.goBack();
	await expect(page.getByRole("region", { name: "Tappe" })).toBeVisible();
	const back = (await moves(page)).filter((m) => m.part === "number" || m.part === "name");
	expect(back.map((m) => `${m.place} ${m.part}`).sort()).toEqual(["Kyoto name", "Kyoto number", "Osaka name", "Osaka number"]);
	await expect(page.getByRole("region", { name: "Tappe" }).locator("a").nth(1)).toBeVisible();
});

test.describe("movimento ridotto", () => {
	test.use({ reducedMotion: "reduce" });

	test("nessun mezzo e niente si sposta: il numero di oggi è già pieno", async ({ page, account }) => {
		const id = await arriving(account);
		await record(page);
		await login(page, account);
		await open(page, `/viaggi/${id}`);
		await forget(page);
		await page.getByRole("region", { name: "Tappe" }).getByRole("link", { name: /Kyoto/ }).click();
		await expect(rows(page)).toHaveCount(3);
		await openedStop(page, "Osaka");
		const seen = await moves(page);
		// L'elenco sfuma, e nient'altro.
		expect(seen.length).toBeGreaterThan(0);
		expect(seen.map((m) => [m.part, Object.keys(m.from)])).toEqual(seen.map(() => ["list", ["opacity"]]));
		expect(await rows(page).nth(1).locator('[data-stop-part="fill"]').evaluate((el) => getComputedStyle(el).opacity)).toBe("1");
	});
});

test("sul computer, con la pagina ingrandita, numeri e nomi partono da dove erano @desktop", async ({ page, account }) => {
	await page.setViewportSize({ width: 2560, height: 1440 });
	const id = await arriving(account);
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	// Più piccola di così la finestra non ingrandisce niente, e lo scenario non proverebbe lo zoom.
	expect(await page.locator(".app-scale").evaluate((el) => getComputedStyle(el).getPropertyValue("--app-zoom").trim())).toBe("1.25");
	const section = page.getByRole("region", { name: "Tappe" });
	await section.locator('[data-stop-part="number"]').first().scrollIntoViewIfNeeded();
	await page.evaluate(() => {
		type Place = { x: number; y: number };
		const w = window as unknown as { __at: Record<string, Place>; __place: (el: Element) => Place };
		w.__at = {};
		// Di un nome conta dove comincia il testo, non la riga che lo contiene.
		w.__place = (el) => {
			const range = document.createRange();
			range.selectNodeContents(el);
			const { x, y } = el.matches("[data-row-name]") ? range.getClientRects()[0] : el.getBoundingClientRect();
			return { x, y };
		};
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (this: Element, frames, options) {
			const animation = animate.call(this, frames, options);
			const part = this.matches('ol [data-stop-part="number"]') ? "number" : this.matches("ol [data-row-name]") ? "name" : null;
			const place = this.closest("li")?.querySelector("[data-row-name]")?.textContent;
			if (part && !w.__at[`${place} ${part}`] && JSON.stringify(frames).includes("translate(")) {
				animation.currentTime = 0;
				w.__at[`${place} ${part}`] = w.__place(this);
			}
			return animation;
		};
	});
	const was = await section.evaluate((el) => {
		const { __place } = window as unknown as { __place: (el: Element) => { x: number; y: number } };
		return [...el.querySelectorAll('[data-stop-part="number"], [data-row-name]')].map(__place);
	});
	await section.getByRole("link", { name: /Kyoto/ }).click();
	await expect(rows(page)).toHaveCount(3);
	const at = await page.evaluate(() => (window as unknown as { __at: Record<string, { x: number; y: number }> }).__at);
	// Dalla pagina del viaggio: oggi Kyoto, poi Osaka.
	const parts = ["Kyoto number", "Kyoto name", "Osaka number", "Osaka name"];
	expect(Object.keys(at).sort()).toEqual([...parts].sort());
	expect(was).toHaveLength(parts.length);
	for (const [i, part] of parts.entries()) {
		expect(Math.abs(at[part].x - was[i].x), part).toBeLessThan(2);
		expect(Math.abs(at[part].y - was[i].y), part).toBeLessThan(2);
	}
});
