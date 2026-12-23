import type { Page } from "@playwright/test";
import { choose, newMovement } from "./support/app";
import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic, todayNoon } from "./support/seed";

/**
 * Il movimento nuovo (29c, #281): le cifre che entrano mentre si scrive, l'importo
 * che vola fra i passi, il bottone che salva, la goccia sulla riga, le cifre che
 * girano. Un scenario per comportamento, ciascuno con la sua controprova.
 *
 * Si misurano STATI, mai fotogrammi: ciò che dura un istante si legge dentro un
 * solo `evaluate` (la sonda qui sotto). Il resto della suite gira col movimento
 * ridotto; questi scenari lo tolgono, tranne il gruppo in fondo che lo prova.
 */
test.use({ reducedMotion: "no-preference" });

// ─── gli attrezzi ───────────────────────────────────────────────────────────

/** Finché qualcosa di `element.animate()` corre (gli scheletri pulsano per sempre, e non contano). */
async function still(page: Page) {
	await expect
		.poll(() =>
			page.evaluate(() =>
				document
					.getAnimations()
					.some(
						(a) =>
							a.playState === "running" &&
							!(a instanceof CSSAnimation) &&
							!(a instanceof CSSTransition) &&
							Number.isFinite(a.effect?.getComputedTiming().endTime),
					),
			),
		)
		.toBe(false);
}

type Rec = {
	tag: string;
	key: string | null;
	amount: string | null;
	rowKey: string | null;
	inRow: string | null;
	inExit: boolean;
	cls: string;
	props: string[];
	transforms: string[];
	infinite: boolean;
};

type ProbeResult = { recs: Rec[]; drops: string[]; dropLooks: string[]; dropInks: string[] };

/**
 * La sonda: da qui in poi registra ogni `element.animate()` (le CSS no) con il suo
 * bersaglio e le proprietà che muove, e ogni goccia che compare dentro una riga.
 * Legge `getAnimations()` ogni 4 ms: la più breve dura 200.
 */
async function startProbe(page: Page) {
	await page.evaluate(() => {
		const seen = new Set<Animation>();
		const recs: Rec[] = [];
		const drops: string[] = [];
		// Com'è dipinta ogni goccia: il fondo della sua macchia (#290).
		const dropLooks: string[] = [];
		// Con che inchiostro, e di che colore è il testo della riga (#290): senza icona
		// la goccia prendeva il titolo, cioè il testo.
		const dropInks: string[] = [];
		const skip = new Set(["offset", "easing", "composite", "computedOffset"]);
		const tick = () => {
			for (const a of document.getAnimations()) {
				if (seen.has(a) || a instanceof CSSAnimation || a instanceof CSSTransition) continue;
				seen.add(a);
				const effect = a.effect as KeyframeEffect | null;
				const target = effect?.target as HTMLElement | null | undefined;
				if (!effect || !target) continue;
				const props = new Set<string>();
				const transforms: string[] = [];
				for (const frame of effect.getKeyframes()) {
					for (const p of Object.keys(frame)) if (!skip.has(p)) props.add(p);
					if (typeof frame.transform === "string") transforms.push(frame.transform);
				}
				recs.push({
					tag: target.tagName.toLowerCase(),
					key: target.getAttribute("data-key"),
					amount: target.getAttribute("data-amount"),
					rowKey: target.getAttribute("data-row-key"),
					inRow: target.closest("[data-row-key]")?.getAttribute("data-row-key") ?? null,
					inExit: target.closest("[data-step-exit]") !== null,
					cls: typeof target.className === "string" ? target.className : "",
					props: [...props],
					transforms,
					infinite: effect.getTiming().iterations === Infinity,
				});
			}
		};
		const timer = setInterval(tick, 4);
		const mo = new MutationObserver((list) => {
			for (const m of list)
				for (const n of m.addedNodes)
					if (n instanceof HTMLElement && n.matches('[data-ink-drop][aria-hidden="true"]') && n.parentElement?.hasAttribute("data-row-key"))
					{
						drops.push(n.parentElement.getAttribute("data-row-key")!);
						const stain = n.firstElementChild as HTMLElement | null;
						dropLooks.push(stain ? `${getComputedStyle(stain).backgroundImage} | ${getComputedStyle(stain).backgroundColor}` : "");
						dropInks.push(`${n.getAttribute("data-ink-drop")} | ${getComputedStyle(n.parentElement).color}`);
					}
		});
		mo.observe(document.body, { childList: true, subtree: true });
		(window as unknown as { __probe: unknown }).__probe = {
			recs,
			drops,
			dropLooks,
			dropInks,
			stop() {
				clearInterval(timer);
				mo.disconnect();
				tick();
			},
		};
	});
}

