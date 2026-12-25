import type { Locator, Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect as patient, login, open, test } from "./support/fixtures";
import { SOFTWARE_WEBGL, type MapServers } from "./support/maps";
import { seedBasic } from "./support/seed";
import { POINT, seedRoundTrip, seedStop, seedStopsTrip } from "./support/stops";

/**
 * La mappa delle tappe in 3D (#320): che cosa si accende col comando, il mezzo che fa la strada, l'arrivo
 * dal mondo e il giro di tutte le tratte, il dito che ferma, il movimento ridotto, i guasti del rilievo e della scheda grafica, e le
 * tappe dietro il globo. I servizi sono finti (`support/maps.ts`): il rilievo è tutto a quota zero.
 *
 * Il tempo della scena è `performance.now`: per guardare a metà di un viaggio lo si ferma e lo si porta
 * avanti a mano. Le misure sono larghe: in CI il 3D si disegna con il processore.
 *
 * Controprove (le mutazioni stanno fuori dal repo; ognuna deve far cadere lo scenario indicato):
 * t1 la strada piatta non si svuota col 3D acceso → «Si accende, si spegne»;
 * t2 spento il 3D, la tela resta → «Si accende, si spegne»;
 * t3 il treno e l'aereo prendono il disco invece del modello → «Il mezzo fa la strada»;
 * t4 la tappa d'arrivo è scelta già alla partenza → «Il mezzo fa la strada»;
 * t5 nella discesa i nomi restano accesi → «Mostra tutte»;
 * t6 un dito non ferma più il viaggio → «Un dito la ferma»;
 * t7 col movimento ridotto il 3D si inclina animando → «Movimento ridotto»;
 * t8 il guasto del rilievo non si scrive → «Il rilievo che non risponde»;
 * t9 la scheda grafica tolta spegne anche i numeri → «La scheda grafica»;
 * t10 la tastiera su un numero dietro il globo non gira la mappa → «Dietro il globo»;
 * t11 stringendo la finestra il 3D resta acceso → «sul computer»;
 * t12 il rilievo arrivato tardi non toglie la frase → «Il rilievo che non risponde»;
 * t13 il disco dell'auto nasce prima di partire → «Il mezzo fa la strada»;
 * t14 un dito non ferma il 3D che si spegne → «Un dito la ferma»;
 * t15 scendendo dal mondo si chiede ogni livello → «Mostra tutte»;
 * t16 i riquadri larghi si ritagliano (`zoomLevelsToOverscale`) → «Mostra tutte»;
 * t17 nel giro la camera resta su tutto il viaggio → «Mostra tutte»;
 * t18 nel giro la strada si disegna senza mezzo → «Mostra tutte»;
 * t19 premuto durante il giro, il comando riparte dal mondo → «Mostra tutte»;
 * t20 il secondo colpo di un doppio clic salta il giro → «Mostra tutte»;
 * t21 la colonna dei bottoni tondi non si conta (`data-map-column` tolto) → «Steso»;
 * t22 coi voli dal mondo si scende su tutto il viaggio → «Coi voli il giro parte da casa».
 */
test.use({ timezoneId: "UTC", reducedMotion: "no-preference", launchOptions: SOFTWARE_WEBGL });
// Il 3D disegnato dal processore tiene la pagina occupata per secondi a ogni fotogramma: con i tempi
// soliti cadevano scenari sani, anche solo leggendo i punti di una tela.
test.describe.configure({ timeout: 240_000 });
const expect = patient.configure({ timeout: 30_000 });

