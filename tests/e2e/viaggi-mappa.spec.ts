import type { Locator, Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { SOFTWARE_WEBGL } from "./support/maps";
import { seedBasic } from "./support/seed";
import { day, POINT, seedRoundTrip, seedSight, seedStop, seedStopsTrip, stopId } from "./support/stops";

/**
 * La mappa delle tappe (#320, scheda `viaggi.md` § 3): la card e lo schermo intero, il tipo di mappa,
 * i voli (#340), ciò che succede quando la mappa non arriva, il campo «Dove», e che cosa esce verso i servizi.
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
 *   p9 · `close()` subito in `onBlur`: cade «col dito», e «un viaggio già coperto» in `viaggi-tappe`;
 *   p10 · `referrerPolicy` tolto da `map-gl.ts`: cade «che cosa esce»;
 *   p11 · `setFull(false)` tolto da `useTripMap()`: cade «lo schermo intero finisce anche da solo»;
 *   p12 · `lost` ignorato in `useMapGround.ts`: cade «la scheda grafica»;
 *   p13 · lo stile di adesso non ridato al ritorno (`map-gl.ts`): cade lo stesso;
 *   p14 · `{note && …}` tolto dallo schermo intero: cade «si guasta a tutto schermo»;
 *   p15 · `this.aim !== "free"` tolto da `drawnAt()`: cade lo stesso, sotto il dito;
 *   p16 · `isolation` tolto dalla radice della mappa: cade «trascinando da un numero»;
 *   p17 · `beside` mai scelto in `insetOf()`: cade «steso»;
 *   p18 · `MIN_ZOOM` a 0: cade «largo mezzo mondo»;
 *   p19 · `setKinds(false)` tolto da `choose()`: cade «sul computer la mappa si usa»;
 *   p20 · `this.there()` sempre vero: cade lo stesso, tornando su Kyoto;
 *   p21 · `doubleClickZoom.disable()` tolto: cade lo stesso, coi due clic;
 *   p22 · `mutes` sempre falso: cade «le foto mute», e «il tipo di mappa resta scelto»;
 *   p23 · `rest()` tolto dal ramo `free` di `setRoute()`: cade «una tappa nuova dopo aver trascinato»;
 *   p24 · `setFound(unlessFailed)` tolto da `close()` e dal rilascio: cade «la ricerca che non risponde»;
 *   p25 · `stillFits` tolto dall'elenco: cade «un posto si sceglie»;
 *   p26 · la voce «così com'è» che tiene il punto: cade lo stesso;
 *   p27 · la trasparenza sul fondo intero invece che sulla tela: cade «si guasta a tutto schermo»;
 *   p28 · `choose()` dopo `dock()` in `TripMap`: cade «sul computer la mappa si usa», stringendo;
 *   p29 · il fuoco che non passa a chi resta (`TripMap`): cade «una mappa che non risponde», e «chi va con la tastiera»;
 *   p30 · il fuoco non ridato chiudendo i tipi di mappa: cade «le foto mute»;
 *   p31 · `select()` tolto da `collect()`: cade «resta scelta anche dopo «Riprova»»;
 *   p32 · `rehome()` che non ridà il fuoco: cade «chi va con la tastiera»;
 *   p33 · `setFound(unlessFailed)` tolto da `onChange`: cade «la ricerca che non risponde», con le stesse parole;
 *   p34 · `visibilitychange` non ascoltato in `map-gl.ts`: cade «una mappa che non arriva»;
 *   p35 · `setActive(null)` quando arriva la risposta: cade «un posto si sceglie», sull'evidenza;
 *   p36 · la transizione della tela accesa da quando nasce: cade «si guasta a tutto schermo»;
 *   p37 · `overflow-hidden` sullo schermo intero al posto di `clip`: cade «molto più a sud»;
 *   p38 · `canDrawMap()` non chiesto dallo scheletro (`TripMap`): cade «senza WebGL»;
 *   p39 · dopo un gesto la cronologia non si riconta (`useCloseOnBack`): cade «girando un tablet»;
 *   p40 · `visibilitychange` non ascoltato in `TripPlaceField`: cade «tornando da un'altra app la ricerca si rifà»;
 *   p41 · `beforeNextPanel()` che aspetta la voce della pagina: cade «la spesa dell'alloggio si apre subito»;
 *   p42 · `stopsOnly()` tolto da `target()`: cade «coi voli la mappa resta sulle tappe», e quello del giro in 3D;
 *   p43 · `sees()` sempre vera per le tappe: cade «sul computer un volo si sceglie»;
 *   p44 · il volo tenuto scegliendo una tappa: cade lo stesso, su Kyoto;
 *   p45 · il volo tenuto da `choose(null)` e da `playAll()`: cade lo stesso, con «Mostra tutte». Uno solo non
 *         basta, perché lo lascia l'altro;
 *   p46 · il volo tenuto da `choose(null)` e da `setRoute()`: cade lo stesso, eliminandolo;
 *   p47 · un cerchietto che prende il puntatore: cade lo stesso;
 *   p48 · fra quelli da scegliere anche i voli senza un punto (`TripStopsClient`): cade lo stesso, su Nagoya–Naha;
 *   p49 · `map.close()` tolto da `openSights()` (`TripStopsClient`): cade «i posti da vedere si aprono subito»;
 *   p50 · `no-referrer` anche in `searchSights()`, che deve dire quale app chiede: cade «che cosa esce».
 */
test.use({ timezoneId: "UTC", launchOptions: SOFTWARE_WEBGL });

const card = (page: Page) => page.locator("[data-trip-map]");
const ready = (page: Page) => expect(card(page)).toHaveAttribute("data-trip-map", "ready", { timeout: 20_000 });
const full = (page: Page) => page.getByRole("dialog", { name: "Le tappe sulla mappa" });
const rows = (page: Page) => page.locator("ol > li > button");
const still = (page: Page) => expect(page.locator("[data-map-state]")).toHaveAttribute("data-map-state", "still");
const opener = (page: Page) => page.getByRole("button", { name: "Apri la mappa a tutto schermo" });
/** I pezzi della build che portano la libreria della mappa, o che sanno dove sta. */
const MAP_CODE = /maplibregl-canvas|maplibre-gl-worker/;
/**
 * Quali di quei pezzi sono stati chiesti fin qui. I file si rileggono dal server: il corpo di una risposta
 * si perde se la pagina cambia, e la libreria, che dal nome non si riconosce, passava per un file qualunque.
 */
function watchLibrary(page: Page) {
	const asked = new Set<string>();
	page.on("request", (request) => {
		if (request.url().includes("/_next/static/")) asked.add(request.url());
	});
	return async () => {
		const read = async (url: string) => (await page.request.get(url, { failOnStatusCode: true })).text();
		const files = await Promise.all([...asked].map(async (url) => ({ url, code: await read(url) })));
		return files.filter(({ url, code }) => url.includes("maplibre") || MAP_CODE.test(code)).map(({ url }) => url);
	};
}
async function middle(target: Locator) {
	const box = (await target.boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
/** Dove sta il numero di una tappa, a schermo. */
const pin = (page: Page, place: string) => middle(page.locator(`[data-map-stop][aria-label*="${place}"] [data-map-part=disc]`));

/** Quanto si vede: `toBeVisible()` è contento anche di un elemento del tutto trasparente. */
const opacity = (page: Page, selector: string) =>
	page
		.locator(selector)
		.first()
		.evaluate((el) => {
			let seen = 1;
			for (let node: Element | null = el; node; node = node.parentElement) seen *= Number(getComputedStyle(node).opacity);
			return seen;
		});
const CANVAS = "[data-map-state] canvas";

/** Trascina la mappa di tanto, e la tiene: al rilascio scivolerebbe ancora un po'. */
async function drag(page: Page, from: { x: number; y: number }, dx: number, dy: number) {
	await page.mouse.move(from.x, from.y);
	await page.mouse.down();
	await page.mouse.move(from.x + dx / 2, from.y + dy / 2, { steps: 6 });
	await page.mouse.move(from.x + dx, from.y + dy, { steps: 6 });
}

/** Una porta chiusa: chi aspetta `closed` resta fermo finché non si apre. */
function gate() {
	let open = () => {};
	const closed = new Promise<void>((resolve) => {
		open = resolve;
	});
	return { closed, open };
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

	await opener(page).click();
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
	await expect(opener(page)).toBeFocused();
	expect((await pin(page, "Tokyo")).x).toBeCloseTo(tokyo.x, 0);
	expect((await pin(page, "Tokyo")).y).toBeCloseTo(tokyo.y, 0);
});

/**
 * Chiuso il pannello della tappa, sotto resta lo schermo intero con la sua voce. Aspettando che la
 * cronologia tornasse alla pagina si aspettava la rete di un secondo, coi tocchi fermi (#328). Qui la
 * rete dura mezzo minuto: se la spesa si apre, non è stata lei.
 */
test("dalla mappa a tutto schermo la spesa dell'alloggio si apre subito, e Indietro torna alla mappa", async ({ page, account }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	await opener(page).click();
	await full(page).getByRole("button", { name: "Tappa 1, Tokyo, oggi" }).click();
	await full(page).getByRole("button", { name: /^1 Tokyo/ }).click();
	const stop = page.getByRole("dialog", { name: "Tokyo", exact: true });
	await expect(stop).toBeVisible();

	await page.evaluate(() => {
		const real = window.setTimeout;
		window.setTimeout = ((run: TimerHandler, ms?: number, ...rest: unknown[]) => real(run, ms === 1000 ? 30_000 : ms, ...rest)) as typeof window.setTimeout;
	});
	await stop.getByRole("button", { name: /^Registra la spesa dell'alloggio/ }).click();
	const expense = page.getByRole("dialog", { name: "Nuova spesa" });
	await expect(expense, "senza aspettare la rete").toBeVisible();
	await page.goBack();
	await expect(expense).toHaveCount(0);
	await expect(full(page)).toBeVisible();
	await page.goBack();
	await expect(full(page)).toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`/viaggi/${id}/tappe$`));
});

test("dalla mappa a tutto schermo i posti da vedere si aprono subito, e Indietro torna alle tappe", async ({ page, account }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	await opener(page).click();
	await full(page).getByRole("button", { name: "Tappa 1, Tokyo, oggi" }).click();
	await full(page).getByRole("button", { name: /^1 Tokyo/ }).click();
	await page.evaluate(() => {
		const real = window.setTimeout;
		window.setTimeout = ((run: TimerHandler, ms?: number, ...rest: unknown[]) => real(run, ms === 1000 ? 30_000 : ms, ...rest)) as typeof window.setTimeout;
	});
	await page.getByRole("dialog", { name: "Tokyo", exact: true }).getByRole("button", { name: /Da vedere/ }).click();
	await expect(page.getByRole("heading", { name: "Tokyo", level: 1 }), "senza aspettare la rete").toBeVisible();
	await page.goBack();
	await expect(page).toHaveURL(new RegExp(`/viaggi/${id}/tappe$`));
	await expect(full(page)).toHaveCount(0);
	await page.goBack();
	await expect(page, "la mappa non ha lasciato una voce").not.toHaveURL(/tappe/);
});

test("trascinando da un numero si trascina la mappa, e i numeri restano sotto il dito", async ({ page, account }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	await opener(page).click();
	await expect(full(page)).toBeVisible();
	await still(page);
	const from = await pin(page, "Kyoto");
	const other = await pin(page, "Tokyo");
	await drag(page, from, 80, 120);
	// La libreria aspetta il fotogramma dopo per spostarsi.
	await expect.poll(async () => Math.round((await pin(page, "Kyoto")).y - from.y)).toBe(120);
	const moved = await pin(page, "Kyoto");
	expect(Math.abs(moved.x - from.x - 80)).toBeLessThan(2);
	expect(Math.abs((await pin(page, "Tokyo")).x - other.x - 80)).toBeLessThan(2);
	await page.mouse.up();
	// Un trascinamento non è un tocco: la tappa non si è scelta.
	await expect(full(page).getByRole("heading", { name: "3 tappe sulla mappa" })).toBeVisible();
	await still(page);

	// Un numero trascinato sotto il pannello ci passa sotto, anche quello di oggi.
	const tokyo = await pin(page, "Tokyo");
	const panel = (await page.locator("[data-map-panel]").boundingBox())!;
	const under = { x: 300, y: panel.y + panel.height / 2 };
	await drag(page, { x: 207, y: 250 }, under.x - tokyo.x, under.y - tokyo.y);
	await expect.poll(async () => Math.abs((await pin(page, "Tokyo")).y - under.y)).toBeLessThan(2);
	expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("[data-map-stop], [data-map-panel]")?.hasAttribute("data-map-panel"), under)).toBe(true);
	await page.mouse.up();
});

