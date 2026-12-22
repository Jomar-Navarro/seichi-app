import type { Page } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic, todayNoon } from "./support/seed";

/**
 * Il foglio (#280): sale con la molla, la pagina arretra, si trascina, e alla
 * chiusura una copia esce mentre il pannello vero è già smontato.
 *
 * Si misurano posizioni e stati, mai scatti a metà corsa: dove serve un punto
 * preciso della corsa, le animazioni si fermano a un tempo dato.
 *
 * ⚠️ Il resto della suite gira col movimento ridotto (scheda §8: la copia ha gli
 * stessi testi del pannello); questi scenari no.
 */
test.use({ reducedMotion: "no-preference" });

const RECEDED = "translateY(14px) scale(0.925)";

/** Il pannello, chi lo muove, la pagina dietro, e le copie che escono. */
function sheetState(page: Page) {
	return page.evaluate(() => {
		const dialog = document.querySelector<HTMLElement>('[role="dialog"]');
		const carrier = dialog?.parentElement ?? null;
		const content = document.querySelector<HTMLElement>('[data-recede="page"]');
		return {
			open: dialog !== null,
			carrier: carrier?.style.transform ?? null,
			drawn: carrier ? getComputedStyle(carrier).transform : null,
			height: carrier?.offsetHeight ?? 0,
			page: content?.style.transform ?? null,
			clip: content?.style.clipPath ?? "",
			overflow: document.body.style.overflow,
			exits: document.querySelector("[data-sheet-exits]")?.children.length ?? -1,
		};
	});
}

/** Finché qualcosa di `element.animate()` corre: gli scheletri pulsano per sempre, e non contano. */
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

/** Apre il pannello del movimento dal «+» e aspetta che sia fermo. */
async function openSheet(page: Page) {
	await page.locator("[data-fab]").filter({ visible: true }).click();
	await expect(page.getByRole("dialog")).toBeVisible();
	await still(page);
}

/** Il punto da cui il foglio si prende: il titolo, nell'intestazione. */
async function header(page: Page) {
	const box = (await page.getByRole("dialog").getByRole("heading", { name: "Nuovo movimento" }).boundingBox())!;
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

/**
 * Sale con la molla, e la pagina arretra quanto lui è salito; a fine corsa il
 * foglio non ha `transform`, o le tendine `fixed` dentro di lui si sposterebbero.
 *
 * Controprova: togliere `data-recede` da `MainContentShell` (la pagina non
 * arretra), o lasciare a `placeSheet` un `translateY(0px)` a riposo.
 */
test("il foglio sale con la molla, e la pagina arretra con lui", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");

	// A un decimo di secondo dalla partenza: il foglio fra i due estremi, la pagina a metà.
	const mid = await page.evaluate(async () => {
		[...document.querySelectorAll<HTMLElement>("[data-fab]")].find((e) => e.checkVisibility())!.click();
		// React monta il foglio nel suo turno, non dentro il click.
		await new Promise((r) => requestAnimationFrame(r));
		const mine = document.getAnimations().filter((a) => !(a instanceof CSSAnimation) && !(a instanceof CSSTransition));
		for (const a of mine) {
			a.pause();
			a.currentTime = 100;
		}
		const carrier = document.querySelector('[role="dialog"]')!.parentElement!;
		const content = document.querySelector('[data-recede="page"]');
		const out = {
			y: new DOMMatrix(getComputedStyle(carrier).transform).m42,
			height: carrier.offsetHeight,
			// Senza nessuno che arretri, la pagina è ferma a 1.
			scale: content ? new DOMMatrix(getComputedStyle(content).transform).a : 1,
		};
		for (const a of mine) a.play();
		return out;
	});
	expect(mid.y, "a metà corsa, il foglio è salito").toBeGreaterThan(0);
	expect(mid.y, "ma non è ancora arrivato").toBeLessThan(mid.height);
	expect(mid.scale, "la pagina sta arretrando").toBeLessThan(1);
	expect(mid.scale, "ma non del tutto").toBeGreaterThan(0.925);

	await still(page);
	const end = await sheetState(page);
	expect(end.carrier, "a riposo, nessun transform scritto").toBe("");
	expect(end.drawn, "e nessuno disegnato").toBe("none");
	expect(end.page, "la pagina è arretrata del tutto").toBe(RECEDED);
	expect(end.clip, "ritagliata a ciò che si vede, con gli angoli a 28").toMatch(/^inset\(.*round 28px\)$/);
	expect(end.overflow, "e dietro il foglio non scorre").toBe("hidden");
});

