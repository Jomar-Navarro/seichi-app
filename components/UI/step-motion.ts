import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";
import { copyOf } from "./sheet-motion";

/*
 * Il passaggio fra i passi del pannello del movimento (29c, #281, scheda
 * `docs/design/schede/movimento.md` §4.5 e la riga «pagina, passo del pannello:
 * 280-300 ms; 130 per uscire» delle misure in §3).
 *
 * Qui c'è il meccanismo, senza React; lo chiama `TransactionModal`:
 * `leaveStep` PRIMA di `setStep`, quando il passo che se ne va è ancora nella
 * pagina, ed `enterStep` in `useLayoutEffect` dopo il cambio.
 *
 *  - il passo che se ne va esce con una COPIA muta (regola 13 di `movimento.md`,
 *    la stessa pulizia dei pannelli), posata dov'era; la copia si toglie quando
 *    finisce di uscire, o subito se arriva un altro cambio;
 *  - ogni figlio del contenuto che arriva entra, a distanza di 18 ms l'uno dall'altro;
 *  - l'importo VOLA fra `amount` e `form`, nei due sensi, da dove stava a dove sta;
 *  - il bottone in fondo non si muove: cambia solo la sua scritta.
 *
 * Memoria di modulo (`react.md`, Confini 6): vive solo nel browser, la scrivono
 * solo gli eventi e gli effetti, e non porta dati dell'utente, solo nodi e
 * animazioni in corso.
 *
 * Tutto con `element.animate()`, solo `opacity` e `transform`, senza `fill` che
 * resti (`fill: "backwards"` solo per il ritardo delle entrate): alla fine c'è lo
 * stile vero. Nessuna animazione ritarda lo stato né blocca un tocco.
 *
 * MOVIMENTO RIDOTTO (#153, scheda §7: «nessun elemento cambia posizione»), letto
 * a ogni cambio con `prefersReducedMotion()`: la copia sfuma senza spostarsi, il
 * contenuto nuovo sfuma in 200 ms senza spostarsi e senza scaglionarsi, l'importo
 * non vola (compare al suo posto), il bottone cambia scritta e basta.
 */

export type StepId = "type" | "amount" | "form";

const EXIT_MS = 130;
const ENTER_MS = 280;
const ENTER_STAGGER_MS = 18;
const FADE_MS = 200;
const FLIGHT_MS = 420;
const EXIT_SHIFT = 18;
const ENTER_SHIFT = 22;

/** L'importo, nei due passi che lo mostrano: il tastierino (`p`) e il riepilogo (`span`). */
const AMOUNT_SELECTOR = "[data-amount]";
const COPY_ATTR = "data-step-exit";
/** Il fondo col bottone (`WizardFooter`): resta fermo mentre il passo cambia. */
const FOOTER_ATTR = "data-step-footer";

/** Dove stava l'importo e con che misura, prima del cambio. */
interface Flight {
	cx: number;
	cy: number;
	fontSize: number;
}

export interface StepChange {
	dir: 1 | -1;
	from: StepId;
	to: StepId;
	flight: Flight | null;
}

/** Le entrate ancora in corso (cancellate al cambio dopo), e il volo. */
const entering = new Set<Animation>();
let flightAnimation: Animation | null = null;
let exitCopy: { el: HTMLElement; animation: Animation } | null = null;
/** Chi ascolta il primo gesto durante l'entrata (vedi `settleOnGesture`). */
let settleTarget: { dialog: HTMLElement; settle: () => void } | null = null;

/**
 * Il primo tocco o tasto dentro il pannello chiude l'entrata in corso. Un'unità
 * che sfuma è un contesto di impilamento: una tendina `fixed` aperta dentro di
 * lei finiva sotto i campi che seguono, e il tocco sull'opzione cadeva sulla
 * data e chiudeva la tendina (trovato dagli e2e della 29c, col movimento
 * ridotto). L'entrata è un ornamento: il gesto ha la precedenza.
 */
function settleOnGesture(dialog: HTMLElement) {
	if (settleTarget) {
		settleTarget.dialog.removeEventListener("pointerdown", settleTarget.settle, true);
		settleTarget.dialog.removeEventListener("keydown", settleTarget.settle, true);
	}
	const settle = () => {
		for (const animation of Array.from(entering)) animation.finish();
		dialog.removeEventListener("pointerdown", settle, true);
		dialog.removeEventListener("keydown", settle, true);
		if (settleTarget?.settle === settle) settleTarget = null;
	};
	dialog.addEventListener("pointerdown", settle, true);
	dialog.addEventListener("keydown", settle, true);
	settleTarget = { dialog, settle };
}

