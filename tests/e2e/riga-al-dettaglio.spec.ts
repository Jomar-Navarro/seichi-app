import type { Page, Route } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic } from "./support/seed";

/**
 * Il viaggio dalla riga al dettaglio (29d, #282): toccata la riga di un conto o
 * di un obiettivo, nome e cifra si staccano dalla riga e volano verso la testata
 * del dettaglio; il ritorno rifà la strada. Ogni scenario custodisce un difetto
 * che il viaggio ha avuto o potrebbe avere (vedi sopra ciascuno).
 *
 * Come si misura: un ciclo `requestAnimationFrame` DENTRO la pagina (nel test va
 * bene; è il codice dell'app che non lo usa, movimento.md n. 7) registra a ogni
 * fotogramma se lo strato `[data-journey-layer]` c'è e dove sta la copia del
 * nome. Si giudica dopo, sui fotogrammi: un'attesa a tempo mancherebbe una corsa
 * di 400 ms. Una registrazione che non ha visto lo strato fa fallire lo scenario
 * che se lo aspetta (lezione 2). Le posizioni si confrontano con tolleranza
 * (lezione 11).
 *
 * La suite gira col movimento ridotto: questi scenari lo tolgono, tranne il 6.
 *
 * Controprove (mutazione temporanea di `journey-motion.ts`, poi ripristinata):
 *   c1 · togliere l'ascolto di `navigate` (e di `popstate`): cadono 4 e 5;
 *   c2 · `shown()` sempre vera per un elemento collegato: qui non cade niente, il difetto c'è solo sul server di sviluppo
 *        (`fase-29d-dalla-riga-al-dettaglio`);
 *   c3 · togliere `prefersReducedMotion()` dall'andata: cade il 6;
 *   c4 · togliere il controllo della lista accanto: cade il 7;
 *   c5 · far partire il volo solo quando compare la testata: cade il 2;
 *   c6 · togliere `forgetDeparture()` da `AccountDetailClient`: cade l'11;
 *   c7 · `duration` a 1 in `play()`, la copia salta alla meta: cadono 1, 3, 4, 5, 10 e 11;
 *   (9 non ha una mutazione: è rosso finché l'app non chiude il viaggio quando
 *   si lascia la pagina per un'altra voce della barra).
 */

test.use({ reducedMotion: "no-preference" });

type Held = { seen: Promise<void>; release: () => void };

/** Trattiene la risposta RSC del tocco su `path` (idea di `scheletro-dettaglio.spec.ts`). */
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

type Sample = { t: number; layer: boolean; top: number | null };
type Recording = { samples: Sample[]; mark: number | null };