const full = (page: Page) => page.getByRole("dialog", { name: "Le tappe sulla mappa" });
const state = (page: Page) => page.locator("[data-map-state]");
const traveler = (page: Page) => page.locator("[data-map-traveler]");
/** La tela della strada e dei modelli, che c'è solo col 3D acceso; il mondo ha la sua, di MapLibre. */
const paper = (page: Page) => page.locator("canvas[data-map-part=canvas]");
const WORLD = "canvas.maplibregl-canvas";
const tilt = (page: Page) => page.getByRole("button", { name: "Mappa in 3D" });
const button = (page: Page, place: string) => page.locator(`[data-map-stop][aria-label*="${place}"]`);
const rows = (page: Page) => page.locator("ol > li > button");
/** Senza passare dal puntatore: a mappa larga i numeri vicini si coprono. */
const choose = (page: Page, place: string) => button(page, place).evaluate((el: HTMLElement) => el.click());

const SEOUL = { latitude: 37.566, longitude: 126.9784, country: "KR" };
const NEW_YORK = { latitude: 40.7128, longitude: -74.006, country: "US" };

/**
 * Sceglie e aspetta l'arrivo. Lo stato dice «fermo» anche un istante prima di partire: la scelta segnata
 * sul numero dice che la scena ha preso il tocco.
 */
async function settleOn(page: Page, place: string) {
	await choose(page, place);
	await expect(button(page, place)).toHaveAttribute("data-chosen", /.*/);
	await expect(page.locator("[data-map-state]")).toHaveAttribute("data-map-state", "still");
}

// ── il tempo ───────────────────────────────────────────────────────────────

type Clock = { __clock: number | null; __skew: number };

/**
 * La scena si muove da un effetto di React, dopo il tocco: l'orologio va portato avanti solo quando è
 * partita, o la partenza nasce già nel futuro e tutto resta al primo fotogramma.
 */
const departed = (page: Page) => expect(page.locator("[data-map-state]")).toHaveAttribute("data-map-state", "moving");

/** `performance.now` che si può fermare e portare avanti, senza mai tornare indietro. */
const installClock = (page: Page) =>
	page.addInitScript(() => {
		const w = window as unknown as Clock;
		w.__clock = null;
		w.__skew = 0;
		const now = performance.now.bind(performance);
		performance.now = () => w.__clock ?? now() + w.__skew;
	});
const freeze = (page: Page) => page.evaluate(() => void ((window as unknown as Clock).__clock = performance.now()));
const advance = (page: Page, ms: number) => page.evaluate((ms) => void ((window as unknown as Clock).__clock! += ms), ms);
const release = (page: Page) =>
	page.evaluate(() => {
		const w = window as unknown as Clock;
		const at = w.__clock!;
		w.__clock = null;
		w.__skew += at - performance.now();
	});

/** La scena si sposta in un fotogramma, e la libreria disegna in quello dopo. */
const drawnAgain = (page: Page) =>
	page.evaluate(async () => {
		for (let i = 0; i < 3; i++) await new Promise((next) => requestAnimationFrame(next));
	});

// ── dove stanno i numeri ───────────────────────────────────────────────────

async function center(page: Page, selector: string) {
	const box = (await page.locator(selector).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}
const pin = (page: Page, place: string) => center(page, `[data-map-stop][aria-label*="${place}"] [data-map-part=disc]`);
const pins = async (page: Page, places: string[]) => Promise.all(places.map((place) => pin(page, place)));
type Spot = { x: number; y: number };
const apart = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);
const farthest = (a: Spot[], b: Spot[]) => Math.max(...a.map((spot, i) => apart(spot, b[i])));

/** Il centro dello spazio libero a tutto schermo sul telefono: sotto il comando in alto, sopra il pannello. */
async function freeCenter(page: Page) {
	const chrome = (await page.locator("[data-map-chrome]").first().boundingBox())!;
	const panel = (await page.locator("[data-map-panel]").boundingBox())!;
	const { width } = page.viewportSize()!;
	return { x: width / 2, y: (chrome.y + chrome.height + 24 + panel.y - 48) / 2 };
}
/** Quanto la tappa scelta è lontana dal centro dello spazio libero. */
const offCenter = async (page: Page, place: string) => apart(await pin(page, place), await freeCenter(page));

