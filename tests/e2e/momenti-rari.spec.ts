import type { Page } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import type { TestAccount } from "./support/accounts";
import { choose, newMovement } from "./support/app";
import { insertMovements, seedBasic } from "./support/seed";

/**
 * I momenti rari (#284, 29f, scheda `movimento.md` §4.8, §4.9, §4.10, §7):
 * l'ensō dell'obiettivo raggiunto, lo sblocco col PIN, il tema che si allarga.
 *
 * Si misurano stati e animazioni (`getAnimations()`, keyframes, stili
 * calcolati), mai scatti. Il resto della suite gira col movimento ridotto;
 * questi scenari no, salvo quelli che lo provano. Ciò che dura un istante si
 * legge con un registratore messo NEL test, dentro la pagina.
 *
 * Controprove (ognuna rossa per la ragione scritta, poi tolta, build rifatta):
 *   e2 · `GoalDetailClient`: `covered` sempre `false` → cade «finché il
 *        pannello è aperto» (il sigillo compare dietro il foglio);
 *   e3 · NESSUNA controprova: con Indietro Next rimonta la pagina (il nodo del
 *        sigillo non sopravvive: provato con un marcatore), quindi il ref
 *        `drawn` di `GoalSeal` non è raggiungibile da questa navigazione, e
 *        toglierlo lascia verde «tornando con Indietro». Lo scenario resta
 *        come prova del comportamento (nessun nuovo disegno), non del ref;
 *   e1 · `GoalSeal`: la condizione `drawToken === settledToken` tolta → cade
 *        «già raggiunto all'apertura» (si disegna anche all'apertura);
 *   e5 · `seal-motion`: `prefersReducedMotion()` ignorato → cade «movimento
 *        ridotto» (c'è un'animazione di `strokeDashoffset`);
 *   s7 · `AppLockScreen`: `onUnlock()` subito, senza la pulsazione → cade
 *        «il velo vero resta per la pulsazione»;
 *   s8 · `unlock-motion`: la copia con `setTimeout(…, 50)` al posto del
 *        `queueMicrotask` → cade «nessun fotogramma con i dati in chiaro»;
 *   s10 · `unlock-motion`/`AppLockScreen`: movimento ridotto ignorato → cade
 *        «movimento ridotto: sblocco subito»;
 *   t11 · `theme-motion`: centro del cerchio al centro della finestra → cade
 *        «il cerchio parte dal chip»;
 *   t12 · `ThemeProvider`: tolta la condizione `nextResolved !== resolved` →
 *        cade «Sistema sullo stesso tema»;
 *   t14 · `theme-motion`: movimento ridotto ignorato → cade «movimento
 *        ridotto: niente transizione».
 *   d6 · `PinPad` `DotFill`: nessuna animazione → cade «ogni cifra riempie il
 *        suo punto»;
 *   d9 · `PinPad`: tolta la classe `zg-shake` → cade «il PIN sbagliato … la
 *        scossa c'è».
 * Senza controprova: solo e3 (sopra).
 */
test.use({ reducedMotion: "no-preference" });

/* ───────────────────────────── L'ensō ───────────────────────────── */

type SealLog = {
	/** Il sigillo è comparso: com'era la pagina in quell'istante. */
	appeared: null | {
		dialogOpen: boolean;
		anims: { target: string; props: string[]; first: Record<string, unknown>; last: Record<string, unknown>; duration: number }[];
	};
	/** Fotogrammi con il sigillo E il pannello (quello vero) insieme. */
	sealWhileDialog: number;
	/** `translate` della barra visto a pannello aperto. */
	barWhileDialog: string[];
	/** Fotogrammi con un'animazione sul path della maschera. */
	maskAnimFrames: number;
	/** Fotogrammi con un'animazione sul path della maschera (dopo un `reset`). */
	samples: { ct: number; offset: string }[];
};

/**
 * Il registratore del sigillo: un MutationObserver prende l'istante in cui il
 * sigillo entra nella pagina (le animazioni partono nel `useLayoutEffect`, prima
 * del microtask dell'osservatore), un `requestAnimationFrame` il resto.
 */
async function startSealProbe(page: Page) {
	await page.evaluate(() => {
		const w = window as unknown as { __seal: { log: SealLog; stop: () => void; reset: () => void } };
		const sealOf = () => document.querySelector("svg:has(mask)");
		const log: SealLog = { appeared: null, sealWhileDialog: 0, barWhileDialog: [], maskAnimFrames: 0, samples: [] };
		const describe = (svg: Element) =>
			svg.getAnimations({ subtree: true }).map((a) => {
				const e = a.effect as KeyframeEffect;
				const keys = e.getKeyframes();
				const props = new Set<string>();
				for (const k of keys) for (const p of Object.keys(k)) if (!["offset", "easing", "composite", "computedOffset"].includes(p)) props.add(p);
				const pick = (k: ComputedKeyframe) => {
					const o: Record<string, unknown> = {};
					for (const p of props) o[p] = k[p];
					return o;
				};
				return {
					target: (e.target as Element).tagName.toLowerCase(),
					props: [...props],
					first: pick(keys[0]),
					last: pick(keys[keys.length - 1]),
					duration: Number(e.getComputedTiming().duration),
				};
			});
		let had = !!sealOf();
		const mo = new MutationObserver(() => {
			const s = sealOf();
			if (s && !had && !log.appeared) {
				log.appeared = { dialogOpen: !!document.querySelector("[role=dialog]"), anims: describe(s) };
			}
			had = !!s;
		});
		mo.observe(document.body, { childList: true, subtree: true });
		let stopped = false;
		const tick = () => {
			if (stopped) return;
			const s = sealOf();
			const dialog = !!document.querySelector("[role=dialog]");
			if (s && dialog) log.sealWhileDialog++;
			if (dialog) {
				const fill = document.querySelector('[aria-label="Risparmiato"] .h-1 > div') as HTMLElement | null;
				if (fill) log.barWhileDialog.push(fill.style.translate);
			}
			const mask = s?.querySelector("mask path");
			const anims = mask?.getAnimations() ?? [];
			if (mask && anims.length) {
				log.maskAnimFrames++;
				log.samples.push({
					ct: Number(anims[0].currentTime),
					offset: getComputedStyle(mask).strokeDashoffset,
				});
			}
			requestAnimationFrame(tick);
		};
		requestAnimationFrame(tick);
		w.__seal = {
			log,
			stop: () => {
				stopped = true;
				mo.disconnect();
			},
			reset: () => {
				log.maskAnimFrames = 0;
				log.samples = [];
			},
		};
	});
}

