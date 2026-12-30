import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { foundSight, SOFTWARE_WEBGL, type MapServers } from "./support/maps";
import { seedBasic } from "./support/seed";
import { day, POINT, seedSight, seedStop, seedStopsTrip, stopId } from "./support/stops";

/**
 * I posti da vedere sulla mappa (#378, schede `viaggi.md` e `viaggi-movimento.md`): dove li si cerca, dove
 * finiscono, la strada di un giorno, e i passi indietro. Che cosa esce lo legge «che cosa esce» in
 * `viaggi-mappa.spec.ts`; i calcoli li provano `lib/sight-search.test.ts` e `lib/trip-sights-map.test.ts`.
 *
 * Controprove:
 *   p1 · il riquadro della card letto dal `ref` della card (`FullMap`): cadono «un museo» e «dalla pagina del viaggio»;
 *   p2 · `setPick()` che non cambia niente: cade «un museo», sul punto salvato;
 *   p3 · la ricerca che riparte mentre si scrive (`HuntField`): cade «uno alla volta»;
 *   p4 · `kept` tolto da `searchSights()`: cade lo stesso, sulle richieste contate;
 *   p5 · «non risponde» letto come «niente trovato» (`useSightSearch`): cade lo stesso;
 *   p6 · la riga di chi manca tolta dalla pagina: cade lo stesso, sulla frase;
 *   p7 · `map.wander()` tolto da `moved()`: cade «avvicinandosi»;
 *   p8 · `nearness()` sempre zero: cade lo stesso, sul numero che resta;
 *   p9 · `MapStep` tolto dallo schermo intero: cade lo stesso, su Indietro che la chiude;
 *   p10 · `tapped()` che non toglie la scelta: cade «sul computer»;
 *   p11 · `useDismissLayer()` della ricerca tolto: cade lo stesso, su Esc;
 *   p12 · `?mappa=` che resta nell'indirizzo: cade «dalla pagina del viaggio», a mappa ancora aperta;
 *   p13 · `firstDay()` sempre nullo: cade lo stesso, sulla strada di oggi;
 *   p14 · `onSeek` anche a viaggio chiuso: cade «chiuso, o senza sapere dov'è la città»;
 *   p15 · la riga che propone di cercare anche senza il punto della città: cade lo stesso;
 *   p16 · `earlier()` sempre zero: cade «una città coi posti sparsi», sui posti che non si vedono;
 *   p17 · l'inquadratura non rifatta in `setSights()`: cade lo stesso, sul numero dell'unica tappa;
 *   p19 · l'ascoltatore della rotella tolto da `map-gl.ts`: cade «avvicinandosi», sul pannello che non segue
 *         (con `--workers 1`: a macchina carica i colpi si separano, e solo il primo è muto);
 *   p20 · il dizionario fra le dipendenze della ricerca (`useSightSearch`): cade «uno alla volta», su chi è chiesto due volte;
 *   p18 · il posto di un'altra città cercato solo fra quelli della pagina: cade lo stesso, sul suo pannello.
 */
test.use({ timezoneId: "UTC", launchOptions: SOFTWARE_WEBGL });

const GHIBLI = foundSight("Museo Ghibli della foresta Mitaka", "tourism/museum", "Mitaka", 35.6962518, 139.570451);
const SHOP = foundSight("Negozio Ghibli", "shop/gift", "Tokyo", 35.6595, 139.7005);
const TSUKIJI = foundSight("Mercato esterno di Tsukiji", "amenity/marketplace", "Tokyo", 35.6654, 139.7707);
const SENSOJI = { latitude: 35.71477, longitude: 139.79665 };
const SKYTREE = { latitude: 35.71006, longitude: 139.8107 };
const SHIBUYA = { latitude: 35.65953, longitude: 139.70055 };

const card = (page: Page) => page.getByRole("region", { name: "I posti sulla mappa" });
const full = (page: Page) => page.getByRole("dialog", { name: "I posti sulla mappa" });
/** Il pannello sopra la mappa: un segno e la sua riga hanno lo stesso nome, e si cercano ognuno al suo posto. */
const panel = (page: Page) => page.locator("[data-map-panel]");
const pin = (page: Page, name: string) => page.locator("[data-map-sight]").filter({ hasText: name });
const field = (page: Page) => page.getByRole("searchbox", { name: "Cerca un posto" });
const still = (page: Page) => expect(page.locator("[data-map-state]")).toHaveAttribute("data-map-state", "still");
const asked = (maps: MapServers) => maps.asked.filter(({ service }) => service === "sights").map(({ url }) => new URL(url).searchParams.get("q"));
type Row = { name: string; latitude: number | null; longitude: number | null };
const points = async (a: TestAccount) => (await a.rest<Row[]>("GET", "trip_sights?select=name,latitude,longitude&order=name")).map((r) => [r.name, r.latitude, r.longitude]);

