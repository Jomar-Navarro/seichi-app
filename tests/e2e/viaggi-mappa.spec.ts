import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { SOFTWARE_WEBGL } from "./support/maps";
import { seedBasic } from "./support/seed";
import { day, POINT, seedStop, seedStopsTrip } from "./support/stops";

/**
 * La mappa delle tappe (#320, scheda `viaggi.md` § 3): la card e lo schermo intero, il tipo di mappa,
 * ciò che succede quando la mappa non arriva, il campo «Dove», e che cosa esce verso i servizi.
 * I servizi sono finti (`support/maps.ts`). Il movimento sta in `viaggi-mappa-movimento.spec.ts`.
 *
 * Controprove:
 *   p1 · `gl.hold()` tolto da `attach()`: cade «trascinando da un numero»;
 *   p2 · `loading = null` tolto da `map-gl-loader.ts`: cade «la libreria che non si scarica»;
 *   p3 · `canDrawMap()` sempre vera: cade «senza WebGL»;
 *   p4 · `setMute(wanted)` tolto: cade «le foto che non rispondono»;
 *   p5 · `latitude: null` tolto da `onChange` del campo: cade «cambiare il testo»;
 *   p6 · `useDismissLayer(searching)` tolto: cade «Esc chiude l'elenco»;
 *   p7 · `referrerPolicy` tolto da `searchPlaces()`: cade «che cosa esce»;
 *   p8 · `onReach` tolto dai numeri: cade «con la tastiera»;
 *   p9 · `close()` subito in `onBlur`: cade «col dito», e «un viaggio già coperto» in `viaggi-tappe`.
 */
test.use({ timezoneId: "UTC", launchOptions: SOFTWARE_WEBGL });