async function stopProbe(page: Page): Promise<ProbeResult> {
	return page.evaluate(() => {
		const p = (window as unknown as { __probe: ProbeResult & { stop: () => void } }).__probe;
		p.stop();
		return { recs: p.recs, drops: p.drops, dropLooks: p.dropLooks, dropInks: p.dropInks };
	});
}

/** Tipo scelto e importo scritto; il pannello è al passo dei dettagli, categoria scelta. */
async function fillSpesa(page: Page, amount: string) {
	await newMovement(page, "Spesa", amount);
	const wizard = page.getByRole("dialog", { name: "Nuovo movimento" });
	await expect(wizard.getByRole("button", { name: "Salva movimento" })).toBeVisible();
	// Fermo: la tendina si ancora al campo, e un campo che si muove la manca.
	await still(page);
	await choose(page, "Categoria", "Alimentari");
	return wizard;
}

/** Apre il pannello, sceglie «Spesa» e arriva al passo dell'importo, fermo. */
async function openAmountStep(page: Page) {
	await page.locator("[data-fab]").filter({ visible: true }).click();
	await page.getByRole("button", { name: /^Spesa/ }).first().click();
	await expect(page.locator('[data-amount="typed"]')).toBeVisible();
	await still(page);
}

/** Il testo del <p> dell'importo scritto, letto dalle sue cifre. */
function typedText(page: Page) {
	return page.locator('[data-amount="typed"] [data-key]').evaluateAll((els) => els.map((e) => e.textContent).join(""));
}

/**
 * Salva e guarda il saldo della home: la copia muta che gira sopra il numero vero.
 * Parte PRIMA del clic e finisce quando il saldo nuovo si legge e il giro è chiuso.
 */
function watchRoll(page: Page, target: RegExp) {
	return page.evaluate(
		(source) =>
			new Promise<{
				copySeen: boolean;
				columns: number;
				realText: string;
				realAriaHidden: string | null;
				copyAriaHidden: string | null;
				realOpacity: string;
				finalText: string;
			}>((resolve) => {
				const out = {
					copySeen: false,
					columns: 0,
					realText: "",
					realAriaHidden: null as string | null,
					copyAriaHidden: null as string | null,
					realOpacity: "",
					finalText: "",
				};
				const start = Date.now();
				let tNew = 0;
				const iv = setInterval(() => {
					const all = [...document.querySelectorAll<HTMLElement>("p.text-hero")];
					// L'originale viene prima, la copia gli sta subito dopo (`el.after(copy)`).
					const real = all[0];
					const copy = all[1];
					const text = real?.textContent ?? "";
					out.finalText = text;
					if (new RegExp(source).test(text) && !tNew) tNew = Date.now();
					if (copy) {
						const first = !out.copySeen;
						out.copySeen = true;
						const columns = [...copy.querySelectorAll<HTMLElement>("span")].filter((s) => s.style.clipPath !== "").length;
						out.columns = Math.max(out.columns, columns);
						if (first && real) {
							out.realText = text;
							out.realAriaHidden = real.getAttribute("aria-hidden");
							out.copyAriaHidden = copy.getAttribute("aria-hidden");
							out.realOpacity = real.style.opacity;
						}
					}
					const rolledAndGone = out.copySeen && !copy;
					const quiet = tNew !== 0 && !out.copySeen && Date.now() - tNew > 1500;
					if (rolledAndGone || quiet || Date.now() - start > 12_000) {
						clearInterval(iv);
						resolve(out);
					}
				}, 8);
			}),
		target.source,
	);
}

// ─── 1. le cifre entrano ────────────────────────────────────────────────────

/**
 * Scrivendo l'importo, ogni cifra entra come elemento NUOVO e quelle già scritte
 * restano gli stessi nodi.
 *
 * ⚠️ Il difetto che custodisce: una chiave che cambia a ogni tasto ricrea tutte le
 * cifre, e a ogni tasto rientrano tutte (l'importo «lampeggia»).
 *
 * Controprova: in `AmountTyped` (`TransactionModal.tsx`) la chiave delle cifre
 * intere diventa `i${i}-${digits.length}` → la cifra cambia nodo a ogni tasto:
 * l'handle di «1» si stacca.
 */