/**
 * La finestra cambia a foglio aperto (il telefono si gira; su Android la
 * tastiera, con `interactive-widget=resizes-content`, ridimensiona la pagina):
 * la card arretrata resta ritagliata a ciò che si vede, con l'origine in cima.
 *
 * ⚠️ Il difetto che custodisce: la misura leggeva il rettangolo della pagina
 * già arretrata, e origine e ritaglio scivolavano di 7,5% dello scorrimento più 14.
 *
 * Controprova: in `fit()`, usare `rect.top` così com'è.
 */
test("girando il telefono col foglio aperto, la pagina resta ritagliata a ciò che si vede", async ({
	page,
	account,
}) => {
	const seeded = await seedBasic(account);
	await insertMovements(
		account,
		Array.from({ length: 40 }, (_, i) => ({
			type: "spesa",
			amount: 10 + i,
			account_id: seeded.accounts.principale,
			category_id: seeded.cat("Alimentari"),
			date: todayNoon(i),
		})),
	);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	// Le righe arrivano dal browser dopo lo scheletro: si scorre finché ci sono.
	await expect
		.poll(() => page.evaluate(() => (window.scrollTo(0, 900), scrollY)), { message: "la lista scorre" })
		.toBeGreaterThan(500);
	const scrolled = await page.evaluate(() => scrollY);
	await openSheet(page);

	// La card comincia in cima al documento: scorsa di `scrolled`, ciò che si vede
	// comincia `scrolled` pixel sotto il suo bordo.
	const before = await page.evaluate(() => document.querySelector<HTMLElement>('[data-recede="page"]')!.style.transformOrigin);
	expect(before).toBe(`50% ${scrolled}px`);

	await page.setViewportSize({ width: 414, height: 700 });
	await expect
		.poll(() => page.evaluate(() => document.querySelector<HTMLElement>('[data-recede="page"]')!.style.transformOrigin))
		.toBe(`50% ${scrolled}px`);
	const clip = await page.evaluate(() => document.querySelector<HTMLElement>('[data-recede="page"]')!.style.clipPath);
	expect(clip, "il ritaglio comincia dove comincia ciò che si vede").toMatch(new RegExp(`^inset\\(${scrolled}px 0px `));
});

/**
 * Si prende dalla maniglia e dall'intestazione, mai dal contenuto, che scorre.
 * Trascinare non seleziona il titolo: in WebKit il secondo trascinamento,
 * partito sopra la selezione del primo, la trascinava al posto del foglio.
 *
 * Su un foglio di `BottomSheetShell`: lì il gesto si ascolta su tutto ciò che
 * scorre, e a scegliere è `isGrab` (nel pannello del movimento l'ascolta la
 * sola intestazione).
 *
 * Controprova: in `isGrab`, accettare ogni punto del pannello (il contenuto
 * trascina); togliere `userSelect` dall'intestazione in `BottomSheetShell` (il
 * titolo si seleziona).
 */