const readSeal = (page: Page) =>
	page.evaluate(() => (window as unknown as { __seal: { log: SealLog } }).__seal.log);
const resetSeal = (page: Page) =>
	page.evaluate(() => (window as unknown as { __seal: { reset: () => void } }).__seal.reset());

/** Il sigillo nel vetro «Risparmiato». */
const sealIn = (page: Page) => page.getByRole("region", { name: "Risparmiato" }).locator("svg:has(mask)");

/**
 * La pagina di «Vacanza» (traguardo 1000) con `saved` già risparmiato, aperta.
 * Il sigillo è un segno decorativo (`aria-hidden`): lo si cerca per struttura.
 */
async function openGoal(page: Page, account: TestAccount, saved: number) {
	const s = await seedBasic(account);
	if (saved > 0) {
		await insertMovements(account, [
			{ type: "risparmio", amount: saved, account_id: s.accounts.principale, category_id: s.cat("Vacanza") },
		]);
	}
	await login(page, account);
	await open(page, `/risparmi/${s.cat("Vacanza")}`);
	await expect(page.getByRole("region", { name: "Risparmiato" })).toContainText(`${Math.min(100, Math.round((saved / 1000) * 100))}% di`);
	return s;
}

/** Un versamento dalla pagina dell'obiettivo: il pannello si apre, si salva, si chiude da sé. */
async function deposit(page: Page, amount: string) {
	await newMovement(page, "Risparmio", amount);
	const wizard = page.getByRole("dialog", { name: "Nuovo movimento" });
	await expect(wizard.getByRole("button", { name: "Salva movimento" })).toBeVisible();
	await choose(page, "Categoria", "Vacanza");
	await wizard.getByRole("button", { name: "Salva movimento" }).click();
}

/** Nessun'animazione che corre (gli scheletri pulsano per sempre, e non contano). */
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

