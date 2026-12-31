import { layoutRect } from "@/lib/app-zoom";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";
import { RECEDE, recedeTransform, sheetProgress, untransformedTop } from "@/lib/sheet-gesture";
import { FRAME_SECONDS, springAt, springFrames, type Spring } from "@/lib/spring";

/*
 * Il movimento dei pannelli (#280, scheda `docs/design/schede/movimento.md` §4.1
 * e §8): il foglio che sale con la molla, la pagina che arretra dietro di lui, la
 * copia che esce quando il pannello vero si è già smontato.
 *
 * Qui c'è il meccanismo, senza React; lo usa `useSheetMotion`. Memoria di modulo
 * (`react.md`, Confini 6): vive solo nel browser, la scrivono soltanto gli
 * effetti, e non porta dati dell'utente, solo nodi e animazioni in corso.
 *
 * Tutto si muove con `element.animate()` e fotogrammi calcolati prima (`movimento.md`,
 * regola 7): un ciclo in `requestAnimationFrame` si fermerebbe con React. Ogni
 * animazione è senza `fill`: alla fine resta lo stile scritto qui, che è già la
 * meta. Interrotta, una molla si interroga al tempo trascorso e riparte da lì.
 */

/** La molla che porta su, e quella che porta giù: chi esce ha fretta (scheda §3). */
export const OPEN_RESPONSE = 0.4;
export const CLOSE_RESPONSE = 0.34;
/** Mezzo pixel: oltre, la molla è arrivata. */
const PRECISION = 0.5;

const FADE_IN_MS = 200;
const FADE_OUT_MS = 130;
/** Come una tendina che si apre (`menu-motion.ts`): il foglio le fa posto insieme. */
const ROOM_MS = 240;

/** Dove stanno i pannelli, e le loro copie che escono (`(main)/layout.tsx`). */
export const SHEET_LAYER_ATTR = "data-sheet-layer";
const EXITS_ATTR = "data-sheet-exits";
const FADE_ATTR = "data-sheet-fade";

/**
 * Chi sfuma: il pannello intero, o i suoi strati quando dentro c'è un vetro.
 *
 * ⚠️ Un'opacità sotto 1 su un antenato del vetro diventa la radice del suo
 * `backdrop-filter`: il vetro sfoca solo ciò che sta dentro il pannello, cioè
 * niente, e alla fine della dissolvenza la sfocatura torna di scatto. È la
 * «backdrop root» della specifica, e Chromium la applica (provato su una pagina
 * nuda); Firefox e WebKit senza schermo non disegnano `backdrop-filter`, e lì non
 * si è potuto vedere. La sua opacità invece non lo stacca da ciò che ha
 * dietro: il vetro sfuma da sé, e il contenuto e l'ombra accanto a lui. Gli strati
 * li segna `data-sheet-fade` (il guscio di vetro di `BottomSheetShell`,
 * `ConfirmDialog`); un pannello opaco sfuma intero.
 */
function fadeTargets(carrier: HTMLElement): HTMLElement[] {
	const layers = Array.from(carrier.querySelectorAll<HTMLElement>(`[${FADE_ATTR}]`));
	return layers.length > 0 ? layers : [carrier];
}

/**
 * Come entra ed esce un pannello.
 * - `slide`: un foglio sul telefono. Sale dal basso, si trascina, e la pagina arretra.
 * - `fade`: sul computer (dove il pannello è centrato e non viene da nessun bordo),
 *   le conferme, e ogni pannello con il movimento ridotto. Sfuma e basta.
 */
export type SheetMode = "slide" | "fade";

/** Che pannello è: un foglio (che sul computer è un dialog centrato), o una conferma. */
export type SheetKind = "sheet" | "dialog";

/** Da `lg:` in su i fogli sono dialog centrati (`BottomSheetShell`, 28d). */
export function isWide(): boolean {
	return window.matchMedia("(min-width: 64rem)").matches;
}

export function sheetMode(kind: SheetKind): SheetMode {
	if (kind === "dialog" || prefersReducedMotion() || isWide()) return "fade";
	return "slide";
}