test("si trascina dall'intestazione, non dal contenuto, e non seleziona il testo", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/conti");
	await page.getByRole("button", { name: "Nuovo conto" }).filter({ visible: true }).first().click();
	await expect(page.getByRole("dialog")).toBeVisible();
	await still(page);

	const content = (await page.getByRole("dialog").getByText("Tipo", { exact: true }).boundingBox())!;
	await page.mouse.move(content.x + 10, content.y + content.height / 2);
	await page.mouse.down();
	await page.mouse.move(content.x + 10, content.y + 200, { steps: 8 });
	expect((await sheetState(page)).carrier, "dal contenuto il foglio non si muove").toBe("");
	await page.mouse.up();
	// Il mouse sul contenuto ne seleziona il testo, ed è giusto: conta l'intestazione.
	await page.evaluate(() => getSelection()?.removeAllRanges());

	// In diagonale, come un dito vero: il foglio segue solo la verticale, e il
	// puntatore scorre lungo il titolo. In verticale resterebbe sulla stessa
	// lettera, e il titolo non si selezionerebbe nemmeno senza la difesa.
	const title = (await page.getByRole("dialog").getByRole("heading", { name: "Nuovo conto" }).boundingBox())!;
	const at = { x: title.x + 4, y: title.y + title.height / 2 };
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.move(at.x + Math.min(120, title.width - 8), at.y + 200, { steps: 8 });
	const dragged = await sheetState(page);
	expect(dragged.carrier, "dall'intestazione segue il dito").toBe("translateY(200px)");
	expect(dragged.page, "e la pagina torna avanti con lui").not.toBe(RECEDED);
	await page.waitForTimeout(150); // il dito si ferma: nessuna velocità
	await page.mouse.up();
	expect(await page.evaluate(() => getSelection()?.toString() ?? ""), "nessun testo selezionato").toBe("");
	await still(page);
	const back = await sheetState(page);
	expect(back.open && back.carrier === "" && back.page === RECEDED, "lasciato fermo, torna su").toBe(true);
});

type Point = { x: number; y: number; ms: number };

/**
 * Un gesto del mouse con i suoi tempi: ogni punto porta i millisecondi dalla
 * pressione, e Chromium li usa per `event.timeStamp` (`Input.dispatchMouseEvent`
 * con `timestamp`). Con `page.mouse` i tempi li decide il carico della macchina:
 * a suite intera, fra l'ultimo movimento e il rilascio passavano più di 60 ms, e
 * il colpo secco diventava un dito fermo.
 */
async function gesture(page: Page, points: Point[]) {
	const cdp = await page.context().newCDPSession(page);
	const t0 = Date.now() / 1000;
	const send = (type: "mousePressed" | "mouseMoved" | "mouseReleased", p: Point, buttons: number) =>
		cdp.send("Input.dispatchMouseEvent", {
			type,
			x: p.x,
			y: p.y,
			button: "left",
			buttons,
			clickCount: 1,
			timestamp: t0 + p.ms / 1000,
		});
	const [first, ...rest] = points;
	await send("mousePressed", first, 1);
	for (const p of rest) await send("mouseMoved", p, 1);
	await send("mouseReleased", points.at(-1)!, 0);
	await cdp.detach();
}

/**
 * Al rilascio conta dove andrebbe a finire: un colpo secco chiude anche da
 * poco, chi torna indietro col dito non chiude nemmeno oltre il 42%.
 *
 * Controprova: in `onPointerUp`, decidere con la sola posizione
 * (`shouldDismiss(motion.offset, 0, motion.height)`).
 */
test("un colpo secco chiude, un ripensamento no", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await openSheet(page);
	const { height } = await sheetState(page);
	const at = await header(page);
	const point = (dy: number, ms: number) => ({ x: at.x, y: at.y + dy, ms });

	// Il ripensamento: giù oltre il 42% in un sesto di secondo, fermo, poi su
	// di scatto, e lasciato ancora oltre il 42%.
	const down = Array.from({ length: 10 }, (_, i) => point((height * 0.6 * (i + 1)) / 10, 16 * (i + 1)));
	await gesture(page, [point(0, 0), ...down, point(height * 0.6, 320), point(height * 0.55, 336), point(height * 0.5, 352)]);
	await still(page);
	const kept = await sheetState(page);
	expect(kept.open && kept.carrier === "", "tornato su, ancora aperto").toBe(true);

	// Il colpo secco: settanta pixel in due fotogrammi.
	await gesture(page, [point(0, 0), point(30, 16), point(70, 32)]);
	await expect(page.getByRole("dialog"), "il colpo secco lo chiude").toHaveCount(0);
});