/** Quanto è lontano dal centro della parte libera della mappa, sopra il pannello. */
async function offCenter(page: Page, name: string) {
	const box = (await pin(page, name).locator("[data-map-part=disc]").boundingBox())!;
	const top = (await panel(page).boundingBox())!.y;
	return { x: Math.abs(box.x + box.width / 2 - page.viewportSize()!.width / 2), above: top - box.y - box.height };
}

/** Tokyo e Kyoto, dal giorno `from`. */
async function japan(account: TestAccount, from: number, tokyo: Record<string, string | number> = POINT.tokyo) {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, from, from - 8);
	await seedStop(account, id, "Tokyo", from, from - 5, tokyo);
	await seedStop(account, id, "Kyoto", from - 5, from - 8, { arrival_mode: "treno", ...POINT.kyoto });
	return { id, tokyo: await stopId(account, "Tokyo") };
}

test("un museo si cerca dal suo pannello, si sceglie fra quelli trovati, e finisce sulla mappa al posto giusto", async ({ page, account, maps }) => {
	const { id, tokyo } = await japan(account, -10);
	await seedSight(account, id, tokyo, "Museo Ghibli", -11);
	maps.sights["Museo Ghibli"] = [SHOP, GHIBLI];
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	// Nessun posto ha un punto: niente mappa, e una riga che lo propone.
	await expect(card(page)).toBeHidden();
	await expect(page.getByRole("button", { name: /^Metti i posti sulla mappa/ })).toBeVisible();

	await page.getByRole("button", { name: /^Museo Ghibli/ }).click();
	await page.getByRole("dialog", { name: "Museo Ghibli" }).getByRole("button", { name: "Metti sulla mappa" }).click();
	await expect(field(page)).toHaveValue("Museo Ghibli");
	const which = full(page).getByRole("group", { name: "Quale posto" });
	await expect(which.getByRole("button")).toHaveText([/^Negozio GhibliNegozio · Tokyo$/, /^Museo Ghibli della foresta MitakaMuseo · Mitaka$/]);
	await which.getByRole("button", { name: /Museo Ghibli/ }).click();
	await full(page).getByRole("button", { name: "Metti sulla mappa" }).click();

	await expect(panel(page).getByRole("button", { name: /^Museo Ghibli/ })).toBeVisible();
	await expect.poll(() => points(account)).toEqual([["Museo Ghibli", 35.69625, 139.57045]]);
	await still(page);
	const at = await offCenter(page, "Museo Ghibli");
	expect(at.x).toBeLessThan(40);
	expect(at.above).toBeGreaterThan(40);
	expect(asked(maps)).toEqual(["Museo Ghibli"]);

	// Chiusa, la mappa resta nella pagina; e ricaricandola il posto è ancora lì.
	await page.goBack();
	await expect(full(page)).toHaveCount(0);
	await expect(card(page)).toBeVisible();
	await expect(pin(page, "Museo Ghibli")).toBeVisible();
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await expect(pin(page, "Museo Ghibli")).toBeVisible();
	await expect(page.getByText(/non .* sulla mappa/)).toHaveCount(0);
});

/**
 * Difetto custodito (#389): senza la Navigation API il gesto arriva prima a Next, che appena salvato rimette per un
 * istante i dati di prima. Senza più un punto la mappa si smontava, toglieva una voce che il gesto aveva già tolto, e si
 * finiva sulla pagina prima. Controprova: in `takeStep()` togliere `here = null`.
 */