test("scrivendo l'importo ogni cifra entra, e quelle già scritte restano gli stessi nodi", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await openAmountStep(page);

	await startProbe(page);
	await page.keyboard.press("1");
	await expect.poll(() => typedText(page)).toMatch(/1$/);
	const handle = await page.locator('[data-amount="typed"] [data-key="i0"]').elementHandle();
	expect(handle, "la cifra «1» è un elemento").not.toBeNull();
	await page.keyboard.press("2");
	await expect.poll(() => typedText(page)).toMatch(/12$/);
	await page.keyboard.press("3");
	await expect.poll(() => typedText(page)).toMatch(/123$/);

	expect(await handle!.evaluate((n) => n.isConnected), "il nodo della prima cifra è ancora quello").toBe(true);
	expect(await handle!.evaluate((n) => n.textContent)).toBe("1");
	const { recs } = await stopProbe(page);
	const entered = (key: string) => recs.filter((r) => r.key === key && r.props.includes("opacity") && r.props.includes("transform"));
	expect(entered("i0"), "la prima cifra è entrata una volta sola").toHaveLength(1);
	expect(entered("i1"), "la seconda è entrata").toHaveLength(1);
	expect(entered("i2"), "la terza è entrata").toHaveLength(1);
});

// ─── 2. l'importo vola, il bottone resta ────────────────────────────────────

/**
 * Fra l'importo e i dettagli, l'importo vola (un'animazione di `transform` con
 * `scale` sul riepilogo).
 *
 * Difetto custodito (trovato scrivendo questi scenari): `visibleAmount(dialog)`
 * trovava PRIMA l'importo della copia che esce (`[data-step-exit]`, nascosta con
 * `visibility` ma con un box). Il volo girava sulla copia, invisibile, e il
 * riepilogo vero compariva senza muoversi.
 *
 * Controprova: togliere `!el.closest(...)` da `visibleAmount` → nessun volo sul
 * riepilogo.
 */
test("fra il passo dell'importo e i dettagli, l'importo vola", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await openAmountStep(page);
	await page.keyboard.type("42");
	await expect.poll(() => typedText(page)).toMatch(/42$/);
	await still(page);

	await startProbe(page);
	await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();
	await expect(page.locator('[data-amount="summary"]')).toBeVisible();
	await still(page);
	const { recs } = await stopProbe(page);

	const flight = recs.filter(
		(r) => r.amount === "summary" && r.transforms.some((t) => t.includes("scale(") && t.includes("translate(")),
	);
	expect(flight, `il riepilogo parte dal posto e dalla misura dell'importo scritto: ${JSON.stringify(recs.filter((r) => r.amount))}`).toHaveLength(1);
});

/**
 * Mentre l'importo vola, il bottone in fondo non si sposta di un pixel: lo si
 * campiona ogni 8 ms da prima del clic a dopo l'arrivo.
 *
 * Controprova: in `enterStep` far entrare anche il fondo,
 * `if (footer && !amountPair)` → `if (footer)` → il bottone parte a 22 px.
 */
test("fra il passo dell'importo e i dettagli il bottone in fondo resta fermo", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await openAmountStep(page);
	await page.keyboard.type("42");
	await expect.poll(() => typedText(page)).toMatch(/42$/);
	await still(page);

	const sampling = page.evaluate(
		() =>
			new Promise<Array<{ label: string; x: number; y: number; w: number; h: number }>>((resolve) => {
				const samples: Array<{ label: string; x: number; y: number; w: number; h: number }> = [];
				const start = Date.now();
				const iv = setInterval(() => {
					const dialog = document.querySelector('[role="dialog"]');
					const btn = [...(dialog?.querySelectorAll<HTMLElement>("button") ?? [])].find(
						(b) => !b.closest("[data-step-exit]") && b.getClientRects().length > 0 && /^(Continua|Salva movimento)$/.test(b.textContent?.trim() ?? ""),
					);
					if (btn) {
						const r = btn.getBoundingClientRect();
						samples.push({ label: btn.textContent!.trim(), x: r.x, y: r.y, w: r.width, h: r.height });
					}
					if (Date.now() - start > 900) {
						clearInterval(iv);
						resolve(samples);
					}
				}, 8);
			}),
	);
	await page.waitForTimeout(150);
	await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();
	const samples = await sampling;

	expect(samples.some((s) => s.label === "Continua"), "campionato prima del passaggio").toBe(true);
	expect(samples.some((s) => s.label === "Salva movimento"), "e dopo").toBe(true);
	const base = samples[0];
	for (const s of samples) {
		expect(Math.abs(s.x - base.x), `x di «${s.label}»`).toBeLessThan(0.5);
		expect(Math.abs(s.y - base.y), `y di «${s.label}»`).toBeLessThan(0.5);
		expect(Math.abs(s.w - base.w), `larghezza di «${s.label}»`).toBeLessThan(0.5);
		expect(Math.abs(s.h - base.h), `altezza di «${s.label}»`).toBeLessThan(0.5);
	}
});