/**
 * Chiudere restituisce subito il fuoco e lo sfondo, mentre una copia esce: il
 * pannello vero si è già smontato. La copia non è un secondo dialog, non ha gli
 * `id` del pannello e non si raggiunge.
 *
 * Controprova: in `copyOf`, non togliere gli `id` e il ruolo, o non renderla
 * `inert`.
 */
test("chiudendo, fuoco e pagina tornano subito, e una copia esce", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	// Dalla tastiera: il fuoco deve tornare a chi lo aveva.
	await page.locator("[data-fab]").filter({ visible: true }).focus();
	await page.keyboard.press("Enter");
	await expect(page.getByRole("dialog")).toBeVisible();
	await still(page);

	// La X e la lettura nello stesso istante della pagina: un giro di andata e
	// ritorno, con la macchina carica, può arrivare a copia già uscita.
	const closing = await page.evaluate(async () => {
		document.querySelector<HTMLElement>('[role="dialog"] [aria-label="Chiudi"]')!.click();
		// React smonta il pannello nel suo turno, e la copia entra un microtask dopo.
		await new Promise((r) => requestAnimationFrame(r));
		const copy = document.querySelector<HTMLElement>("[data-sheet-exits] > *");
		return {
			// Il pannello vero, fuori dallo strato delle copie: se la copia tenesse il
			// ruolo, lo dice l'asserzione sulla copia, non questa.
			dialogs: [...document.querySelectorAll('[role="dialog"]')].filter((d) => !d.closest("[data-sheet-exits]")).length,
			focus: document.activeElement?.hasAttribute("data-fab") ?? false,
			background: document.querySelector('[data-recede="page"]')!.closest("[inert]") === null,
			copy: copy
				? {
						inert: copy.inert,
						hidden: copy.getAttribute("aria-hidden"),
						ids: copy.querySelectorAll("[id]").length,
						roles: copy.querySelectorAll("[role]").length + (copy.hasAttribute("role") ? 1 : 0),
					}
				: null,
		};
	});
	expect(closing.dialogs, "il pannello vero è già smontato").toBe(0);
	expect(closing.focus, "il fuoco è già sul +").toBe(true);
	expect(closing.background, "lo sfondo non è più inerte").toBe(true);
	expect(closing.copy, "una copia sta uscendo").toEqual({ inert: true, hidden: "true", ids: 0, roles: 0 });

	await still(page);
	const after = await sheetState(page);
	expect(after.exits, "uscita, la copia si cancella").toBe(0);
	expect([after.page, after.clip, after.overflow], "e la pagina torna com'era").toEqual(["", "", ""]);
});

/**
 * Riaprire mentre la copia esce riprende dalla sua posizione, con la sua
 * velocità, e la pagina resta arretrata invece di tornare avanti nel mezzo.
 *
 * Due letture nello stesso istante: dove stava la copia quando il foglio nuovo
 * l'ha ripresa, e da dove parte la molla nuova (il suo primo fotogramma).
 *
 * Controprova: `takeOver` che restituisce sempre `null` (il foglio riparte dal fondo).
 */