test("con la tastiera: un numero fuori schermo si porta in vista, Esc chiude una cosa alla volta", async ({ page, account }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	await opener(page).focus();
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
	await expect(full(page).getByRole("button", { name: "Tipo di mappa" })).toBeFocused();
	await expect(full(page)).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(full(page)).toHaveCount(0);
});

test("un numero molto più a sud si porta in vista senza far scorrere la schermata", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	await seedStop(account, id, "Kyoto", 2, -3, POINT.kyoto);
	await seedStop(account, id, "Naha", -3, -8, { latitude: 26.2125, longitude: 127.68111, country: "JP" });
	await openStops(page, account, id);
	await ready(page);
	await opener(page).click();
	await full(page).getByRole("button", { name: "Tappa 1, Kyoto, oggi" }).click();
	await still(page);
	const back = full(page).getByRole("button", { name: "Torna alle tappe" });
	const before = await back.boundingBox();
	const naha = full(page).getByRole("button", { name: "Tappa 2, Naha" });
	expect((await pin(page, "Naha")).y).toBeGreaterThan(page.viewportSize()!.height);
	// Un lettore di schermo porta in vista ciò che legge, senza dargli il fuoco: scorre ogni contenitore che può.
	await naha.evaluate((el) => el.scrollIntoView({ block: "center", inline: "center" }));
	expect(await back.boundingBox()).toEqual(before);
	// Con la tastiera ci si sposta la mappa.
	await page.keyboard.press("Tab");
	await expect(naha).toBeFocused();
	await expect.poll(async () => (await pin(page, "Naha")).y).toBeLessThan(page.viewportSize()!.height / 2);
	expect(await back.boundingBox()).toEqual(before);
});