/** Avvia la registrazione dei fotogrammi; `name` è il testo della copia da seguire. */
async function startRecording(page: Page, name: string) {
	await page.evaluate((name) => {
		const w = window as unknown as { __rec?: { on: boolean; t0: number; mark: number | null; samples: Sample[] } };
		const rec = { on: true, t0: performance.now(), mark: null as number | null, samples: [] as Sample[] };
		w.__rec = rec;
		const tick = () => {
			if (!rec.on) return;
			const layer = document.querySelector("[data-journey-layer]");
			let top: number | null = null;
			if (layer) {
				const copy = [...layer.children].find((c) => c.textContent?.includes(name));
				if (copy) top = copy.getBoundingClientRect().top;
			}
			rec.samples.push({ t: performance.now() - rec.t0, layer: layer !== null, top });
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
	}, name);
}

/** Segna l'istante del gesto, un attimo prima di farlo. */
async function mark(page: Page) {
	await page.evaluate(() => {
		const rec = (window as unknown as { __rec: { t0: number; mark: number | null } }).__rec;
		rec.mark = performance.now() - rec.t0;
	});
}

/**
 * Segna l'istante del PROSSIMO click, preso dentro la pagina: `click()` di
 * Playwright prima controlla, scorre e aspetta, e quei ms non sono del viaggio.
 */
async function markNextClick(page: Page) {
	await page.evaluate(() => {
		const rec = (window as unknown as { __rec: { t0: number; mark: number | null } }).__rec;
		document.addEventListener(
			"click",
			() => {
				rec.mark = performance.now() - rec.t0;
			},
			{ capture: true, once: true },
		);
	});
}

async function stopRecording(page: Page): Promise<Recording> {
	return page.evaluate(() => {
		const rec = (window as unknown as { __rec: { on: boolean; mark: number | null; samples: Sample[] } }).__rec;
		rec.on = false;
		return { samples: rec.samples, mark: rec.mark };
	});
}

/** I fotogrammi visti finora, senza fermare la registrazione. */
const recorded = (page: Page) => page.evaluate(() => (window as unknown as { __rec: { samples: Sample[] } }).__rec.samples);

const seenLayer = (r: Recording) => r.samples.some((s) => s.layer);

async function waitLayerGone(page: Page) {
	await page.waitForFunction(() => document.querySelector("[data-journey-layer]") === null, undefined, { timeout: 8000 });
}

/** Lo stato finale pulito: niente strato, niente segno a opacità 0, la testata a opacità 1. */
async function expectClean(page: Page, what: string) {
	await waitLayerGone(page);
	const state = await page.evaluate(() => {
		const marked = [...document.querySelectorAll<HTMLElement>("[data-journey-source], [data-journey-target]")];
		return {
			layers: document.querySelectorAll("[data-journey-layer]").length,
			hidden: marked.filter((el) => el.style.opacity === "0" || getComputedStyle(el).opacity === "0").length,
			inline: marked.filter((el) => el.style.opacity !== "").length,
		};
	});
	expect(state.layers, `${what}: niente strato`).toBe(0);
	expect(state.hidden, `${what}: nessun elemento con segni a opacità 0`).toBe(0);
	expect(state.inline, `${what}: nessuno stile inline di opacità`).toBe(0);
}

async function expectHeadingShown(page: Page, name: string) {
	// La testata resta a opacità 0 finché le copie non atterrano.
	await waitLayerGone(page);
	const h1 = page.getByRole("heading", { level: 1, name });
	await expect(h1).toBeVisible();
	// Con i tentativi: lo scheletro che diventa pagina sostituisce l'h1 fra una
	// misura e l'altra (visto: un elemento staccato dà un'opacità vuota).
	await expect(h1, "l'h1 è a opacità 1").toHaveCSS("opacity", "1");
	await expect
		.poll(() => h1.evaluate((el) => (el as HTMLElement).style.opacity), { message: "l'h1 non ha stile inline di opacità" })
		.toBe("");
}

async function rowName(page: Page, id: string) {
	const el = page.locator(`[data-journey-source="name"][data-journey-id="${id}"]`).filter({ visible: true }).first();
	const b = await el.boundingBox();
	if (!b) throw new Error("la riga non ha un rettangolo");
	return { el, top: b.y };
}

async function headTop(page: Page) {
	await page.evaluate(() => document.fonts.ready);
	// Con i tentativi: l'h1 può essere sostituito (scheletro → pagina) proprio ora.
	let top = 0;
	await expect
		.poll(async () => {
			const b = await page.locator("h1").filter({ visible: true }).first().boundingBox({ timeout: 1000 }).catch(() => null);
			if (b) top = b.y;
			return b !== null;
		}, { message: "la testata ha un rettangolo" })
		.toBe(true);
	return top;
}

/**
 * Il fotogramma a metà del volo. ⚠️ Non della vita dello strato (#389): arrivata, la copia può aspettare ferma che la
 * pagina sia pronta, e la metà del tempo cadeva a volo già finito. Una copia che salta alla meta non ne ha nessuno.
 */
function middle(r: Recording): Sample {
	const live = r.samples.filter((s) => s.layer && s.top !== null);
	expect(live.length, "la registrazione ha visto la copia del nome").toBeGreaterThan(2);
	const ends = [live[0].top!, live[live.length - 1].top!];
	const flying = live.filter((s) => ends.every((end) => Math.abs(s.top! - end) > 1));
	expect(flying.length, "ci sono fotogrammi con la copia per strada").toBeGreaterThan(0);
	return flying[Math.floor(flying.length / 2)];
}

// ── andata ─────────────────────────────────────────────────────────────────

/**
 * Difetto custodito: copie che restano a metà strada, la testata che resta a
 * opacità 0, un segno rimasto nascosto dopo l'arrivo.
 */
async function outward(page: Page, path: string, linkName: RegExp, name: string, id: string, already = false) {
	if (!already) await open(page, path);
	await page.waitForLoadState("networkidle");
	await page.evaluate(() => document.fonts.ready);
	const row = await rowName(page, id);
	await startRecording(page, name);
	await page.getByRole("link", { name: linkName }).click();
	await page.waitForURL(`**${path}/${id}`);
	await expectHeadingShown(page, name);
	await waitLayerGone(page);
	const head = await headTop(page);
	const rec = await stopRecording(page);
	expect(seenLayer(rec), "lo strato è comparso (non è un verde vuoto)").toBe(true);
	expect(head, "la testata sta sopra la riga").toBeLessThan(row.top);
	const m = middle(rec);
	expect(m.top!, "a metà corsa la copia sta sotto la riga di partenza").toBeLessThan(row.top - 1);
	expect(m.top!, "a metà corsa la copia sta sopra la testata").toBeGreaterThan(head + 1);
	await expectClean(page, "dopo l'arrivo");
	await expectHeadingShown(page, name);
}

test("1 · andata di un conto: a metà strada la copia sta fra riga e testata, alla fine tutto è pulito", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await outward(page, "/conti", /Conto principale/, "Conto principale", s.accounts.principale);
});