test("Indietro appena salvato il punto chiude la mappa e non lascia la pagina, anche su un browser meno recente", async ({ page, account, maps }) => {
	const { id, tokyo } = await japan(account, -10);
	await seedSight(account, id, tokyo, "Museo Ghibli", -11);
	maps.sights["Museo Ghibli"] = [GHIBLI];
	await page.addInitScript(() => Object.defineProperty(window, "navigation", { value: undefined }));
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await page.getByRole("button", { name: /^Metti i posti sulla mappa/ }).click();
	await expect(full(page).getByRole("group", { name: "Quale posto" })).toBeVisible();
	// Il processore è rallentato, o fra la risposta e la pagina nuova non c'è il tempo di tornare indietro.
	await (await page.context().newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: 8 });
	const answered = page.waitForResponse((r) => r.request().headers()["next-action"] !== undefined).then((r) => r.finished());
	await full(page).getByRole("button", { name: "Metti sulla mappa" }).click();
	await answered;
	await page.evaluate(() => window.history.back());
	await expect(full(page)).toHaveCount(0);
	await page.waitForLoadState("networkidle");
	await expect(page).toHaveURL(new RegExp(`/tappe/${tokyo}$`));
	await expect(card(page)).toBeVisible();
});

test("i posti che mancano si cercano uno alla volta: chi non si trova resta nell'elenco, e lo si dice", async ({ page, account, maps }) => {
	const { id, tokyo } = await japan(account, -10);
	await seedSight(account, id, tokyo, "Senso-ji", -11, { ...SENSOJI, position: 1 });
	await seedSight(account, id, tokyo, "Torre segreta", null, { position: 2 });
	await seedSight(account, id, tokyo, "Tsukiji", null, { position: 3 });
	await seedSight(account, id, tokyo, "Museo Ghibli", -12, { position: 4 });
	maps.sights = { "Museo Ghibli": [GHIBLI], "Tsukiji market": [TSUKIJI] };
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await expect(page.getByText("3 posti non sono sulla mappa")).toBeVisible();
	await page.getByRole("button", { name: "Cercali" }).click();

	// Il primo non si trova, nemmeno con un altro nome: scrivere non cerca, Invio sì, e una volta sola.
	await expect(full(page).getByRole("heading", { name: "Nessun posto trovato" })).toBeVisible();
	await expect(full(page).getByText("1 di 3")).toBeVisible();
	await full(page).getByRole("button", { name: "Cerca un altro nome" }).click();
	await expect(field(page)).toBeFocused();
	await field(page).pressSequentially("Secret tower", { delay: 60 });
	await page.waitForTimeout(1_500);
	expect(asked(maps)).toEqual(["Torre segreta"]);
	await field(page).press("Enter");
	await expect.poll(() => asked(maps)).toEqual(["Torre segreta", "Secret tower"]);
	await field(page).fill("Torre segreta");
	await field(page).press("Enter");
	await expect(full(page).getByRole("heading", { name: "Nessun posto trovato" })).toBeVisible();
	await full(page).getByRole("button", { name: "Salta" }).click();

	// Il secondo si trova in inglese, dopo che la ricerca è tornata.
	maps.down.add("sights");
	await expect(full(page).getByText("2 di 3")).toBeVisible();
	await expect(full(page).getByRole("heading", { name: /Nessun posto trovato|La ricerca non risponde/ })).toBeVisible();
	await field(page).fill("Tsukiji market");
	await field(page).press("Enter");
	await expect(full(page).getByRole("heading", { name: "La ricerca non risponde" })).toBeVisible();
	maps.down.clear();
	await full(page).getByRole("button", { name: "Riprova" }).click();
	await expect(panel(page).getByRole("button", { name: /^Mercato esterno di Tsukiji/ })).toHaveAttribute("aria-pressed", "true");
	// Il terzo si cerca mentre il secondo si salva: coi servizi veri la risposta dell'app arriva a ricerca già partita.
	let answer = () => {};
	maps.hold = new Promise<void>((resolve) => (answer = resolve));
	await page.route(`**/tappe/${tokyo}`, async (route) => {
		if (route.request().method() === "POST") await expect.poll(() => asked(maps)).toContain("Museo Ghibli");
		await route.continue();
	});
	await full(page).getByRole("button", { name: "Metti sulla mappa" }).click();
	await expect(full(page).getByText("3 di 3")).toBeVisible();
	await expect.poll(async () => (await points(account)).filter(([, latitude]) => latitude !== null)).toHaveLength(2);
	await page.waitForTimeout(1_500);
	answer();
	await expect(panel(page).getByRole("button", { name: /^Museo Ghibli della foresta/ })).toBeVisible();
	await full(page).getByRole("button", { name: "Metti sulla mappa" }).click();

	// Finiti, si guarda la città: chi manca è ancora da cercare, e nella pagina si chiama per nome.
	await expect(full(page).getByText("3 posti su 4 sulla mappa")).toBeVisible();
	await expect(full(page).getByRole("button", { name: "Cerca l'altro" })).toBeVisible();
	// Una sola volta ogni nome già cercato: la risposta si tiene.
	expect(asked(maps).filter((q) => q === "Torre segreta")).toHaveLength(1);
	// E quello che si cerca mentre si salva il punto di prima, nemmeno.
	expect(asked(maps).filter((q) => q === "Museo Ghibli")).toHaveLength(1);
	await expect.poll(async () => (await points(account)).filter(([, latitude]) => latitude === null)).toEqual([["Torre segreta", null, null]]);
	await page.goBack();
	await expect(page.getByText("Torre segreta non è sulla mappa")).toBeVisible();
	await expect(page.getByRole("button", { name: /^Torre segreta/ })).toBeVisible();
});