/** Una molla in corsa sul foglio: la posizione è la distanza dalla posizione aperta. */
export interface SheetRun {
	spring: Spring;
	animations: Animation[];
}

/** Dove sta ora il foglio di una molla, e a che velocità. */
export function runNow(run: SheetRun): { value: number; velocity: number } {
	const [animation] = run.animations;
	// Non ancora partita (una copia in attesa): è ancora alla partenza.
	if (!animation) return { value: run.spring.from, velocity: run.spring.velocity };
	if (animation.playState === "finished") return { value: run.spring.to, velocity: 0 };
	return springAt(run.spring, Number(animation.currentTime ?? 0) / 1000);
}

export function cancelRun(run: SheetRun | null) {
	run?.animations.forEach((animation) => animation.cancel());
}

/** `translateY` anche a zero, nei fotogrammi: interpolare da `none` è un'altra cosa. */
const offsetFrame = (y: number) => `translateY(${Math.round(y * 100) / 100}px)`;

/** Il foglio fermo a `offset`: da fermo, `none`, o le tendine `fixed` dentro di lui si sposterebbero. */
export function placeSheet(carrier: HTMLElement, scrim: HTMLElement, offset: number, height: number) {
	carrier.style.transform = Math.abs(offset) < PRECISION ? "" : offsetFrame(offset);
	scrim.style.opacity = String(sheetProgress(offset, height));
}

/**
 * Fa correre la molla sul foglio e sul suo velo, e sulla pagina se è il foglio
 * che la guida. Lo stile scritto è quello della meta.
 */
export function playSheet(
	carrier: HTMLElement,
	scrim: HTMLElement,
	spring: Spring,
	height: number,
	drivesPage: boolean,
): SheetRun {
	const offsets = springFrames(spring, PRECISION);
	const duration = (offsets.length - 1) * FRAME_SECONDS * 1000;
	const progress = offsets.map((y) => sheetProgress(y, height));
	placeSheet(carrier, scrim, spring.to, height);
	const animations = [
		carrier.animate(
			offsets.map((y) => ({ transform: offsetFrame(y) })),
			{ duration },
		),
		scrim.animate(
			progress.map((p) => ({ opacity: p })),
			{ duration },
		),
	];
	if (drivesPage) animations.push(...pageFollow(progress, duration));
	return { spring, animations };
}

/**
 * Fa posto, nel foglio che lo contiene, a un pezzo che gli galleggia sopra: `height` da sotto `anchor`
 * (#394). Un calendario non occupa spazio, e in un foglio con un campo solo se ne vedeva una riga.
 * Il tetto resta quello del foglio: oltre, si scorre. Restituisce chi rimette tutto com'era, o `null`
 * se di posto ce n'è già.
 *
 * Il foglio cambia misura in un colpo e ci arriva scivolando (`movimento.md` 7): un'animazione che si
 * somma alla molla dell'apertura, senza toccarla. Col movimento ridotto, di colpo.
 */
export function roomInSheet(anchor: HTMLElement, height: number): (() => void) | null {
	const scroll = anchor.closest<HTMLElement>("[data-sheet-scroll]");
	const carrier = anchor.closest<HTMLElement>("[data-sheet-carrier]");
	if (!scroll || !carrier) return null;
	const needed = Math.ceil(layoutRect(anchor).bottom - layoutRect(scroll).top + scroll.scrollTop + height);
	if (needed <= scroll.clientHeight) return null;

	const resize = (next: string) => {
		const before = carrier.offsetTop;
		scroll.style.height = next;
		const moved = before - carrier.offsetTop;
		if (moved === 0 || prefersReducedMotion()) return;
		carrier.animate(
			{ transform: [`translateY(${moved}px)`, "translateY(0px)"] },
			{ duration: ROOM_MS, easing: EASE_OUT, composite: "add" },
		);
	};
	resize(`${needed}px`);
	// Dopo il commit: i campi che la scelta ha fatto comparire contano nella misura d'arrivo.
	return () => queueMicrotask(() => scroll.isConnected && resize(""));
}

