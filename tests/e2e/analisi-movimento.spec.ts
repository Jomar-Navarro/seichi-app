import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic } from "./support/seed";

/**
 * Il movimento di Analisi (#283, 29e, scheda `movimento.md` §4.6): le colonne
 * sono ferme all'apertura e passano dall'altezza vecchia alla nuova quando
 * cambia il periodo; la fascia del periodo letto segue il dito; il fondo del
 * chip del periodo scivola; il report non ha alcun movimento; col movimento
 * ridotto niente cambia posizione per animazione.
 *
 * Si misurano posizioni e altezze A SCHERMO, mai scatti: dove serve un punto
 * della corsa le animazioni si fermano (`pause()`, `currentTime`) e si legge
 * nello stesso `evaluate`. Il resto della suite gira col movimento ridotto;
 * questi scenari no (salvo gli ultimi, che lo vogliono).
 *
 * Controprove (ognuna rossa per la ragione scritta, poi tolta):
 *   a1 · `isAnimationActive="auto"` su un `Bar`: cade «colonne ferme
 *        all'apertura» (le altezze crescono sotto gli occhi). «Il report
 *        appena aperto è completo» NON è caduto con questa mutazione né col
 *        togliere `printable ? null :` da `track`: non ha una controprova
 *        semplice (a primo montaggio `settleColumn` non anima, e il report
 *        non ha mai un periodo precedente);
 *   a2 · togliere la chiamata a `settleColumn` da `Column`: cade «cambiando
 *        periodo le colonne passano dall'altezza vecchia alla nuova» (nessuna
 *        colonna anima). Il controllo «solo importi veri» (ogni cifra letta è
 *        del prima o del dopo) guarda un'interpolazione della lettura: con
 *        `reading.entrate + 1` non cade, perché sfalsa prima e dopo insieme;
 *   a3 · «interrotta a metà, riparte da dove è» era rosso sulla prima stesura,
 *        che leggeva la scala di adesso dallo stile: le colonne vecchie sono
 *        smontate da Recharts, un nodo staccato non ha stile, e il «prima» era
 *        l'altezza piena del periodo interrotto (la colonna 0 da 141 px invece
 *        dei 166 a schermo). Verde da quando `scaleNow` legge l'animazione
 *        (`getComputedTiming().progress`);
 *   a4 · in `moveBand` restituire sempre `null`: cade «la fascia segue il
 *        dito» (nessun movimento, la fascia è già dov'è); togliere
 *        `onClickCapture` dal grafico: NON cade nemmeno «il dito che scorre»
 *        (col protocollo il clic del rilascio non arriva a un bottone che
 *        cambi la lettura): quella guardia non ha controprova qui;
 *   a5 · togliere la chiamata a `play()` da `ChipPebble`: cade «il ciottolo
 *        scivola» (il fondo è già al chip nuovo);
 *   a6 · come a1 per il report;
 *   a8 · in `onClickCapture` scartare sempre se c'è un istante (`if (at)`, senza
 *        il confronto con `RELEASE_CLICK_MS`): cade «il rilascio fuori dal
 *        grafico non scarta un clic da tastiera di dopo» (la lettura resta
 *        sull'ultima colonna del dito: il pointerup arriva al grafico per la
 *        cattura implicita del tocco, e il flag resta acceso);
 *   a7 · ignorare `prefersReducedMotion()` in `settleColumn`, in `moveBand` e
 *        in `ChipPebble`: cadono i tre scenari «movimento ridotto».
 */
test.use({ reducedMotion: "no-preference" });

/** Le colonne disegnate (le entrate e le uscite di ogni periodo), nell'ordine in cui stanno sullo schermo. */
const COLUMNS = '[role="group"] svg [style*="transform-origin"]';
/** Quelle del report: senza gruppo né comandi, il grafico e basta. */
const REPORT_COLUMNS = 'svg [style*="transform-origin"]';

function monthsAgo(back: number, day: number) {
	const d = new Date();
	return new Date(d.getFullYear(), d.getMonth() - back, day, 12).toISOString().slice(0, 19);
}