test("dal viaggio, avvicinandosi, i posti prendono il posto del numero; un giorno mostra la sua strada, e Indietro torna un passo alla volta", async ({ page, account }) => {
	const { id, tokyo } = await japan(account, -10);
	await seedSight(account, id, tokyo, "Senso-ji", -11, { ...SENSOJI, position: 1 });
	await seedSight(account, id, tokyo, "Tokyo Skytree", -11, { ...SKYTREE, position: 2 });
	await seedSight(account, id, tokyo, "Shibuya", -12, { ...SHIBUYA, position: 3 });
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await page.getByRole("button", { name: "Apri la mappa a tutto schermo" }).click();
	const map = page.getByRole("dialog", { name: "Le tappe sulla mappa" });
	const number = page.locator("[data-map-stop][aria-label*=Tokyo]");
	await expect(number).toBeVisible();
	await expect(pin(page, "Senso-ji")).toBeHidden();
	await expect(page.locator("[data-trip-map]")).toHaveAttribute("data-trip-map", "ready", { timeout: 20_000 });

	// Dal pannello di una tappa ci si va con un tocco, e Indietro riporta al viaggio.
	await number.click();
	const see = panel(page).getByRole("button", { name: /^Da vedere/ });
	await expect(see).toContainText("3 posti");
	await see.click();
	await expect(pin(page, "Senso-ji")).toBeVisible();
	await expect(number).toBeHidden();
	await page.goBack();
	await expect(pin(page, "Senso-ji")).toBeHidden();
	await still(page);

	// Con la rotella, o con due dita, il pannello segue ciò che si vede.
	const box = (await number.locator("[data-map-part=disc]").boundingBox())!;
	await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
	for (let i = 0; i < 40 && (await number.isVisible()); i++) {
		await page.mouse.wheel(0, -240);
		await page.waitForTimeout(120);
	}
	await expect(pin(page, "Senso-ji")).toBeVisible();
	await expect(number).toBeHidden();
	await expect(map.getByRole("heading", { name: "Tokyo" })).toBeVisible();

	// La strada di un giorno: solo i suoi posti, e solo i giorni che ne hanno.
	const days = map.getByRole("group", { name: "La strada di un giorno" });
	await expect(days.getByRole("button", { disabled: false })).toHaveCount(2);
	await days.getByRole("button", { disabled: false }).first().click();
	await expect(map.getByText("Senso-ji, poi Tokyo Skytree")).toBeVisible();
	await map.getByRole("button", { name: "Tutti i giorni" }).click();
	await expect(map.getByText("3 posti sulla mappa")).toBeVisible();

	// Indietro: dalla città al viaggio, e solo dopo alla pagina.
	await page.goBack();
	await expect(map.getByText("2 tappe sulla mappa")).toBeVisible();
	await expect(number).toBeVisible();
	await expect(pin(page, "Senso-ji")).toBeHidden();
	await page.goBack();
	await expect(map).toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`/viaggi/${id}/tappe$`));
});