/* ------------------------------------------------------------------------ */
/* La pagina che arretra                                                    */
/* ------------------------------------------------------------------------ */

/*
 * Una pagina sola, guidata da un foglio solo: il primo che si apre. Un foglio
 * aperto sopra un altro sale allo stesso modo, ma la pagina è già arretrata e
 * non arretra due volte (scheda §4.1).
 *
 * ⚠️ Arretrano gli elementi segnati `data-recede` (il contenuto e la barra in
 * basso), MAI un loro antenato comune: un `transform` su un antenato sposta
 * tutto ciò che è `fixed` dentro di lui, e i pannelli sono `fixed`. Per questo
 * i pannelli vivono nello strato `data-sheet-layer`, fuori dal contenuto.
 *
 * ⚠️ L'origine è la cima di ciò che si vede, non della pagina: una pagina lunga
 * scorsa a metà arretrerebbe verso un punto fuori dallo schermo. E il contenuto
 * si ritaglia a ciò che si vede (`clip-path`), con gli angoli a 28: senza, nei 14
 * pixel liberati in alto comparirebbe la parte della pagina già scorsa.
 */
interface PageState {
	/** Chi la guida: un foglio aperto, o la copia di quello che esce. */
	owner: object | null;
	/** Come rimettere tutto com'era, finché è arretrata. */
	restore: (() => void) | null;
	animations: Animation[];
}

const page: PageState = { owner: null, restore: null, animations: [] };

function recedeTargets(): HTMLElement[] {
	return Array.from(document.querySelectorAll<HTMLElement>("[data-recede]"));
}

/** Prende la pagina se nessun foglio aperto la guida già. */
export function claimPage(owner: object): boolean {
	if (page.owner !== null) return false;
	page.owner = owner;
	return true;
}

/** Passa la guida da chi la ha (la copia che esce) a un altro. */
export function handPage(from: object, to: object | null) {
	if (page.owner === from) page.owner = to;
}

/**
 * Prepara la pagina ad arretrare: origine, ritaglio, fondo, e lo scorrimento
 * fermo (con il ritaglio fissato, una pagina che scorre porterebbe via la card).
 * Si scrive una volta, all'apertura: durante il movimento cambia solo `transform`.
 */
/**
 * L'animazione con cui l'app viene avanti dopo lo sblocco (`unlock-motion.ts`,
 * 29f). Un foglio che si apre mentre è in corso la ferma: due `transform` sulla
 * stessa pagina si contenderebbero il fotogramma, e la sua fine riscriverebbe
 * l'origine che il foglio ha appena messo.
 */
export const APP_FORWARD_ID = "app-forward";

function engagePage() {
	if (page.restore) return;
	const targets = recedeTargets();
	if (targets.length === 0) return;
	for (const el of targets) {
		for (const animation of el.getAnimations()) if (animation.id === APP_FORWARD_ID) animation.cancel();
	}

	const saved: Array<[HTMLElement, string, string]> = [];
	const set = (el: HTMLElement, prop: string, value: string) => {
		saved.push([el, prop, el.style.getPropertyValue(prop)]);
		el.style.setProperty(prop, value);
	};

	const fit = () => {
		const viewport = window.innerHeight;
		for (const el of targets) {
			// ⚠️ Il rettangolo letto è quello disegnato: a pagina già arretrata (la
			// finestra cambia col foglio aperto) va riportato a quello vero.
			const rect = el.getBoundingClientRect();
			const style = getComputedStyle(el);
			const matrix = new DOMMatrix(style.transform);
			const originY = parseFloat(style.transformOrigin.split(" ")[1] ?? "0") || 0;
			const top = untransformedTop(rect.top, originY, matrix.a, matrix.f);
			const bottom = top + rect.height / matrix.a;
			el.style.setProperty("transform-origin", `50% ${-top}px`);
			if (el.dataset.recede === "page") {
				const inset = `${Math.max(0, -top)}px 0 ${Math.max(0, bottom - viewport)}px 0`;
				el.style.setProperty("clip-path", `inset(${inset} round ${RECEDE.radius}px)`);
			}
		}
	};

	for (const el of targets) {
		set(el, "transform-origin", el.style.getPropertyValue("transform-origin"));
		set(el, "transform", el.style.getPropertyValue("transform"));
		if (el.dataset.recede === "page") {
			set(el, "clip-path", "");
			// La card è opaca: dietro di lei si vede il fondo più scuro.
			set(el, "background", "var(--background)");
		}
	}
	const scope = targets[0].closest<HTMLElement>(".app-scale");
	if (scope) set(scope, "background", "var(--background-under)");
	set(document.body, "overflow", "hidden");
	fit();

	// Ruotando il telefono cambiano la finestra e la pagina: il ritaglio la segue.
	window.addEventListener("resize", fit);
	page.restore = () => {
		window.removeEventListener("resize", fit);
		for (const [el, prop, value] of saved.reverse()) {
			if (value) el.style.setProperty(prop, value);
			else el.style.removeProperty(prop);
		}
	};
}