// ─── 3. il bottone che salva ────────────────────────────────────────────────

/** Tiene la prima server action in volo finché `release()`, e poi la lascia passare o la fa fallire. */
async function holdAction(page: Page, outcome: "ok" | "fail") {
	let release!: () => void;
	const gate = new Promise<void>((resolve) => (release = resolve));
	let held = 0;
	await page.route("**/*", async (route) => {
		const req = route.request();
		if (req.method() === "POST" && req.headers()["next-action"] && held++ === 0) {
			await gate;
			if (outcome === "fail") return route.fulfill({ status: 500, contentType: "text/plain", body: "guasto" });
		}
		return route.continue();
	});
	return { release, heldCount: () => held };
}

/**
 * Il bottone si fa cerchio mentre il server lavora, e mostra la spunta SOLO dopo
 * la risposta. Finché la risposta è trattenuta: niente spunta, pannello aperto.
 *
 * Controprova: in `handleSave` (`TransactionForm.tsx`), all'inizio,
 * `setIsDone(false)` → `setIsDone(true)` → la spunta compare mentre l'action è
 * ancora trattenuta.
 */
test("il bottone mostra la spunta solo dopo la risposta del server", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	const wizard = await fillSpesa(page, "12");
	await still(page);

	const hold = await holdAction(page, "ok");
	await wizard.getByRole("button", { name: "Salva movimento" }).click();
	const busy = wizard.locator('button[aria-busy="true"]');
	// L'action è partita e il server non ha risposto: da qui, niente spunta.
	await expect.poll(() => hold.heldCount()).toBe(1);
	await expect(wizard.locator('button svg path[d^="M5.5"]'), "nessuna spunta appena partita l'action").toHaveCount(0);
	await expect(busy, "il bottone è un cerchio che gira").toHaveCount(1);
	await expect(busy.locator("svg circle")).toHaveCount(1);
	await expect(busy.getByText("Salvataggio…")).toBeAttached();

	// Più di ogni movimento del bottone (140 + 300 ms) e della spunta (240 + 240).
	await page.waitForTimeout(900);
	await expect(wizard.locator('button svg path[d^="M5.5"]'), "nessuna spunta prima della risposta").toHaveCount(0);
	await expect(wizard, "il pannello resta aperto").toBeVisible();
	await expect(busy).toHaveCount(1);

	// La spunta resta a schermo ~480 ms e poi il pannello si chiude: un `expect` che
	// interroga ogni 250-500 ms sotto carico la mancava (2 volte su 8). La registra
	// la pagina stessa, da prima della risposta. La copia che esce non ha ruolo.
	await page.evaluate(() => {
		const w = window as unknown as { __checkSeen: boolean };
		w.__checkSeen = false;
		const mo = new MutationObserver(() => {
			if (!document.querySelector('[role="dialog"] button svg path[d^="M5.5"]')) return;
			w.__checkSeen = true;
			mo.disconnect();
		});
		mo.observe(document.body, { childList: true, subtree: true, attributes: true });
	});
	hold.release();
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { __checkSeen: boolean }).__checkSeen), { message: "la spunta, dopo la risposta" })
		.toBe(true);
	await expect(wizard, "e poi il pannello si chiude").toHaveCount(0);
});

/**
 * Se il server fallisce, il bottone torna all'etichetta e il pannello resta
 * aperto con l'errore.
 *
 * Controprova: nel `finally` di `handleSave`, togliere `setIsSaving(false)` → il
 * bottone resta un cerchio per sempre.
 */