/** Quattordici mesi di entrate e uscite diverse: ogni periodo ha altezze sue. */
async function seedMonths(account: TestAccount) {
	const s = await seedBasic(account);
	const rows = [];
	for (let m = 0; m < 14; m++) {
		rows.push({ type: "entrata", amount: 1000 + m * 150, account_id: s.accounts.principale, category_id: s.cat("Stipendio"), date: monthsAgo(m, 3) });
		rows.push({ type: "spesa", amount: 300 + ((m * 397) % 900), account_id: s.accounts.principale, category_id: s.cat("Alimentari"), date: monthsAgo(m, 5) });
	}
	await insertMovements(account, rows);
}

async function openAnalisi(page: Page, account: TestAccount, path = "/analisi?periodo=mese&conto=", columns = COLUMNS) {
	await seedMonths(account);
	await login(page, account);
	await open(page, path);
	await page.waitForSelector(columns);
}

/** Le altezze a schermo, in ordine da sinistra a destra (entrata, uscita, entrata…). */
const heightsOf = (page: Page, columns = COLUMNS) =>
	page.evaluate((sel) => {
		const els = [...document.querySelectorAll(sel)].map((e) => ({ x: e.getBoundingClientRect().left, h: e.getBoundingClientRect().height }));
		return els.sort((a, b) => a.x - b.x).map((e) => Math.round(e.h * 10) / 10);
	}, columns);

/** Quante animazioni di `element.animate()` stanno guidando una colonna. */
const columnAnimations = (page: Page, columns = COLUMNS) =>
	page.evaluate(
		(sel) => document.getAnimations().filter((a) => a.effect instanceof KeyframeEffect && a.effect.target instanceof Element && a.effect.target.matches(sel)).length,
		columns,
	);

/** Finché qualcosa di `element.animate()` corre (gli scheletri pulsano e non contano). */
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

/**
 * All'apertura le colonne sono ferme: nessuna animazione, e le altezze sono le
 * stesse subito e dopo 300 ms. Recharts le faceva crescere mentre si leggeva.
 *
 * Controprova: `isAnimationActive="auto"` (a1).
 */
test("colonne ferme all'apertura", async ({ page, account }) => {
	await openAnalisi(page, account);
	await expect.poll(async () => (await heightsOf(page)).every((h) => h > 0)).toBe(true);
	const first = await heightsOf(page);
	expect(first.length, "le colonne ci sono").toBeGreaterThan(4);
	expect(await columnAnimations(page), "nessuna animazione sulle colonne").toBe(0);
	await page.waitForTimeout(300);
	expect(await heightsOf(page), "le altezze non cambiano").toEqual(first);
	expect(await columnAnimations(page)).toBe(0);
});

/** Il report appena aperto è completo: niente animazioni, altezze già finali (si stampa subito, 23b). */
test("il report appena aperto è completo", async ({ page, account }) => {
	await openAnalisi(page, account, "/analisi/report?periodo=mese&conto=", REPORT_COLUMNS);
	await expect.poll(async () => (await heightsOf(page, REPORT_COLUMNS)).length).toBeGreaterThan(4);
	const first = await heightsOf(page, REPORT_COLUMNS);
	expect(await columnAnimations(page, REPORT_COLUMNS), "nessuna animazione sulle colonne").toBe(0);
	await page.waitForTimeout(600);
	expect(await heightsOf(page, REPORT_COLUMNS), "le altezze erano già quelle finali").toEqual(first);
	expect(first.every((h) => h > 0)).toBe(true);
});

type Move = { from: number; mid: number; final: number };

/**
 * Cambio periodo: clic sul chip, poi al primo fotogramma in cui una colonna
 * anima si ferma tutto a metà corsa. Una colonna sta fra l'altezza di partenza
 * (letta dalla sua stessa animazione) e quella d'arrivo; a fine corsa non c'è
 * più alcun `transform`. Intanto la lettura in cima mostra solo cifre vere.
 *
 * Controprova: togliere `settleColumn` da `Column` (a2); `reading.entrate + 1` (a2).
 */