function releasePage() {
	page.animations.forEach((animation) => animation.cancel());
	page.animations = [];
	page.restore?.();
	page.restore = null;
}

/** La pagina ferma a questo punto: il dito sta muovendo il foglio. */
export function pageAt(progress: number) {
	page.animations.forEach((animation) => animation.cancel());
	page.animations = [];
	if (progress > 0) engagePage();
	for (const el of recedeTargets()) el.style.transform = recedeTransform(progress);
}

/** La pagina segue la molla del foglio, fotogramma per fotogramma. */
function pageFollow(progress: number[], duration: number): Animation[] {
	page.animations.forEach((animation) => animation.cancel());
	const last = progress.at(-1) ?? 0;
	if (progress.some((p) => p > 0)) engagePage();
	if (!page.restore) return [];

	const frames = progress.map((p) => ({ transform: recedeTransform(p) }));
	const animations = recedeTargets().map((el) => {
		el.style.transform = recedeTransform(last);
		return el.animate(frames, { duration });
	});
	page.animations = animations;
	return animations;
}

/**
 * Chi guidava la pagina ha finito (la copia è uscita): se nessun altro l'ha
 * presa, torna com'era, senza ritaglio né fondo, e scorre di nuovo.
 */
function settlePage(token: object) {
	handPage(token, null);
	if (page.owner === null) releasePage();
}

/* ------------------------------------------------------------------------ */
/* La copia che esce                                                        */
/* ------------------------------------------------------------------------ */

/*
 * ⚠️ L'uscita la fa una copia (scheda §8). Un elemento smontato non si anima, e
 * i pannelli si smontano alla chiusura (`react.md`, Confini 2): con lui tornano
 * subito il fuoco, lo sfondo vivo e la cronologia. La copia, `inert` e nascosta
 * agli screen reader, esce e si cancella.
 *
 * Si prende allo smontaggio, quando il nodo è ancora nella pagina, ma si mostra
 * solo un istante dopo, e solo se il pannello è davvero uscito: in sviluppo
 * React smonta e rimonta ogni componente, e la copia resterebbe accanto
 * all'originale.
 */
interface Exit {
	kind: SheetKind;
	mode: SheetMode;
	clone: HTMLElement;
	/** Nella copia: chi si muove, e il velo. */
	carrier: HTMLElement;
	scrim: HTMLElement;
	height: number;
	run: SheetRun;
	/** La guida della pagina, se il foglio la aveva. */
	pageToken: object | null;
	/** Un pannello riaperto l'ha ripresa: non deve più comparire. */
	taken: boolean;
}

const exits: Exit[] = [];

/** Ciò che un pannello che si apre eredita da quello che sta uscendo. */
export interface Inherited {
	/** Quanto mancava alla copia per uscire del tutto, da 0 (aperta) a 1 (fuori). */
	fraction: number;
	velocity: number;
	opacity: number;
	pageToken: object | null;
}