test("riaprendo mentre esce, il foglio riparte da dove era la copia", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	await openSheet(page);
	// Chiudere, lasciarla scendere per un poco, riaprire: dentro la pagina, perché
	// la copia è in viaggio per mezzo secondo e la macchina può essere carica.
	const resumed = await page.evaluate(async () => {
		document.querySelector<HTMLElement>('[role="dialog"] [aria-label="Chiudi"]')!.click();
		const layer = document.querySelector("[data-sheet-exits]")!;
		// A 80 ms della SUA animazione, non dell'orologio: con la macchina lenta
		// 80 ms passano prima del suo primo fotogramma, e la copia è ancora a 0
		// (rosso in CI su master, 2026-12-21).
		const leaving = () =>
			layer.getAnimations({ subtree: true }).find((a) => {
				const effect = a.effect as KeyframeEffect;
				return !!effect.target?.querySelector("h2") && "transform" in (effect.getKeyframes()[0] ?? {});
			});
		const deadline = performance.now() + 5000;
		// E a voce del pannello già tolta dalla cronologia: riaprendo prima, quel
		// passo indietro arriva dopo e chiude il foglio nuovo.
		const closed = () => typeof history.state?.seichiDepth !== "number";
		while (!(leaving() && closed()) && performance.now() < deadline) await new Promise((r) => setTimeout(r));
		const copy = leaving();
		if (!copy || !closed()) throw new Error("la copia non è in viaggio, o la chiusura non è finita");
		copy.currentTime = 80;
		const cancel = Animation.prototype.cancel;
		let seen: number | null = null;
		Animation.prototype.cancel = function (this: Animation) {
			const target = (this.effect as KeyframeEffect | null)?.target;
			if (seen === null && target instanceof HTMLElement && layer.contains(target) && target.querySelector("h2")) {
				// Al tempo della sua animazione, fra i due fotogrammi che lo circondano.
				const effect = this.effect as KeyframeEffect;
				const ys = effect.getKeyframes().map((k) => Number(/translateY\(([-\d.]+)px\)/.exec(String(k.transform))![1]));
				const f = (Number(this.currentTime) / Number(effect.getComputedTiming().duration)) * (ys.length - 1);
				const i = Math.min(Math.floor(f), ys.length - 2);
				seen = ys[i] + (ys[i + 1] - ys[i]) * (f - i);
			}
			return cancel.call(this);
		};
		try {
			[...document.querySelectorAll<HTMLElement>("[data-fab]")].find((e) => e.checkVisibility())!.click();
			await new Promise((r) => requestAnimationFrame(r));
		} finally {
			Animation.prototype.cancel = cancel;
		}
		const carrier = document.querySelector('[role="dialog"]')?.parentElement;
		const first = carrier
			?.getAnimations()
			.map((a) => (a.effect as KeyframeEffect).getKeyframes()[0]?.transform)
			.find(Boolean);
		return {
			seen,
			start: first ? Number(/translateY\(([-\d.]+)px\)/.exec(String(first))![1]) : null,
			exits: layer.children.length,
		};
	});
	expect(resumed.exits, "la copia è sparita").toBe(0);
	expect(resumed.seen, "la copia era in viaggio").toBeGreaterThan(20);
	expect(Math.abs(resumed.start! - resumed.seen!), `copia ${resumed.seen}, foglio nuovo ${resumed.start}`).toBeLessThan(3);

	await still(page);
	expect((await sheetState(page)).page, "la pagina è rimasta arretrata").toBe(RECEDED);
});

type Recorded = { moves: boolean; fades: boolean; glass: boolean; holdsGlass: boolean; inDialog: boolean };

/**
 * Ogni `element.animate()` della pagina, da qui in poi, letto quando parte: sposta
 * o sfuma, e su chi. `glass`: l'elemento porta una sfocatura; `holdsGlass`: ne
 * contiene una. Registrate alla partenza, perché a dissolvenza finita
 * `getAnimations()` non ha più niente da dire.
 */
async function recordAnimations(page: Page) {
	await page.addInitScript(() => {
		const calls: Recorded[] = [];
		(window as unknown as { __animations: typeof calls }).__animations = calls;
		const blurs = (el: Element) => getComputedStyle(el).backdropFilter.includes("blur");
		const animate = Element.prototype.animate;
		Element.prototype.animate = function (keyframes, options) {
			const names = Array.isArray(keyframes) ? Object.keys(keyframes[0] ?? {}) : Object.keys(keyframes ?? {});
			calls.push({
				moves: names.some((name) => ["transform", "translate", "scale"].includes(name)),
				fades: names.includes("opacity"),
				glass: blurs(this),
				holdsGlass: [...this.querySelectorAll("*")].some(blurs),
				inDialog: this.closest('[role="dialog"]') !== null,
			});
			return animate.call(this, keyframes, options);
		};
	});
	return () => page.evaluate(() => (window as unknown as { __animations: Recorded[] }).__animations.splice(0));
}