test("cambiando periodo le colonne passano dall'altezza vecchia alla nuova", async ({ page, account }) => {
	await openAnalisi(page, account);
	await expect.poll(async () => (await heightsOf(page)).every((h) => h > 0)).toBe(true);
	await still(page);

	const run = await page.evaluate(
		async ({ sel }) => {
			const group = document.querySelector('[role="group"][aria-label^="Entrate e uscite"]')!;
			const reading = () => group.parentElement!.querySelector('[role="status"]')!.textContent ?? "";
			const before = reading();
			const seen = new Set<string>([before]);
			[...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent === "Anno")!.click();
			const t0 = performance.now();
			const animated = () =>
				document.getAnimations().filter((a) => a.effect instanceof KeyframeEffect && a.effect.target instanceof Element && a.effect.target.matches(sel));
			let running = animated();
			while (running.length === 0 && performance.now() - t0 < 8000) {
				await new Promise((r) => requestAnimationFrame(r));
				seen.add(reading());
				running = animated();
			}
			running.forEach((a) => a.pause());
			const moves: Move[] = [];
			const heightOf = (a: Animation) => (a.effect as KeyframeEffect).target!.getBoundingClientRect().height;
			for (const a of running) {
				const timing = a.effect!.getTiming();
				a.currentTime = Number(timing.delay) + 0.35 * Number(timing.duration);
				const mid = heightOf(a);
				a.currentTime = Number(timing.delay) + Number(timing.duration) + 1;
				moves.push({ from: NaN, mid, final: heightOf(a) });
				const scale = new DOMMatrixReadOnly(String((a.effect as KeyframeEffect).getKeyframes()[0].transform)).d;
				moves[moves.length - 1].from = moves[moves.length - 1].final * scale;
			}
			running.forEach((a) => a.finish());
			await new Promise((r) => requestAnimationFrame(r));
			seen.add(reading());
			const after = reading();
			const loose = [...document.querySelectorAll(sel)].filter((e) => getComputedStyle(e).transform !== "none").length;
			return { moves, before, after, seen: [...seen], loose, left: animated().length };
		},
		{ sel: COLUMNS },
	);

	const far = run.moves.filter((m) => Math.abs(m.final - m.from) > 12);
	expect(far.length, `colonne che si muovono davvero: ${JSON.stringify(run.moves.slice(0, 4))}`).toBeGreaterThanOrEqual(2);
	for (const m of far) {
		const lo = Math.min(m.from, m.final);
		const hi = Math.max(m.from, m.final);
		expect(m.mid, `a metà corsa fra ${m.from} e ${m.final}`).toBeGreaterThan(lo + 1);
		expect(m.mid).toBeLessThan(hi - 1);
	}
	expect(run.loose, "a fine corsa nessun transform").toBe(0);
	expect(run.left, "e nessuna animazione").toBe(0);

	// Solo importi veri: ogni cifra letta in cima è del periodo di prima o di quello nuovo.
	const amounts = (s: string) => s.match(/[\d.]+,\d{2}/g) ?? [];
	const allowed = new Set([...amounts(run.before), ...amounts(run.after)]);
	for (const text of run.seen) {
		for (const amount of amounts(text)) expect(allowed.has(amount), `«${amount}» in «${text}»`).toBe(true);
	}
});

/**
 * Interrompere: un secondo cambio a metà corsa riparte dall'altezza che la
 * colonna aveva A SCHERMO, non da quella piena del periodo interrotto. Si ferma
 * la prima corsa presto (lontano dall'arrivo), si cambia ancora, e al primo
 * disegno del periodo nuovo ogni colonna che anima sta dov'era quella di prima
 * che le stava sotto. (Un fotogramma di punta ne fa 22-35 da solo: qui si
 * confronta lo stato, non lo scarto fra due fotogrammi.)
 *
 * Controprova: `scaleNow` tolto dal «prima» (a3).
 */