/**
 * Difetto custodito (commento di `shown()`): Next tiene montato il dettaglio già
 * visto, nascosto con `display: none`; alla seconda andata la sua testata è già
 * nel DOM, misura zero, e le copie volavano nell'angolo in alto a sinistra.
 */
test("10 · seconda andata allo stesso conto: la testata nascosta del giro prima non è la meta", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await outward(page, "/conti", /Conto principale/, "Conto principale", s.accounts.principale);
	await page.goBack();
	await page.waitForURL("**/conti");
	await waitLayerGone(page);
	await outward(page, "/conti", /Conto principale/, "Conto principale", s.accounts.principale, true);
});

test("8 · andata di un obiettivo: come per il conto", async ({ page, account }) => {
	const s = await seedBasic(account);
	await insertMovements(account, [{ type: "risparmio", amount: 150, account_id: s.accounts.principale, category_id: s.cat("Vacanza") }]);
	await login(page, account);
	await outward(page, "/risparmi", /Vacanza/, "Vacanza", s.cat("Vacanza"));
});

/**
 * Difetto custodito: il viaggio che aspetta la pagina per partire. Al tocco,
 * mentre il server non ha ancora risposto, la copia deve già muoversi.
 *
 * ⚠️ Senza cronometro (#389): «20 px entro 250 ms» misurava la macchina, e in CI bastava una pausa per farlo cadere.
 * Si toglie invece ciò che il volo potrebbe aspettare, scheletro compreso, che arriva col prefetch.
 */
test("2 · il volo parte al tocco, prima che il server risponda", async ({ page, account }) => {
	const s = await seedBasic(account);
	const path = `/conti/${s.accounts.principale}`;
	await login(page, account);
	await page.route((url) => url.pathname === path, (route) => (route.request().headers()["next-router-prefetch"] ? route.fulfill({ status: 503 }) : route.fallback()));
	await open(page, "/conti");
	await page.waitForLoadState("networkidle");
	await page.evaluate(() => document.fonts.ready);
	const row = await rowName(page, s.accounts.principale);
	const held = await hold(page, path);
	await startRecording(page, "Conto principale");
	// La risposta resta ferma finché la copia non è salita.
	try {
		await page.getByRole("link", { name: /Conto principale/ }).click();
		await held.seen;
		await expect
			.poll(async () => row.top - Math.min(row.top, ...(await recorded(page)).flatMap((s) => s.top ?? [])), { message: "di quanto si è alzata la copia, con la risposta trattenuta" })
			.toBeGreaterThanOrEqual(20);
		await expect(page.locator(`h1[data-journey-id="${s.accounts.principale}"]`), "la testata non c'è ancora").toHaveCount(0);
	} finally {
		held.release();
	}
	await expectHeadingShown(page, "Conto principale");
	await expectClean(page, "dopo l'arrivo");
});

