import type { Page, Route } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * La risposta al tocco (#279): la barra, i bottoni e l'ingresso della pagina.
 *
 * Si misurano posizioni e stati, mai scatti a metà corsa: un'animazione dura
 * meno di un fotogramma di ritardo del browser di prova.
 *
 * Il resto della suite gira col movimento ridotto (#280); questi scenari no.
 */
test.use({ reducedMotion: "no-preference" });

/**
 * Le navigazioni del browser ferme finché non si chiama `release()`: è il tempo
 * in cui il server lavora, e in cui prima non cambiava niente. I prelievi in
 * anticipo (`next-router-prefetch`) passano: non sono la navigazione.
 */
async function holdNavigations(page: Page) {
	const waiting: Route[] = [];
	let released = false;
	await page.route("**/*", async (route) => {
		const headers = route.request().headers();
		if (released || headers.rsc === undefined || headers["next-router-prefetch"] !== undefined) return route.fallback();
		waiting.push(route);
	});
	return {
		waiting: () => waiting.length,
		release: async () => {
			released = true;
			await Promise.all(waiting.map((route) => route.fallback().catch(() => {})));
		},
	};
}

/** Dove sta il ciottolo della barra che si vede, in voci: gli estremi e se è acceso. */
function pebble(page: Page) {
	return page.evaluate(() => {
		const root = [...document.querySelectorAll<HTMLElement>("nav [data-pebble]")].find((e) => e.checkVisibility());
		if (!root) throw new Error("nessun ciottolo a schermo");
		const track = root.getBoundingClientRect();
		const [start, end] = [...root.children].map((piece) => piece.getBoundingClientRect());
		const vertical = root.parentElement!.matches(".flex-col");
		const at = (r: DOMRect) => (vertical ? (r.top - track.top) / r.height : (r.left - track.left) / r.width);
		return { start: +at(start).toFixed(2), end: +at(end).toFixed(2), lit: getComputedStyle(root).opacity === "1" };
	});
}

const still = (index: number) => ({ start: index, end: index, lit: true });

type Recorded = { text: string; title: boolean; pebble: boolean; moves: boolean };

/** Ogni `element.animate()` della pagina, da qui in poi: che cosa muove e su chi. */
async function recordAnimations(page: Page) {
	await page.addInitScript(() => {
		const calls: Recorded[] = [];
		(window as unknown as { __animations: typeof calls }).__animations = calls;
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (keyframes, options) {
			const names = Array.isArray(keyframes) ? Object.keys(keyframes[0] ?? {}) : Object.keys(keyframes ?? {});
			calls.push({
				text: this.textContent ?? "",
				title: this.querySelector("h1") !== null || this.tagName === "H1",
				pebble: this.closest("[data-pebble]") !== null,
				moves: names.some((name) => ["transform", "translate", "scale"].includes(name)),
			});
			return animate.call(this, keyframes, options);
		};
	});
	return () =>
		page.evaluate(() => {
			const w = window as unknown as { __animations: Recorded[] };
			return w.__animations.splice(0);
		});
}

const bar = (page: Page) => page.getByRole("navigation", { name: "Navigazione principale" }).filter({ visible: true });

/**
 * ⚠️ Il difetto che custodisce: la voce si accendeva solo a pagina arrivata.
 * Finché il server non rispondeva, toccando la barra non cambiava niente.
 *
 * Controprova: `lit` che legge solo il percorso, in `useNavTarget`.
 */
test("la voce toccata si accende prima che il server risponda", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	expect(await pebble(page), "in partenza, su Home").toEqual(still(0));

	const held = await holdNavigations(page);
	await bar(page).getByRole("link", { name: "Conti" }).click();

	await expect.poll(() => pebble(page), { message: "il ciottolo su Conti" }).toEqual(still(3));
	await expect(bar(page).getByRole("link", { name: "Conti" })).toHaveCSS("font-weight", "600");
	// Tutto questo con la pagina ancora ferma su Home: o il server ha già risposto, e la prova non dice niente.
	expect(held.waiting(), "la navigazione è trattenuta").toBeGreaterThan(0);
	await expect(page).toHaveURL(/\/\?conto=$/);
	// La pagina aperta resta quella vera, per chi la legge con uno screen reader.
	await expect(bar(page).getByRole("link", { name: "Home" })).toHaveAttribute("aria-current", "page");
	await expect(bar(page).getByRole("link", { name: "Conti" })).not.toHaveAttribute("aria-current", "page");

	await held.release();
	await expect(page).toHaveURL(/\/conti/);
	await expect(bar(page).getByRole("link", { name: "Conti" })).toHaveAttribute("aria-current", "page");
	expect(await pebble(page), "e il ciottolo non si è più mosso").toEqual(still(3));
});

/**
 * Un secondo tocco a metà corsa: riparte da dove si trova. Con una curva a
 * durata fissa, o ripartendo dalla voce di prima, il ciottolo salta.
 *
 * Controprova: in `Pebble`, partire sempre da `from` invece che da `edgesNow`.
 */
test("toccando un'altra voce a metà corsa il ciottolo non salta", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	const held = await holdNavigations(page);

	// Al rallentatore, e tutto dentro la pagina: il secondo tocco parte a un punto
	// preciso della corsa, per quanto sia veloce la macchina.
	const SLOW = 0.1;
	const path = await page.evaluate(async (slow) => {
		const root = [...document.querySelectorAll<HTMLElement>("nav [data-pebble]")].find((e) => e.checkVisibility())!;
		const tap = async (href: string) => {
			root.closest("nav")!.querySelector<HTMLElement>(`a[href="${href}"]`)!.click();
			// React disegna la scelta in un microtask: prima, l'animazione nuova non c'è.
			await Promise.resolve();
			for (const animation of root.getAnimations({ subtree: true })) animation.playbackRate = slow;
		};
		const at = () => {
			const left = root.getBoundingClientRect().left;
			const [start, end] = [...root.children].map((p) => p.getBoundingClientRect());
			return { start: (start.left - left) / start.width, end: (end.left - left) / end.width };
		};
		const frame = () => new Promise((r) => requestAnimationFrame(r));
		const until = async (done: () => boolean) => {
			while (!done()) await frame();
		};
		await tap("/risparmi");
		await until(() => at().end > 1.5);
		const turn = at();
		await tap("/transazioni");
		const seen = [{ t: performance.now(), ...at() }];
		while (performance.now() - seen[0].t < 800) {
			await frame();
			seen.push({ t: performance.now(), ...at() });
		}
		for (const animation of root.getAnimations({ subtree: true })) animation.finish();
		return { turn, seen };
	}, SLOW);

	const { turn, seen } = path;
	expect(turn.end, "il secondo tocco è arrivato a metà corsa").toBeLessThan(3.9);
	expect(Math.abs(seen[0].start - turn.start), "il bordo dietro riparte da dov'era").toBeLessThan(0.05);
	expect(Math.abs(seen[0].end - turn.end), "e quello davanti anche").toBeLessThan(0.05);
	// Nessun fotogramma si allontana dal precedente più di quanto la molla possa
	// fare in quel tempo: 4 voci in 0,27 secondi, al massimo circa 35 voci al secondo.
	for (let i = 1; i < seen.length; i++) {
		const seconds = Math.max(seen[i].t - seen[i - 1].t, 17) / 1000;
		for (const edge of ["start", "end"] as const) {
			expect(Math.abs(seen[i][edge] - seen[i - 1][edge]), `fotogramma ${i}, ${edge}`).toBeLessThan(35 * SLOW * seconds + 0.03);
		}
	}
	await expect.poll(() => pebble(page), { message: "e si ferma su Movimenti" }).toEqual(still(1));
	await held.release();
	await expect(page).toHaveURL(/\/transazioni/);
	expect(await pebble(page)).toEqual(still(1));
});

