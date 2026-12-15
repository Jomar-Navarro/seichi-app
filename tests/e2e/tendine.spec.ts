import type { Locator, Page } from "@playwright/test";
import { expect, login, open, test } from "./support/fixtures";
import type { TestAccount } from "./support/accounts";
import { field, newMovement } from "./support/app";
import { insertMovements, seedBasic, todayNoon } from "./support/seed";

/**
 * Le tendine (#283, 29e, scheda `movimento.md` §4.7 e §8): nascono dal comando
 * toccato, sono coperte prima di finire di crescere, escono in fretta con una
 * copia muta, e con il movimento ridotto sfumano soltanto.
 *
 * Si misurano posizioni e stati, mai scatti: le animazioni si fermano a una
 * frazione della corsa e si legge nello stesso `evaluate` del clic. Il resto
 * della suite gira col movimento ridotto; questi scenari no (salvo l'ultimo).
 *
 * Controprove (ognuna rossa per la ragione scritta, poi tolta):
 *   t1 · togliere `panel.style.transformOrigin` da `enterMenu`: cade «nasce dal
 *        comando» (l'origine è il centro del guscio, non il bordo del comando);
 *        togliere l'animazione di `transform`: cade su «scala sotto 1»;
 *   t2 · `COVERED_AT = 1`: cade «coperta prima di finire di crescere» (gli
 *        strati sono ancora trasparenti a un terzo del tempo);
 *        un'opacità animata sul guscio: cade «il guscio non sfuma mai»;
 *   t3 · `EXIT_MS = 400`: cade «la copia dura al massimo 130 ms»; non
 *        smontare subito: cade «la tendina vera non c'è più»;
 *   t4 · in `takeOver` restituire sempre `null`: cade «riaprendo riparte dalla
 *        copia» (la scala ripartirebbe da 0,9);
 *   t5 · ignorare `prefersReducedMotion()` in `enterMenu`: cade «con il
 *        movimento ridotto» (compaiono scala e filtro);
 *   t6 · in `NotificationBell`, `anchor={null}`: cade «la tendina nasce dal
 *        comando: la campanella» («l'origine è scritta», `transform-origin`
 *        vuoto); le altre sette non cadono;
 *   t7 · in `takeOver` (`menu-motion.ts`) togliere `&& exit.anchor === anchor`:
 *        cade «un'altra tendina sotto lo stesso genitore non prende la copia»
 *        (B parte da scala 1, quella della copia di A);
 *   t8 · in `exitMenu` non creare mai la copia (`return` nel microtask): cadono
 *        tutti i «chiudendo la tendina vera sparisce» («una copia muta»).
 *
 * Copertura: conto in home (AccountSelector), valuta (RowMenu), filtro dei
 * Movimenti (ChoiceMenu), campanella, profilo in intestazione e nella barra
 * laterale (due pannelli di ProfileMenu, la seconda `@desktop`), Select
 * compatto (Esporta), DatePicker (nel movimento). NON raggiungibile: `Select`
 * nella variante piena, senza chiamanti nell'app (v. `OPENERS`).
 */
test.use({ reducedMotion: "no-preference" });

/** La tendina aperta dal comando, e un'istantanea a ogni frazione della corsa. */
type Snapshot = {
	at: number;
	scale: number;
	panelOpacity: number;
	layers: number[];
	filter: string;
	origin: string;
};

type Opened = {
	snapshots: Snapshot[];
	keys: string[];
	durations: number[];
	anchor: { left: number; right: number; top: number; bottom: number };
	panel: { left: number; top: number };
	originAbs: { x: number; y: number } | null;
};

/**
 * Clic sul comando; al primo fotogramma le animazioni della tendina si
 * fermano a ogni frazione data e si legge. Alla fine si portano a termine, per
 * misurare dove sta la tendina a riposo (l'origine è relativa a lei).
 */