const ORDER: Record<StepId, number> = { type: 0, amount: 1, form: 2 };

function isVisible(el: Element): boolean {
	return el.getClientRects().length > 0;
}

function visibleAmount(dialog: HTMLElement): HTMLElement | null {
	for (const el of dialog.querySelectorAll<HTMLElement>(AMOUNT_SELECTOR)) {
		// Mai quello della copia che esce: ha un box anche nascosta, e viene prima
		// nel pannello. Il volo girerebbe su di lei, e il riepilogo vero
		// comparirebbe fermo (trovato dagli e2e della 29c).
		if (isVisible(el) && !el.closest(`[${COPY_ATTR}]`)) return el;
	}
	return null;
}

/**
 * I nodi del passo che si vede: i figli del pannello, tranne la maniglia con
 * l'intestazione e la copia che esce. Il passo dei dettagli sta dentro un
 * `display: contents` (vedi `formReached`): si guarda dentro.
 */
function stepNodes(dialog: HTMLElement): HTMLElement[] {
	const out: HTMLElement[] = [];
	const collect = (parent: HTMLElement) => {
		for (const child of Array.from(parent.children)) {
			if (!(child instanceof HTMLElement)) continue;
			if (child.hasAttribute("data-sheet-grab") || child.hasAttribute(COPY_ATTR)) continue;
			const display = getComputedStyle(child).display;
			if (display === "none") continue;
			if (display === "contents") collect(child);
			else out.push(child);
		}
	};
	collect(dialog);
	return out;
}

/**
 * Ciò che entra, un'unità per volta: si scende per i contenitori con un solo
 * figlio, e per quelli che portano l'importo (che vola per conto suo).
 */
function unitsOf(node: HTMLElement, skip: HTMLElement | null): HTMLElement[] {
	const kids = Array.from(node.children).filter((k): k is HTMLElement => k instanceof HTMLElement && isVisible(k));
	if (kids.length === 0) return [node];
	if (kids.length === 1) return kids[0] === skip ? [] : unitsOf(kids[0], skip);
	return kids.flatMap((k) => (k === skip ? [] : skip && k.contains(skip) ? unitsOf(k, skip) : [k]));
}

/**
 * Da chiamare PRIMA di `setStep`. Toglie le copie ancora in uscita, legge e ferma
 * le entrate in corso (la copia riparte da dove erano), misura l'importo, e fa
 * uscire la copia muta del passo che se ne va.
 */
export function leaveStep(dialog: HTMLElement, from: StepId, to: StepId): StepChange {
	const dir = ORDER[to] > ORDER[from] ? 1 : -1;
	const reduced = prefersReducedMotion();

	// Si interrompe: il cambio di prima non deve aspettare, né lasciare una copia.
	exitCopy?.animation.cancel();
	exitCopy?.el.remove();
	exitCopy = null;

	const nodes = stepNodes(dialog);

	// Dove si trovano le entrate in corso: la copia le mostra com'erano, non
	// finite (scheda §3, regola 3: riparte da dove si trova).
	const poses = new Map<Element, { opacity: string; transform: string }>();
	for (const a of entering) {
		const target = (a.effect as KeyframeEffect | null)?.target;
		if (target instanceof HTMLElement && target.isConnected) {
			const cs = getComputedStyle(target);
			poses.set(target, { opacity: cs.opacity, transform: cs.transform });
		}
		a.cancel();
	}
	entering.clear();

	// L'importo di adesso (anche a metà volo): centro e misura effettiva del carattere.
	let flight: Flight | null = null;
	const amountPair = from !== "type" && to !== "type";
	if (amountPair) {
		const el = visibleAmount(dialog);
		if (el) {
			const rect = el.getBoundingClientRect();
			const scale = el.offsetWidth > 0 ? rect.width / el.offsetWidth : 1;
			const fontSize = parseFloat(getComputedStyle(el).fontSize) * scale;
			if (rect.width > 0 && fontSize > 0) {
				flight = { cx: rect.left + rect.width / 2, cy: rect.top + rect.height / 2, fontSize };
			}
		}
	}
	flightAnimation?.cancel();
	flightAnimation = null;

	const grab = dialog.querySelector<HTMLElement>("[data-sheet-grab]");
	if (nodes.length > 0 && grab) {
		const container = document.createElement("div");
		container.setAttribute(COPY_ATTR, "");
		container.setAttribute("aria-hidden", "true");
		container.inert = true;
		Object.assign(container.style, {
			position: "absolute",
			left: "0",
			right: "0",
			bottom: "0",
			top: `${grab.offsetTop + grab.offsetHeight}px`,
			display: "flex",
			flexDirection: "column",
			overflow: "hidden",
			pointerEvents: "none",
		});
		const scrolls: Array<[HTMLElement, number]> = [];
		nodes.forEach((node) => {
			const { clone, scrolls: s } = copyOf(node);
			scrolls.push(...s);
			const sources = [node, ...node.querySelectorAll<HTMLElement>("*")];
			const copies = [clone, ...clone.querySelectorAll<HTMLElement>("*")];
			sources.forEach((source, j) => {
				const pose = poses.get(source);
				if (pose && copies[j]) {
					copies[j].style.opacity = pose.opacity;
					if (pose.transform !== "none") copies[j].style.transform = pose.transform;
				}
			});
			if (amountPair) {
				// L'importo vola e il bottone resta: nella copia non si vedono.
				clone.querySelectorAll<HTMLElement>(AMOUNT_SELECTOR).forEach((a) => (a.style.visibility = "hidden"));
				if (node.hasAttribute(FOOTER_ATTR)) clone.style.visibility = "hidden";
			}
			container.appendChild(clone);
		});
		dialog.appendChild(container);
		for (const [el, top] of scrolls) el.scrollTop = top;

		const animation = container.animate(
			[
				{ opacity: 1, transform: "none" },
				{ opacity: 0, transform: reduced ? "none" : `translateX(${-dir * EXIT_SHIFT}px)` },
			],
			{ duration: EXIT_MS, easing: EASE_OUT },
		);
		const entry = { el: container, animation };
		exitCopy = entry;
		animation.onfinish = () => {
			container.remove();
			if (exitCopy === entry) exitCopy = null;
		};
	}
	return { dir, from, to, flight };
}