/**
 * Col movimento ridotto il foglio sfuma entrando e uscendo, e la pagina non
 * arretra. Il trascinamento resta, perché è il dito a muovere; lasciato, il
 * foglio torna a posto di colpo.
 *
 * Controprova: togliere `prefersReducedMotion()` da `sheetMode`.
 */
test("con movimento ridotto il foglio sfuma, e niente si sposta da sé", async ({ page, account }) => {
	await page.emulateMedia({ reducedMotion: "reduce" });
	await seedBasic(account);
	await login(page, account);
	const animations = await recordAnimations(page);
	await open(page, "/transazioni?conto=");
	await animations();

	await openSheet(page);
	const opened = await animations();
	expect(opened.some((a) => a.fades), "entra sfumando").toBe(true);
	expect(opened.filter((a) => a.moves), "senza spostare niente").toEqual([]);
	expect((await sheetState(page)).page, "la pagina non arretra").toBe("");

	const at = await header(page);
	await page.mouse.move(at.x, at.y);
	await page.mouse.down();
	await page.mouse.move(at.x, at.y + 100, { steps: 5 });
	expect((await sheetState(page)).carrier, "il dito lo muove").toBe("translateY(100px)");
	await page.waitForTimeout(150);
	await page.mouse.up();
	expect((await sheetState(page)).carrier, "lasciato, torna a posto di colpo").toBe("");

	await page.getByRole("dialog").getByRole("button", { name: "Chiudi" }).click();
	await still(page);
	const closed = await animations();
	expect(closed.some((a) => a.fades), "esce sfumando").toBe(true);
	expect(closed.filter((a) => a.moves), "senza spostarsi").toEqual([]);
});

/**
 * Una dissolvenza, entrando e uscendo: il vetro del pannello sfuma da sé, e
 * nessuno che lo contiene sfuma (neanche nella copia che esce).
 */
async function glassFades(page: Page, animations: () => Promise<Recorded[]>, what: string) {
	await expect(page.getByRole("dialog")).toBeVisible();
	await still(page);
	const opened = await animations();
	expect(opened.some((a) => a.fades && a.glass && a.inDialog), `${what}: il vetro sfuma da sé`).toBe(true);
	expect(opened.filter((a) => a.fades && a.holdsGlass), `${what}: nessuno che lo contiene sfuma`).toEqual([]);
	// Esc chiude senza scrivere niente, anche la conferma di un'eliminazione.
	await page.keyboard.press("Escape");
	await expect(page.getByRole("dialog")).toHaveCount(0);
	await still(page);
	const closed = await animations();
	expect(closed.some((a) => a.fades), `${what}: la copia esce sfumando`).toBe(true);
	expect(closed.filter((a) => a.fades && a.holdsGlass), `${what}: anche lei, a strati`).toEqual([]);
}

/**
 * Sul computer i pannelli sono centrati e non vengono da nessun bordo: sfumano,
 * e la pagina resta. Dove c'è un vetro sfumano i suoi strati, non il guscio: un
 * antenato che sfuma diventa la radice del `backdrop-filter`, e il vetro perde
 * la sfocatura fino all'ultimo fotogramma. Lo stesso nella conferma.
 *
 * Controprova: togliere `data-sheet-fade` dal guscio di vetro di
 * `BottomSheetShell` e da `ConfirmDialog` (sfuma il guscio intero).
 */