test("se il server fallisce, il bottone torna a «Salva» e il pannello dice l'errore", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	const wizard = await fillSpesa(page, "12");
	await still(page);

	const hold = await holdAction(page, "fail");
	await wizard.getByRole("button", { name: "Salva movimento" }).click();
	await expect(wizard.locator('button[aria-busy="true"]')).toHaveCount(1);
	await expect.poll(() => hold.heldCount()).toBe(1);
	hold.release();

	await expect(wizard.getByRole("alert"), "l'errore è nel pannello").toBeVisible();
	const again = wizard.getByRole("button", { name: "Salva movimento" });
	await expect(again, "il bottone ha di nuovo la scritta").toBeVisible();
	await expect(again).not.toHaveAttribute("aria-busy", "true");
	await expect(again).toBeEnabled();
	await expect(wizard.locator('button svg path[d^="M5.5"]'), "e nessuna spunta").toHaveCount(0);
	await expect(wizard).toBeVisible();
});

// ─── 4. la goccia e la lista che fa posto ───────────────────────────────────

const DROP_GONE = "[data-row-key] > [data-ink-drop]";

/**
 * Aspetta che la goccia sia comparsa (la sonda la vede), sparita dalla riga, e che
 * un altro secondo e mezzo non ne porti una seconda: poi `stopProbe` conta.
 */
async function dropSettled(page: Page) {
	await expect
		.poll(() => page.evaluate(() => (window as unknown as { __probe: { drops: string[] } }).__probe.drops.length), { timeout: 8000 })
		.toBeGreaterThan(0);
	await expect.poll(() => page.evaluate((sel) => document.querySelectorAll(sel).length, DROP_GONE), { timeout: 8000 }).toBe(0);
	await page.waitForTimeout(1500);
}

/**
 * Un movimento NUOVO: la sua riga riceve la goccia una volta sola (e poi sparisce),
 * e la lista fa posto (chi era in cima scende, con un `translateY` che torna a zero).
 *
 * Controprove: (1) in `pourDrop` (`ink-motion.ts`) non posare la goccia
 * (`row.prepend(drop)` tolto) → nessuna goccia; (2) in `playInkDrop` togliere
 * `if (before) makeRoom(container, before)` → la goccia c'è ma nessuna riga si
 * muove; (3) in `useInkDrop` togliere `consumeInkDrop` → la goccia si ripete a ogni commit;
 * (4) `measureRows` col rettangolo a schermo → la riga parte dal punto sbagliato.
 */