test("interrotta a metà, riparte da dove è", async ({ page, account }) => {
	await openAnalisi(page, account);
	await expect.poll(async () => (await heightsOf(page)).every((h) => h > 0)).toBe(true);
	await still(page);

	const run = await page.evaluate(
		async ({ sel }) => {
			const animated = () =>
				document.getAnimations().filter((a) => a.effect instanceof KeyframeEffect && a.effect.target instanceof Element && a.effect.target.matches(sel));
			const screen = () =>
				[...document.querySelectorAll(sel)]
					.map((e) => ({ x: e.getBoundingClientRect().left, h: e.getBoundingClientRect().height, e }))
					.sort((a, b) => a.x - b.x);
			const waitFor = async (pred: () => boolean) => {
				const t0 = performance.now();
				while (!pred() && performance.now() - t0 < 8000) await new Promise((r) => requestAnimationFrame(r));
			};
			const choose = (name: string) => [...document.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent === name)!.click();

			choose("Anno");
			await waitFor(() => animated().length > 0);
			const first = animated();
			first.forEach((a) => a.pause());
			// Presto: la curva è ripida, e a schermo le colonne sono lontane dall'arrivo.
			for (const a of first) a.currentTime = Number(a.effect!.getTiming().delay) + 30;
			const before = screen();
			const previousCount = before.length / 2;

			const old = new Set(first);
			choose("Settimana");
			await waitFor(() => animated().some((a) => !old.has(a)));
			const next = animated().filter((a) => !old.has(a));
			next.forEach((a) => a.pause());
			const rows: { at: number; start: number; expected: number; final: number }[] = [];
			const targets = new Map(next.map((a) => [(a.effect as KeyframeEffect).target as Element, a]));
			// Le animazioni nuove sono le ultime nell'ordine di composizione: a tempo 0 vince la nuova.
			const atZero = () => {
				for (const a of next) a.currentTime = 0;
				return screen();
			};
			const start = atZero();
			const count = start.length / 2;
			for (const a of next) a.currentTime = Number(a.effect!.getTiming().delay) + Number(a.effect!.getTiming().duration) + 1;
			const end = screen();
			start.forEach((c, i) => {
				if (!targets.has(c.e)) return;
				const period = Math.floor(i / 2);
				const side = i % 2;
				const at = Math.min(previousCount - 1, Math.max(0, Math.floor(((period + 0.5) * previousCount) / count)));
				const e = end.find((x) => x.e === c.e)!;
				rows.push({ at: i, start: c.h, expected: before[at * 2 + side]?.h ?? 0, final: e.h });
			});
			first.forEach((a) => a.cancel());
			next.forEach((a) => a.finish());
			return { rows, previousCount, count };
		},
		{ sel: COLUMNS },
	);

	expect(run.rows.length, `colonne in movimento: ${JSON.stringify(run)}`).toBeGreaterThanOrEqual(2);
	for (const r of run.rows) expect(Math.abs(r.start - r.expected), `colonna ${r.at}: parte da ${r.start}, a schermo c'era ${r.expected}`).toBeLessThan(2);
	// Il caso non è vuoto: l'altezza a schermo era davvero lontana da quella piena.
	expect(run.rows.some((r) => Math.abs(r.expected - r.final) > 10), "prima e dopo erano diverse").toBe(true);
});

/** Le misure della fascia e delle colonne cliccabili, in un solo `evaluate`. */
function bandAndColumns(page: Page) {
	return page.evaluate(() => {
		const band = document.querySelector<HTMLElement>("[data-flow-band]")!.getBoundingClientRect();
		const group = document.querySelector('[role="group"][aria-label^="Entrate e uscite"]')!;
		const buttons = [...group.querySelectorAll("button")].map((b) => b.getBoundingClientRect());
		const status = group.parentElement!.querySelector('[role="status"] p')!.textContent ?? "";
		const pressed = [...group.querySelectorAll("button")].findIndex((b) => b.getAttribute("aria-pressed") === "true");
		const label = pressed >= 0 ? (group.querySelectorAll("button")[pressed].getAttribute("aria-label") ?? "") : "";
		return { band: { left: band.left, width: band.width }, buttons: buttons.map((b) => ({ left: b.left, width: b.width })), status, pressed, label };
	});
}