test("il tipo di mappa resta scelto, e le foto che non rispondono lasciano la mappa semplice", async ({ page, account, maps }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	expect(maps.asked.filter((a) => a.service === "photos")).toHaveLength(0);
	await opener(page).click();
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
	await opener(page).click();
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
	// Il bottone se n'è andato con l'avviso: il fuoco è sulla mappa che è tornata.
	await expect(card(page)).toBeFocused();
});

test("se si guasta a tutto schermo lo dice lì, anche con una tappa scelta; e prima che arrivi i numeri seguono il dito", async ({ page, account, maps }) => {
	const id = await japan(account);
	const slow = gate();
	maps.hold = slow.closed;
	// Com'è la tela nel primo fotogramma in cui c'è.
	await page.addInitScript((canvas) => {
		const w = window as unknown as { __born?: string };
		new MutationObserver(() => {
			const el = document.querySelector(canvas);
			if (!el || w.__born !== undefined) return;
			w.__born = "";
			requestAnimationFrame(() => (w.__born = getComputedStyle(el).opacity));
		}).observe(document, { childList: true, subtree: true });
	}, CANVAS);
	await openStops(page, account, id);
	await opener(page).click();
	await expect(full(page)).toBeVisible();
	// La libreria c'è, e non ha ancora niente da mostrare: i numeri si vedono e si trascinano.
	await expect(page.locator(CANVAS)).toBeAttached();
	await still(page);
	expect(await opacity(page, CANVAS)).toBe(0);
	expect(await page.evaluate(() => (window as unknown as { __born?: string }).__born)).toBe("0");
	// Lo schermo intero compare sfumando: si aspetta che abbia finito.
	await expect.poll(() => opacity(page, "[data-map-stop]")).toBe(1);
	const from = await pin(page, "Kyoto");
	await drag(page, from, 60, 90);
	await expect.poll(async () => Math.round((await pin(page, "Kyoto")).y - from.y)).toBe(90);
	await page.mouse.up();

	maps.down.add("base");
	slow.open();
	const note = full(page).getByText("La mappa non risponde");
	await expect(note).toBeVisible();
	await full(page).getByRole("button", { name: "Tappa 2, Kyoto" }).click();
	await expect(full(page).getByText("Da Tokyo a Kyoto")).toBeVisible();
	await expect(note).toBeVisible();

	maps.down.delete("base");
	await full(page).getByRole("button", { name: "Riprova" }).click();
	await expect(note).toHaveCount(0);
	await ready(page);
	await expect(full(page)).toBeFocused();
	await expect(full(page).getByText("Da Tokyo a Kyoto")).toBeVisible();
});

test("chi va con la tastiera non perde il posto: la mappa arriva, si guasta, si riprova", async ({ page, account, maps }) => {
	const id = await japan(account);
	const [library, slow] = [gate(), gate()];
	await page.route("**/_next/static/**/*.js", async (route) => {
		const response = await route.fetch();
		const body = await response.text();
		if (MAP_CODE.test(body)) await library.closed;
		return route.fulfill({ response, body });
	});
	maps.hold = slow.closed;
	await openStops(page, account, id);
	await opener(page).focus();
	await page.keyboard.press("Enter");
	const kyoto = full(page).getByRole("button", { name: "Tappa 2, Kyoto" });
	await kyoto.focus();
	// La libreria arriva e i numeri entrano nel suo contenitore, poi si guasta e ne escono.
	library.open();
	await expect(page.locator(CANVAS)).toBeAttached();
	await expect(kyoto).toBeFocused();
	maps.down.add("base");
	slow.open();
	const retry = page.getByRole("button", { name: "Riprova" });
	await expect(retry).toBeVisible();
	await expect(kyoto).toBeFocused();

	// Fuori dallo schermo intero il comando che lo aveva aperto non c'è più: al suo posto c'è «Riprova».
	await page.keyboard.press("Escape");
	await expect(full(page)).toHaveCount(0);
	await expect(retry).toBeFocused();
	const asked = maps.asked.length;
	await page.keyboard.press("Enter");
	await expect.poll(() => maps.asked.length).toBeGreaterThan(asked);
	await expect(retry).toBeFocused();
	maps.down.delete("base");
	await page.keyboard.press("Enter");
	await ready(page);
	await expect(card(page)).toBeFocused();
});

test("una mappa che non arriva lo dice dopo un po', e tornando da un'altra app si ricomincia ad aspettare", async ({ page, account, maps }) => {
	const id = await japan(account);
	const [slow, never] = [gate(), gate()];
	maps.hold = slow.closed;
	await page.clock.install();
	await openStops(page, account, id);
	await expect(page.locator(CANVAS)).toBeAttached();
	await page.clock.fastForward(11_000);
	await page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
	await page.clock.fastForward(11_000);
	slow.open();
	await ready(page);

	maps.hold = never.closed;
	await page.reload();
	await expect(page.locator(CANVAS)).toBeAttached();
	await page.clock.fastForward(13_000);
	await expect(page.getByText("La mappa non risponde")).toBeVisible();
	never.open();
});