function openFrozen(opener: Locator, fractions: number[]): Promise<Opened> {
	return opener.evaluate(async (el, fractions) => {
		(el as HTMLElement).click();
		await new Promise((r) => requestAnimationFrame(r));
		const layers = [...document.querySelectorAll<HTMLElement>("[data-menu-fade]")].filter((l) => !l.closest("[inert]"));
		const panel = layers[0].parentElement as HTMLElement;
		const running = document
			.getAnimations()
			.filter((a) => a.effect instanceof KeyframeEffect && !!a.effect.target && panel.parentElement!.contains(a.effect.target));
		running.forEach((a) => a.pause());
		const snapshots = fractions.map((f) => {
			for (const a of running) a.currentTime = f * Number(a.effect!.getComputedTiming().duration);
			const matrix = new DOMMatrixReadOnly(getComputedStyle(panel).transform === "none" ? undefined : getComputedStyle(panel).transform);
			const content = layers.at(-1)!;
			return {
				at: f,
				scale: matrix.a,
				panelOpacity: Number(getComputedStyle(panel).opacity),
				layers: layers.map((l) => Number(getComputedStyle(l).opacity)),
				filter: getComputedStyle(content).filter,
				origin: panel.style.transformOrigin,
			};
		});
		const keys = new Set<string>();
		for (const a of running) for (const k of (a.effect as KeyframeEffect).getKeyframes()) for (const p of Object.keys(k)) keys.add(p);
		const durations = running.map((a) => Number(a.effect!.getTiming().duration));
		running.forEach((a) => a.finish());
		// Il comando si misura insieme alla tendina, a fine corsa: un calendario
		// in un foglio fa scorrere la pagina per mostrarsi, e le due posizioni
		// devono essere dello stesso istante.
		const anchor = el.getBoundingClientRect();
		const rect = panel.getBoundingClientRect();
		const [ox, oy] = panel.style.transformOrigin.split(" ").map(parseFloat);
		return {
			snapshots,
			keys: [...keys],
			durations,
			anchor: { left: anchor.left, right: anchor.right, top: anchor.top, bottom: anchor.bottom },
			panel: { left: rect.left, top: rect.top },
			originAbs: Number.isFinite(ox) ? { x: rect.left + ox, y: rect.top + oy } : null,
		};
	}, fractions);
}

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
 * Tutte le tendine che si raggiungono: ognuna è un comando che la apre. I dati
 * sono quelli di `seedBasic` più un movimento (senza, i filtri non ci sono).
 *
 * Non si raggiunge `Select` nella variante piena (`variant="default"`): ogni
 * uso nell'app è `compact` (Esporta, Importa, Ricorrenti), la piena non ha
 * chiamanti, e quindi nessuno scenario.
 */
type Entry = { name: string; path: string; opener: (p: Page) => Locator; prepare?: (p: Page) => Promise<void> };
const PROFILE = (p: Page) => p.locator('button[aria-haspopup="menu"]:visible').first();
const OPENERS: Entry[] = [
	{ name: "il conto, in home", path: "/?conto=", opener: (p) => p.getByRole("button", { name: "Tutti i conti" }).first() },
	{ name: "la valuta, in Impostazioni (RowMenu)", path: "/impostazioni", opener: (p) => p.getByRole("button", { name: /^Valuta/ }) },
	{ name: "un filtro dei Movimenti (ChoiceMenu)", path: "/transazioni", opener: (p) => p.getByRole("button", { name: /^Periodo: / }) },
	{ name: "la campanella (NotificationBell)", path: "/", opener: (p) => p.getByRole("button", { name: /^Notifiche/ }) },
	{ name: "il profilo nell'intestazione (ProfileMenu)", path: "/", opener: PROFILE },
	{
		name: "il profilo nella barra laterale (ProfileMenu) @desktop",
		path: "/",
		// La barra laterale sta a sinistra e il profilo in fondo: non l'intestazione.
		prepare: async (p) => {
			const box = (await PROFILE(p).boundingBox())!;
			expect(box.x, "a sinistra").toBeLessThan(300);
			expect(box.y, "in fondo").toBeGreaterThan(600);
		},
		opener: PROFILE,
	},
	{ name: "un campo a scelta (Select compatto)", path: "/impostazioni/esporta", opener: (p) => field(p, "Periodo") },
	{
		name: "la data del movimento (DatePicker)",
		path: "/",
		prepare: (p) => newMovement(p, "Spesa", "12"),
		opener: (p) => p.getByRole("button", { name: /^Data/ }),
	},
];

/** Arriva alla pagina con i dati di base e un movimento, ed esegue la preparazione. */
async function arrive(page: Page, account: TestAccount, path: string, prepare?: (p: Page) => Promise<void>) {
	const s = await seedBasic(account);
	await insertMovements(account, [{ type: "spesa", amount: 12.5, account_id: s.accounts.principale, category_id: s.cat("Alimentari"), date: todayNoon() }]);
	await login(page, account);
	await open(page, path);
	await prepare?.(page);
}