const card = (page: Page) => page.locator("[data-trip-map]");
const ready = (page: Page) => expect(card(page)).toHaveAttribute("data-trip-map", "ready", { timeout: 20_000 });
const full = (page: Page) => page.getByRole("dialog", { name: "Le tappe sulla mappa" });
const rows = (page: Page) => page.locator("ol > li > button");
const still = (page: Page) => expect(page.locator("[data-map-state]")).toHaveAttribute("data-map-state", "still");
/** Dove sta il numero di una tappa, a schermo. */
async function pin(page: Page, place: string) {
	const box = (await page.locator(`[data-map-stop][aria-label*="${place}"] [data-map-part=disc]`).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/** Tokyo da due giorni, poi Kyoto e Osaka in treno. */
async function japan(account: TestAccount) {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	await seedStop(account, id, "Tokyo", 2, -3, { lodging: "Appartamento a Ueno", ...POINT.tokyo });
	await seedStop(account, id, "Kyoto", -3, -8, { lodging: "Hotel vicino alla stazione", arrival_mode: "treno", ...POINT.kyoto });
	await seedStop(account, id, "Osaka", -8, -11, { arrival_mode: "treno", ...POINT.osaka });
	return id;
}

async function openStops(page: Page, account: TestAccount, id: string) {
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
}

test("dalla card allo schermo intero e ritorno: una tappa si sceglie, si apre, e Indietro chiude la mappa e non la pagina", async ({ page, account }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);

	// Nella card i numeri sono una figura: si tocca la card intera. E stanno dove sta il mondo.
	const frame = (await card(page).boundingBox())!;
	const [tokyo, kyoto, osaka] = [await pin(page, "Tokyo"), await pin(page, "Kyoto"), await pin(page, "Osaka")];
	for (const { x, y } of [tokyo, kyoto, osaka]) {
		expect(x).toBeGreaterThan(frame.x + 14);
		expect(x).toBeLessThan(frame.x + frame.width - 14);
		expect(y).toBeGreaterThan(frame.y + 14);
		expect(y).toBeLessThan(frame.y + frame.height - 14);
	}
	expect(tokyo.x).toBeGreaterThan(kyoto.x + 100);
	expect(kyoto.x).toBeGreaterThan(osaka.x);
	expect(tokyo.y).toBeLessThan(kyoto.y);
	expect(kyoto.y).toBeLessThan(osaka.y);
	await expect(page.locator("[data-map-state]")).toHaveJSProperty("inert", true);

	const opener = page.getByRole("button", { name: "Apri la mappa a tutto schermo" });
	await opener.click();
	await expect(full(page)).toBeVisible();
	await expect(full(page).getByRole("heading", { name: "3 tappe sulla mappa" })).toBeVisible();
	await expect(full(page).getByRole("link", { name: "OpenStreetMap" })).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");

	// Senza una tappa prima non ci sono indicazioni da dare.
	await full(page).getByRole("button", { name: "Tappa 1, Tokyo, oggi" }).click();
	await expect(full(page).getByRole("button", { name: /^1 Tokyo/ })).toContainText("Appartamento a Ueno");
	await expect(full(page).getByRole("link", { name: "Indicazioni in Google Maps" })).toHaveCount(0);

	await full(page).getByRole("button", { name: "Mostra tutte le tappe" }).click();
	await expect(full(page).getByRole("heading", { name: "3 tappe sulla mappa" })).toBeVisible();
	await full(page).getByRole("button", { name: "Tappa 2, Kyoto" }).click();
	await expect(full(page).getByText("Da Tokyo a Kyoto")).toBeVisible();
	// Si parte dal mezzo scritto nella tappa.
	await expect(full(page).getByRole("button", { name: "Mezzi" })).toHaveAttribute("aria-pressed", "true");
	const way = new URL((await full(page).getByRole("link", { name: "Indicazioni in Google Maps" }).getAttribute("href"))!);
	expect(Object.fromEntries(way.searchParams)).toEqual({ api: "1", origin: "35.6895,139.69171", destination: "35.02107,135.75385", travelmode: "transit" });

	// Il pannello della tappa sta sopra la mappa, e chiudendolo la mappa c'è ancora.
	await full(page).getByRole("button", { name: /^2 Kyoto/ }).click();
	const sheet = page.getByRole("dialog", { name: "Kyoto", exact: true });
	await expect(sheet).toBeVisible();
	await page.goBack();
	await expect(sheet).toHaveCount(0);
	await expect(full(page)).toBeVisible();

	await page.goBack();
	await expect(full(page)).toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`/viaggi/${id}/tappe$`));
	await expect(opener).toBeFocused();
	expect((await pin(page, "Tokyo")).x).toBeCloseTo(tokyo.x, 0);
	expect((await pin(page, "Tokyo")).y).toBeCloseTo(tokyo.y, 0);
});

test("trascinando da un numero si trascina la mappa, e i numeri restano sotto il dito", async ({ page, account }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	await page.getByRole("button", { name: "Apri la mappa a tutto schermo" }).click();
	await expect(full(page)).toBeVisible();
	await still(page);
	const from = await pin(page, "Kyoto");
	const other = await pin(page, "Tokyo");
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x + 40, from.y + 60, { steps: 6 });
	await page.mouse.move(from.x + 80, from.y + 120, { steps: 6 });
	// La libreria aspetta il fotogramma dopo per spostarsi.
	await expect.poll(async () => Math.round((await pin(page, "Kyoto")).y - from.y)).toBe(120);
	const moved = await pin(page, "Kyoto");
	expect(Math.abs(moved.x - from.x - 80)).toBeLessThan(2);
	expect(Math.abs((await pin(page, "Tokyo")).x - other.x - 80)).toBeLessThan(2);
	await page.mouse.up();
	// Un trascinamento non è un tocco: la tappa non si è scelta.
	await expect(full(page).getByRole("heading", { name: "3 tappe sulla mappa" })).toBeVisible();
});