test("un movimento nuovo riceve la goccia una volta sola, e le righe sotto fanno posto", async ({ page, account }) => {
	const s = await seedBasic(account);
	const [older, oldTop] = await insertMovements(account, [
		{ type: "spesa", amount: 7, account_id: s.accounts.principale, category_id: s.cat("Alimentari"), date: todayNoon(2) },
		{ type: "spesa", amount: 9, account_id: s.accounts.principale, category_id: s.cat("Alimentari"), date: todayNoon(1) },
	]);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	const topRow = page.locator(`[data-row-key="${oldTop.id}"]`);
	await expect(topRow).toBeVisible();
	const topBefore = (await topRow.boundingBox())!.y;

	const wizard = await fillSpesa(page, "12");
	await still(page);
	await startProbe(page);
	await wizard.getByRole("button", { name: "Salva movimento" }).click();
	await expect(wizard).toHaveCount(0);
	await dropSettled(page);
	await still(page);
	const { recs, drops, dropLooks } = await stopProbe(page);

	const made = recs.filter((r) => r.rowKey === oldTop.id && r.transforms.some((t) => t.startsWith("translateY(")));
	expect(made, "la riga che era in cima fa posto con un FLIP").toHaveLength(1);
	expect(drops, "una goccia sola").toHaveLength(1);
	const [fresh] = drops;
	expect([older.id, oldTop.id, `day:`].some((k) => fresh.startsWith(k)), "è sulla riga nuova, non su una vecchia").toBe(false);
	// La macchia (#290): si apre con una `scale` dentro la riga, e il tocco intorno all'icona la precede.
	const inDrop = recs.filter((r) => r.inRow === fresh && r.rowKey === null && r.transforms.some((t) => t.includes("scale(")));
	expect(inDrop.some((r) => r.transforms[0] === "scale(0.03)"), "la macchia si apre").toBe(true);
	expect(inDrop.some((r) => r.transforms[0] === "scale(0.4)"), "il tocco sull'icona").toBe(true);
	// Il difetto della prima versione: un fondo pieno, il grigio della selezione, che
	// sul telefono si leggeva come un'evidenziazione. Ora è una macchia sfumata.
	expect(dropLooks[0], "una macchia d'inchiostro, non un fondo pieno").toMatch(/^radial-gradient\(/);
	expect(dropLooks[0], "senza colore di fondo").toMatch(/\| rgba\(0, 0, 0, 0\)$/);
	const topAfter = (await topRow.boundingBox())!.y;
	expect(topAfter, "e adesso sta più in basso").toBeGreaterThan(topBefore + 20);
	// Parte da dov'era: alla chiusura la pagina è ancora arretrata, e misurata a schermo partiva più in basso (#326).
	const from = Number(/translateY\((-?[\d.]+)px\)/.exec(made[0].transforms[0])?.[1]);
	expect(Math.abs(from - (topBefore - topAfter)), "parte dal suo posto di prima").toBeLessThan(2);
});

/**
 * Un movimento CORRETTO (riaperto e salvato): la goccia sulla sua riga, una volta.
 *
 * Controprova: la (1) di sopra, `pourDrop` che non posa la goccia.
 */
test("un movimento corretto riceve la goccia sulla sua riga", async ({ page, account }) => {
	const s = await seedBasic(account);
	const [row] = await insertMovements(account, [
		{ type: "spesa", amount: 15, account_id: s.accounts.principale, category_id: s.cat("Alimentari"), notes: "prima" },
	]);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await page.locator(`[data-row-key="${row.id}"]`).click();
	const wizard = page.getByRole("dialog");
	await wizard.getByPlaceholder("Es. Trenord, Esselunga…").fill("dopo");
	await still(page);

	await startProbe(page);
	await wizard.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(wizard).toHaveCount(0);
	await dropSettled(page);
	const { drops } = await stopProbe(page);
	expect(drops, "una goccia, sulla riga corretta").toEqual([row.id]);
});

/**
 * Difetto custodito (#290, dalla revisione): i versamenti di un obiettivo non hanno
 * icona, e la goccia prendeva il colore dal primo figlio della riga, cioè dal titolo:
 * una macchia del colore del testo, nera sul chiaro. Ora l'inchiostro è quello
 * dell'importo, il tono dell'obiettivo.
 *
 * Controprova: in `pourDrop` (`ink-motion.ts`) leggere il colore da
 * `row.firstElementChild` invece che da `[data-ink-source]` → «non il colore del testo».
 */
test("la goccia su un versamento senza icona ha l'inchiostro dell'obiettivo", async ({ page, account }) => {
	const s = await seedBasic(account);
	const [row] = await insertMovements(account, [
		{ type: "risparmio", amount: 150, account_id: s.accounts.principale, category_id: s.cat("Vacanza"), notes: "prima" },
	]);
	await login(page, account);
	await open(page, `/risparmi/${s.cat("Vacanza")}`);
	const target = page.locator(`[data-row-key="${row.id}"]`);
	await expect(target).toBeVisible();
	await expect(target.locator("svg"), "la riga di un versamento non ha icona").toHaveCount(0);
	await target.click();
	const wizard = page.getByRole("dialog");
	await wizard.getByPlaceholder("Es. Trenord, Esselunga…").fill("dopo");
	await still(page);

	await startProbe(page);
	await wizard.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(wizard).toHaveCount(0);
	await dropSettled(page);
	const { drops, dropInks } = await stopProbe(page);
	expect(drops, "una goccia, sul versamento").toEqual([row.id]);
	const [used, text] = dropInks[0].split(" | ");
	expect(used, "un colore vero").toMatch(/^rgb/);
	expect(used, "non il colore del testo").not.toBe(text);
});

// ─── 5 e 6. le cifre che girano ─────────────────────────────────────────────

/**
 * Difetto custodito (trovato scrivendo questi scenari): salvando dalla home, il saldo cambiava DIETRO il
 * foglio, ~160 ms dopo il clic, perché la server action fa `revalidatePath` e
 * rimanda la home nella sua stessa risposta; ma `transactionSavedAt` si scrive
 * solo dopo la spunta (`notifyTransactionSaved`, +240 ms). Quando il saldo cambia
 * il «gesto» non c'è ancora: `useRollingDigits` lo cambia di colpo, e a foglio
 * chiuso il numero è già quello nuovo. Il giro di D27 non si vede mai nel caso
 * più comune. Ora `useRollingDigits` tiene il «prima» finché il pannello è aperto.
 *
 * Controprova: togliere `if (before && covered) return;` → il saldo non gira.
 */
test("salvando dalla home, il saldo gira quando il foglio si chiude", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	await expect(page.locator("p.text-hero")).toContainText(/1\.?800,00/);
	const wizard = await fillSpesa(page, "100");
	await still(page);
	const watching = watchRoll(page, /1\.?700,00/);
	await wizard.getByRole("button", { name: "Salva movimento" }).click();
	const roll = await watching;
	expect(roll.copySeen, "il saldo gira").toBe(true);
});