/**
 * Riaprire mentre esce riprende dalla posizione della copia, non da capo
 * (scheda §8): la copia sparisce e il pannello nuovo parte da lì, con la sua
 * velocità, e prende la guida della pagina se la copia la aveva.
 *
 * Solo una copia dello stesso tipo e che esca allo stesso modo: una conferma
 * aperta mentre un foglio sfuma via non è il foglio riaperto, e se lo prendesse
 * il foglio sparirebbe di colpo.
 */
export function takeOver(kind: SheetKind, mode: SheetMode): Inherited | null {
	const same = (exit: Exit) => exit.kind === kind && exit.mode === mode;
	// Prima quella che guida la pagina: è il foglio più in basso.
	const index = exits.findLastIndex((exit) => same(exit) && exit.pageToken !== null);
	const at = index !== -1 ? index : exits.findLastIndex(same);
	if (at === -1) return null;
	const [exit] = exits.splice(at, 1);
	exit.taken = true;

	const now = runNow(exit.run);
	const opacity = exit.clone.isConnected ? Number(getComputedStyle(fadeTargets(exit.carrier)[0]).opacity) : 1;
	cancelRun(exit.run);
	exit.clone.remove();
	return {
		fraction: exit.height > 0 ? Math.min(1, Math.max(0, now.value / exit.height)) : 1,
		velocity: now.velocity,
		opacity: Number.isFinite(opacity) ? opacity : 1,
		pageToken: exit.pageToken,
	};
}

/** Copia il pannello così come si vede, senza ciò che lo renderebbe un secondo pannello. */
export function copyOf(root: HTMLElement) {
	const clone = root.cloneNode(true) as HTMLElement;
	const sources = [root, ...root.querySelectorAll<HTMLElement>("*")];
	const copies = [clone, ...clone.querySelectorAll<HTMLElement>("*")];

	// Gli stessi `id` due volte nella pagina confonderebbero etichette e prove; e
	// la copia non è un secondo dialog, né rimanda a nomi che non esistono più.
	for (const el of copies) {
		for (const attr of ["id", "role", "aria-modal", "aria-labelledby", "aria-describedby", "aria-controls"]) {
			el.removeAttribute(attr);
		}
	}
	clone.inert = true;
	clone.setAttribute("aria-hidden", "true");
	clone.style.pointerEvents = "none";

	// `cloneNode` copia gli attributi, non lo stato: ciò che è stato scritto in un
	// campo, e dove era arrivato ogni scorrimento.
	const scrolls: Array<[HTMLElement, number]> = [];
	sources.forEach((source, i) => {
		const copy = copies[i];
		if (!copy) return;
		if (
			(source instanceof HTMLInputElement || source instanceof HTMLTextAreaElement || source instanceof HTMLSelectElement) &&
			(copy instanceof HTMLInputElement || copy instanceof HTMLTextAreaElement || copy instanceof HTMLSelectElement)
		) {
			copy.value = source.value;
		}
		if (source.scrollTop > 0) scrolls.push([copy, source.scrollTop]);
	});
	return { clone, scrolls };
}

/**
 * Il pannello si sta smontando: la sua copia esce da dove lui si trovava.
 * `offset` e `velocity` sono quelli di adesso (una molla interrotta, un dito
 * appena lasciato); `fades` le dissolvenze d'ingresso ancora in corso.
 */