test("@desktop sul computer i pannelli sfumano, e il vetro con loro", async ({ page, account }) => {
	const s = await seedBasic(account);
	await account.rest("POST", "recurring_rules", {
		user_id: account.id,
		account_id: s.accounts.principale,
		category_id: s.cat("Spotify"),
		type: "abbonamento",
		amount: 11.99,
		frequency: "mensile",
		start_date: "2099-01-01",
		next_run: "2099-01-01",
	});
	await login(page, account);
	const animations = await recordAnimations(page);
	await open(page, "/transazioni?conto=");
	await animations();

	await page.getByRole("button", { name: "Nuovo movimento" }).filter({ visible: true }).first().click();
	await expect(page.getByRole("dialog")).toBeVisible();
	const opened = await animations();
	expect(opened.some((a) => a.fades) && !opened.some((a) => a.moves), "sfuma, senza muoversi").toBe(true);
	expect((await sheetState(page)).page, "la pagina resta").toBe("");
	await still(page);
	await page.keyboard.press("Escape");
	await still(page);

	// Il pannello delle ricorrenti è ancora sul vetro di prima.
	await open(page, "/impostazioni/ricorrenti");
	await animations();
	await page.getByRole("button", { name: "modifica", exact: true }).filter({ visible: true }).first().click();
	await glassFades(page, animations, "il foglio di vetro");

	await open(page, "/impostazioni/categorie");
	await animations();
	await page.getByRole("button", { name: "Elimina" }).filter({ visible: true }).first().click();
	await glassFades(page, animations, "la conferma");
});

/**
 * Chiuso a metà entrata, il pannello esce da dove era arrivato.
 *
 * ⚠️ Il difetto che custodisce: le dissolvenze si fermavano prima di leggerne
 * l'opacità, che tornava quella d'arrivo; il pannello si accendeva di colpo e
 * poi sfumava.
 *
 * Controprova: in `exitSheet`, fermare le dissolvenze prima di leggere le opacità.
 */
test("@desktop chiuso a metà entrata, la copia sfuma da dove era", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/transazioni?conto=");
	const opener = page.getByRole("button", { name: "Nuovo movimento" }).filter({ visible: true }).first();
	// Aprire, fermare le dissolvenze a un decimo, la X e la copia letta subito:
	// tutto in un `evaluate`. L'entrata dura 200 ms e l'uscita 130, meno di un
	// giro di andata e ritorno su una macchina carica: col clic a parte, l'entrata
	// era già finita, e l'opacità già a 1.
	const from = await opener.evaluate(async (button) => {
		(button as HTMLElement).click();
		const deadline = performance.now() + 5000;
		let dialog = document.querySelector('[role="dialog"]');
		while (!dialog && performance.now() < deadline) {
			await new Promise((r) => requestAnimationFrame(r));
			dialog = document.querySelector('[role="dialog"]');
		}
		if (!dialog) throw new Error("il pannello non si è aperto");
		const running = document.getAnimations().filter((x) => !(x instanceof CSSAnimation) && !(x instanceof CSSTransition));
		// Del pannello, non della pagina dietro: chi sfuma lo contiene o ci sta dentro.
		const entering = running.filter((a) => {
			const effect = a.effect as KeyframeEffect;
			const target = effect.target;
			return !!target && (target.contains(dialog) || dialog.contains(target)) && "opacity" in (effect.getKeyframes()[0] ?? {});
		});
		if (entering.length === 0) throw new Error("nessuna dissolvenza d'entrata da fermare: il pannello è già arrivato");
		for (const a of running) {
			a.pause();
			a.currentTime = 20;
		}
		document.querySelector<HTMLElement>('[role="dialog"] [aria-label="Chiudi"]')!.click();
		await new Promise((r) => requestAnimationFrame(r));
		const copy = document.querySelector("[data-sheet-exits] > *");
		const levels = [...(copy?.querySelectorAll("*") ?? [])].flatMap((el) =>
			el.getAnimations().map((a) => (a.effect as KeyframeEffect).getKeyframes()[0]?.opacity),
		);
		return levels.filter((v) => v !== undefined).map(Number);
	});
	expect(from.length, "la copia sfuma").toBeGreaterThan(0);
	expect(Math.max(...from), `parte da ${from.join(", ")}`).toBeLessThan(0.95);
	await still(page);
});