/** Quanti punti della tela 3D sono dipinti. */
const painted = (page: Page) =>
	paper(page).evaluate((el) => {
		const canvas = el as HTMLCanvasElement;
		const { data } = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
		let n = 0;
		for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n++;
		return n;
	});
/** La strada del disegno piatto, che col 3D acceso resta vuota. */
const flatRoad = (page: Page) =>
	page.locator("[data-map-part=road] path").evaluateAll((paths) => paths.map((p) => p.getAttribute("d") ?? "").join(""));
/** Le richieste del rilievo: le foto del satellite stanno sotto `imagery`. */
const relief = (maps: MapServers) => maps.asked.filter((a) => a.service === "photos" && !a.url.includes("imagery"));
const still = (page: Page) => expect(state(page)).toHaveAttribute("data-map-state", "still");

// ── i viaggi ───────────────────────────────────────────────────────────────

type Stops = [place: string, from: number, to: number, rest: Parameters<typeof seedStop>[5]][];
const JAPAN: Stops = [
	["Tokyo", 2, -3, { ...POINT.tokyo }],
	["Kyoto", -3, -8, { arrival_mode: "treno", ...POINT.kyoto }],
	["Osaka", -8, -10, { arrival_mode: "auto", ...POINT.osaka }],
];
const FOUR: Stops = [...JAPAN, ["Seoul", -10, -11, { arrival_mode: "aereo", ...SEOUL }]];
const FAR: Stops = [
	["Tokyo", 2, -3, { ...POINT.tokyo }],
	["New York", -3, -8, { arrival_mode: "aereo", ...NEW_YORK }],
];

async function openStops(page: Page, account: TestAccount, stops: Stops = JAPAN, flights = false) {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -11);
	for (const [place, from, to, rest] of stops) await seedStop(account, id, place, from, to, rest);
	if (flights) await seedRoundTrip(account, id, 3, -10);
	await login(page, account);
	await open(page, `/viaggi/${id}/tappe`);
	await expect(page.locator("[data-trip-map]")).toHaveAttribute("data-trip-map", "ready", { timeout: 20_000 });
}

async function expand(page: Page) {
	await page.getByRole("button", { name: "Apri la mappa a tutto schermo" }).click();
	await expect(full(page)).toBeVisible();
	await still(page);
}

/** Accende il 3D e aspetta che la scena sia ferma e disegnata. */
async function rise(page: Page) {
	await tilt(page).click();
	await expect(tilt(page)).toHaveAttribute("aria-pressed", "true");
	await expect(paper(page)).toHaveCount(1);
	await still(page);
}

async function lower(page: Page) {
	await tilt(page).click();
	await expect(tilt(page)).toHaveAttribute("aria-pressed", "false");
	await expect(paper(page)).toHaveCount(0);
	await still(page);
}

// ── gli scenari ────────────────────────────────────────────────────────────

test("Si accende, si spegne, e ogni volta si riapre piatta", async ({ page, account, maps }) => {
	await openStops(page, account);
	await expand(page);
	const places = ["Tokyo", "Kyoto", "Osaka"];
	const before = await pins(page, places);
	expect(relief(maps)).toHaveLength(0);
	await expect(tilt(page)).toHaveAttribute("aria-pressed", "false");
	await expect(paper(page)).toHaveCount(0);
	await expect.poll(() => flatRoad(page)).not.toBe("");

	await rise(page);
	await expect.poll(() => relief(maps).length).toBeGreaterThan(0);
	await expect.poll(() => painted(page)).toBeGreaterThan(20);
	await expect.poll(() => flatRoad(page)).toBe("");
	expect(farthest(await pins(page, places), before)).toBeGreaterThan(8);
	await expect(full(page).getByText("Con due dita la giri e la inclini")).toBeInViewport();
	await expect(full(page).getByRole("link", { name: /Mapterhorn/ })).toBeVisible();

	await lower(page);
	await expect.poll(() => flatRoad(page)).not.toBe("");
	await expect.poll(async () => farthest(await pins(page, places), before)).toBeLessThan(1);

	await rise(page);
	await page.getByRole("button", { name: "Torna alle tappe" }).click();
	await expect(full(page)).toHaveCount(0);
	await expect(paper(page)).toHaveCount(0);
	await expand(page);
	await expect(tilt(page)).toHaveAttribute("aria-pressed", "false");
	await expect(paper(page)).toHaveCount(0);
	await expect.poll(async () => farthest(await pins(page, places), before)).toBeLessThan(1);
});