/**
 * Il saldo di 1.800 (1.500 + 300) diventa 1.690 con una spesa da 110 salvata
 * dalla home: due colonne cambiano (8→6 e 0→9), le altre restano. Il giro parte
 * alla chiusura del foglio (vedi lo scenario sopra).
 */
async function saveFromHome(page: Page, account: Parameters<typeof seedBasic>[0]) {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	await expect(page.locator("p.text-hero")).toContainText(/1\.?800,00/);
	const wizard = await fillSpesa(page, "110");
	await still(page);
	const watching = watchRoll(page, /1\.?690,00/);
	await wizard.getByRole("button", { name: "Salva movimento" }).click();
	return watching;
}

/**
 * Dopo un salvataggio girano SOLO le cifre cambiate del saldo: da 1.800,00 a
 * 1.690,00 sono due colonne (8→6 e 0→9). All'apertura della pagina non gira niente.
 *
 * Controprova: in `planDigits` (`lib/digits.ts`) togliere
 * `if (a[i] === b[i]) continue;` → girano tutte le cifre (6 colonne).
 */
test("dopo un salvataggio girano solo le cifre cambiate del saldo", async ({ page, account }) => {
	const roll = await saveFromHome(page, account);
	expect(roll.copySeen, "il saldo gira").toBe(true);
	expect(roll.columns, "due colonne: l'8 delle centinaia e lo 0 delle decine").toBe(2);
	expect(roll.finalText).toMatch(/1\.?690,00/);
});

/** All'apertura della pagina nessuna copia gira, nemmeno un attimo dopo lo splash. */
test("all'apertura della pagina il saldo non gira", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	await expect(page.locator("p.text-hero")).toContainText(/1\.?800,00/);
	// La stessa sonda dello scenario di giro, qui sul caricamento.
	const roll = await page.evaluate(
		() =>
			new Promise<boolean>((resolve) => {
				const start = Date.now();
				let seen = false;
				const iv = setInterval(() => {
					if (document.querySelectorAll("p.text-hero").length > 1) seen = true;
					if (Date.now() - start > 1200) {
						clearInterval(iv);
						resolve(seen);
					}
				}, 8);
			}),
	);
	expect(roll).toBe(false);
});

/**
 * Arrivando in home DOPO un salvataggio fatto altrove, il saldo non gira: la home
 * monta da zero, e un montaggio non è un cambio.
 *
 * ⚠️ Il difetto che custodisce: una memoria dell'ultimo testo che sopravvive allo
 * smontaggio fa girare il saldo vecchio verso il nuovo, appena si apre la pagina.
 *
 * Controprova: in `useRollingDigits` la memoria è una variabile di modulo
 * (`const memory = { current: null }` fuori dalla funzione, al posto del
 * `useRef`) → la home vista prima del salvataggio fa girare il numero.
 */
test("arrivando in home dopo un salvataggio fatto altrove non gira niente", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/?conto=");
	await expect(page.locator("p.text-hero")).toContainText(/1\.?800,00/);
	// Via dalla home con la navigazione dell'app, senza ricaricare il modulo.
	await page.getByRole("link", { name: "Movimenti" }).filter({ visible: true }).first().click();
	await page.waitForURL(/\/transazioni/);
	const wizard = await fillSpesa(page, "100");
	await still(page);
	await wizard.getByRole("button", { name: "Salva movimento" }).click();
	await expect(wizard).toHaveCount(0);
	const watching = watchRoll(page, /1\.?700,00/);
	await page.getByRole("link", { name: "Home" }).filter({ visible: true }).first().click();
	const roll = await watching;
	expect(roll.finalText).toMatch(/1\.?700,00/);
	expect(roll.copySeen, "il saldo arriva già scritto").toBe(false);
});

/**
 * Lo screen reader legge il numero intero: durante il giro l'elemento vero porta
 * il testo completo del nuovo saldo e non è nascosto; la copia è `aria-hidden`.
 *
 * Controprova: in `overlay` (`digit-motion.ts`) la copia perde `aria-hidden`
 * (`copy.removeAttribute("aria-hidden")`) → la copia, che ha il testo a pezzi, si legge.
 */