test("con la tastiera: un numero fuori schermo si porta in vista, Esc chiude una cosa alla volta", async ({ page, account }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	await page.getByRole("button", { name: "Apri la mappa a tutto schermo" }).focus();
	await page.keyboard.press("Enter");
	await expect(full(page)).toBeVisible();
	await full(page).getByRole("button", { name: "Tappa 2, Kyoto" }).focus();
	await page.keyboard.press("Enter");
	await expect(full(page).getByText("Da Tokyo a Kyoto")).toBeVisible();
	await still(page);
	const width = page.viewportSize()!.width;
	expect((await pin(page, "Tokyo")).x).toBeGreaterThan(width);
	await page.keyboard.press("Shift+Tab");
	await expect(full(page).getByRole("button", { name: "Tappa 1, Tokyo, oggi" })).toBeFocused();
	await expect.poll(async () => (await pin(page, "Tokyo")).x).toBeLessThan(width - 40);
	// Guardare non è scegliere.
	await expect(full(page).getByText("Da Tokyo a Kyoto")).toBeVisible();
	expect(await page.locator("[data-map-state]").evaluate((el) => el.scrollLeft)).toBe(0);

	await full(page).getByRole("button", { name: "Tipo di mappa" }).click();
	await expect(full(page).getByRole("button", { name: "Satellite" })).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(full(page).getByRole("button", { name: "Satellite" })).toHaveCount(0);
	await expect(full(page)).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(full(page)).toHaveCount(0);
});

test("il tipo di mappa resta scelto, e le foto che non rispondono lasciano la mappa semplice", async ({ page, account, maps }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	expect(maps.asked.filter((a) => a.service === "photos")).toHaveLength(0);
	await page.getByRole("button", { name: "Apri la mappa a tutto schermo" }).click();
	await full(page).getByRole("button", { name: "Tipo di mappa" }).click();
	await full(page).getByRole("button", { name: "Satellite" }).click();
	await expect(full(page).getByRole("button", { name: "Satellite" })).toHaveAttribute("aria-pressed", "true");
	await expect(full(page).getByText("La prossima volta si apre così.")).toBeVisible();
	await expect(full(page).getByText("Immagini Mapterhorn")).toBeVisible();
	await expect.poll(() => maps.asked.filter((a) => a.service === "photos" && a.url.endsWith(".webp")).length).toBeGreaterThan(0);

	// Riaprendo la pagina c'è ancora: nella card, dove chi ha fatto le foto si legge ma non si tocca.
	maps.down.add("photos");
	await page.reload();
	await ready(page);
	// Muta, la mappa è quella semplice, e lo dice chi l'ha disegnata.
	await expect(card(page).locator("p:visible", { hasText: "OpenFreeMap" })).toBeVisible();
	await page.getByRole("button", { name: "Apri la mappa a tutto schermo" }).click();
	await expect(full(page).getByText("Satellite non risponde: per ora resta la mappa semplice.")).toBeVisible();

	// Riscegliere la richiede.
	maps.down.delete("photos");
	await full(page).getByRole("button", { name: "Tipo di mappa" }).click();
	await expect(full(page).getByRole("button", { name: "Satellite" })).toHaveAttribute("aria-pressed", "true");
	await full(page).getByRole("button", { name: "Satellite" }).click();
	await expect(full(page).getByText("La prossima volta si apre così.")).toBeVisible();
	await expect(full(page).getByText("Immagini Mapterhorn")).toBeVisible();
});

test("una mappa che non risponde lo dice, l'elenco resta, e «Riprova» la richiede", async ({ page, account, maps }) => {
	const id = await japan(account);
	maps.down.add("base");
	await openStops(page, account, id);
	await expect(page.getByText("La mappa non risponde")).toBeVisible();
	await expect(page.getByText("Le tappe restano nell'elenco")).toBeVisible();
	await expect(rows(page)).toHaveCount(3);
	maps.down.delete("base");
	await page.getByRole("button", { name: "Riprova" }).click();
	await ready(page);
	await expect(page.locator("[data-map-stop]")).toHaveCount(3);
	expect((await pin(page, "Tokyo")).x).toBeGreaterThan((await pin(page, "Kyoto")).x);
});