test("Il mezzo fa la strada: treno e aereo sulla tela, l'auto col suo disco, anche all'indietro", async ({ page, account }) => {
	await installClock(page);
	await openStops(page, account, FOUR);
	await expand(page);
	await rise(page);
	await settleOn(page, "Tokyo");

	const legs = [
		{ from: "Tokyo", to: "Kyoto", mode: "treno", half: 3300 },
		{ from: "Kyoto", to: "Osaka", mode: "auto", half: 3300 },
		{ from: "Osaka", to: "Seoul", mode: "aereo", half: 3000 },
		{ from: "Seoul", to: "Osaka", mode: "aereo", half: 3000 },
	];
	for (const { from, to, mode, half } of legs) {
		await test.step(`${from} → ${to} (${mode})`, async () => {
			const middle = await freeCenter(page);
			await freeze(page);
			await choose(page, to);
			await departed(page);
			const onCanvas = mode !== "auto";
			// Finché ci si avvicina il disco non c'è: coprirebbe il numero da cui parte.
			if (!onCanvas) await expect(traveler(page)).toHaveCount(0);
			await advance(page, half);
			// Il treno e l'aereo sono dipinti sulla tela, che lo dice; gli altri hanno un disco loro.
			await expect(traveler(page)).toHaveCount(1);
			await expect(traveler(page)).toHaveAttribute("data-map-traveler", mode);
			await expect(page.locator("canvas[data-map-traveler]")).toHaveCount(onCanvas ? 1 : 0);
			await expect(state(page)).toHaveAttribute("data-map-state", "moving");
			await expect(button(page, to)).not.toHaveAttribute("data-chosen");
			// La camera sta sul mezzo: le due città le restano ai due lati.
			await expect
				.poll(async () => {
					const [a, b] = await pins(page, [from, to]);
					return (a.x - middle.x) * (b.x - middle.x) + (a.y - middle.y) * (b.y - middle.y);
				})
				.toBeLessThan(0);
			if (!onCanvas) await expect(traveler(page)).toBeInViewport();

			await advance(page, 20_000);
			await still(page);
			await expect(traveler(page)).toHaveCount(0);
			await expect(button(page, to)).toHaveAttribute("data-chosen", /.*/);
			await expect.poll(() => offCenter(page, to)).toBeLessThan(40);
			await release(page);
		});
	}
});