test("la scheda grafica che il dispositivo toglie e ridà: i numeri vanno avanti da soli, e la mappa che torna è quella di adesso", async ({ page, account, maps }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	await opener(page).click();
	await still(page);
	await page.evaluate(() => {
		const gpu = document.querySelector<HTMLCanvasElement>("[data-map-state] canvas")!.getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
		(window as unknown as { __gpu: WEBGL_lose_context }).__gpu = gpu;
		gpu.loseContext();
	});
	await expect.poll(() => opacity(page, CANVAS)).toBe(0);
	await expect.poll(() => opacity(page, "[data-map-stop]")).toBe(1);
	await full(page).getByRole("button", { name: "Tappa 2, Kyoto" }).click();
	await expect(full(page).getByText("Da Tokyo a Kyoto")).toBeVisible();
	await still(page);
	const middle = page.viewportSize()!.width / 2;
	expect(Math.abs((await pin(page, "Kyoto")).x - middle)).toBeLessThan(10);

	await full(page).getByRole("button", { name: "Tipo di mappa" }).click();
	await full(page).getByRole("button", { name: "Satellite" }).click();
	await page.evaluate(() => (window as unknown as { __gpu: WEBGL_lose_context }).__gpu.restoreContext());
	await expect.poll(() => opacity(page, CANVAS)).toBe(1);
	await expect.poll(() => maps.asked.filter((a) => a.service === "photos" && a.url.endsWith(".webp")).length).toBeGreaterThan(0);
	await expect(card(page)).toHaveAttribute("data-trip-map", "ready");
	expect(Math.abs((await pin(page, "Kyoto")).x - middle)).toBeLessThan(10);
});