// ── ritorno ────────────────────────────────────────────────────────────────

async function arrive(page: Page, id: string) {
	await open(page, "/conti");
	await page.waitForLoadState("networkidle");
	await page.evaluate(() => document.fonts.ready);
	const row = await rowName(page, id);
	await page.getByRole("link", { name: /Conto principale/ }).click();
	await page.waitForURL(`**/conti/${id}`);
	await expectHeadingShown(page, "Conto principale");
	await expectClean(page, "dopo l'arrivo");
	return row;
}

async function expectReturned(page: Page, rec: Recording, rowTop: number, id: string) {
	expect(seenLayer(rec), "lo strato del ritorno è comparso (non è un verde vuoto)").toBe(true);
	const live = rec.samples.filter((s) => s.top !== null);
	expect(live.length, "ci sono fotogrammi con la copia").toBeGreaterThan(2);
	const first = live[0].top!;
	const last = live[live.length - 1].top!;
	expect(last, `la copia scende verso la riga (da ${first.toFixed(0)} a ${last.toFixed(0)})`).toBeGreaterThan(first + 20);
	const m = middle(rec);
	expect(m.top!, "a metà la copia sta sotto la testata").toBeGreaterThan(first + 1);
	expect(m.top!, "a metà la copia sta sopra la riga").toBeLessThan(rowTop - 1);
	await expectClean(page, "dopo il ritorno");
	expect(new URL(page.url()).pathname).toBe("/conti");
	const back = await rowName(page, id);
	expect(Math.abs(back.top - rowTop), "la riga è tornata dov'era").toBeLessThanOrEqual(3);
	expect(await back.el.evaluate((el) => getComputedStyle(el).opacity), "la riga è visibile al suo posto").toBe("1");
}

/** Difetto custodito: il ritorno dalla freccia che non rifà la strada, o che lascia la riga nascosta. */
test("3 · ritorno dalla freccia: la copia scende alla riga e la riga ricompare", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	const row = await arrive(page, s.accounts.principale);
	await startRecording(page, "Conto principale");
	await page.getByRole("link", { name: "Indietro" }).filter({ visible: true }).click();
	await page.waitForURL("**/conti");
	await waitLayerGone(page);
	const rec = await stopRecording(page);
	await expectReturned(page, rec, row.top, s.accounts.principale);
});

/**
 * Difetto custodito: Next 16 risponde già all'evento `navigate`, e al `popstate`
 * la testata non c'è più (storia in `journey-motion.ts`): il ritorno dopo
 * l'arrivo non partiva.
 */
test("5 · Indietro del sistema dopo l'arrivo: il ritorno c'è e atterra sulla riga", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	const row = await arrive(page, s.accounts.principale);
	await startRecording(page, "Conto principale");
	await page.goBack();
	await page.waitForURL("**/conti");
	await waitLayerGone(page);
	const rec = await stopRecording(page);
	await expectReturned(page, rec, row.top, s.accounts.principale);
});

/**
 * Difetto custodito (revisione della PR): archiviato dal dettaglio, il conto non
 * ha più una riga fra gli attivi, ma la partenza era ancora in memoria. La
 * freccia rifaceva la strada verso il posto vecchio, e le copie restavano sospese
 * sulla lista per un secondo e mezzo, fino alla resa.
 */