/**
 * La fascia segue il dito: trascinando di lato la lettura passa di colonna in
 * colonna subito (nel fotogramma del movimento) e la fascia, una molla, sta
 * in cammino verso la colonna; al rilascio la lettura resta dove il dito si è
 * fermato. Col mouse premuto: il tocco vero non si prova in Chromium senza
 * schermo (vedi la prova col tocco sotto).
 *
 * Controprova: `moveBand` che restituisce `null` (a4).
 */
test("la fascia segue il dito", async ({ page, account }) => {
	await openAnalisi(page, account);
	await expect.poll(async () => (await heightsOf(page)).every((h) => h > 0)).toBe(true);
	await still(page);
	const group = page.getByRole("group", { name: /^Entrate e uscite/ });
	const box = (await group.boundingBox())!;
	const y = box.y + box.height / 2;
	const start = await bandAndColumns(page);
	const n = start.buttons.length;
	const colX = (i: number) => start.buttons[i].left + start.buttons[i].width / 2;

	await page.mouse.move(colX(n - 1), y);
	await page.mouse.down();
	for (const i of [n - 2, n - 3, Math.max(0, n - 5)]) {
		// La lettura cambia insieme al dito, senza aspettare la fascia.
		await page.mouse.move(colX(i), y, { steps: 4 });
		await expect.poll(async () => (await bandAndColumns(page)).pressed, "la lettura è sulla colonna sotto il dito").toBe(i);
		const at = await bandAndColumns(page);
		expect(at.label, "e il testo in cima è il suo").toContain(at.status);
	}
	await page.mouse.up();

	// Fermo il dito, la fascia arriva sulla colonna letta.
	await page.waitForTimeout(700);
	const settled = await bandAndColumns(page);
	expect(Math.abs(settled.band.left - settled.buttons[settled.pressed].left), "a riposo la fascia sta sulla colonna letta").toBeLessThan(1.5);
	const lastRead = settled.pressed;
	expect(lastRead, "al rilascio la lettura resta sull'ultima colonna toccata").toBe(Math.max(0, n - 5));

	// Dal rilascio in poi la lettura non si muove da sola.
	await page.waitForTimeout(300);
	expect((await bandAndColumns(page)).pressed).toBe(lastRead);

	// La fascia che scivola: un salto di molte colonne si ferma a metà e sta fra le due.
	const jump = await page.evaluate(
		async ({ target }) => {
			const group = document.querySelector('[role="group"][aria-label^="Entrate e uscite"]')!;
			const buttons = [...group.querySelectorAll<HTMLElement>("button")];
			const band = document.querySelector<HTMLElement>("[data-flow-band]")!;
			const from = band.getBoundingClientRect().left;
			buttons[target].click();
			await new Promise((r) => requestAnimationFrame(r));
			const running = band.getAnimations();
			running.forEach((a) => a.pause());
			for (const a of running) a.currentTime = 0.4 * Number(a.effect!.getComputedTiming().endTime);
			const mid = band.getBoundingClientRect().left;
			running.forEach((a) => a.finish());
			const to = band.getBoundingClientRect().left;
			return { from, mid, to, animations: running.length };
		},
		{ target: n - 1 },
	);
	expect(jump.animations, "la fascia anima").toBeGreaterThan(0);
	expect(jump.mid, `a metà corsa fra ${jump.from} e ${jump.to}`).toBeGreaterThan(jump.from + 3);
	expect(jump.mid).toBeLessThan(jump.to - 3);
});

/**
 * Lo stesso gesto col tocco, mandato dal protocollo (`Input.dispatchTouchEvent`,
 * Chromium): è ciò che fa un dito vero, compreso il clic che il browser
 * manda al rilascio al bottone da cui il dito era partito.
 *
 * Nessuna controprova per `onClickCapture` (vedi la testata, a4).
 */