for (const { name, path, opener, prepare } of OPENERS) {
	/** Cresce dal bordo basso del comando, e a fine corsa non lascia né scala né animazioni. */
	test(`la tendina nasce dal comando: ${name}`, async ({ page, account }) => {
		await arrive(page, account, path, prepare);
		const button = opener(page);
		await expect(button).toBeVisible();
		const opened = await openFrozen(button, [0.25]);

		expect(opened.snapshots[0].scale, "mentre entra, scala sotto 1").toBeLessThan(0.99);
		expect(opened.snapshots[0].scale, "e non da zero").toBeGreaterThan(0.85);
		const o = opened.originAbs!;
		expect(o, "l'origine è scritta").not.toBeNull();
		expect(o.x, "origine dentro la larghezza del comando").toBeGreaterThanOrEqual(opened.anchor.left - 1);
		expect(o.x).toBeLessThanOrEqual(opened.anchor.right + 1);
		// Sotto il comando: il suo bordo basso; sopra: il suo bordo alto.
		const nearEdge = Math.min(Math.abs(o.y - opened.anchor.bottom), Math.abs(o.y - opened.anchor.top));
		expect(nearEdge, `origine y ${o.y} vs comando ${opened.anchor.top}-${opened.anchor.bottom}`).toBeLessThanOrEqual(2);

		await still(page);
		const after = await page.evaluate(() => {
			const layer = [...document.querySelectorAll<HTMLElement>("[data-menu-fade]")].find((l) => !l.closest("[inert]"))!;
			const panel = layer.parentElement!;
			return {
				transform: getComputedStyle(panel).transform,
				animations: panel.getAnimations({ subtree: true }).length,
			};
		});
		expect(after.transform, "a fine corsa, nessuna scala").toBe("none");
		expect(after.animations, "e nessuna animazione").toBe(0);
	});

	/**
	 * A un terzo del tempo la tendina cresce ancora ma ogni strato è già opaco:
	 * crescendo trasparente, i testi dietro si leggerebbero in mezzo ai suoi. Il
	 * guscio, che porta il vetro, non sfuma mai (regola 10).
	 */
	test(`coperta prima di finire di crescere: ${name}`, async ({ page, account }) => {
		await arrive(page, account, path, prepare);
		const opened = await openFrozen(opener(page), [0, 0.1, 0.2, 0.33, 0.6, 1]);

		const third = opened.snapshots.find((s) => s.at === 0.33)!;
		expect(third.scale, "a un terzo cresce ancora").toBeLessThan(0.99);
		expect(third.layers.length, "gli strati del materiale e del contenuto").toBeGreaterThanOrEqual(2);
		for (const o of third.layers) expect(o, `strati ${third.layers}`).toBeGreaterThanOrEqual(0.99);
		for (const s of opened.snapshots) expect(s.panelOpacity, `il guscio a ${s.at}`).toBe(1);
		// A inizio corsa invece è trasparente: la prova non passa per un velo sempre opaco.
		expect(Math.min(...opened.snapshots[0].layers), "all'inizio gli strati sono tenui").toBeLessThan(0.5);
		// Il contenuto si mette a fuoco: sfocato all'inizio, nitido alla fine.
		expect(opened.snapshots[0].filter).toContain("blur");
		expect(opened.snapshots.at(-1)!.filter).not.toContain("blur(");
	});
}

/**
 * Chiudendo, la tendina vera sparisce subito (per ruolo) e il fuoco torna al
 * comando; una copia muta esce in 130 ms al massimo, poi non c'è più niente.
 */
test("chiudendo sparisce in fretta, e una copia muta esce", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni");
	const row = page.getByRole("button", { name: /^Valuta/ });
	await row.click();
	const menu = page.getByRole("listbox", { name: "Valuta" });
	await expect(menu.getByRole("option", { name: "Euro (€)" })).toBeFocused();
	await still(page);

	const closing = await page.evaluate(async () => {
		const opener = [...document.querySelectorAll<HTMLElement>("button")].find((b) => /^Valuta/.test(b.textContent ?? ""))!;
		document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		await new Promise((r) => requestAnimationFrame(r));
		const layers = [...document.querySelectorAll<HTMLElement>("[data-menu-fade]")];
		const copy = layers[0]?.closest<HTMLElement>("[inert]") ?? null;
		const anims = copy ? copy.getAnimations({ subtree: true }) : [];
		return {
			listboxes: document.querySelectorAll('[role="listbox"]').length,
			real: layers.filter((l) => !l.closest("[inert]")).length,
			focusOnOpener: document.activeElement === opener,
			copy: copy && {
				inert: copy.inert,
				hidden: copy.getAttribute("aria-hidden"),
				ids: copy.querySelectorAll("[id]").length + (copy.id ? 1 : 0),
				roles: copy.querySelectorAll("[role]").length + (copy.hasAttribute("role") ? 1 : 0),
				aria: copy.querySelectorAll("[aria-labelledby], [aria-describedby], [aria-controls]").length,
			},
			longest: Math.max(0, ...anims.map((a) => Number(a.effect!.getTiming().duration))),
			animated: anims.length,
		};
	});
	expect(closing.listboxes, "la tendina vera non c'è più").toBe(0);
	expect(closing.real, "nessuno strato vero").toBe(0);
	expect(closing.focusOnOpener, "il fuoco è già sul comando").toBe(true);
	expect(closing.copy, "esiste una copia").not.toBeNull();
	expect(closing.copy, "muta").toEqual({ inert: true, hidden: "true", ids: 0, roles: 0, aria: 0 });
	expect(closing.animated, "la copia si muove").toBeGreaterThan(0);
	expect(closing.longest, "la copia dura al massimo 130 ms").toBeLessThanOrEqual(130);

	await expect.poll(() => page.evaluate(() => document.querySelectorAll("[data-menu-fade]").length)).toBe(0);
	await expect(menu).toHaveCount(0);
});