test("sul computer un posto si sceglie dall'elenco e dalla mappa, e la ricerca sta nel suo pannello @desktop", async ({ page, account, maps }) => {
	const { id, tokyo } = await japan(account, -10);
	await seedSight(account, id, tokyo, "Senso-ji", -11, { ...SENSOJI, position: 1 });
	await seedSight(account, id, tokyo, "Shibuya", -12, { ...SHIBUYA, position: 2 });
	await seedSight(account, id, tokyo, "Museo Ghibli", -12, { position: 3 });
	maps.sights["Museo Ghibli"] = [GHIBLI];
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await expect(page.locator("[data-trip-map]")).toHaveAttribute("data-trip-map", "ready", { timeout: 20_000 });
	const map = card(page);
	const row = page.locator("[data-sight]").filter({ hasText: "Senso-ji" });

	await row.click();
	await expect(row).toHaveAttribute("aria-pressed", "true");
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await still(page);
	const frame = (await map.boundingBox())!;
	const disc = (await pin(page, "Senso-ji").locator("[data-map-part=disc]").boundingBox())!;
	expect(disc.x).toBeGreaterThan(frame.x + 40);
	expect(disc.x).toBeLessThan(frame.x + frame.width - 40);
	// Un tocco a vuoto lo lascia, e la mappa intorno resta dov'è.
	await page.mouse.click(frame.x + 60, frame.y + 60);
	await expect(row).toHaveAttribute("aria-pressed", "false");
	await pin(page, "Senso-ji").click();
	await expect(row).toHaveAttribute("aria-pressed", "true");
	await panel(page).getByRole("button", { name: /^Senso-ji/ }).click();
	await expect(page.getByRole("dialog", { name: "Senso-ji" })).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);

	// Uno senza punto apre il suo pannello, e da lì si cerca: Esc lascia la ricerca, e si ricomincia dalla mappa.
	await page.locator("[data-sight]").filter({ hasText: "Museo Ghibli" }).click();
	await page.getByRole("dialog", { name: "Museo Ghibli" }).getByRole("button", { name: "Metti sulla mappa" }).click();
	await expect(panel(page).getByRole("button", { name: /^Museo Ghibli della foresta/ })).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(field(page)).toHaveCount(0);
	// Chiuso un pannello i clic si fermano per mezzo secondo (`beforeNextPanel()`): qui si va più in fretta di una persona.
	await page.waitForTimeout(600);
	await map.getByRole("button", { name: "Mostra tutte le tappe" }).click();
	await pin(page, "Shibuya").waitFor({ state: "hidden" });
	await map.getByRole("button", { name: "Tappa 1, Tokyo" }).click();
	await map.getByRole("button", { name: "Cerca l'altro" }).click();
	await map.getByRole("button", { name: "Metti sulla mappa" }).click();
	await expect(page.locator("[data-sight]").filter({ hasText: "Museo Ghibli" })).toHaveAttribute("aria-pressed", "true");
	await expect.poll(async () => (await points(account)).every(([, latitude]) => latitude !== null)).toBe(true);
	expect(asked(maps)).toEqual(["Museo Ghibli"]);
});

test("in viaggio, dalla pagina del viaggio un posto di oggi si vede sulla mappa, e la mappa comincia dalla strada di oggi", async ({ page, account }) => {
	const { id, tokyo } = await japan(account, 1);
	await seedSight(account, id, tokyo, "Senso-ji", 0, { ...SENSOJI, position: 1 });
	await seedSight(account, id, tokyo, "Tokyo Skytree", 0, { ...SKYTREE, position: 2 });
	await seedSight(account, id, tokyo, "Shibuya", -1, { ...SHIBUYA, position: 3 });
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	await page.getByRole("button", { name: /^Tokyo Skytree/ }).click();
	await page.getByRole("dialog", { name: "Tokyo Skytree" }).getByRole("button", { name: "Vedi sulla mappa" }).click();
	await expect(panel(page).getByRole("button", { name: /^Tokyo Skytree/ })).toBeVisible();
	await expect(pin(page, "Tokyo Skytree")).toBeVisible();
	await still(page);
	expect((await offCenter(page, "Tokyo Skytree")).x).toBeLessThan(40);

	// L'indirizzo è già quello della città: ricaricando, o tornandoci, la mappa non si riapre.
	await expect(page).toHaveURL(new RegExp(`/tappe/${tokyo}$`));
	await page.goBack();
	await expect(full(page)).toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`/tappe/${tokyo}$`));
	await page.getByRole("button", { name: "Apri la mappa a tutto schermo" }).click();
	await expect(full(page).getByText("Senso-ji, poi Tokyo Skytree")).toBeVisible();
	await expect(pin(page, "Tokyo Skytree")).toBeVisible();
	await page.goBack();
	await page.goBack();
	await expect(page).toHaveURL(new RegExp(`/viaggi/${id}$`));
});