test("il dito che scorre: la lettura resta dove si è fermato", async ({ page, account }) => {
	await openAnalisi(page, account);
	await expect.poll(async () => (await heightsOf(page)).every((h) => h > 0)).toBe(true);
	await still(page);
	const box = (await page.getByRole("group", { name: /^Entrate e uscite/ }).boundingBox())!;
	const y = box.y + box.height / 2;
	const start = await bandAndColumns(page);
	const n = start.buttons.length;
	const colX = (i: number) => start.buttons[i].left + start.buttons[i].width / 2;
	const cdp = await page.context().newCDPSession(page);
	const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
		cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y }] });

	const last = Math.max(0, n - 5);
	await touch("touchStart", colX(n - 1));
	for (let i = n - 2; i >= last; i--) {
		await touch("touchMove", colX(i));
		await expect.poll(async () => (await bandAndColumns(page)).pressed, "la lettura segue il dito").toBe(i);
	}
	// Torna sul bottone di partenza e rilascia lì: il clic del rilascio andrebbe
	// a quel bottone e riporterebbe la lettura a destra.
	await touch("touchMove", colX(n - 1));
	await touch("touchMove", colX(last));
	await touch("touchEnd");
	await page.waitForTimeout(500);
	expect((await bandAndColumns(page)).pressed, "al rilascio la lettura resta dove il dito si è fermato").toBe(last);
});

/**
 * Lo scarto del clic vale solo per il rilascio: un dito che scorre e rilascia
 * FUORI dal grafico (la cattura implicita del tocco manda comunque il
 * `pointerup` al grafico, ma nessun clic arriva) lascia il segno dello scarto;
 * un Invio da tastiera su un'altra colonna, oltre mezzo secondo dopo, deve
 * cambiare la lettura, non essere scartato.
 *
 * Controprova: in `onClickCapture` (`FlowColumns.tsx`) togliere il confronto col
 * tempo (`if (at) e.stopPropagation()`): la lettura non cambia (a8).
 */
test("il rilascio fuori dal grafico non scarta un clic da tastiera di dopo", async ({ page, account }) => {
	await openAnalisi(page, account);
	await expect.poll(async () => (await heightsOf(page)).every((h) => h > 0)).toBe(true);
	await still(page);
	const box = (await page.getByRole("group", { name: /^Entrate e uscite/ }).boundingBox())!;
	const y = box.y + box.height / 2;
	const start = await bandAndColumns(page);
	const n = start.buttons.length;
	const colX = (i: number) => start.buttons[i].left + start.buttons[i].width / 2;
	const cdp = await page.context().newCDPSession(page);
	const touch = (type: "touchStart" | "touchMove" | "touchEnd", x?: number) =>
		cdp.send("Input.dispatchTouchEvent", { type, touchPoints: x === undefined ? [] : [{ x, y }] });

	await touch("touchStart", colX(n - 3));
	await touch("touchMove", colX(n - 2));
	await expect.poll(async () => (await bandAndColumns(page)).pressed, "il dito scorre: la lettura lo segue").toBe(n - 2);
	// Oltre il bordo destro del grafico, in orizzontale: in verticale il browser prenderebbe il gesto per sé.
	await touch("touchMove", box.x + box.width + 8);
	await touch("touchEnd");
	await page.waitForTimeout(700);
	const released = (await bandAndColumns(page)).pressed;

	const target = n - 6;
	expect(released, "il rilascio fuori ha lasciato la lettura altrove").not.toBe(target);
	await page.getByRole("group", { name: /^Entrate e uscite/ }).getByRole("button").nth(target).focus();
	await page.keyboard.press("Enter");
	await expect.poll(async () => (await bandAndColumns(page)).pressed, "l'Invio sulla colonna cambia la lettura").toBe(target);
});