test.describe("l'ensō", () => {
	/**
	 * Aperto su un obiettivo già raggiunto il sigillo è fermo e intero: nessuna
	 * animazione sul path della maschera. Uno non raggiunto non ne ha.
	 * Controprova e1: in `GoalSeal` togliere `drawToken === settledToken ||`
	 * (si disegnerebbe anche all'apertura).
	 */
	test("già raggiunto all'apertura: sigillo intero e fermo; non raggiunto: nessun sigillo", async ({ page, account }) => {
		// Un registratore dal primo fotogramma del documento: aspettare la fine di un
		// disegno lo nasconderebbe (`still()` lo lascerebbe passare).
		await page.addInitScript(() => {
			const w = window as unknown as { __drawn: number };
			w.__drawn = 0;
			const tick = () => {
				const mask = document.querySelector("svg:has(mask) mask path");
				if (mask && mask.getAnimations().length > 0) w.__drawn++;
				requestAnimationFrame(tick);
			};
			requestAnimationFrame(tick);
		});
		await openGoal(page, account, 1200);
		const seal = sealIn(page);
		await expect(seal, "obiettivo raggiunto: il sigillo c'è").toHaveCount(1);
		await page.waitForTimeout(500);
		expect(await page.evaluate(() => (window as unknown as { __drawn: number }).__drawn), "mai un fotogramma di disegno").toBe(0);
		await still(page);
		const state = await seal.evaluate((svg) => {
			const mask = svg.querySelector("mask path")!;
			return {
				masked: mask.getAnimations().length,
				all: svg.getAnimations({ subtree: true }).length,
				offset: getComputedStyle(mask).strokeDashoffset,
				opacity: getComputedStyle(svg).opacity,
			};
		});
		expect(state.masked, "nessuna animazione sul path della maschera").toBe(0);
		expect(state.all, "nessuna animazione sul sigillo").toBe(0);
		expect(state.offset, "il tratto è intero").toBe("0px");
		expect(state.opacity).toBe("1");
	});

	test("un obiettivo non raggiunto non ha il sigillo", async ({ page, account }) => {
		await openGoal(page, account, 400);
		await expect(sealIn(page)).toHaveCount(0);
	});

	/**
	 * ⚠️ Il difetto che custodisce: regola 15 di `movimento.md`. Il versamento
	 * che supera il traguardo arriva con la pagina già rivalidata mentre il
	 * pannello è ancora aperto: senza `covered` il sigillo si disegna DIETRO il
	 * foglio e alla chiusura è già finito.
	 * Controprova e2: in `GoalDetailClient`, `covered` sempre `false`.
	 */
	test("un versamento che supera il traguardo: il sigillo si disegna a pannello chiuso", async ({ page, account }) => {
		await openGoal(page, account, 900);
		await expect(sealIn(page)).toHaveCount(0);
		await startSealProbe(page);
		await deposit(page, "150");
		await expect(page.getByRole("dialog", { name: "Nuovo movimento" })).toHaveCount(0);
		await expect(sealIn(page), "chiuso il pannello il sigillo compare").toHaveCount(1);
		await expect(page.getByRole("region", { name: "Risparmiato" })).toContainText("100% di");
		await still(page);

		const log = await readSeal(page);
		expect(log.appeared, "il sigillo è comparso, e il registratore l'ha visto").not.toBeNull();
		expect(log.appeared!.dialogOpen, "finché il pannello è aperto niente sigillo").toBe(false);
		expect(log.sealWhileDialog, "nessun fotogramma con sigillo e pannello insieme").toBe(0);
		expect(log.barWhileDialog.length, "il registratore ha visto la barra a pannello aperto").toBeGreaterThan(3);
		expect(new Set(log.barWhileDialog).size, "la barra resta dov'era, finché il pannello è aperto").toBe(1);
		expect(Number.parseFloat(log.barWhileDialog[0]), "a 90%").toBeCloseTo(-10, 5);

		// Una sola animazione, sul path della maschera: strokeDashoffset 100 → 0.
		const anims = log.appeared!.anims;
		expect(anims, "una sola animazione").toHaveLength(1);
		expect(anims[0].target).toBe("path");
		expect(anims[0].props).toEqual(["strokeDashoffset"]);
		expect(String(anims[0].first.strokeDashoffset)).toBe("100");
		expect(String(anims[0].last.strokeDashoffset)).toBe("0");
		expect(anims[0].duration).toBe(460 + 1100);

		// Il fotogramma tenuto: a ~300 ms il tratto è ancora tutto nascosto.
		const early = log.samples.filter((s) => s.ct >= 200 && s.ct <= 440);
		expect(early.length, "il registratore ha preso fotogrammi fra 200 e 440 ms").toBeGreaterThan(0);
		for (const s of early) expect(s.offset, `a ${Math.round(s.ct)} ms il tratto è nascosto`).toBe("100px");
		// …e poi si scopre davvero.
		const late = log.samples.filter((s) => s.ct >= 1100);
		expect(late.length, "e verso la fine il tratto si scopre").toBeGreaterThan(0);
		for (const s of late) expect(Number.parseFloat(s.offset)).toBeLessThan(100);

		// A fine corsa: nessuna animazione, sigillo intero.
		const end = await sealIn(page).evaluate((svg) => ({
			anims: svg.getAnimations({ subtree: true }).length,
			offset: getComputedStyle(svg.querySelector("mask path")!).strokeDashoffset,
		}));
		expect(end.anims).toBe(0);
		expect(end.offset).toBe("0px");
	});

	/**
	 * Comparendo, il sigillo non toglie spazio alla cifra: il suo posto c'è
	 * sempre. Prima la colonna della cifra si stringeva di 68 px proprio mentre
	 * l'ensō si disegnava, e un importo lungo su un telefono stretto andava a
	 * capo (trovato dal revisore).
	 * Controprova: in `GoalDetailClient` il posto del sigillo montato solo a
	 * traguardo raggiunto.
	 */
	test("comparendo, il sigillo non toglie spazio alla cifra", async ({ page, account }) => {
		await openGoal(page, account, 900);
		const amount = page.getByRole("region", { name: "Risparmiato" }).locator("p.text-hero");
		const before = await amount.boundingBox();
		await deposit(page, "150");
		await expect(sealIn(page)).toHaveCount(1);
		await still(page);
		const after = await amount.boundingBox();
		expect(before, "la cifra c'era").not.toBeNull();
		expect(after!.x, "la cifra non si sposta").toBeCloseTo(before!.x, 0);
		expect(after!.y, "la cifra non si sposta").toBeCloseTo(before!.y, 0);
		expect(after!.width, "la colonna della cifra non si stringe").toBeCloseTo(before!.width, 0);
	});

	/**
	 * ⚠️ Next tiene montata la pagina lasciata e ne rimonta gli effetti al
	 * ritorno: senza la memoria del gettone già disegnato (`drawn` in
	 * `GoalSeal`) l'ensō si ridisegnerebbe a ogni Indietro.
	 * Controprova e3: in `GoalSeal`, il controllo `drawn.current === drawToken`
	 * tolto dalla prima riga dell'effetto.
	 */
	test("uscire e tornare con Indietro: il sigillo c'è, fermo, senza un nuovo disegno", async ({ page, account }) => {
		const s = await openGoal(page, account, 900);
		await deposit(page, "150");
		await expect(page.getByRole("dialog", { name: "Nuovo movimento" })).toHaveCount(0);
		await expect(sealIn(page)).toHaveCount(1);
		await still(page);

		await startSealProbe(page);
		await page.locator('a[href="/risparmi"]').filter({ visible: true }).first().click();
		await page.waitForURL("**/risparmi");
		await page.goBack();
		await page.waitForURL(`**/risparmi/${s.cat("Vacanza")}`);
		await resetSeal(page);
		await expect(sealIn(page), "tornati, il sigillo c'è").toHaveCount(1);
		// Il disegno nuovo partirebbe nel fotogramma del ritorno: si guarda per un po'.
		await page.waitForTimeout(700);
		const log = await readSeal(page);
		expect(log.maskAnimFrames, "nessun nuovo disegno al ritorno").toBe(0);
		const state = await sealIn(page).evaluate((svg) => ({
			anims: svg.getAnimations({ subtree: true }).length,
			offset: getComputedStyle(svg.querySelector("mask path")!).strokeDashoffset,
		}));
		expect(state).toEqual({ anims: 0, offset: "0px" });
	});

	test("un versamento che non supera il traguardo: nessun sigillo", async ({ page, account }) => {
		await openGoal(page, account, 500);
		await deposit(page, "100");
		await expect(page.getByRole("dialog", { name: "Nuovo movimento" })).toHaveCount(0);
		await expect(page.getByRole("region", { name: "Risparmiato" })).toContainText("60% di");
		await expect(sealIn(page)).toHaveCount(0);
		// Il traguardo non è raggiunto: di questo il sigillo non può non tenere conto.
		await page.waitForTimeout(500);
		await expect(sealIn(page)).toHaveCount(0);
	});

	test.describe("movimento ridotto", () => {
		test.use({ reducedMotion: "reduce" });

		/** Controprova e5: in `seal-motion`, `prefersReducedMotion()` ignorato → resta il disegno. */
		test("superando il traguardo il sigillo compare, in una sola dissolvenza", async ({ page, account }) => {
			await openGoal(page, account, 900);
			await startSealProbe(page);
			await deposit(page, "150");
			await expect(page.getByRole("dialog", { name: "Nuovo movimento" })).toHaveCount(0);
			await expect(sealIn(page)).toHaveCount(1);
			const log = await readSeal(page);
			expect(log.appeared, "il registratore ha visto il sigillo").not.toBeNull();
			const anims = log.appeared!.anims;
			expect(anims, "una sola animazione").toHaveLength(1);
			expect(anims[0].target).toBe("svg");
			expect(anims[0].props, "di sola opacità").toEqual(["opacity"]);
			expect(log.maskAnimFrames, "nessuna di strokeDashoffset").toBe(0);
			await still(page);
			const end = await sealIn(page).evaluate((svg) => ({
				anims: svg.getAnimations({ subtree: true }).length,
				opacity: getComputedStyle(svg).opacity,
				offset: getComputedStyle(svg.querySelector("mask path")!).strokeDashoffset,
			}));
			expect(end).toEqual({ anims: 0, opacity: "1", offset: "0px" });
		});
	});
});