test("durante il giro lo screen reader legge il saldo intero e la copia è muta", async ({ page, account }) => {
	const roll = await saveFromHome(page, account);
	expect(roll.copySeen, "il saldo gira").toBe(true);
	expect(roll.realText, "l'elemento vero ha già il numero intero").toMatch(/1\.?690,00/);
	expect(roll.realAriaHidden, "e non è nascosto").toBeNull();
	expect(roll.copyAriaHidden, "la copia è muta").toBe("true");
	expect(roll.realOpacity, "invisibile a occhio, ma letto").toBe("0");
});

// ─── 7. il movimento ridotto ────────────────────────────────────────────────

test.describe("con il movimento ridotto", () => {
	test.use({ reducedMotion: "reduce" });

	/**
	 * Controprova: in `playAmountMotion` (`amount-motion.ts`)
	 * `if (prev === null || reduced) continue;` → `if (prev === null) continue;` →
	 * ogni cifra ha la sua animazione.
	 */
	test("le cifre dell'importo compaiono di colpo", async ({ page, account }) => {
		await seedBasic(account);
		await login(page, account);
		await open(page, "/transazioni?conto=");
		await openAmountStep(page);
		await startProbe(page);
		await page.keyboard.type("123");
		await expect.poll(() => typedText(page)).toMatch(/123$/);
		await page.waitForTimeout(400);
		const { recs } = await stopProbe(page);
		expect(recs.filter((r) => r.key !== null), "nessuna animazione sulle cifre").toEqual([]);
	});

	/**
	 * Controprova: in `enterStep` (`step-motion.ts`) la traslazione
	 * `reduced ? "none" : translateX(…)` diventa sempre `translateX(…)`, e il volo
	 * perde `!reduced`.
	 */
	test("fra un passo e l'altro non si sposta niente, e l'importo non vola", async ({ page, account }) => {
		await seedBasic(account);
		await login(page, account);
		await open(page, "/transazioni?conto=");
		await openAmountStep(page);
		await page.keyboard.type("42");
		await expect.poll(() => typedText(page)).toMatch(/42$/);
		await still(page);
		await startProbe(page);
		await page.getByRole("button", { name: "Continua" }).filter({ visible: true }).first().click();
		await expect(page.locator('[data-amount="summary"]')).toBeVisible();
		await page.waitForTimeout(700);
		const { recs } = await stopProbe(page);
		const moving = recs.filter((r) => r.transforms.some((t) => t !== "none"));
		expect(moving.map((r) => `${r.tag}${r.amount ? `[${r.amount}]` : ""} ${r.transforms.join(" → ")}`), "nessuna traslazione né volo").toEqual([]);
		expect(recs.length, "ma la sonda ha visto passare qualcosa (le dissolvenze)").toBeGreaterThan(0);
	});

	/**
	 * Controprova: in `playInkDrop` (`ink-motion.ts`) togliere `if (!reduced)` →
	 * la lista si muove; in `pourDrop` togliere `if (!reduced)` → la macchia cresce e c'è il tocco.
	 */
	test("la goccia sfuma senza crescere, e la lista non si sposta", async ({ page, account }) => {
		const s = await seedBasic(account);
		await insertMovements(account, [
			{ type: "spesa", amount: 9, account_id: s.accounts.principale, category_id: s.cat("Alimentari"), date: todayNoon(1) },
		]);
		await login(page, account);
		await open(page, "/transazioni?conto=");
		const wizard = await fillSpesa(page, "12");
		await still(page);
		await startProbe(page);
		await wizard.getByRole("button", { name: "Salva movimento" }).click();
		await expect(wizard).toHaveCount(0);
		await dropSettled(page);
		const { recs, drops } = await stopProbe(page);
		expect(drops, "la goccia c'è, una volta").toHaveLength(1);
		const inRows = recs.filter((r) => r.inRow !== null);
		expect(inRows.filter((r) => r.transforms.some((t) => t.includes("scale("))), "non cresce, e niente tocco").toEqual([]);
		expect(inRows.filter((r) => r.props.includes("transform")), "niente si sposta").toEqual([]);
		expect(inRows.filter((r) => r.props.includes("opacity") && r.rowKey === null).length, "ma la goccia sfuma").toBeGreaterThan(0);
	});

	/**
	 * Controprova: in `useRollingDigits` togliere `&& !prefersReducedMotion()` →
	 * compare la copia che gira.
	 */
	test("il saldo cambia di colpo, senza copia che gira", async ({ page, account }) => {
		const roll = await saveFromHome(page, account);
		expect(roll.finalText, "il saldo è cambiato").toMatch(/1\.?690,00/);
		expect(roll.copySeen, "senza giro").toBe(false);
	});
});