/** Da chiamare in `useLayoutEffect` dopo il cambio di passo. */
export function enterStep(dialog: HTMLElement, change: StepChange) {
	const { dir, from, to, flight } = change;
	const reduced = prefersReducedMotion();
	const amountPair = from !== "type" && to !== "type";
	const nodes = stepNodes(dialog);
	// Cercato per segno, non per posizione: un nodo aggiunto dopo il fondo non
	// deve prenderne il posto.
	const footer = to !== "type" ? (nodes.find((node) => node.hasAttribute(FOOTER_ATTR)) ?? null) : null;
	const content = footer ? nodes.filter((node) => node !== footer) : nodes;
	const amount = to !== "type" ? visibleAmount(dialog) : null;

	// L'importo vola: dal centro e dalla misura di prima a quelli di adesso.
	if (flight && amount && !reduced) {
		const rect = amount.getBoundingClientRect();
		const fontSize = parseFloat(getComputedStyle(amount).fontSize);
		if (rect.width > 0 && fontSize > 0) {
			const dx = flight.cx - (rect.left + rect.width / 2);
			const dy = flight.cy - (rect.top + rect.height / 2);
			const s = flight.fontSize / fontSize;
			flightAnimation = amount.animate(
				[
					{ transform: `translate(${dx}px, ${dy}px) scale(${s})`, transformOrigin: "50% 50%" },
					{ transform: "none", transformOrigin: "50% 50%" },
				],
				{ duration: FLIGHT_MS, easing: EASE_OUT },
			);
		}
	}
	// Anche col movimento ridotto l'importo non entra a parte: compare col resto.
	const skip = flight && amount && amountPair && !reduced ? amount : null;

	const units = content.flatMap((n) => unitsOf(n, skip));
	// Dal tipo all'importo il fondo entra come il resto; fra importo e dettagli non
	// si muove, e cambia solo la scritta (sotto).
	if (footer && !amountPair) units.push(footer);

	units.forEach((el, i) => {
		const animation = el.animate(
			[
				{ opacity: 0, transform: reduced ? "none" : `translateX(${dir * ENTER_SHIFT}px)` },
				{ opacity: 1, transform: "none" },
			],
			reduced
				? { duration: FADE_MS, easing: EASE_OUT }
				: { duration: ENTER_MS, delay: i * ENTER_STAGGER_MS, easing: EASE_OUT, fill: "backwards" },
		);
		entering.add(animation);
		animation.onfinish = animation.oncancel = () => entering.delete(animation);
	});
	if (units.length > 0) settleOnGesture(dialog);

	// Il bottone resta dov'è: si anima il contenuto, non il bottone.
	if (footer && amountPair) {
		const buttons = footer.querySelectorAll<HTMLElement>("button");
		const main = buttons[buttons.length - 1];
		for (const label of Array.from(main?.children ?? [])) {
			label.animate([{ opacity: 0 }, { opacity: 1 }], { duration: FADE_MS, easing: EASE_OUT });
		}
	}
}