test("la libreria che non si scarica: lo stesso avviso, e «Riprova» la riscarica", async ({ page, account }) => {
	const id = await japan(account);
	let refused = 0;
	let broken = true;
	await page.route("**/_next/static/chunks/*.js", async (route) => {
		if (!broken) return route.continue();
		const response = await route.fetch();
		const body = await response.text();
		if (!body.includes("maplibre-gl-worker")) return route.fulfill({ response, body });
		refused++;
		return route.fulfill({ status: 503 });
	});
	await openStops(page, account, id);
	await expect(page.getByText("La mappa non risponde")).toBeVisible();
	expect(refused).toBeGreaterThan(0);
	broken = false;
	await page.getByRole("button", { name: "Riprova" }).click();
	await ready(page);
});

test("senza WebGL la mappa non si promette, e non si scarica niente", async ({ page, account, maps }) => {
	const id = await japan(account);
	await page.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
			return kind.startsWith("webgl") ? null : (real as (...args: unknown[]) => unknown).call(this, kind, ...rest);
		} as typeof real;
	});
	const workers: string[] = [];
	page.on("worker", (worker) => workers.push(worker.url()));
	await openStops(page, account, id);
	await expect(page.getByText("Qui la mappa non si vede")).toBeVisible();
	await expect(page.getByRole("button", { name: "Riprova" })).toHaveCount(0);
	await expect(rows(page)).toHaveCount(3);
	expect(maps.asked).toHaveLength(0);
	expect(workers.filter((url) => url.includes("maplibre"))).toHaveLength(0);
});

const KYOTO = { name: "Kyoto", latitude: 35.02107, longitude: 135.75385, feature_code: "PPLA", country_code: "JP", admin1: "prefettura di Kyoto" };
const place = (page: Page) => page.getByRole("combobox", { name: "Dove" });
const saveStop = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "Salva tappa" }).click();