/**
 * Riaprendo mentre la copia esce: un solo pannello alla fine, nessuna copia
 * rimasta, e la nuova entrata riprende da dove la copia era (non da 0,9).
 */
test("riaprire mentre esce: un solo pannello, riparte dalla copia", async ({ page, account }) => {
	await seedBasic(account);
	await login(page, account);
	await open(page, "/impostazioni");
	const row = page.getByRole("button", { name: /^Valuta/ });
	await row.click();
	await expect(page.getByRole("listbox", { name: "Valuta" })).toBeVisible();
	await still(page);

	const reopened = await page.evaluate(async () => {
		const opener = [...document.querySelectorAll<HTMLElement>("button")].find((b) => /^Valuta/.test(b.textContent ?? ""))!;
		document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		await new Promise((r) => requestAnimationFrame(r));
		const copies = [...document.querySelectorAll("[data-menu-fade]")].filter((l) => l.closest("[inert]")).length;
		opener.click();
		await new Promise((r) => requestAnimationFrame(r));
		const layers = [...document.querySelectorAll<HTMLElement>("[data-menu-fade]")];
		const panel = layers.find((l) => !l.closest("[inert]"))!.parentElement!;
		const running = panel.getAnimations({ subtree: true });
		running.forEach((a) => a.pause());
		running.forEach((a) => (a.currentTime = 0));
		const t = getComputedStyle(panel).transform;
		const scale = t === "none" ? 1 : new DOMMatrixReadOnly(t).a;
		running.forEach((a) => a.finish());
		return {
			copies,
			listboxes: document.querySelectorAll('[role="listbox"]').length,
			copiesLeft: layers.filter((l) => l.closest("[inert]")).length,
			scale,
		};
	});
	expect(reopened.copies, "la copia stava uscendo").toBeGreaterThan(0);
	expect(reopened.copiesLeft, "riaperta, la copia è ripresa").toBe(0);
	expect(reopened.listboxes).toBe(1);
	// Una copia appena uscita è quasi a scala 1: la nuova non riparte da 0,9.
	expect(reopened.scale, "riparte da dove era la copia").toBeGreaterThan(0.97);

	await still(page);
	await expect(page.getByRole("listbox", { name: "Valuta" })).toHaveCount(1);
	expect(await page.evaluate(() => [...document.querySelectorAll("[data-menu-fade]")].filter((l) => l.closest("[inert]")).length)).toBe(0);
});

/**
 * Ogni tendina, chiusa con Esc: la vera non c'è più subito, una copia muta
 * (`inert`, `aria-hidden`) esce in 130 ms al massimo, poi non resta niente.
 */
for (const { name, path, opener, prepare } of OPENERS) {
	test(`chiudendo la tendina vera sparisce, la copia muta esce: ${name}`, async ({ page, account }) => {
		await arrive(page, account, path, prepare);
		const button = opener(page);
		await button.click();
		await expect(page.locator("[data-menu-fade]").first()).toBeAttached();
		await still(page);

		const closing = await page.evaluate(async () => {
			const target = document.activeElement ?? document.body;
			target.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
			await new Promise((r) => requestAnimationFrame(r));
			const layers = [...document.querySelectorAll<HTMLElement>("[data-menu-fade]")];
			const copy = layers[0]?.closest<HTMLElement>("[inert]") ?? null;
			const anims = copy ? copy.getAnimations({ subtree: true }) : [];
			return {
				real: layers.filter((l) => !l.closest("[inert]")).length,
				copy: copy && { inert: copy.inert, hidden: copy.getAttribute("aria-hidden") },
				longest: Math.max(0, ...anims.map((a) => Number(a.effect!.getTiming().duration))),
				animated: anims.length,
			};
		});
		expect(closing.real, "nessuno strato della tendina vera").toBe(0);
		expect(closing.copy, "una copia muta").toEqual({ inert: true, hidden: "true" });
		expect(closing.animated, "la copia si muove").toBeGreaterThan(0);
		expect(closing.longest, "e dura al massimo 130 ms").toBeLessThanOrEqual(130);
		await expect.poll(() => page.evaluate(() => document.querySelectorAll("[data-menu-fade]").length), "poi non resta niente").toBe(0);
	});
}