/**
 * La barra laterale: lo stesso ciottolo in verticale.
 */
test("@desktop anche nella barra laterale la voce si accende al tocco", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	const held = await holdNavigations(page);
	await bar(page).getByRole("link", { name: "Investimenti" }).click();
	// 4,5 e non 4: Investimenti è la prima voce del secondo gruppo, e la linea fra
	// i due occupa mezzo passo (#295). Il ciottolo si misura in voci.
	await expect.poll(() => pebble(page)).toEqual(still(4.5));
	expect(held.waiting()).toBeGreaterThan(0);
	await expect(page).toHaveURL(/\/\?conto=$/);
	await held.release();
	await expect(page).toHaveURL(/\/investimenti/);
});

/**
 * La pagina nuova prende corpo dopo un tocco, e solo allora.
 *
 * ⚠️ I due «mai» sono la ragione per cui l'ingresso non è un'animazione CSS:
 * all'apertura dell'app nessuno l'ha chiesta, e tornando indietro su iOS si
 * sommerebbe a quella del gesto.
 *
 * Controprova: togliere dal template il controllo su `lastNavigation()`.
 */
test("la pagina entra dopo un tocco, non all'apertura e non tornando indietro", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	const animations = await recordAnimations(page);
	const entered = async () => (await animations()).filter((a) => !a.pebble);

	await open(page, "/?conto=");
	expect(await entered(), "all'apertura").toEqual([]);

	await bar(page).getByRole("link", { name: "Obiettivi" }).click();
	await expect(page.getByRole("heading", { level: 1, name: "Obiettivi" })).toBeVisible();
	// Anche i dati, non solo il titolo: quelli che arrivano a metà ingresso entrano, e
	// letti dopo l'Indietro sembrerebbero suoi.
	await expect(page.getByText("Vacanza")).toBeVisible();
	const forward = await entered();
	expect(forward.length, "dopo un tocco").toBeGreaterThan(0);
	expect(forward.every((a) => a.moves && !a.title), "si muove il contenuto, il titolo c'è da subito").toBe(true);

	await page.goBack();
	await expect(page).toHaveURL(/\/\?conto=$/);
	await expect.poll(() => pebble(page)).toEqual(still(0));
	expect(await entered(), "tornando indietro").toEqual([]);
});