test("11 · conto archiviato dal dettaglio: la freccia non rifà la strada", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	// Dall'andata vera: la registrazione ha visto lo strato, il ritorno no.
	await outward(page, "/conti", /Revolut/, "Revolut", s.accounts.revolut);

	await page.getByRole("button", { name: "Modifica", exact: true }).click();
	const sheet = page.getByRole("dialog", { name: "Modifica conto" });
	await sheet.getByRole("button", { name: /Archivia il conto/ }).click();
	await sheet.getByRole("button", { name: "Archivia il conto", exact: true }).click();
	await expect(sheet).toHaveCount(0);
	await expect(page.getByText("Archiviato: fuori dal saldo.")).toBeVisible();

	await startRecording(page, "Revolut");
	await page.getByRole("link", { name: "Indietro" }).filter({ visible: true }).click();
	await page.waitForURL("**/conti");
	await page.getByRole("region", { name: "Archiviati" }).waitFor();
	await page.waitForLoadState("networkidle");
	const rec = await stopRecording(page);
	expect(rec.samples.length, "la registrazione ha girato (non è un verde vuoto)").toBeGreaterThan(5);
	expect(seenLayer(rec), "nessuno strato: il conto archiviato non ha una riga a cui tornare").toBe(false);
	await expectClean(page, "dopo il ritorno");
});

/**
 * Difetto custodito: l'inversione a metà andata che salta a un estremo (la copia
 * che riparte dalla riga o dalla testata invece che da dov'è).
 */
test("4 · Indietro del sistema a metà andata: il volo si inverte da dov'è", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/conti");
	await page.waitForLoadState("networkidle");
	await page.evaluate(() => document.fonts.ready);
	const row = await rowName(page, s.accounts.principale);
	const held = await hold(page, `/conti/${s.accounts.principale}`);
	await startRecording(page, "Conto principale");
	await page.getByRole("link", { name: /Conto principale/ }).click();
	await held.seen;
	await page.waitForFunction(
		(top) => {
			const s = (window as unknown as { __rec: { samples: Sample[] } }).__rec.samples;
			const last = s[s.length - 1];
			return last?.top != null && last.top < top - 40;
		},
		row.top,
	);
	await mark(page);
	await page.goBack();
	try {
		await page.waitForURL("**/conti");
		await waitLayerGone(page);
	} finally {
		held.release();
	}
	const rec = await stopRecording(page);
	expect(seenLayer(rec), "lo strato è comparso (non è un verde vuoto)").toBe(true);
	const live = rec.samples.filter((s) => s.top !== null);
	const turned = live.filter((s) => s.t >= rec.mark!);
	expect(turned.length, "ci sono fotogrammi dopo l'inversione").toBeGreaterThan(1);
	// Il punto di svolta è il fotogramma più alto: lì la velocità è quasi zero, e
	// uno scatto a un estremo (la riga o la testata) sarebbe il passo subito prima
	// o subito dopo. Altrove il passo è la velocità del volo (misurati fino a 35 px
	// su un fotogramma lento), che non dice niente dell'inversione.
	const lowestIndex = live.reduce((best, s, i) => (s.top! < live[best].top! ? i : best), 0);
	let jump = 0;
	for (let i = Math.max(1, lowestIndex - 1); i <= Math.min(live.length - 1, lowestIndex + 2); i++) {
		jump = Math.max(jump, Math.abs(live[i].top! - live[i - 1].top!));
	}
	expect(jump, `nessun salto fra due fotogrammi (massimo ${jump.toFixed(1)} px)`).toBeLessThan(30);
	const lowest = Math.min(...live.map((s) => s.top!));
	expect(lowest, "la copia si era alzata prima dell'inversione").toBeLessThan(row.top - 40);
	expect(Math.max(...turned.map((s) => s.top!)), "dopo l'inversione scende").toBeGreaterThan(lowest + 5);
	await expectClean(page, "dopo l'inversione");
	expect(new URL(page.url()).pathname).toBe("/conti");
});

// ── dove non si viaggia ────────────────────────────────────────────────────