test("un posto si sceglie fra quelli trovati e va sulla mappa; cambiare il testo lo toglie; «così com'è» resta nell'elenco", async ({ page, account, maps }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	await seedStop(account, id, "Tokyo", 2, -3, POINT.tokyo);
	maps.places = [KYOTO, { ...KYOTO, name: "Kyoto Heights", admin1: "Tōkyō", latitude: 35.7, longitude: 139.7 }, { ...KYOTO, name: "Kyoto Station", feature_code: "RSTN" }];
	await openStops(page, account, id);
	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();

	await place(page).pressSequentially("Kyo");
	const options = page.getByRole("listbox", { name: "Dove" }).getByRole("option");
	// La stazione non è un posto in cui si fa tappa; in fondo ci sono le parole scritte.
	await expect(options).toHaveText([/^KyotoGiappone$/, /^Kyoto HeightsTōkyō, Giappone$/, /^Usa «Kyo» così com'è/]);
	await page.keyboard.press("ArrowDown");
	await expect(options.first()).toHaveAttribute("aria-selected", "true");
	await page.keyboard.press("Enter");
	await expect(place(page)).toHaveValue("Kyoto");
	await expect(options).toHaveCount(0);
	await expect(page.getByText("Sulla mappa: Giappone.")).toBeVisible();

	// Il punto è di «Kyoto»: con altre parole non vale più.
	await place(page).pressSequentially(" est");
	await expect(options.last()).toContainText("Usa «Kyoto est» così com'è");
	await page.keyboard.press("Escape");
	await expect(options).toHaveCount(0);
	await expect(page.getByRole("dialog", { name: "Nuova tappa" })).toBeVisible();
	await expect(page.getByText("Non è sulla mappa: tocca il campo e scegli un posto.")).toBeVisible();

	await place(page).fill("Kyo");
	await options.first().click();
	await saveStop(page);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await ready(page);
	await expect(page.locator("[data-map-stop]")).toHaveCount(2);
	const saved = () => account.rest<unknown[]>("GET", `trip_stops?trip_id=eq.${id}&select=place,latitude,longitude,country&order=start_date.desc&limit=1`);
	expect(await saved()).toEqual([{ place: "Kyoto", latitude: KYOTO.latitude, longitude: KYOTO.longitude, country: "JP" }]);

	// La stessa tappa, in un posto che nessuno conosce: il punto se ne va, e la riga lo dice.
	maps.places = [];
	await rows(page).filter({ hasText: "Kyoto" }).click();
	await page.getByRole("dialog").getByRole("button", { name: "Modifica" }).click();
	await expect(page.getByText("Sulla mappa: Giappone.")).toBeVisible();
	await place(page).fill("Casa di Anna");
	await expect(page.getByRole("dialog").getByText("Nessun posto con questo nome").first()).toBeVisible();
	await options.click();
	await expect(place(page)).toHaveValue("Casa di Anna");
	await saveStop(page);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(rows(page).filter({ hasText: "Casa di Anna" })).toContainText("Non è sulla mappa");
	await expect(rows(page).filter({ hasText: "Tokyo" })).not.toContainText("Non è sulla mappa");
	await expect(page.locator("[data-map-stop]")).toHaveCount(1);
	expect(await saved()).toEqual([{ place: "Casa di Anna", latitude: null, longitude: null, country: null }]);
});

test.describe("col dito", () => {
	test.use({ hasTouch: true });
	test("con i posti aperti, un tocco su ciò che sta sotto arriva: l'elenco si chiude dopo", async ({ page, account, maps }) => {
		const s = await seedBasic(account);
		const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
		maps.places = [KYOTO];
		await openStops(page, account, id);
		await page.getByRole("button", { name: "Aggiungi la prima tappa" }).tap();
		await place(page).tap();
		await place(page).pressSequentially("Kyo");
		await expect(page.getByRole("option")).toHaveCount(2);
		await page.getByRole("textbox", { name: "Dove dormi" }).tap();
		await expect(page.getByRole("option")).toHaveCount(0);
		await expect(page.getByRole("textbox", { name: "Dove dormi" })).toBeFocused();

		await place(page).tap();
		await expect(page.getByRole("option")).toHaveCount(2);
		const from = page.getByRole("dialog").getByText("Dal", { exact: true }).locator("..").getByRole("button").first();
		await from.tap();
		await expect(page.getByRole("dialog").getByRole("button", { name: "Mese successivo" })).toBeVisible();
		await expect(page.getByRole("option")).toHaveCount(0);

		// Con Tab non c'è un tocco da aspettare: si passa dai due link di chi cerca, poi si esce.
		await place(page).tap();
		await expect(page.getByRole("option")).toHaveCount(2);
		await page.keyboard.press("Tab");
		await expect(page.getByRole("link", { name: "Open-Meteo" })).toBeFocused();
		await page.keyboard.press("Tab");
		await expect(page.getByRole("option")).toHaveCount(2);
		await page.keyboard.press("Tab");
		await expect(page.getByRole("option")).toHaveCount(0);
		await expect(from).toBeFocused();
	});
});

test("la ricerca che non risponde non ferma chi scrive", async ({ page, account, maps }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	maps.down.add("search");
	await openStops(page, account, id);
	await page.getByRole("button", { name: "Aggiungi la prima tappa" }).click();
	await place(page).pressSequentially("Kyoto");
	await expect(page.getByRole("dialog").getByText("La ricerca non risponde").first()).toBeVisible();
	await saveStop(page);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(rows(page)).toHaveCount(1);
	await expect(page.getByText("Nessuna tappa è sulla mappa")).toBeVisible();
	await expect(rows(page)).not.toContainText("Non è sulla mappa");
	await expect(card(page)).toHaveCount(0);
});

test("che cosa esce verso i servizi: la zona e il testo cercato, mai il viaggio, le date, le persone o da dove si viene", async ({ page, account, maps }) => {
	const id = await japan(account);
	maps.places = [KYOTO];
	await openStops(page, account, id);
	await ready(page);
	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	await page.getByRole("dialog").getByRole("textbox", { name: "Dove dormi" }).fill("Ryokan segreto");
	await place(page).pressSequentially("Nara");
	await expect(page.getByRole("option").filter({ hasText: "Kyoto" })).toBeVisible();

	const services = new Set(maps.asked.map((a) => a.service));
	expect([...services].sort()).toEqual(["base", "search"]);
	const searches = maps.asked.filter((a) => a.service === "search").map((a) => new URL(a.url));
	for (const url of searches) {
		expect([...url.searchParams.keys()].sort()).toEqual(["count", "format", "language", "name"]);
		expect("Nara").toContain(url.searchParams.get("name")!);
	}
	for (const { url, headers } of maps.asked) {
		const said = decodeURIComponent(url);
		for (const secret of ["Giappone", "Anna", "Tokyo", "Osaka", "Ueno", "Ryokan", day(2), day(-3), id]) expect(said).not.toContain(secret);
		expect(headers.referer ?? "").toBe("");
		expect(headers.cookie ?? "").toBe("");
	}
});

test("sul computer la mappa si usa accanto all'elenco: una riga sceglie, il pannello apre @desktop", async ({ page, account }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	const map = page.getByRole("region", { name: "Le tappe sulla mappa" }).first();
	const list = (await rows(page).first().boundingBox())!;
	const frame = (await card(page).boundingBox())!;
	expect(frame.x).toBeGreaterThan(list.x + list.width);
	await expect(page.getByRole("button", { name: "Apri la mappa a tutto schermo" })).toHaveCount(0);

	const kyoto = rows(page).filter({ hasText: "Kyoto" });
	await kyoto.click();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(kyoto).toHaveAttribute("aria-pressed", "true");
	await expect(map.getByText("Da Tokyo a Kyoto")).toBeVisible();
	await still(page);
	const at = await pin(page, "Kyoto");
	expect(at.x).toBeGreaterThan(frame.x + 40);
	expect(at.x).toBeLessThan(frame.x + frame.width - 40);

	// Dalla mappa all'elenco, e dal pannello alla tappa.
	await map.getByRole("button", { name: "Tappa 3, Osaka" }).click();
	await expect(rows(page).filter({ hasText: "Osaka" })).toHaveAttribute("aria-pressed", "true");
	await expect(kyoto).toHaveAttribute("aria-pressed", "false");
	await map.getByRole("button", { name: /^3 Osaka/ }).click();
	await expect(page.getByRole("dialog", { name: "Osaka", exact: true })).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);

	await map.getByRole("button", { name: "Mostra tutte le tappe" }).click();
	await expect(rows(page).filter({ hasText: "Osaka" })).toHaveAttribute("aria-pressed", "false");
});

test.describe("con l'app ingrandita", () => {
	test.use({ viewport: { width: 2560, height: 1440 } });
	test("il numero segue il puntatore anche a 2560, dove l'app è al 125% @desktop", async ({ page, account }) => {
		const id = await japan(account);
		await openStops(page, account, id);
		await ready(page);
		await still(page);
		const frame = (await card(page).boundingBox())!;
		const from = await pin(page, "Kyoto");
		expect(from.x).toBeGreaterThan(frame.x + 30);
		expect(from.x).toBeLessThan(frame.x + frame.width / 2);
		await page.mouse.move(from.x, from.y);
		await page.mouse.down();
		await page.mouse.move(from.x + 60, from.y - 50, { steps: 6 });
		await page.mouse.move(from.x + 100, from.y - 80, { steps: 6 });
		await expect.poll(async () => Math.round((await pin(page, "Kyoto")).x - from.x)).toBe(100);
		expect(Math.abs((await pin(page, "Kyoto")).y - from.y + 80)).toBeLessThan(2);
		await page.mouse.up();
	});
});

test("chi non apre una mappa non la scarica", async ({ page, account, maps }) => {
	const id = await japan(account);
	const heavy: string[] = [];
	page.on("response", async (response) => {
		if (!response.url().includes("/_next/static/")) return;
		const body = await response.text().catch(() => "");
		if (response.url().includes("maplibre") || body.includes("maplibre-gl-worker")) heavy.push(response.url());
	});
	await login(page, account);
	await open(page, "/");
	await open(page, `/viaggi/${id}`);
	await page.waitForLoadState("networkidle");
	expect(heavy).toEqual([]);
	expect(maps.asked).toHaveLength(0);
	// Il gemello in cui succede: la stessa sonda, sulla pagina con la mappa.
	await open(page, `/viaggi/${id}/tappe`);
	await ready(page);
	await expect.poll(() => heavy.length).toBeGreaterThan(0);
});