/**
 * Chi arriva a metà ingresso prosegue l'ingresso.
 *
 * ⚠️ Il difetto che custodisce: si animavano i nodi dello scheletro, e in Conti
 * il contenuto vero, arrivato un attimo dopo, compariva di colpo.
 *
 * Quando arrivano i dati lo decide il server, e qui non si può comandare: al loro
 * posto arriva un nodo della prova. L'orologio della pagina è fermo, quindi è
 * sempre dentro i 300 ms.
 *
 * Controprova: togliere il `MutationObserver` dal template; per il pannello,
 * togliere da `belowTitle()` il salto degli elementi `fixed`.
 */
test("chi arriva durante l'ingresso entra anche lui, chi arriva dopo no", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	const animations = await recordAnimations(page);
	await page.clock.install();
	await open(page, "/?conto=");
	await page.clock.pauseAt(new Date(Date.now() + 60_000));
	await bar(page).getByRole("link", { name: "Conti" }).click();
	const heading = page.getByRole("heading", { level: 1, name: "Conti" });
	await expect(heading).toBeVisible();

	const arrive = (text: string, position = "static") =>
		heading.evaluate(
			(h1, [t, p]) => {
				const node = document.createElement("p");
				node.textContent = t;
				node.style.position = p;
				h1.parentElement!.after(node);
			},
			[text, position],
		);
	const entered = async (text: string) => (await animations()).filter((a) => a.text === text).length;

	await arrive("arrivato a metà");
	expect(await entered("arrivato a metà")).toBe(1);

	// Un pannello aperto adesso non è contenuto che arriva: ha il suo movimento.
	await arrive("pannello", "fixed");
	expect(await entered("pannello")).toBe(0);

	await page.clock.runFor(400);
	await arrive("arrivato dopo");
	expect(await entered("arrivato dopo")).toBe(0);
	await page.clock.resume();
});

/**
 * Sotto il dito un bottone pieno rientra. Con un bottone che si schiarisce
 * all'80%, su un fondo scuro, il tocco non si vedeva.
 *
 * Controprova: togliere `press-small` dal «+».
 */
test("il «+» e i chip rientrano sotto il dito", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/analisi?conto=");
	const targets = [
		{ el: page.locator("[data-fab]").filter({ visible: true }), scale: "0.9" },
		{ el: page.getByRole("radio", { name: "Settimana" }), scale: "0.97" },
	];
	for (const { el, scale } of targets) {
		await el.hover();
		await page.mouse.down();
		await expect(el).toHaveCSS("scale", scale);
		// Fuori dal bottone prima di lasciarlo: il tocco non deve aprire niente.
		await page.mouse.move(2, 2);
		await page.mouse.up();
		await expect(el).toHaveCSS("scale", "none");
	}
});

/**
 * Col movimento ridotto la risposta c'è, e niente cambia posizione per
 * arrivarci: il ciottolo è già sulla voce nuova, la pagina sfuma, il bottone si
 * schiarisce.
 *
 * Controprova: togliere `prefersReducedMotion()` da `Pebble` o dal template.
 */
test("con movimento ridotto tutto risponde, e niente si sposta", async ({ page, account }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await seedBasic(account);
	await login(page, account);
	const animations = await recordAnimations(page);
	await open(page, "/?conto=");

	const held = await holdNavigations(page);
	await bar(page).getByRole("link", { name: "Conti" }).click();
	expect(await pebble(page), "sulla voce nuova, senza corsa").toEqual(still(3));
	await held.release();
	await expect(page.getByRole("heading", { level: 1, name: "Conti" })).toBeVisible();

	const seen = await animations();
	expect(seen.length, "la pagina sfuma").toBeGreaterThan(0);
	expect(seen.filter((a) => a.moves), "e niente si sposta").toEqual([]);

	const fab = page.locator("[data-fab]").filter({ visible: true });
	await fab.hover();
	await page.mouse.down();
	await expect(fab).toHaveCSS("opacity", "0.7");
	await expect(fab).toHaveCSS("scale", "none");
	await page.mouse.move(2, 2);
	await page.mouse.up();
});