/**
 * Due tendine diverse sotto lo stesso genitore non si scambiano la copia: i
 * filtri dei Movimenti hanno ognuno la sua tendina nello stesso posto. Chiuso
 * A e aperto B entro pochi ms, B entra da capo (scala 0,9, non quella della
 * copia di A) e la copia di A finisce la sua uscita, senza essere tolta di
 * colpo. Controprova: in `takeOver` togliere `&& exit.anchor === anchor`.
 */
test("un'altra tendina sotto lo stesso genitore non prende la copia", async ({ page, account }) => {
	await arrive(page, account, "/transazioni", undefined);
	const a = page.getByRole("button", { name: /^Periodo: / });
	const b = page.getByRole("button", { name: /^Tipo: / });
	await a.click();
	await expect(page.getByRole("listbox", { name: "Periodo" })).toBeVisible();
	await still(page);

	const r = await page.evaluate(async () => {
		const chip = (re: RegExp) => [...document.querySelectorAll<HTMLElement>("button")].find((x) => re.test(x.getAttribute("aria-label") ?? ""))!;
		const panelOf = () => [...document.querySelectorAll<HTMLElement>("[data-menu-fade]")].find((l) => !l.closest("[inert]"))?.parentElement ?? null;
		const parentA = panelOf()!.parentElement;
		document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		await new Promise((r) => requestAnimationFrame(r));
		const copyLayer = [...document.querySelectorAll<HTMLElement>("[data-menu-fade]")].find((l) => l.closest("[inert]"))!;
		const copy = copyLayer.closest<HTMLElement>("[inert]")!;
		const exiting = copy.getAnimations({ subtree: true });
		chip(/^Tipo: /).click();
		await new Promise((r) => requestAnimationFrame(r));
		const panelB = panelOf()!;
		const running = panelB.getAnimations({ subtree: true });
		running.forEach((x) => x.pause());
		running.forEach((x) => (x.currentTime = 0));
		const t = getComputedStyle(panelB).transform;
		const scale = t === "none" ? 1 : new DOMMatrixReadOnly(t).a;
		const out = {
			sameParent: panelB.parentElement === parentA,
			scale,
			copyStillThere: copy.isConnected,
			exitStates: exiting.map((x) => x.playState),
		};
		running.forEach((x) => x.finish());
		return out;
	});
	expect(r.sameParent, "le due tendine stanno sotto lo stesso genitore").toBe(true);
	expect(r.scale, "B entra da capo, non dalla copia di A").toBeLessThan(0.93);
	expect(r.copyStillThere, "la copia di A non è tolta di colpo").toBe(true);
	expect(r.exitStates.length, "e si muove").toBeGreaterThan(0);
	expect(r.exitStates.every((s) => s === "running")).toBe(true);

	await expect(page.getByRole("listbox", { name: "Tipo" })).toBeVisible();
	await expect.poll(() => page.evaluate(() => [...document.querySelectorAll("[data-menu-fade]")].filter((l) => l.closest("[inert]")).length), "la copia di A finisce da sé").toBe(0);
	await expect(b).toBeVisible();
});

/**
 * Con il movimento ridotto la tendina sfuma e basta: niente scala, niente
 * filtro, nessuna animazione di altro che l'opacità.
 */
test.describe("movimento ridotto", () => {
	test.use({ reducedMotion: "reduce" });

	for (const { name, path, opener, prepare } of OPENERS) {
		test(`solo opacità, nessuna scala né filtro: ${name}`, async ({ page, account }) => {
			await arrive(page, account, path, prepare);
			const opened = await openFrozen(opener(page), [0, 0.5]);
			expect(opened.keys.filter((k) => ["transform", "filter", "scale"].includes(k)), `chiavi animate: ${opened.keys}`).toEqual([]);
			expect(opened.keys, "ma l'opacità sì").toContain("opacity");
			for (const s of opened.snapshots) {
				expect(s.scale, `scala a ${s.at}`).toBe(1);
				expect(s.filter, `filtro a ${s.at}`).not.toContain("blur(");
			}
			expect(Math.max(...opened.durations), "200 ms in entrata").toBeLessThanOrEqual(200);
		});
	}
});