test("«Mostra tutte»: dal mondo al viaggio, poi ogni tratta col suo mezzo, e premuto ancora si salta alla fine", async ({ page, account, maps }) => {
	await installClock(page);
	await openStops(page, account);
	await expand(page);
	// Da vicino: i riquadri larghi del viaggio non ci sono ancora.
	await settleOn(page, "Tokyo");
	await rise(page);
	const labels = page.locator("[data-map-stop] [data-map-part=label]");
	const label = (place: string) => button(page, place).locator("[data-map-part=label]");
	const showAll = page.getByRole("button", { name: "Mostra tutte le tappe" });
	const span = async (a: string, b: string) => apart(await pin(page, a), await pin(page, b));
	/** Le strade fra il mondo intero e il viaggio (livelli 2 e 3): da Tokyo non se n'è vista nessuna. */
	const between = () => maps.asked.flatMap((a) => (a.service === "base" && /\/[23]\/\d+\/\d+(?=\.pbf)/.exec(a.url)?.[0]) || []);

	await freeze(page);
	// Un doppio clic vale uno: il secondo colpo non salta il giro.
	await showAll.dblclick();
	await departed(page);
	await advance(page, 100);
	await expect.poll(() => span("Tokyo", "Osaka")).toBeLessThan(15);
	await expect(page.locator('[data-map-stop] [data-map-part=label][data-side="none"]')).toHaveCount(3);
	for (const name of await labels.all()) await expect(name).toBeHidden();
	// A metà strada, un passo alla volta: la libreria sceglie i riquadri quando disegna.
	for (let step = 0; step < 7; step++) {
		await advance(page, 400);
		await drawnAgain(page);
	}
	expect(between()).toEqual([]);

	// Il treno a metà della prima tratta, coi nomi dei suoi due capi e basta.
	await advance(page, 3600);
	await expect(page.locator("canvas[data-map-traveler=treno]")).toHaveCount(1);
	for (const place of ["Tokyo", "Kyoto"]) await expect(label(place)).toBeInViewport();
	await expect(label("Osaka")).toBeHidden();
	const small = await span("Kyoto", "Osaka");
	// La seconda, che nel viaggio intero è un puntino, da vicino: l'auto è un disco.
	await advance(page, 3700);
	await expect(traveler(page)).toHaveAttribute("data-map-traveler", "auto");
	await expect(traveler(page)).toBeInViewport();
	await expect.poll(() => span("Kyoto", "Osaka")).toBeGreaterThan(5 * small);
	for (const place of ["Kyoto", "Osaka"]) await expect(label(place)).toBeInViewport();
	await expect(label("Tokyo")).toBeHidden();

	// Premuto ancora, e di nuovo con un doppio clic: niente mondo, si va a tutto il viaggio.
	await showAll.dblclick();
	await expect(traveler(page)).toHaveCount(0);
	await advance(page, 3000);
	await still(page);
	await expect.poll(() => span("Tokyo", "Osaka")).toBeGreaterThan(60);
	for (const place of ["Tokyo", "Kyoto", "Osaka"]) await expect(button(page, place)).toBeInViewport();
	await expect(page.locator('[data-map-stop] [data-map-part=label]:not([data-side="none"])').first()).toBeVisible();
	// L'orizzonte, che si vedeva già scendendo: un riquadro suo, non un ritaglio di quello del mondo.
	await expect.poll(between).toContain("/3/7/2");
});

test("Coi voli il giro parte da casa: dal mondo si scende sul primo volo, e alla fine si vede il viaggio", async ({ page, account }) => {
	await installClock(page);
	await openStops(page, account, JAPAN, true);
	await expand(page);
	await rise(page);
	const dot = (place: string) => page.locator("[data-map-dot]").filter({ hasText: place });
	const showAll = page.getByRole("button", { name: "Mostra tutte le tappe" });
	const plane = page.locator("canvas[data-map-traveler=aereo]");
	const before = await pins(page, ["Tokyo", "Kyoto", "Osaka"]);
	for (const place of ["Roma", "Helsinki"]) await expect(dot(place)).not.toBeInViewport();

	await freeze(page);
	await showAll.click();
	await departed(page);
	// Alla fine della discesa dal mondo c'è già il primo volo, senza passare da tutto il viaggio.
	await advance(page, 4000);
	for (const place of ["Roma", "Helsinki"]) {
		await expect(dot(place)).not.toHaveAttribute("data-behind");
		await expect(dot(place)).toBeInViewport();
	}
	// Mezzo secondo fermi, e a metà strada: i nomi dei suoi due posti, e il Giappone è altrove.
	await advance(page, 200 + 500 + 1000);
	await expect(plane).toHaveCount(1);
	for (const place of ["Roma", "Helsinki"]) await expect(dot(place).locator("[data-map-part=label]")).toBeInViewport();
	for (const place of ["Tokyo", "Kyoto", "Osaka"]) await expect(button(page, place).locator("[data-map-part=label]")).toBeHidden();

	// Saltato il giro, si guarda il viaggio com'era prima: casa e lo scalo restano fuori.
	await advance(page, 1000);
	await showAll.click();
	await expect(traveler(page)).toHaveCount(0);
	await advance(page, 3000);
	await still(page);
	await expect.poll(async () => farthest(await pins(page, ["Tokyo", "Kyoto", "Osaka"]), before)).toBeLessThan(2);
	for (const place of ["Roma", "Helsinki"]) await expect(dot(place)).not.toBeInViewport();
	await release(page);
});