/* ──────────────────────────── Lo sblocco ──────────────────────────── */

test.describe("lo sblocco", () => {
	// Il PIN si offre solo con uno schermo touch (#125), e si preme con `tap()`.
	test.use({ hasTouch: true });

	const PIN = "123456";

	async function typeDigits(page: Page, digits: string) {
		for (const d of digits) await page.getByRole("button", { name: d, exact: true }).filter({ visible: true }).last().tap();
	}

	const veil = (page: Page) => page.getByText("Inserisci il PIN per aprire Seichi.");

	/** Imposta il PIN dall'app e rimette il velo, come in `blocco.spec.ts`. */
	async function lockedApp(page: Page, account: TestAccount) {
		await seedBasic(account);
		await login(page, account);
		await open(page, "/impostazioni/blocco");
		await page.getByRole("button", { name: "Imposta PIN" }).tap();
		await typeDigits(page, PIN);
		await expect(page.getByText("Conferma il PIN")).toBeVisible();
		await typeDigits(page, PIN);
		await expect(page.getByText("PIN impostato")).toBeVisible();
		await page.getByRole("button", { name: "Torna alle impostazioni" }).tap();
		await expect(page.getByText("attivo · 6 cifre")).toBeVisible();
		await expect
			.poll(async () => (await page.context().cookies()).find((c) => c.name === "seichi-lock-enabled")?.value)
			.toBe("1");
		// Prima `about:blank` (lasciare la pagina riscrive la finestra di grazia), poi i cookie.
		await page.goto("about:blank");
		await page.context().clearCookies({ name: "seichi-lock-enabled" });
		await page.context().clearCookies({ name: "seichi-lock-active-until" });
		await open(page, "/?conto=");
		await expect(veil(page)).toBeVisible();
	}

	type DotLog = { fills: Record<number, { props: string[]; duration: number }>; stop: () => void };
	type UnlockLog = {
		frames: number;
		realFrames: number;
		inertViolations: number;
		tapAt: number;
		firstGoneAt: number | null;
		cloneSeenAt: number | null;
		cloneAria: string | null;
		cloneProps: string[];
		fadeStarted: boolean;
		gaps: number;
		clones: number;
		recedeProps: string[];
		recedeFrom: string[];
		dotPulses: number;
	};

	/** Il registratore dei punti: per ogni pieno che nasce, le animazioni che ha. */
	async function startDotProbe(page: Page) {
		await page.evaluate(() => {
			const w = window as unknown as { __dots: DotLog };
			const fills: DotLog["fills"] = {};
			const scan = () => {
				document.querySelectorAll("[data-pin-dot]").forEach((dot, i) => {
					const fill = dot.querySelector(":scope > span");
					if (!fill || fills[i]) return;
					const a = fill.getAnimations()[0];
					const props = new Set<string>();
					if (a) {
						for (const k of (a.effect as KeyframeEffect).getKeyframes()) {
							for (const p of Object.keys(k)) if (!["offset", "easing", "composite", "computedOffset"].includes(p)) props.add(p);
						}
					}
					fills[i] = { props: [...props].sort(), duration: a ? Number(a.effect!.getComputedTiming().duration) : -1 };
				});
			};
			const mo = new MutationObserver(scan);
			mo.observe(document.body, { childList: true, subtree: true });
			w.__dots = { fills, stop: () => mo.disconnect() };
		});
	}

	/**
	 * Il registratore dello sblocco, dentro la pagina: a ogni fotogramma si
	 * guarda se c'è il velo vero, la copia, e con quale opacità. ⚠️ Messo NEL
	 * test: un `requestAnimationFrame` dell'app non può essere la misura di se
	 * stesso.
	 */
	async function startUnlockProbe(page: Page) {
		await page.evaluate(() => {
			const w = window as unknown as { __unlock: { log: UnlockLog; stop: () => void } };
			const log: UnlockLog = {
				frames: 0,
				realFrames: 0,
				inertViolations: 0,
				tapAt: performance.now(),
				firstGoneAt: null,
				cloneSeenAt: null,
				cloneAria: null,
				cloneProps: [],
				fadeStarted: false,
				gaps: 0,
				clones: 0,
				recedeProps: [],
				recedeFrom: [],
				dotPulses: 0,
			};
			const realVeil = () =>
				[...document.querySelectorAll("[data-lock-content]")].find((e) => !e.closest("[data-lock-exit]"));
			let stopped = false;
			const props = new Set<string>();
			const recede = new Set<string>();
			const from = new Set<string>();
			const tick = () => {
				if (stopped) return;
				const now = performance.now();
				log.frames++;
				const real = realVeil();
				const cl = document.querySelector("[data-lock-exit]");
				const page = document.querySelector('[data-recede="page"]');
				if (real) {
					log.realFrames++;
					if (page && !page.closest("[inert]")) log.inertViolations++;
				} else if (log.firstGoneAt === null) {
					log.firstGoneAt = now;
				}
				let opaque = false;
				if (cl) {
					log.clones = Math.max(log.clones, document.querySelectorAll("[data-lock-exit]").length);
					if (log.cloneSeenAt === null) {
						log.cloneSeenAt = now;
						log.cloneAria = cl.getAttribute("aria-hidden");
					}
					const op = Number.parseFloat(getComputedStyle(cl).opacity);
					if (op < 0.9) log.fadeStarted = true;
					else opaque = true;
					for (const a of cl.getAnimations()) {
						for (const k of (a.effect as KeyframeEffect).getKeyframes()) {
							for (const p of Object.keys(k)) if (!["offset", "easing", "composite", "computedOffset"].includes(p)) props.add(p);
						}
					}
				}
				// Il criterio della issue: finché la copia non comincia a sfumare, ogni
				// fotogramma ha il velo vero o una copia (quasi) piena.
				if (!log.fadeStarted && !real && !opaque) log.gaps++;
				for (const el of document.querySelectorAll("[data-recede]")) {
					for (const a of el.getAnimations()) {
						for (const k of (a.effect as KeyframeEffect).getKeyframes()) {
							for (const p of Object.keys(k)) {
								if (!["offset", "easing", "composite", "computedOffset"].includes(p)) recede.add(p);
							}
							if (k.transform) from.add(String(k.transform));
						}
					}
				}
				log.dotPulses += document.querySelectorAll("[data-pin-dot]").length
					? [...document.querySelectorAll("[data-pin-dot]")].filter((d) => d.getAnimations().length > 0).length
					: 0;
				requestAnimationFrame(tick);
			};
			requestAnimationFrame(tick);
			w.__unlock = {
				log,
				stop: () => {
					stopped = true;
					log.cloneProps = [...props].sort();
					log.recedeProps = [...recede].sort();
					log.recedeFrom = [...from].sort();
				},
			};
		});
	}

	const stopUnlockProbe = (page: Page) =>
		page.evaluate(() => {
			const u = (window as unknown as { __unlock: { log: UnlockLog; stop: () => void } }).__unlock;
			u.stop();
			return u.log;
		});

	/** A fine corsa: nessuna copia, nessun `transform-origin` rimasto in linea sui `[data-recede]`. */
	async function expectSettled(page: Page) {
		// Prima che la copia sia comparsa «nessuna copia» è vero a vuoto (un'assenza è vera anche un istante prima).
		await expect
			.poll(() => page.evaluate(() => (window as unknown as { __unlock: { log: UnlockLog } }).__unlock.log.cloneSeenAt), { message: "la copia è comparsa" })
			.not.toBeNull();
		await expect(page.locator("[data-lock-exit]"), "nessuna copia alla fine").toHaveCount(0);
		await expect
			.poll(() =>
				page.evaluate(() => {
					const els = [...document.querySelectorAll<HTMLElement>("[data-recede]")];
					return {
						count: els.length,
						origins: els.map((e) => e.style.transformOrigin).filter((o) => o !== ""),
						animated: els.filter((e) => e.getAnimations().length > 0).length,
					};
				}),
			)
			.toMatchObject({ origins: [], animated: 0 });
		expect(await page.locator("[data-recede]").count(), "e i [data-recede] ci sono (la prova non è a vuoto)").toBeGreaterThan(0);
	}

	/**
	 * Ogni cifra digitata dà al suo punto un pieno con la sua animazione.
	 * Controprova e6 (non fra le dieci): in `DotFill`, togliere `el.animate`.
	 */
	test("ogni cifra riempie il suo punto con un'animazione di opacità e scala", async ({ page, account }) => {
		await lockedApp(page, account);
		await startDotProbe(page);
		await typeDigits(page, "12345");
		await expect(page.locator("[data-pin-dot] > span"), "cinque punti pieni").toHaveCount(5);
		const dots = await page.evaluate(() => (window as unknown as { __dots: DotLog }).__dots.fills);
		for (let i = 0; i < 5; i++) {
			expect(dots[i], `il punto ${i + 1} ha avuto la sua animazione`).toEqual({ props: ["opacity", "transform"], duration: 180 });
		}
		// Con le prime cinque cifre il velo è intero: niente copia, nessun cedimento.
		await expect(veil(page)).toBeVisible();
		await expect(page.locator("[data-lock-exit]")).toHaveCount(0);
		await still(page);
		const settled = await page.evaluate(() =>
			[...document.querySelectorAll("[data-pin-dot] > span")].map((s) => getComputedStyle(s).opacity),
		);
		expect(settled, "a fine corsa i pieni sono pieni").toEqual(["1", "1", "1", "1", "1"]);
	});

	/**
	 * Col PIN giusto il velo VERO resta per la pulsazione (il contenuto sotto è
	 * `inert`), poi se ne va e una copia `aria-hidden` sfuma mentre la pagina
	 * viene avanti da `scale(.93)`. A fine corsa nessuna copia e nessun
	 * `transform-origin` in linea.
	 * Controprova s7: in `AppLockScreen` chiamare `onUnlock()` subito, senza la
	 * pulsazione.
	 *
	 * ⚠️ Il criterio della issue: i dati non si vedono un istante prima.
	 * Controprova s8: in `unlock-motion` mostrare la copia con
	 * `setTimeout(…, 50)` invece del `queueMicrotask` → un fotogramma con
	 * l'app nuda.
	 */
	test("il PIN giusto: il velo vero resta per la pulsazione, poi una copia sfuma e l'app viene avanti", async ({
		page,
		account,
	}) => {
		await lockedApp(page, account);
		await typeDigits(page, PIN.slice(0, 5));
		await startUnlockProbe(page);
		await typeDigits(page, PIN.slice(5));
		await expect(veil(page)).toHaveCount(0);
		await expectSettled(page);
		const log = await stopUnlockProbe(page);

		expect(log.firstGoneAt! - log.tapAt, "il velo vero resta per la pulsazione").toBeGreaterThan(200);
		expect(log.frames, "il registratore ha girato").toBeGreaterThan(20);
		expect(log.cloneSeenAt, "una copia è comparsa").not.toBeNull();
		expect(log.firstGoneAt, "il velo vero se n'è andato").not.toBeNull();
		expect(log.firstGoneAt! - log.tapAt, "il velo vero resta per la pulsazione").toBeGreaterThan(200);
		expect(log.realFrames, "e per quel tempo è stato visto").toBeGreaterThan(5);
		expect(log.inertViolations, "il contenuto sotto il velo è inert finché il velo c'è").toBe(0);
		expect(log.cloneAria, "la copia è aria-hidden").toBe("true");
		expect(log.clones, "una sola copia").toBe(1);
		expect(log.cloneProps, "la copia sfuma e cresce").toEqual(["opacity", "transform"]);
		expect(log.recedeProps, "i [data-recede] vengono avanti").toEqual(["transform"]);
		expect(log.recedeFrom.some((t) => t.includes("scale(0.93)")), "da scale(.93)").toBe(true);
		expect(log.gaps, "nessun fotogramma con i dati in chiaro prima che la copia sfumi").toBe(0);
		// L'app è davvero sotto: il velo non c'è più e il contenuto non è più inert.
		expect(await page.locator("[inert]").count()).toBe(0);
	});

	/**
	 * ⚠️ Il PIN giusto e l'app nascosta durante la pulsazione (trovato dal
	 * revisore): su iOS il timer dei 290 ms resta congelato e scatterebbe al
	 * ritorno, anche ore dopo, aprendo l'app senza chiedere il PIN. Nascosta,
	 * l'app si sblocca subito, e la finestra di grazia parte da lì.
	 * Controprova: in `AppLockScreen` togliere l'ascolto di `visibilitychange`
	 * durante la pulsazione → 60 ms dopo il velo è ancora lì, in attesa del timer.
	 */
	test("il PIN giusto e l'app nascosta durante la pulsazione: lo sblocco avviene subito", async ({ page, account }) => {
		await lockedApp(page, account);
		await typeDigits(page, PIN);
		const veilStill = await page.evaluate(async () => {
			Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "hidden" });
			document.dispatchEvent(new Event("visibilitychange"));
			await new Promise((resolve) => setTimeout(resolve, 60));
			// Il velo VERO: la copia che sfuma ha gli stessi testi (`[data-lock-exit]`).
			const still = Array.from(document.querySelectorAll("p")).some(
				(p) => p.textContent?.includes("Inserisci il PIN per aprire Seichi.") && !p.closest("[data-lock-exit]"),
			);
			Object.defineProperty(document, "visibilityState", { configurable: true, get: () => "visible" });
			document.dispatchEvent(new Event("visibilitychange"));
			return still;
		});
		expect(veilStill, "nascosta durante la pulsazione, l'app si sblocca subito").toBe(false);
		const activeUntil = (await page.context().cookies()).find((c) => c.name === "seichi-lock-active-until");
		expect(activeUntil, "la finestra di grazia parte dallo sblocco").toBeDefined();
		// Tornata visibile, dentro la finestra di grazia: resta sbloccata.
		await expect(veil(page)).toHaveCount(0);
		expect(await page.locator("[inert]").count()).toBe(0);
	});

	test("il PIN sbagliato: nessuna copia, il velo resta, la scossa c'è", async ({ page, account }) => {
		await lockedApp(page, account);
		await page.evaluate(() => {
			const w = window as unknown as { __wrong: { clones: number; shake: number } };
			w.__wrong = { clones: 0, shake: 0 };
			const tick = () => {
				if (document.querySelector("[data-lock-exit]")) w.__wrong.clones++;
				const s = document.querySelector(".zg-shake");
				if (s && s.getAnimations().length > 0) w.__wrong.shake++;
				requestAnimationFrame(tick);
			};
			requestAnimationFrame(tick);
		});
		await typeDigits(page, "987650");
		await expect(page.getByText("PIN non corretto")).toBeVisible();
		await expect(page.getByText("PIN non corretto")).toHaveCount(0);
		await expect(veil(page), "il velo resta").toBeVisible();
		const wrong = await page.evaluate(() => (window as unknown as { __wrong: { clones: number; shake: number } }).__wrong);
		expect(wrong.shake, "la scossa c'è").toBeGreaterThan(3);
		expect(wrong.clones, "nessuna copia").toBe(0);
		expect(await page.locator("[data-recede]").evaluateAll((els) => els.flatMap((e) => e.getAnimations()).length), "niente viene avanti").toBe(0);
	});

	test.describe("movimento ridotto", () => {
		test.use({ reducedMotion: "reduce" });

		/**
		 * Controprova s10: in `AppLockScreen` ignorare `prefersReducedMotion()` →
		 * il velo vero resta per la pulsazione; in `unlock-motion`, ignorarlo →
		 * la copia ha anche la scala e i [data-recede] si animano.
		 */
		test("movimento ridotto: sblocco subito, la copia sfuma e basta, la pagina non si muove", async ({ page, account }) => {
			await lockedApp(page, account);
			await typeDigits(page, PIN.slice(0, 5));
			await startUnlockProbe(page);
			await typeDigits(page, PIN.slice(5));
			await expect(veil(page)).toHaveCount(0);
			await expectSettled(page);
			const log = await stopUnlockProbe(page);

			expect(log.cloneSeenAt, "una copia è comparsa").not.toBeNull();
			expect(log.firstGoneAt! - log.tapAt, "il velo vero sparisce subito: senza la pulsazione").toBeLessThan(250);
			expect(log.cloneProps, "la copia ha solo l'opacità").toEqual(["opacity"]);
			expect(log.recedeProps, "i [data-recede] non si animano").toEqual([]);
			expect(log.dotPulses, "i punti non pulsano").toBe(0);
			expect(log.gaps, "nessun fotogramma con i dati in chiaro").toBe(0);
		});
	});
});