/**
 * Cambio periodo del chip: il fondo scivola dal chip scelto al chip toccato,
 * e a riposo coincide con quello scelto.
 *
 * Controprova: `ChipPebble` senza la chiamata a `play()` (a5).
 */
test("il fondo del periodo scivola da un chip all'altro", async ({ page, account }) => {
	await openAnalisi(page, account);
	await page.waitForSelector('[data-chip-pebble="ready"]');
	await still(page);

	const rest = (name: string) =>
		page.evaluate((chipName) => {
			const row = document.querySelector('[role="radiogroup"][data-chip-pebble]')!;
			const shape = row.querySelector("[data-chip-pebble-shape]")!;
			const pieces = [...shape.children].map((c) => c.getBoundingClientRect());
			const chip = [...row.querySelectorAll('[role="radio"]')].find((r) => r.textContent === chipName)!.getBoundingClientRect();
			return { left: Math.min(...pieces.map((p) => p.left)), right: Math.max(...pieces.map((p) => p.right)), chip: { left: chip.left, right: chip.right } };
		}, name);

	const before = await rest("Mese");
	expect(Math.abs(before.left - before.chip.left), "a riposo il fondo è sul chip scelto").toBeLessThan(1.5);
	expect(Math.abs(before.right - before.chip.right)).toBeLessThan(1.5);

	const run = await page.evaluate(async () => {
		const row = document.querySelector('[role="radiogroup"][data-chip-pebble]')!;
		const shape = row.querySelector("[data-chip-pebble-shape]")!;
		const chips = [...row.querySelectorAll<HTMLElement>('[role="radio"]')];
		const from = chips.find((r) => r.textContent === "Mese")!.getBoundingClientRect();
		const to = chips.find((r) => r.textContent === "Tutto")!.getBoundingClientRect();
		const edges = () => {
			const pieces = [...shape.children].map((c) => c.getBoundingClientRect());
			return { left: Math.min(...pieces.map((p) => p.left)), right: Math.max(...pieces.map((p) => p.right)) };
		};
		chips.find((r) => r.textContent === "Tutto")!.click();
		await new Promise((r) => requestAnimationFrame(r));
		const running = [...shape.children].flatMap((c) => c.getAnimations());
		running.forEach((a) => a.pause());
		for (const a of running) a.currentTime = 0.4 * Number(a.effect!.getComputedTiming().endTime);
		const mid = edges();
		running.forEach((a) => a.finish());
		const end = edges();
		// La meta di fine corsa si misura ADESSO: il chip scelto è `font-medium` e
		// gli altri no, quindi cambiando scelta le larghezze cambiano e la riga si
		// sposta. Misurato prima del clic, con i caratteri della CI, era 3 px più in là.
		const landed = chips.find((r) => r.textContent === "Tutto")!.getBoundingClientRect();
		return {
			from: { left: from.left, right: from.right },
			to: { left: to.left, right: to.right },
			landed: { left: landed.left, right: landed.right },
			mid,
			end,
			animations: running.length,
		};
	});
	expect(run.animations, "il fondo anima").toBeGreaterThan(0);
	const between = (v: number, a: number, b: number) => v > Math.min(a, b) + 2 && v < Math.max(a, b) - 2;
	expect(
		between(run.mid.left, run.from.left, run.to.left) || between(run.mid.right, run.from.right, run.to.right),
		`a metà corsa un bordo sta fra i due chip: ${JSON.stringify(run)}`,
	).toBe(true);
	expect(Math.abs(run.end.left - run.landed.left), "a fine corsa è sul chip toccato").toBeLessThan(1.5);
	expect(Math.abs(run.end.right - run.landed.right)).toBeLessThan(1.5);
});

/**
 * Col movimento ridotto niente cambia posizione per animazione: né le colonne,
 * né la fascia, né il ciottolo del periodo. Tre scenari, uno per elemento.
 *
 * Controprova: ignorare `prefersReducedMotion()` in `settleColumn`, in
 * `moveBand` e in `ChipPebble` (a7): cade quello dell'elemento toccato.
 */