test.describe("su un telefono steso", () => {
	test.use({ viewport: { width: 844, height: 390 } });
	test("Steso: un viaggio largo riempie lo schermo, e nessun numero finisce sotto i bottoni tondi", async ({ page, account }) => {
		await openStops(page, account);
		await expand(page);
		await rise(page);
		const column = (await tilt(page).boundingBox())!.x;
		// Tokyo arriva vicino al bordo: è la larghezza a decidere, e la prova sta guardando il caso giusto.
		await expect.poll(async () => (await pin(page, "Tokyo")).x).toBeGreaterThan(column - 60);
		await still(page);
		for (const { x } of await pins(page, ["Tokyo", "Kyoto", "Osaka"])) expect(x + 14).toBeLessThan(column);
	});
});

test("Un dito la ferma, e resta inclinata; col destro si gira solo in 3D", async ({ page, account }) => {
	await installClock(page);
	await openStops(page, account);
	await expand(page);

	/** La direzione da Tokyo a Osaka, in gradi. */
	const heading = async () => {
		const [a, b] = await pins(page, ["Tokyo", "Osaka"]);
		return (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI;
	};
	const twist = async () => {
		await page.mouse.move(100, 180);
		await page.mouse.down({ button: "right" });
		await page.mouse.move(320, 180, { steps: 12 });
		await page.mouse.up({ button: "right" });
		await still(page);
	};

	const flat = await heading();
	await twist();
	await expect.poll(async () => Math.abs((await heading()) - flat)).toBeLessThan(0.5);

	await rise(page);
	await settleOn(page, "Tokyo");
	await freeze(page);
	await choose(page, "Kyoto");
	await departed(page);
	await advance(page, 3300);
	await expect(traveler(page)).toHaveAttribute("data-map-traveler", "treno");
	await page.mouse.move(100, 180);
	await page.mouse.down();
	await page.mouse.up();
	await expect(traveler(page)).toHaveCount(0);
	await still(page);
	await expect(paper(page)).toHaveCount(1);
	await expect(tilt(page)).toHaveAttribute("aria-pressed", "true");
	await expect(button(page, "Kyoto")).toHaveAttribute("data-chosen", /.*/);
	// Ferma: il tempo passa e nessuno riparte.
	const stopped = await pin(page, "Kyoto");
	await advance(page, 20_000);
	await expect(state(page)).toHaveAttribute("data-map-state", "still");
	expect(apart(await pin(page, "Kyoto"), stopped)).toBeLessThan(2);
	await release(page);

	// A orologio di nuovo vivo: si aspetta che il giro parta e poi che finisca da sé.
	await page.getByRole("button", { name: "Mostra tutte le tappe" }).click();
	await departed(page);
	await still(page);
	const tilted = await heading();
	await twist();
	await expect.poll(async () => Math.abs((await heading()) - tilted)).toBeGreaterThan(8);

	// Spento e subito trascinato: si raddrizza sotto il dito, e il dito la porta con sé.
	await freeze(page);
	await tilt(page).click();
	await departed(page);
	await advance(page, 400);
	await page.mouse.move(100, 180);
	await page.mouse.down();
	await page.mouse.move(130, 180, { steps: 4 });
	await expect(paper(page)).toHaveCount(0);
	await drawnAgain(page);
	const held = await pin(page, "Tokyo");
	await page.mouse.move(190, 180, { steps: 6 });
	await expect.poll(async () => Math.round((await pin(page, "Tokyo")).x - held.x)).toBe(60);
	await page.mouse.up();
});

test.describe("con il movimento ridotto", () => {
	test.use({ reducedMotion: "reduce" });

	test("Movimento ridotto: la mappa si inclina e si sposta senza muoversi", async ({ page, account }) => {
		await openStops(page, account);
		await expand(page);
		const places = ["Tokyo", "Kyoto", "Osaka"];
		const before = await pins(page, places);
		await page.evaluate(() => {
			const w = window as unknown as { __seen: string[] };
			w.__seen = [];
			const note = () => {
				const now = document.querySelector("[data-map-state]")?.getAttribute("data-map-state");
				if (now === "moving") w.__seen.push("moving");
				if (document.querySelector("[data-map-traveler]")) w.__seen.push("traveler");
			};
			new MutationObserver((records) => {
				// Anche un passaggio di stato durato meno di un giro: lo dice il valore di prima.
				for (const r of records) if (r.attributeName === "data-map-state" && r.oldValue === "moving") w.__seen.push("moving");
				note();
			}).observe(document.body, { attributes: true, attributeOldValue: true, attributeFilter: ["data-map-state", "data-map-traveler"], subtree: true, childList: true });
		});

		await rise(page);
		expect(farthest(await pins(page, places), before)).toBeGreaterThan(8);
		await choose(page, "Tokyo");
		await expect.poll(() => offCenter(page, "Tokyo")).toBeLessThan(40);
		await choose(page, "Kyoto");
		await expect.poll(() => offCenter(page, "Kyoto")).toBeLessThan(40);
		await expect(button(page, "Kyoto")).toHaveAttribute("data-chosen", /.*/);
		await page.getByRole("button", { name: "Mostra tutte le tappe" }).click();
		for (const place of places) await expect(button(page, place)).toBeInViewport();
		await expect.poll(async () => apart(await pin(page, "Tokyo"), await pin(page, "Osaka"))).toBeGreaterThan(60);
		await lower(page);
		await expect.poll(async () => farthest(await pins(page, places), before)).toBeLessThan(1);
		expect(await page.evaluate(() => (window as unknown as { __seen: string[] }).__seen)).toEqual([]);
	});
});

test("Il rilievo che non risponde: la mappa si inclina lo stesso, e lo dice; se poi arriva la frase se ne va", async ({ page, account, maps }) => {
	await page.clock.install();
	await openStops(page, account);
	await expand(page);
	const places = ["Tokyo", "Kyoto", "Osaka"];
	const before = await pins(page, places);
	maps.down.add("photos");

	await rise(page);
	const sentence = full(page).getByText("Il rilievo non risponde: per ora mancano i monti.");
	await expect(sentence).toBeInViewport();
	expect(farthest(await pins(page, places), before)).toBeGreaterThan(8);
	await expect.poll(() => painted(page)).toBeGreaterThan(20);

	maps.down.delete("photos");
	await lower(page);
	await expect(sentence).toHaveCount(0);
	const asked = relief(maps).length;
	// Riaccendendo si richiede. Stavolta la rete è lenta: prima la frase, poi i monti.
	let answer = () => {};
	maps.hold = new Promise<void>((resolve) => (answer = resolve));
	await rise(page);
	await expect.poll(() => relief(maps).length).toBeGreaterThan(asked);
	await page.clock.fastForward(13_000);
	await expect(sentence).toBeInViewport();
	answer();
	await expect(full(page).getByText("Con due dita la giri e la inclini")).toBeVisible();
	await expect(sentence).toHaveCount(0);
	expect(relief(maps).filter((a) => a.url.endsWith(".webp")).length).toBeGreaterThan(0);
});

test("La scheda grafica tolta e ridata col 3D acceso", async ({ page, account }) => {
	await openStops(page, account);
	await expand(page);
	await rise(page);
	/** Quanto si vede davvero: un antenato trasparente `toBeVisible()` non lo nota. */
	const shown = (target: Locator) =>
		target.evaluate((el) => {
			let value = 1;
			for (let at: Element | null = el; at; at = at.parentElement) value *= Number(getComputedStyle(at).opacity);
			return value;
		});
	const opacity = () => shown(page.locator(WORLD));
	await expect.poll(opacity).toBe(1);

	await page.locator(WORLD).evaluate((el) => {
		const lose = (el as HTMLCanvasElement).getContext("webgl2")!.getExtension("WEBGL_lose_context")!;
		(window as unknown as { __gpu: WEBGL_lose_context }).__gpu = lose;
		lose.loseContext();
	});
	await expect.poll(opacity).toBe(0);
	for (const place of ["Tokyo", "Kyoto", "Osaka"]) await expect(button(page, place)).toBeVisible();
	await choose(page, "Osaka");
	await expect(button(page, "Osaka")).toHaveAttribute("data-chosen", /.*/);
	await expect.poll(() => offCenter(page, "Osaka")).toBeLessThan(40);
	// I numeri si vedono mentre il fondo non c'è: si spegne la sola tela del mondo. Letto subito, o dopo 12
	// secondi l'app rinuncia al fondo, e i numeri tornano comunque.
	expect(await shown(button(page, "Osaka"))).toBe(1);

	await page.evaluate(() => (window as unknown as { __gpu: WEBGL_lose_context }).__gpu.restoreContext());
	await expect.poll(opacity).toBe(1);
	await still(page);
	await expect(tilt(page)).toHaveAttribute("aria-pressed", "true");
	await expect(paper(page)).toHaveCount(1);
	await expect.poll(() => painted(page)).toBeGreaterThan(20);
	await expect.poll(() => offCenter(page, "Osaka")).toBeLessThan(40);
});

test("Dietro il globo: il numero sparisce, e la tastiera ci arriva girando la mappa", async ({ page, account }) => {
	await openStops(page, account, FAR);
	await expand(page);
	await rise(page);
	await settleOn(page, "Tokyo");
	const other = button(page, "New York");
	await expect(other).toHaveAttribute("data-behind", /.*/);
	await expect(other).toHaveCSS("opacity", "0");
	await expect(other).toHaveCSS("pointer-events", "none");

	await button(page, "Tokyo").focus();
	await page.keyboard.press("Tab");
	await expect(other).toBeFocused();
	await expect(other).not.toHaveAttribute("data-behind");
	await expect(other).toHaveCSS("opacity", "1");
	await expect(other).toBeInViewport({ ratio: 1 });
	await expect(button(page, "Tokyo")).toHaveAttribute("data-chosen", /.*/);
	await expect(other).not.toHaveAttribute("data-chosen");
});

test("sul computer la mappa in 3D si usa accanto all'elenco, e stretta torna piatta @desktop", async ({ page, account }) => {
	await installClock(page);
	await openStops(page, account);
	await still(page);
	await rise(page);
	await expect.poll(() => painted(page)).toBeGreaterThan(20);
	await rows(page).filter({ hasText: "Tokyo" }).click();
	await expect(button(page, "Tokyo")).toHaveAttribute("data-chosen", /.*/);
	await still(page);

	await freeze(page);
	await rows(page).filter({ hasText: "Kyoto" }).click();
	await departed(page);
	await advance(page, 3300);
	await expect(page.locator("canvas[data-map-traveler]")).toHaveAttribute("data-map-traveler", "treno");
	await advance(page, 20_000);
	await still(page);
	await expect(traveler(page)).toHaveCount(0);
	await expect(button(page, "Kyoto")).toHaveAttribute("data-chosen", /.*/);
	await release(page);

	await page.setViewportSize({ width: 1000, height: 900 });
	await expect(paper(page)).toHaveCount(0);
	await expect.poll(() => flatRoad(page)).not.toBe("");
	await page.setViewportSize({ width: 1440, height: 900 });
	await expect(tilt(page)).toHaveAttribute("aria-pressed", "false");
	await expect(paper(page)).toHaveCount(0);
});