export function exitSheet({
	kind,
	mode,
	root,
	carrier,
	scrim,
	offset,
	velocity,
	height,
	pageToken,
	fades,
}: {
	mode: SheetMode;
	root: HTMLElement;
	carrier: HTMLElement;
	scrim: HTMLElement;
	offset: number;
	velocity: number;
	height: number;
	pageToken: object | null;
	fades: Animation[];
	kind: SheetKind;
}) {
	// ⚠️ Prima si legge, poi si fermano le dissolvenze: fermate, l'opacità torna
	// quella d'arrivo, e un pannello chiuso a metà entrata si accendeva di colpo
	// prima di sfumare.
	const layers = fadeTargets(carrier);
	const levels = layers.map((el) => Number(getComputedStyle(el).opacity));
	const scrimOpacity = Number(getComputedStyle(scrim).opacity);
	fades.forEach((animation) => animation.cancel());

	const parent = root.parentElement;
	if (!parent) {
		// Nessuna copia da mostrare: la pagina, se la guidava, torna libera.
		if (pageToken) settlePage(pageToken);
		return;
	}
	const next = root.nextSibling;

	const { clone, scrolls } = copyOf(root);
	const path = (el: Element) => {
		const steps: number[] = [];
		for (let node: Element = el; node !== root && node.parentElement; node = node.parentElement) {
			steps.unshift(Array.prototype.indexOf.call(node.parentElement.children, node));
		}
		return steps;
	};
	const follow = (steps: number[]) => steps.reduce<Element>((node, i) => node.children[i], clone) as HTMLElement;
	const exit: Exit = {
		kind,
		mode,
		clone,
		carrier: follow(path(carrier)),
		scrim: follow(path(scrim)),
		height,
		run: { spring: { from: offset, to: height, velocity, response: CLOSE_RESPONSE }, animations: [] },
		pageToken,
		taken: false,
	};
	exits.push(exit);

	queueMicrotask(() => {
		if (exit.taken) return;
		const index = exits.indexOf(exit);
		if (root.isConnected) {
			// Non è uscito (lo smontaggio di prova dello sviluppo): niente copia.
			if (index !== -1) exits.splice(index, 1);
			if (pageToken) settlePage(pageToken);
			return;
		}
		const container = document.querySelector(`[${EXITS_ATTR}]`) ?? (parent.isConnected ? parent : null);
		if (!container) {
			if (index !== -1) exits.splice(index, 1);
			if (pageToken) settlePage(pageToken);
			return;
		}
		if (container === parent && next?.parentNode === parent) parent.insertBefore(clone, next);
		else container.append(clone);
		for (const [el, top] of scrolls) el.scrollTop = top;

		const done = () => {
			const at = exits.indexOf(exit);
			if (at !== -1) exits.splice(at, 1);
			clone.remove();
			if (pageToken) settlePage(pageToken);
		};

		if (mode === "slide") {
			exit.run = playSheet(exit.carrier, exit.scrim, exit.run.spring, height, pageToken !== null);
			exit.run.animations[0].finished.then(done, () => {});
		} else {
			// Dal punto in cui si trova: a metà dissolvenza d'ingresso, o lasciato dal dito.
			placeSheet(exit.carrier, exit.scrim, offset, height);
			const options = { duration: FADE_OUT_MS, easing: EASE_OUT };
			// Gli strati della copia sono quelli del pannello, nello stesso ordine.
			const fading = fadeTargets(exit.carrier).map((el, i) => {
				el.style.opacity = "0";
				return el.animate({ opacity: [levels[i] ?? 1, 0] }, options);
			});
			exit.scrim.style.opacity = "0";
			exit.run.animations = [...fading, exit.scrim.animate({ opacity: [scrimOpacity, 0] }, options)];
			exit.run.animations[0].finished.then(done, () => {});
		}
	});
}

/** Il velo e il pannello compaiono (scheda §7: le conferme, il computer, il movimento ridotto). */
export function fadeIn(carrier: HTMLElement, scrim: HTMLElement, from: number): Animation[] {
	const options = { duration: FADE_IN_MS, easing: EASE_OUT };
	// Fino all'opacità vera, non a 1: un elemento più tenue entrava acceso e si spegneva di scatto.
	const fade = (el: HTMLElement) => el.animate({ opacity: [from, Number(getComputedStyle(el).opacity)] }, options);
	return [...fadeTargets(carrier).map(fade), fade(scrim)];
}

/** Il foglio torna a riposo senza muoversi (movimento ridotto): il dito lo aveva spostato. */
export function settleStill(carrier: HTMLElement, scrim: HTMLElement) {
	carrier.style.transform = "";
	scrim.style.opacity = "";
}