test("lo schermo intero finisce anche da solo, e non si riapre: la finestra si allarga, o se ne va l'ultima tappa con un punto", async ({ page, account, maps }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	await seedStop(account, id, "Tokyo", 2, -3, POINT.tokyo);
	await seedStop(account, id, "Casa di Anna", -3, -8);
	await openStops(page, account, id);
	await ready(page);
	await opener(page).click();
	await expect(full(page)).toBeVisible();
	await page.setViewportSize({ width: 1440, height: 900 });
	await expect(full(page)).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Tipo di mappa" })).toBeVisible();
	await page.setViewportSize({ width: 414, height: 896 });
	await expect(opener(page)).toBeVisible();
	await still(page);
	await expect(full(page)).toHaveCount(0);

	await opener(page).click();
	await full(page).getByRole("button", { name: "Tappa 1, Tokyo, oggi" }).click();
	await full(page).getByRole("button", { name: /^1 Tokyo/ }).click();
	await page.getByRole("dialog", { name: "Tokyo", exact: true }).getByRole("button", { name: "Modifica" }).click();
	const edit = page.getByRole("dialog", { name: "Modifica tappa" });
	await edit.getByRole("button", { name: /^Elimina tappa/ }).click();
	await edit.getByRole("button", { name: "Elimina tappa", exact: true }).click();
	await expect(page.getByText("Nessuna tappa è sulla mappa")).toBeVisible();
	await expect(page.getByRole("dialog")).toHaveCount(0);

	maps.places = [KYOTO];
	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	await place(page).pressSequentially("Kyo");
	await firstPlace(page).click();
	await saveStop(page);
	await expect(page.locator("[data-map-stop]")).toHaveCount(1);
	await ready(page);
	await still(page);
	await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("girando un tablet con una tappa aperta sopra la mappa, Indietro chiude la tappa e poi lascia la pagina", async ({ page, account }) => {
	await page.setViewportSize({ width: 1024, height: 1366 });
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	await opener(page).click();
	await full(page).getByRole("button", { name: "Tappa 2, Kyoto" }).click();
	await full(page).getByRole("button", { name: /^2 Kyoto/ }).click();
	const stop = page.getByRole("dialog", { name: "Kyoto", exact: true });
	await expect(stop).toBeVisible();
	// Di traverso la mappa si usa accanto all'elenco: lo schermo intero se ne va da sotto la tappa.
	await page.setViewportSize({ width: 1366, height: 1024 });
	await expect(full(page)).toHaveCount(0);
	await expect(stop).toBeVisible();
	const back = () => page.evaluate(() => window.history.back());
	await back();
	await expect(stop).toHaveCount(0);
	await expect(page).toHaveURL(/\/tappe$/);
	// La voce dello schermo intero era rimasta in mezzo, e un Indietro andava a vuoto.
	await expect.poll(() => page.evaluate(() => window.history.state?.seichiDepth ?? 0)).toBe(0);
	await back();
	await expect(page).not.toHaveURL(/\/tappe$/);
});

test("un viaggio largo mezzo mondo sta nella card, e quando arriva la mappa i numeri non si spostano", async ({ page, account, maps }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	await seedStop(account, id, "Tokyo", 2, -3, POINT.tokyo);
	await seedStop(account, id, "Los Angeles", -3, -6, { latitude: 34.05223, longitude: -118.24368, country: "US" });
	await seedStop(account, id, "Londra", -6, -8, { latitude: 51.50853, longitude: -0.12574, country: "GB" });
	await seedStop(account, id, "Delhi", -8, -11, { latitude: 28.65195, longitude: 77.23149, country: "IN" });
	const slow = gate();
	maps.hold = slow.closed;
	await openStops(page, account, id);
	await still(page);
	const places = ["Tokyo", "Los Angeles", "Londra", "Delhi"];
	const where = async () => Promise.all(places.map(async (name) => (await pin(page, name)).x));
	const before = await where();
	const frame = (await card(page).boundingBox())!;
	expect(Math.min(...before)).toBeGreaterThan(frame.x + 30);
	expect(Math.max(...before)).toBeLessThan(frame.x + frame.width - 30);
	slow.open();
	await ready(page);
	// La libreria ha disegnato, e i numeri sono dove dice lei.
	await page.evaluate(() => new Promise((done) => setTimeout(() => requestAnimationFrame(done), 200)));
	for (const [i, x] of (await where()).entries()) expect(Math.abs(x - before[i])).toBeLessThan(1);
});

test("coi voli la mappa resta sulle tappe, e le loro strade escono dal bordo; dall'elenco un volo si apre", async ({ page, account }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	/** Dove stanno le tre tappe dentro la mappa, nella card e a tutto schermo, e fin dove arriva la strada. */
	const look = async () => {
		const spots: number[] = [];
		const measure = async () => {
			await still(page);
			const frame = (await page.locator("[data-map-state]").boundingBox())!;
			for (const place of ["Tokyo", "Kyoto", "Osaka"]) {
				const { x, y } = await pin(page, place);
				spots.push(x - frame.x, y - frame.y);
			}
		};
		await ready(page);
		await measure();
		await opener(page).click();
		await expect(full(page)).toBeVisible();
		await measure();
		const road = (await full(page).locator("[data-map-part=road] path").last().boundingBox())!;
		return { spots, edge: Math.min(road.x, road.y) };
	};
	const before = await look();
	expect(before.edge).toBeGreaterThan(20);
	await expect(page.locator("[data-map-dot]")).toHaveCount(0);

	await seedRoundTrip(account, id, 3, -11);
	await page.reload();
	const after = await look();
	for (const [i, spot] of after.spots.entries()) expect(Math.abs(spot - before.spots[i])).toBeLessThan(0.5);
	expect(after.edge).toBeLessThan(0);
	await expect(full(page).getByRole("heading", { name: "3 tappe · 4 voli · 2 scali" })).toBeVisible();
	// Roma e Helsinki, una volta sola anche se ci si ripassa: fuori dallo schermo, e fuori da ciò che si legge.
	await expect(page.locator("[data-map-dot]")).toHaveText(["Roma", "Helsinki"]);
	for (const dot of await page.locator("[data-map-dot]").all()) {
		await expect(dot).toHaveAttribute("aria-hidden", "true");
		await expect(dot).not.toBeInViewport();
	}

	await page.goBack();
	await expect(full(page)).toHaveCount(0);
	await rows(page).filter({ hasText: "Roma → Helsinki" }).click();
	await expect(page.getByRole("dialog", { name: "Roma → Helsinki", exact: true })).toBeVisible();
});

test("la libreria che non si scarica: lo stesso avviso, e «Riprova» la riscarica", async ({ page, account }) => {
	const id = await japan(account);
	const refused = new Map<string, number>();
	let broken = true;
	await page.route("**/_next/static/**/*.js", async (route) => {
		if (!broken) return route.continue();
		const response = await route.fetch();
		const body = await response.text();
		if (!MAP_CODE.test(body)) return route.fulfill({ response, body });
		refused.set(route.request().url(), (refused.get(route.request().url()) ?? 0) + 1);
		return route.fulfill({ status: 503 });
	});
	await openStops(page, account, id);
	await expect(page.getByText("La mappa non risponde")).toBeVisible();
	// L'avviso arriva col primo pezzo perduto. Ognuno si ritenta da solo una volta: qui li si lascia finire.
	await expect.poll(() => refused.size > 0 && [...refused.values()].every((times) => times === 2)).toBe(true);
	broken = false;
	await page.getByRole("button", { name: "Riprova" }).click();
	await ready(page);
});

test("senza WebGL la mappa non si scarica, nemmeno dallo scheletro, e la pagina lo dice", async ({ page, account, maps }) => {
	const id = await japan(account);
	const library = watchLibrary(page);
	await page.addInitScript(() => {
		const real = HTMLCanvasElement.prototype.getContext;
		HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, kind: string, ...rest: unknown[]) {
			return kind.startsWith("webgl") ? null : (real as (...args: unknown[]) => unknown).call(this, kind, ...rest);
		} as typeof real;
	});
	const workers: string[] = [];
	page.on("worker", (worker) => workers.push(worker.url()));
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	// Lo scheletro si scarica prima del tocco, insieme alla pagina del viaggio.
	await page.waitForLoadState("networkidle");
	// Prepara la mappa che sta per arrivare: la pagina vera aspetta, così fa in tempo a chiederla.
	const arrival = gate();
	await page.route(
		(url) => url.pathname === `/viaggi/${id}/tappe`,
		async (route) => {
			const headers = route.request().headers();
			if (headers["rsc"] === "1" && !headers["next-router-prefetch"]) await arrival.closed;
			await route.continue();
		},
	);
	await page.getByRole("region", { name: "Tappe" }).getByRole("link", { name: /Kyoto/ }).click();
	await expect(page.locator("[data-skeleton=tappe]")).toBeAttached();
	await expect(page.locator("[data-map-stop]")).toHaveCount(3);
	arrival.open();
	await expect(page.getByText("Qui la mappa non si vede")).toBeVisible();
	await expect(page.getByRole("button", { name: "Riprova" })).toHaveCount(0);
	// Senza WebGL non c'è niente da inclinare: il comando del 3D non si offre.
	await expect(page.getByRole("button", { name: "Mappa in 3D" })).toHaveCount(0);
	await expect(rows(page)).toHaveCount(3);
	expect(await library()).toEqual([]);
	expect(maps.asked).toHaveLength(0);
	expect(workers.filter((url) => url.includes("maplibre"))).toHaveLength(0);
});

const KYOTO = { name: "Kyoto", latitude: 35.02107, longitude: 135.75385, feature_code: "PPLA", country_code: "JP", admin1: "prefettura di Kyoto" };
const place = (page: Page) => page.getByRole("combobox", { name: "Dove" });
/** Il primo dei posti trovati: finché la risposta non arriva, la prima voce sono le parole scritte. */
const firstPlace = (page: Page) => page.getByRole("option").filter({ hasText: "Giappone" }).first();
const saveStop = (page: Page) => page.getByRole("dialog").getByRole("button", { name: "Salva tappa" }).click();

test("un posto si sceglie fra quelli trovati e va sulla mappa; cambiare il testo lo toglie; «così com'è» resta nell'elenco", async ({ page, account, maps }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	await seedStop(account, id, "Tokyo", 2, -3, POINT.tokyo);
	const heights = { ...KYOTO, name: "Kyoto Heights", admin1: "Tōkyō", latitude: 35.7, longitude: 139.7 };
	maps.places = [KYOTO, heights, { ...KYOTO, name: "Kyoto Station", feature_code: "RSTN" }];
	await openStops(page, account, id);
	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();

	await place(page).pressSequentially("Kyo");
	const options = page.getByRole("listbox", { name: "Dove" }).getByRole("option");
	const chooseKyoto = async () => {
		await place(page).fill("Kyo");
		await expect(options.first()).toHaveText(/^KyotoGiappone$/);
		await options.first().click();
		await expect(page.getByText("Sulla mappa: Giappone.")).toBeVisible();
	};
	// La stazione non è un posto in cui si fa tappa; in fondo ci sono le parole scritte.
	await expect(options).toHaveText([/^KyotoGiappone$/, /^Kyoto HeightsTōkyō, Giappone$/, /^Usa «Kyo» così com'è/]);
	await page.keyboard.press("ArrowDown");
	await expect(options.first()).toHaveAttribute("aria-selected", "true");
	await page.keyboard.press("Enter");
	await expect(place(page)).toHaveValue("Kyoto");
	await expect(options).toHaveCount(0);
	await expect(page.getByText("Sulla mappa: Giappone.")).toBeVisible();

	// Il punto si può togliere anche tenendo il nome: basta dire che va bene «così com'è».
	await page.keyboard.press("ArrowDown");
	await expect(options.last()).toContainText("Usa «Kyoto» così com'è");
	await options.last().click();
	await expect(page.getByText("Non è sulla mappa: tocca il campo e scegli un posto.")).toBeVisible();
	await chooseKyoto();

	// Mentre si aspetta restano solo i posti che vanno bene per le parole di adesso.
	const slow = gate();
	maps.hold = slow.closed;
	maps.places = [{ ...heights, name: "Kyoto Hills", latitude: 35.6 }, heights];
	await place(page).fill("Kyoto H");
	await expect(options).toHaveText([/^Kyoto Heights/, /^Usa «Kyoto H» così com'è/]);
	// L'evidenza sta sul posto e non sulla riga: la risposta gliene mette un altro davanti.
	await page.keyboard.press("ArrowDown");
	await expect(options.first()).toHaveAttribute("aria-selected", "true");
	slow.open();
	await expect(options).toHaveText([/^Kyoto Hills/, /^Kyoto Heights/, /^Usa «Kyoto H» così com'è/]);
	await expect(options.nth(1)).toHaveAttribute("aria-selected", "true");
	await page.keyboard.press("Enter");
	await expect(place(page)).toHaveValue("Kyoto Heights");
	maps.places = [KYOTO];
	await chooseKyoto();

	// Il punto è di «Kyoto»: con altre parole non vale più.
	await place(page).pressSequentially(" est");
	await expect(options.last()).toContainText("Usa «Kyoto est» così com'è");
	await page.keyboard.press("Escape");
	await expect(options).toHaveCount(0);
	await expect(page.getByRole("dialog", { name: "Nuova tappa" })).toBeVisible();
	await expect(page.getByText("Non è sulla mappa: tocca il campo e scegli un posto.")).toBeVisible();

	await chooseKyoto();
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
	const mute = page.getByRole("dialog").getByText("La ricerca non risponde").first();
	await expect(mute).toBeVisible();
	// Si torna nel campo: la stessa parola si cerca di nuovo.
	maps.down.delete("search");
	maps.places = [KYOTO];
	await page.getByRole("dialog").getByRole("textbox", { name: "Dove dormi" }).click();
	await expect(page.getByRole("option")).toHaveCount(0);
	await place(page).click();
	await expect(page.getByRole("option").first()).toHaveText(/^KyotoGiappone$/);
	maps.down.add("search");
	await place(page).fill("Kyoto est");
	await expect(mute).toBeVisible();
	// Una lettera tolta e rimessa: le parole sono le stesse, e si cercano di nuovo.
	maps.down.delete("search");
	await place(page).fill("Kyoto es");
	await place(page).fill("Kyoto est");
	await expect(page.getByRole("option").first()).toHaveText(/^KyotoGiappone$/);
	await expect(mute).toHaveCount(0);
	await saveStop(page);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(rows(page)).toHaveCount(1);
	await expect(page.getByText("Nessuna tappa è sulla mappa")).toBeVisible();
	await expect(rows(page)).not.toContainText("Non è sulla mappa");
	await expect(card(page)).toHaveCount(0);
});

test("tornando da un'altra app la ricerca si rifà: quella rimasta a metà, e quella che non aveva risposto", async ({ page, account, maps }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	const comeBack = () => page.evaluate(() => document.dispatchEvent(new Event("visibilitychange")));
	const never = gate();
	maps.places = [KYOTO];
	maps.hold = never.closed;
	await openStops(page, account, id);
	await page.getByRole("button", { name: "Aggiungi la prima tappa" }).click();
	await place(page).fill("Kyoto");
	await expect.poll(() => maps.asked.length).toBe(1);
	maps.hold = null;
	await comeBack();
	await expect(page.getByRole("option").first()).toHaveText(/^KyotoGiappone$/);
	never.open();

	maps.down.add("search");
	await place(page).fill("Kyoto est");
	const mute = page.getByRole("dialog").getByText("La ricerca non risponde").first();
	await expect(mute).toBeVisible();
	maps.down.delete("search");
	await comeBack();
	await expect(page.getByRole("option").first()).toHaveText(/^KyotoGiappone$/);
	await expect(mute).toHaveCount(0);
});

test("che cosa esce verso i servizi: la zona e il testo cercato, mai il viaggio, le date, le persone, i voli o da dove si viene", async ({ page, account, maps }) => {
	const id = await japan(account);
	await seedRoundTrip(account, id, 3, -11);
	maps.places = [KYOTO];
	await openStops(page, account, id);
	await ready(page);
	await opener(page).click();
	await full(page).getByRole("button", { name: "Tipo di mappa" }).click();
	await full(page).getByRole("button", { name: "Satellite" }).click();
	await expect.poll(() => maps.asked.filter((a) => a.url.endsWith(".webp")).length).toBeGreaterThan(0);
	// Col 3D si chiedono anche le quote del rilievo, che passano dagli stessi controlli qui sotto.
	const relief = () => maps.asked.filter((a) => a.service === "photos" && a.url.endsWith(".webp") && !a.url.includes("imagery"));
	await full(page).getByRole("button", { name: "Mappa in 3D" }).click();
	await expect.poll(() => relief().length, { timeout: 30_000 }).toBeGreaterThan(0);
	await page.goBack();
	await expect(full(page)).toHaveCount(0);
	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	await page.getByRole("dialog").getByRole("textbox", { name: "Dove dormi" }).fill("Ryokan segreto");
	await place(page).pressSequentially("Nara");
	await expect(page.getByRole("option").filter({ hasText: "Kyoto" })).toBeVisible();

	const services = new Set(maps.asked.map((a) => a.service));
	expect([...services].sort()).toEqual(["base", "photos", "search"]);

	// Un posto da vedere (#378): il suo nome e la zona della città, non il giorno, l'ora, la nota né gli altri posti.
	const tokyo = await stopId(account, "Tokyo");
	await seedSight(account, id, tokyo, "Museo Ghibli", 1, { visit_time: "09:45", notes: "Biglietti presi da Anna" });
	await seedSight(account, id, tokyo, "Giardino privato", 0, { latitude: 35.7, longitude: 139.7 });
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await page.getByRole("button", { name: "Cercalo" }).click();
	await expect(page.getByRole("heading", { name: "Nessun posto trovato" })).toBeVisible();
	const sights = maps.asked.filter((a) => a.service === "sights").map((a) => new URL(a.url));
	expect(sights.map((url) => [...url.searchParams])).toEqual([
		[
			["q", "Museo Ghibli"],
			["format", "jsonv2"],
			["accept-language", "it,en"],
			["addressdetails", "1"],
			["extratags", "1"],
			["limit", "20"],
			["viewbox", "139.076,36.190,140.307,35.190"],
			["bounded", "1"],
		],
	]);
	const searches = maps.asked.filter((a) => a.service === "search").map((a) => new URL(a.url));
	for (const url of searches) {
		expect([...url.searchParams.keys()].sort()).toEqual(["count", "format", "language", "name"]);
		expect("Nara").toContain(url.searchParams.get("name")!);
	}
	for (const { service, url, headers } of maps.asked) {
		const said = decodeURIComponent(url);
		for (const secret of ["Giappone", "Anna", "Tokyo", "Osaka", "Ueno", "Ryokan", "Roma", "Helsinki", "AY", "10:35", "9:45", "Biglietti", "Giardino", day(3), day(2), day(-3), id]) expect(said).not.toContain(secret);
		// Le foto le chiede un'immagine, che non prende `referrerPolicy` e porta il dominio: come `Origin`, mai la pagina.
		// Le quote del rilievo, `.webp` anche loro, le chiede la libreria leggendole: niente da dove si viene.
		// Chi trova i posti da vedere vuole sapere quale app chiede: il dominio, e mai la pagina.
		expect(headers.referer ?? "").toBe(service === "sights" || (url.includes("imagery") && url.endsWith(".webp")) ? `${new URL(page.url()).origin}/` : "");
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

	// La stessa riga riporta alla tappa, se intanto la mappa è andata altrove.
	await kyoto.click();
	await still(page);
	const there = await pin(page, "Kyoto");
	await drag(page, { x: frame.x + 200, y: frame.y + 200 }, 150, 90);
	await expect.poll(async () => Math.round((await pin(page, "Kyoto")).x - there.x)).toBe(150);
	await page.mouse.up();
	await kyoto.click();
	await expect.poll(async () => Math.abs((await pin(page, "Kyoto")).x - there.x)).toBeLessThan(2);
	await still(page);

	// Due clic svelti su un numero sono uno: il treno arriva, e la mappa non si ingrandisce altrove.
	await map.getByRole("button", { name: "Tappa 3, Osaka" }).dblclick();
	await expect(rows(page).filter({ hasText: "Osaka" })).toHaveAttribute("aria-pressed", "true");
	await still(page);
	const arrived = await pin(page, "Osaka");
	expect(Math.abs(arrived.x - there.x)).toBeLessThan(2);
	expect(Math.abs(arrived.y - there.y)).toBeLessThan(2);

	// Coi tipi di mappa aperti, scegliere dall'elenco mostra la tappa scelta.
	await map.getByRole("button", { name: "Tipo di mappa" }).click();
	await expect(map.getByRole("button", { name: "Satellite" })).toBeVisible();
	await rows(page).filter({ hasText: "Tokyo" }).click();
	await expect(map.getByRole("button", { name: "Satellite" })).toHaveCount(0);
	await expect(map.getByRole("button", { name: /^1 Tokyo/ })).toBeVisible();

	// Stringendo la finestra resta una card, e la card mostra sempre tutto il viaggio.
	await page.setViewportSize({ width: 414, height: 896 });
	await expect(opener(page)).toBeVisible();
	await still(page);
	const small = (await card(page).boundingBox())!;
	// La mappa dice «ferma» anche un istante prima di accorgersi che la finestra si è stretta.
	for (const name of ["Tokyo", "Kyoto", "Osaka"]) {
		await expect.poll(async () => Math.abs((await pin(page, name)).x - small.x - small.width / 2)).toBeLessThan(small.width / 2 - 14);
	}
});

test("sul computer un volo si sceglie dall'elenco: sulla mappa resta solo il suo viaggio, il pannello dice lo scalo e lo apre @desktop", async ({ page, account }) => {
	const id = await japan(account);
	await seedRoundTrip(account, id, 3, -11);
	// Di questo non si sa dove passa: la mappa non può disegnarlo.
	await account.rest("POST", "trip_flights", { user_id: account.id, trip_id: id, from_place: "Nagoya", to_place: "Naha", departs_at: `${day(-5)}T09:00`, arrives_at: `${day(-5)}T11:20` });
	await openStops(page, account, id);
	await ready(page);
	const map = page.getByRole("region", { name: "Le tappe sulla mappa" }).first();
	const row = (name: string) => rows(page).filter({ hasText: name });
	const stop = (place: string) => map.locator(`[data-map-stop][aria-label*="${place}"]`);
	const dot = (place: string) => map.locator("[data-map-dot]").filter({ hasText: place });
	const sheet = (name: string) => page.getByRole("dialog", { name, exact: true });

	const out = row("Roma → Helsinki");
	await out.click();
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(out).toHaveAttribute("aria-pressed", "true");
	await expect(map.getByText("Scalo di 2 h 35 min, poi AY73 per Tokyo.")).toBeVisible();
	await still(page);
	// Tutto il viaggio di quel volo, da casa a dove si dorme, e le altre tappe non ci sono.
	const frame = (await card(page).boundingBox())!;
	for (const place of [dot("Roma"), dot("Helsinki"), stop("Tokyo")]) {
		await expect(place).toBeVisible();
		const { x, y } = await middle(place.locator("[data-map-part=disc]"));
		expect(x).toBeGreaterThan(frame.x + 20);
		expect(x).toBeLessThan(frame.x + frame.width - 20);
		expect(y).toBeGreaterThan(frame.y + 20);
		expect(y).toBeLessThan(frame.y + frame.height - 20);
	}
	for (const place of ["Kyoto", "Osaka"]) await expect(stop(place)).toBeHidden();
	// Un cerchietto non si tocca: sotto il puntatore c'è la mappa.
	expect(await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest("[data-map-dot]") ?? null, await middle(dot("Helsinki")))).toBeNull();

	// L'altro volo dello stesso viaggio, e dal pannello il suo.
	await row("Helsinki → Tokyo").click();
	await expect(out).toHaveAttribute("aria-pressed", "false");
	await expect(map.getByText("Prima, scalo di 2 h 35 min.")).toBeVisible();
	await map.getByRole("button", { name: /^Helsinki → Tokyo .*17:30–13:40.* · AY73$/ }).click();
	await expect(sheet("Helsinki → Tokyo")).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(row("Nagoya → Naha")).not.toHaveAttribute("aria-pressed");
	await row("Nagoya → Naha").click();
	await expect(sheet("Nagoya → Naha")).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);

	// Una tappa, o «Mostra tutte», e si rivede tutto.
	const everything = async () => {
		await expect(rows(page).and(page.locator('[aria-pressed="true"]')).filter({ hasText: "→" })).toHaveCount(0);
		for (const place of ["Tokyo", "Kyoto", "Osaka"]) await expect(stop(place)).toBeVisible();
	};
	await row("Kyoto").click();
	await expect(map.getByText("Da Tokyo a Kyoto")).toBeVisible();
	await everything();
	await out.click();
	await expect(stop("Kyoto")).toBeHidden();
	await map.getByRole("button", { name: "Mostra tutte le tappe" }).click();
	await everything();

	// Il volo che si guarda se ne va: non resta una mappa con metà delle tappe.
	await out.click();
	await expect(stop("Kyoto")).toBeHidden();
	await map.getByRole("button", { name: /^Roma → Helsinki/ }).click();
	await sheet("Roma → Helsinki").getByRole("button", { name: "Modifica" }).click();
	await sheet("Modifica volo").getByRole("button", { name: /^Elimina volo/ }).click();
	await sheet("Modifica volo").getByRole("button", { name: "Elimina volo", exact: true }).click({ delay: 50 });
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(out).toHaveCount(0);
	await still(page);
	await everything();
	for (const place of ["Tokyo", "Osaka"]) {
		const { x } = await pin(page, place);
		expect(x).toBeGreaterThan(frame.x + 20);
		expect(x).toBeLessThan(frame.x + frame.width - 20);
	}
});

test("sul computer le foto mute si dicono anche col pannello dei tipi chiuso @desktop", async ({ page, account, maps }) => {
	const id = await japan(account);
	await openStops(page, account, id);
	await ready(page);
	const map = page.getByRole("region", { name: "Le tappe sulla mappa" });
	await map.getByRole("button", { name: "Tipo di mappa" }).click();
	const slow = gate();
	maps.hold = slow.closed;
	maps.down.add("photos");
	await map.getByRole("button", { name: "Satellite" }).click();
	await map.getByRole("button", { name: "Chiudi" }).click();
	await expect(map.getByRole("button", { name: "Tipo di mappa" })).toBeFocused();
	const said = map.getByText("Satellite non risponde: per ora resta la mappa semplice.");
	await expect(said).toHaveCount(0);
	slow.open();
	await expect(said).toBeVisible();
	await rows(page).filter({ hasText: "Kyoto" }).click();
	await expect(map.getByText("Da Tokyo a Kyoto")).toBeVisible();
	await expect(said).toBeVisible();
});

test("sul computer la tappa scelta mentre la mappa arriva resta scelta anche dopo «Riprova» @desktop", async ({ page, account, maps }) => {
	const id = await japan(account);
	const slow = gate();
	maps.hold = slow.closed;
	await openStops(page, account, id);
	await expect(page.locator(CANVAS)).toBeAttached();
	const kyoto = rows(page).filter({ hasText: "Kyoto" });
	await kyoto.click();
	await expect(kyoto).toHaveAttribute("aria-pressed", "true");
	maps.down.add("base");
	slow.open();
	await expect(page.getByText("La mappa non risponde")).toBeVisible();
	maps.down.delete("base");
	await page.getByRole("button", { name: "Riprova" }).click();
	await ready(page);
	await expect(kyoto).toHaveAttribute("aria-pressed", "true");
	await expect(page.locator('[data-map-stop][aria-label*="Kyoto"]')).toHaveAttribute("data-chosen", "");
});

test("sul computer una tappa nuova dopo aver trascinato la mappa ha il suo nome, e la mappa resta dov'è @desktop", async ({ page, account, maps }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	await seedStop(account, id, "Kyoto", 2, -3, POINT.kyoto);
	await seedStop(account, id, "Osaka", -3, -8, { arrival_mode: "treno", ...POINT.osaka });
	maps.places = [{ ...KYOTO, name: "Nara", latitude: 34.68505, longitude: 135.80485 }];
	await openStops(page, account, id);
	await ready(page);
	await still(page);
	const frame = (await card(page).boundingBox())!;
	const from = await pin(page, "Kyoto");
	await drag(page, { x: frame.x + 200, y: frame.y + 120 }, -60, 40);
	await expect.poll(async () => Math.round((await pin(page, "Kyoto")).x - from.x)).toBe(-60);
	await page.mouse.up();
	await still(page);
	const kyoto = await pin(page, "Kyoto");

	await page.getByRole("button", { name: "Aggiungi una tappa" }).click();
	await place(page).pressSequentially("Nara");
	await firstPlace(page).click();
	await saveStop(page);
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await expect(page.locator("[data-map-stop]")).toHaveCount(3);
	await expect(page.locator('[data-map-stop][aria-label*="Nara"] [data-map-part=label]')).toHaveAttribute("data-side", /^(top|right|bottom|left)$/);
	expect((await pin(page, "Kyoto")).x).toBeCloseTo(kyoto.x, 0);
});

test.describe("steso", () => {
	test.use({ viewport: { width: 844, height: 390 } });
	test("su un telefono steso il pannello è un riquadro: i comandi restano liberi, e la tappa scelta gli sta di fianco", async ({ page, account }) => {
		const id = await japan(account);
		await openStops(page, account, id);
		await ready(page);
		await opener(page).click();
		const panel = async () => (await page.locator("[data-map-panel]").boundingBox())!;
		const back = (await full(page).getByRole("button", { name: "Torna alle tappe" }).boundingBox())!;
		await full(page).getByRole("button", { name: "Tappa 2, Kyoto" }).click();
		await expect(full(page).getByText("Da Tokyo a Kyoto")).toBeVisible();
		await still(page);
		const [box, kyoto] = [await panel(), await pin(page, "Kyoto")];
		expect(box.y).toBeGreaterThan(back.y + back.height);
		expect(box.y + box.height).toBeLessThanOrEqual(390);
		expect(kyoto.x).toBeGreaterThan(box.x + box.width + 30);
		expect(kyoto.x).toBeLessThan(844 - 40);
		expect(kyoto.y).toBeGreaterThan(40);
		expect(kyoto.y).toBeLessThan(350);
		await full(page).getByRole("button", { name: "Tipo di mappa" }).click();
		await expect(full(page).getByRole("button", { name: "Satellite" })).toBeVisible();
		expect((await panel()).y).toBeGreaterThan(back.y + back.height);
	});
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
	const library = watchLibrary(page);
	await login(page, account);
	await open(page, "/");
	await open(page, `/viaggi/${id}`);
	await page.waitForLoadState("networkidle");
	expect(await library()).toEqual([]);
	expect(maps.asked).toHaveLength(0);
	// Il gemello in cui succede: la stessa sonda, sulla pagina con la mappa.
	await open(page, `/viaggi/${id}/tappe`);
	await ready(page);
	expect((await library()).length).toBeGreaterThan(0);
});