test("una città coi posti sparsi li mostra lo stesso, e quelli di un'altra città si aprono anche da qui @desktop", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, -10, -18);
	await seedStop(account, id, "Kyoto", -10, -15, POINT.kyoto);
	const kyoto = await stopId(account, "Kyoto");
	await seedSight(account, id, kyoto, "Fushimi Inari", -11, { latitude: 34.96714, longitude: 135.77267, position: 1 });
	// Un castello a due ore di treno: tutti insieme si guardano da lontano, dove di solito c'è il numero.
	await seedSight(account, id, kyoto, "Castello di Himeji", -12, { latitude: 34.83945, longitude: 134.69391, position: 2 });
	await login(page, account);
	const number = (place: string) => page.locator(`[data-map-stop][aria-label*=${place}]`);
	// Una tappa sola: il viaggio intero ne mostra il numero, non i posti.
	await open(page, `/viaggi/${id}/tappe`);
	await still(page);
	await expect(number("Kyoto")).toBeVisible();
	await expect(number("Kyoto")).toHaveCSS("opacity", "1");
	await expect(pin(page, "Fushimi Inari")).toBeHidden();
	await open(page, `/viaggi/${id}/tappe/${kyoto}`);
	await still(page);
	await expect(pin(page, "Fushimi Inari")).toBeVisible();
	await expect(pin(page, "Castello di Himeji")).toBeVisible();
	await expect(number("Kyoto")).toBeHidden();

	// Dalla mappa si va in un'altra città, e un suo posto si apre senza lasciare la pagina.
	await seedStop(account, id, "Tokyo", -15, -18, { arrival_mode: "treno", ...POINT.tokyo });
	await seedSight(account, id, await stopId(account, "Tokyo"), "Senso-ji", -16, SENSOJI);
	await open(page, `/viaggi/${id}/tappe/${kyoto}`);
	const map = card(page);
	await map.getByRole("button", { name: "Mostra tutte le tappe" }).click();
	await still(page);
	await number("Tokyo").click();
	await still(page);
	await panel(page).getByRole("button", { name: /^Da vedere/ }).click();
	await still(page);
	await pin(page, "Senso-ji").click();
	await panel(page).getByRole("button", { name: /^Senso-ji/ }).click();
	const sheet = page.getByRole("dialog", { name: "Senso-ji" });
	await expect(sheet).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(sheet).toHaveCount(0);
	await expect(page).toHaveURL(new RegExp(`/tappe/${kyoto}$`));
});

test("a viaggio chiuso i posti si guardano e non si cercano; e senza sapere dov'è la città si dice come fare", async ({ page, account, maps }) => {
	const { id, tokyo } = await japan(account, 20);
	await seedSight(account, id, tokyo, "Senso-ji", 19, SENSOJI);
	await seedSight(account, id, tokyo, "Museo Ghibli", 18);
	await account.rest("POST", "rpc/close_trip", { p_trip_id: id, p_closed: true });
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe/${tokyo}`);
	await expect(pin(page, "Senso-ji")).toBeVisible();
	await expect(page.getByText(/non .* sulla mappa/)).toHaveCount(0);
	await page.getByRole("button", { name: "Apri la mappa a tutto schermo" }).click();
	await expect(full(page).getByText("1 posto sulla mappa")).toBeVisible();
	await expect(full(page).getByRole("button", { name: /Cerca/ })).toHaveCount(0);
	await pin(page, "Senso-ji").click();
	await expect(full(page).getByText(new RegExp(String(Number(day(19).slice(8)))))).toBeVisible();
	await expect(full(page).getByRole("button", { name: "Cambia punto" })).toHaveCount(0);
	await page.goBack();
	await page.getByRole("button", { name: /^Museo Ghibli/ }).click();
	await expect(page.getByRole("dialog").getByRole("link", { name: "Apri in Google Maps" })).toBeVisible();
	await expect(page.getByRole("dialog").getByRole("button", { name: /sulla mappa/ })).toHaveCount(0);

	// La città scritta senza sceglierla dall'elenco: intorno a cosa si cercherebbe?
	const other = await seedStopsTrip(account, (await account.rest<{ id: string }[]>("GET", "accounts?select=id&trip_id=is.null&limit=1"))[0].id, -30, -33);
	await seedStop(account, other, "Nara", -30, -33);
	const nara = await stopId(account, "Nara");
	await seedSight(account, other, nara, "Parco dei cervi", null);
	await open(page, `/viaggi/${other}/tappe/${nara}`);
	await expect(page.getByText("Nara non è sulla mappa, e i suoi posti nemmeno. La si mette da «Modifica», nella tappa.")).toBeVisible();
	await expect(page.getByRole("button", { name: /^Metti i posti/ })).toHaveCount(0);
	expect(asked(maps)).toEqual([]);
});