/** Difetto custodito: il viaggio che parte anche con il movimento ridotto. */
test.describe("movimento ridotto", () => {
	test.use({ reducedMotion: "reduce" });

	test("6 · con il movimento ridotto lo strato non compare mai", async ({ page, account }) => {
		const s = await seedBasic(account);
		await login(page, account);
		await open(page, "/conti");
		await page.waitForLoadState("networkidle");
		await startRecording(page, "Conto principale");
		await page.getByRole("link", { name: /Conto principale/ }).click();
		await page.waitForURL(`**/conti/${s.accounts.principale}`);
		await expectHeadingShown(page, "Conto principale");
		await page.waitForTimeout(600);
		const rec = await stopRecording(page);
		expect(rec.samples.length, "la registrazione ha guardato (non è un verde vuoto)").toBeGreaterThan(10);
		expect(seenLayer(rec), "nessuno strato").toBe(false);
		await expectClean(page, "con il movimento ridotto");
	});
});

/** Difetto custodito: dalla lista accanto alla pagina (da 1280) le copie volavano via dalla lista. */
test("7 · @desktop da 1280 la riga della lista accanto apre il conto senza strato", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/conti");
	const rail = page.getByRole("navigation", { name: "Conti" });
	await expect(rail).toBeVisible();
	await page.evaluate(() => document.fonts.ready);
	// L'altro conto: il primo è già quello aperto a destra.
	const shown = (await rail.locator('a[href^="/conti/"]').first().innerText()).startsWith("Revolut") ? "Revolut" : "Conto principale";
	const [other, otherId] = shown === "Revolut" ? ["Conto principale", s.accounts.principale] : ["Revolut", s.accounts.revolut];
	await startRecording(page, other);
	await rail.getByRole("link", { name: new RegExp(other) }).click();
	await page.waitForURL(`**/conti/${otherId}`);
	await expect(page.getByRole("heading", { level: 1, name: other })).toBeVisible();
	await page.waitForTimeout(600);
	const rec = await stopRecording(page);
	expect(rec.samples.length, "la registrazione ha guardato (non è un verde vuoto)").toBeGreaterThan(10);
	expect(seenLayer(rec), "nessuno strato dalla lista accanto").toBe(false);
	await expectClean(page, "dalla lista accanto");
});

// ── uscire dal viaggio ─────────────────────────────────────────────────────

/**
 * Difetto custodito: lasciare il dettaglio per un'altra voce della barra in basso
 * a metà andata lasciava le copie sospese (fino a 1,5 s) e la riga nascosta.
 */
test("9 · una voce della barra in basso durante l'andata chiude il viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	await login(page, account);
	await open(page, "/conti");
	await page.waitForLoadState("networkidle");
	await page.evaluate(() => document.fonts.ready);
	const held = await hold(page, `/conti/${s.accounts.principale}`);
	await startRecording(page, "Conto principale");
	await page.getByRole("link", { name: /Conto principale/ }).click();
	await held.seen;
	await page.waitForFunction(() => document.querySelector("[data-journey-layer]") !== null);
	await markNextClick(page);
	await page.getByRole("link", { name: "Movimenti" }).filter({ visible: true }).first().click();
	await page.waitForTimeout(450);
	const rec = await stopRecording(page);
	const state = await page.evaluate(() => ({
		layers: document.querySelectorAll("[data-journey-layer]").length,
		hidden: [...document.querySelectorAll<HTMLElement>("[data-journey-source], [data-journey-target]")].filter((el) => el.style.opacity === "0").length,
	}));
	held.release();
	expect(seenLayer(rec), "lo strato c'era prima del tocco sulla barra (non è un verde vuoto)").toBe(true);
	const afterTap = rec.samples.filter((s) => s.t >= rec.mark!);
	const lastWithLayer = [...afterTap].reverse().find((s) => s.layer);
	const lingered = lastWithLayer ? lastWithLayer.t - rec.mark! : 0;
	expect(lingered, `lo strato resta ${lingered.toFixed(0)} ms dopo il tocco sulla barra (massimo 300)`).toBeLessThanOrEqual(300);
	expect(state.layers, "nessuno strato 450 ms dopo il tocco").toBe(0);
	expect(state.hidden, "nessun elemento segnato a opacità 0").toBe(0);
});