test.describe("movimento ridotto", () => {
	test.use({ reducedMotion: "reduce" });

	test("le colonne passano di colpo", async ({ page, account }) => {
		await openAnalisi(page, account);
		await expect.poll(async () => (await heightsOf(page)).every((h) => h > 0)).toBe(true);
		const old = await heightsOf(page);
		await page.getByRole("radio", { name: "Anno" }).click();
		const seen = await page.evaluate(
			async ({ sel, old }) => {
				const same = (a: number[], b: number[]) => a.length === b.length && a.every((v, i) => Math.abs(v - b[i]) < 0.5);
				const heights = () => [...document.querySelectorAll(sel)].map((e) => ({ x: e.getBoundingClientRect().left, h: e.getBoundingClientRect().height })).sort((a, b) => a.x - b.x).map((e) => e.h);
				const t0 = performance.now();
				let animations = 0;
				while (same(heights(), old) && performance.now() - t0 < 8000) {
					await new Promise((r) => requestAnimationFrame(r));
				}
				const first = heights();
				const count = () => document.getAnimations().filter((a) => a.effect instanceof KeyframeEffect && a.effect.target instanceof Element && a.effect.target.matches(sel)).length;
				animations += count();
				await new Promise((r) => setTimeout(r, 700));
				return { first, last: heights(), animations: animations + count() };
			},
			{ sel: COLUMNS, old },
		);
		expect(seen.animations, "nessuna animazione sulle colonne").toBe(0);
		expect(seen.first.length).toBeGreaterThan(4);
		seen.first.forEach((h, i) => expect(Math.abs(h - seen.last[i]), `colonna ${i} già all'altezza finale`).toBeLessThan(0.5));
	});

	test("la fascia passa di colpo", async ({ page, account }) => {
		await openAnalisi(page, account);
		await expect.poll(async () => (await heightsOf(page)).every((h) => h > 0)).toBe(true);
		const box = (await page.getByRole("group", { name: /^Entrate e uscite/ }).boundingBox())!;
		const start = await bandAndColumns(page);
		const n = start.buttons.length;
		await page.mouse.move(start.buttons[n - 1].left + 5, box.y + box.height / 2);
		await page.mouse.down();
		await page.mouse.move(start.buttons[1].left + 5, box.y + box.height / 2, { steps: 3 });
		const at = await page.evaluate(() => {
			const band = document.querySelector<HTMLElement>("[data-flow-band]")!;
			const group = document.querySelector('[role="group"][aria-label^="Entrate e uscite"]')!;
			const pressed = [...group.querySelectorAll("button")].find((b) => b.getAttribute("aria-pressed") === "true")!;
			return { animations: band.getAnimations().length, band: band.getBoundingClientRect().left, column: pressed.getBoundingClientRect().left };
		});
		await page.mouse.up();
		expect(at.animations, "la fascia non anima").toBe(0);
		expect(Math.abs(at.band - at.column), "è già sulla colonna letta").toBeLessThan(1.5);
	});

	test("il fondo del periodo passa di colpo", async ({ page, account }) => {
		await openAnalisi(page, account);
		await page.waitForSelector('[data-chip-pebble="ready"]');
		const run = await page.evaluate(async () => {
			const row = document.querySelector('[role="radiogroup"][data-chip-pebble]')!;
			const shape = row.querySelector("[data-chip-pebble-shape]")!;
			const chip = [...row.querySelectorAll<HTMLElement>('[role="radio"]')].find((r) => r.textContent === "Tutto")!;
			chip.click();
			await new Promise((r) => requestAnimationFrame(r));
			const pieces = [...shape.children].map((c) => c.getBoundingClientRect());
			return {
				animations: [...shape.children].flatMap((c) => c.getAnimations()).length,
				left: Math.min(...pieces.map((p) => p.left)),
				target: chip.getBoundingClientRect().left,
			};
		});
		expect(run.animations, "il fondo non anima").toBe(0);
		expect(Math.abs(run.left - run.target), "è già sul chip toccato").toBeLessThan(1.5);
	});
});