/* ────────────────────────────── Il tema ────────────────────────────── */

test.describe("il tema", () => {
	type ThemeSpy = {
		calls: number;
		circles: { keyframes: string[] }[];
	};

	/**
	 * Una spia su `document.startViewTransition`: conta le chiamate e, a
	 * transizione pronta, legge le animazioni degli pseudo-elementi.
	 */
	async function spyOnTransitions(page: Page) {
		await page.addInitScript(() => {
			const spy: ThemeSpy = { calls: 0, circles: [] };
			(window as unknown as { __theme: ThemeSpy }).__theme = spy;
			const original = document.startViewTransition?.bind(document);
			if (!original) return;
			document.startViewTransition = ((cb?: ViewTransitionUpdateCallback) => {
				spy.calls++;
				const t = original(cb);
				t.ready
					.then(() => {
						// L'app registra il suo `.then` dopo il nostro: si guarda al fotogramma seguente.
						requestAnimationFrame(() => {
							for (const a of document.getAnimations()) {
								const e = a.effect as KeyframeEffect | null;
								if (e?.pseudoElement !== "::view-transition-new(root)") continue;
								const clip = e.getKeyframes().map((k) => String(k.clipPath));
								if (clip.some((c) => c.includes("circle"))) spy.circles.push({ keyframes: clip });
							}
						});
					})
					.catch(() => {});
				return t;
			}) as typeof document.startViewTransition;
		});
	}

	const spyOf = (page: Page) => page.evaluate(() => (window as unknown as { __theme: ThemeSpy }).__theme);
	const isDark = (page: Page) => page.evaluate(() => document.documentElement.classList.contains("dark"));
	const chip = (page: Page, name: string) => page.getByRole("radio", { name, exact: true });
	const cookie = async (page: Page, name: string) => (await page.context().cookies()).find((c) => c.name === name)?.value;

	async function openSettings(page: Page, account: TestAccount) {
		await seedBasic(account);
		await login(page, account);
		await open(page, "/impostazioni");
		await expect(chip(page, "Scuro")).toBeVisible();
		await still(page);
	}

	/** «circle(12px at 207px 530px)» → raggio e centro. */
	function parseCircle(s: string) {
		const m = s.match(/circle\(([\d.]+)px at ([\d.-]+)px ([\d.-]+)px\)/);
		if (!m) throw new Error(`clip-path inatteso: ${s}`);
		return { r: Number(m[1]), x: Number(m[2]), y: Number(m[3]) };
	}

	/**
	 * Da chiaro, «Scuro»: la classe, il cookie, e un cerchio che parte dal
	 * centro del chip e arriva all'angolo più lontano.
	 * Controprova t11: in `revealTheme`, centro del cerchio al centro della
	 * finestra.
	 */
	test("da chiaro a scuro: il cerchio parte dal chip e copre la finestra", async ({ page, account }) => {
		await spyOnTransitions(page);
		await openSettings(page, account);
		expect(await isDark(page)).toBe(false);
		const target = chip(page, "Scuro");
		const box = (await target.boundingBox())!;
		await target.click();
		await expect.poll(() => isDark(page)).toBe(true);
		await expect.poll(async () => (await spyOf(page)).circles.length, { message: "il cerchio è partito" }).toBeGreaterThan(0);
		expect(await cookie(page, "seichi-theme"), "il cookie è scritto").toBe("dark");
		expect(await cookie(page, "seichi-theme-resolved")).toBe("dark");

		const spy = await spyOf(page);
		expect(spy.calls, "una sola transizione").toBe(1);
		const [first, ...rest] = spy.circles[0].keyframes;
		const last = rest[rest.length - 1];
		const a = parseCircle(first);
		const b = parseCircle(last);
		const cx = box.x + box.width / 2;
		const cy = box.y + box.height / 2;
		expect(a.r, "parte da un cerchio di raggio 0").toBe(0);
		expect(Math.abs(a.x - cx), "dal centro del chip, in x").toBeLessThanOrEqual(2);
		expect(Math.abs(a.y - cy), "dal centro del chip, in y").toBeLessThanOrEqual(2);
		const view = page.viewportSize()!;
		const farthest = Math.hypot(Math.max(cx, view.width - cx), Math.max(cy, view.height - cy));
		expect(b.r, "arriva all'angolo più lontano").toBeGreaterThanOrEqual(farthest - 2);
		expect(b.r, "e non molto oltre").toBeLessThanOrEqual(farthest + 2);
		expect(b.x).toBe(a.x);
		expect(b.y).toBe(a.y);
		await still(page);
	});

	/** Controprova t12: in `ThemeProvider`, tolta la condizione `nextResolved !== resolved`. */
	test("«Sistema» quando il sistema è già sullo stesso tema: nessuna transizione", async ({ page, account }) => {
		await page.emulateMedia({ colorScheme: "light" });
		await spyOnTransitions(page);
		await openSettings(page, account);
		await chip(page, "Scuro").click();
		await expect.poll(() => isDark(page)).toBe(true);
		await expect.poll(async () => (await spyOf(page)).calls, { message: "la spia vede una transizione vera" }).toBe(1);
		await still(page);
		await chip(page, "Chiaro").click();
		await expect.poll(() => isDark(page)).toBe(false);
		await expect.poll(async () => (await spyOf(page)).calls).toBe(2);
		await still(page);

		// Il sistema è chiaro e il tema è già chiaro: niente da mostrare.
		await chip(page, "Sistema").click();
		await expect(chip(page, "Sistema")).toHaveAttribute("aria-checked", "true");
		await page.waitForTimeout(300);
		expect((await spyOf(page)).calls, "nessuna transizione nuova").toBe(2);
		expect(await isDark(page)).toBe(false);
		expect(await cookie(page, "seichi-theme"), "ma la scelta è scritta").toBe("system");
	});

	/** Il browser senza View Transition: il tema cambia di colpo, senza errori (`pageErrors` è automatico). */
	test("un browser senza startViewTransition: il tema cambia di colpo", async ({ page, account }) => {
		await page.addInitScript(() => {
			Object.defineProperty(Document.prototype, "startViewTransition", { value: undefined, configurable: true });
		});
		await openSettings(page, account);
		expect(await page.evaluate(() => typeof document.startViewTransition), "il browser non ce l'ha").toBe("undefined");
		await chip(page, "Scuro").click();
		await expect.poll(() => isDark(page)).toBe(true);
		await expect(chip(page, "Scuro")).toHaveAttribute("aria-checked", "true");
		expect(await cookie(page, "seichi-theme")).toBe("dark");
		expect(
			await page.evaluate(() => document.getAnimations().filter((a) => (a.effect as KeyframeEffect).pseudoElement).length),
			"nessun pseudo-elemento animato",
		).toBe(0);
	});

	test.describe("movimento ridotto", () => {
		test.use({ reducedMotion: "reduce" });

		/** Controprova t14: in `theme-motion`, `prefersReducedMotion()` ignorato → una chiamata a `startViewTransition`. */
		test("movimento ridotto: nessuna transizione, il tema cambia", async ({ page, account }) => {
			await spyOnTransitions(page);
			await openSettings(page, account);
			await chip(page, "Scuro").click();
			await expect.poll(() => isDark(page)).toBe(true);
			await page.waitForTimeout(300);
			expect((await spyOf(page)).calls, "nessuna chiamata a startViewTransition").toBe(0);
			expect(await cookie(page, "seichi-theme")).toBe("dark");
		});
	});

	/** Dal menu profilo (in home) il cerchio parte dall'interruttore. */
	test("dall'interruttore del menu profilo il cerchio parte dall'interruttore", async ({ page, account }) => {
		await spyOnTransitions(page);
		await seedBasic(account);
		await login(page, account);
		await open(page, "/?conto=");
		await page.getByRole("button", { name: /Prova Collaudo/ }).first().click();
		const toggle = page.getByRole("switch", { name: "Modalità scura" });
		await expect(toggle).toBeVisible();
		await still(page);
		// L'interruttore sta dentro un contenitore: il cerchio parte dal contenitore.
		const box = (await toggle.locator("..").boundingBox())!;
		await toggle.click();
		await expect.poll(() => isDark(page)).toBe(true);
		await expect.poll(async () => (await spyOf(page)).circles.length).toBeGreaterThan(0);
		const a = parseCircle((await spyOf(page)).circles[0].keyframes[0]);
		expect(a.r).toBe(0);
		expect(Math.abs(a.x - (box.x + box.width / 2)), "in x").toBeLessThanOrEqual(2);
		expect(Math.abs(a.y - (box.y + box.height / 2)), "in y").toBeLessThanOrEqual(2);
	});
});
