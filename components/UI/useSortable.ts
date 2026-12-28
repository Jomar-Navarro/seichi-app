"use client";

import { useLayoutEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { flushSync } from "react-dom";
import { appZoom } from "@/lib/app-zoom";
import { flipDeltas } from "@/lib/flip";
import { EASE_OUT, prefersReducedMotion, scrollBehavior } from "@/lib/motion";
import { placeAt, rowShift } from "@/lib/reorder";

/*
 * Mettere in ordine un elenco (#345): una riga si prende dalla maniglia (`SortGrip`), le altre le
 * fanno posto, e lasciandola l'ordine cambia. Con la tastiera, le frecce su e giù sulla maniglia.
 *
 * Mentre si trascina le righe restano dove sono nel DOM e si spostano con `translate`: l'ordine vero
 * arriva al rilascio, e ogni riga scivola al suo posto da dove si vedeva.
 *
 * Movimento ridotto: la riga presa segue il dito, che è il gesto; le altre cambiano posto di colpo.
 */

/** Una riga che si sposta, con la sua chiave: la scrive `SortRow`. */
export const SORT_ROW_ATTR = "data-sort-row";
/** L'elenco mentre una riga è alzata: chi ritaglia smette, perché lei esce di qualche punto. */
const SORTING_ATTR = "data-sorting";
const LIFTED_ATTR = "data-lifted";
/** Un divisore su cui passano le righe (`StoneGroup`). */
const CROSSED_ATTR = "data-crossed";

const SLIDE_MS = 200;
/** Quanto la riga presa può uscire dall'elenco. */
const SLACK_PX = 8;
/** Quanto vicino al bordo l'elenco comincia a scorrere (sul telefono in basso c'è la barra), e ogni quanto fa una riga. */
const EDGE_PX = 96;
const SCROLL_EVERY_MS = 200;

export interface Over {
	from: number;
	to: number;
}

interface Drag {
	pointerId: number;
	list: HTMLElement;
	rows: HTMLElement[];
	/** Quanto spazio prende ogni riga, col suo divisore. */
	heights: number[];
	from: number;
	to: number;
	/** Dov'è il dito sullo schermo, e dov'era nell'elenco quando ha preso la riga. */
	y: number;
	grabbed: number;
	end: AbortController;
}

const rowsOf = (list: Element) => Array.from(list.querySelectorAll<HTMLElement>(`[${SORT_ROW_ATTR}]`));
const keyOf = (row: Element) => row.getAttribute(SORT_ROW_ATTR) ?? "";
const line = (el: Element | null) => (el === null || el.hasAttribute(SORT_ROW_ATTR) ? null : el);

/** Dove si vede ogni riga dall'inizio dell'elenco, con gli spostamenti in corso. */
function seenAt(list: HTMLElement): Map<string, number> {
	const zoom = appZoom(list);
	const { top } = list.getBoundingClientRect();
	return new Map(rowsOf(list).map((row) => [keyOf(row), (row.getBoundingClientRect().top - top) / zoom]));
}

/** Dov'è il dito nell'elenco. Scorrendo l'elenco si muove e il dito no: la riga resta sotto di lui. */
const fingerIn = ({ list, y }: Drag) => (y - list.getBoundingClientRect().top) / appZoom(list);

/** Chi scivola ancora si ferma: sopra un'animazione `translate` non si vede, e la misura seguente la conterebbe. */
function halt(list: HTMLElement) {
	for (const row of rowsOf(list)) for (const slide of row.getAnimations()) slide.cancel();
}

/** Ciò che scorre attorno all'elenco: il foglio, o la pagina. */
function scrollerOf(list: HTMLElement): Element | null {
	for (let el = list.parentElement; el && el !== document.body; el = el.parentElement) {
		if (/auto|scroll/.test(getComputedStyle(el).overflowY) && el.scrollHeight > el.clientHeight) return el;
	}
	return document.scrollingElement;
}

/** Le altre fanno posto, e i divisori su cui passano spariscono. */
function makeRoom({ rows, heights, from, to }: Drag) {
	rows.forEach((row, i) => {
		if (i !== from) row.style.translate = `0 ${rowShift(heights, i, from, to)}px`;
	});
	const lines = [...rows.map((row) => line(row.previousElementSibling)), line(rows[rows.length - 1].nextElementSibling)];
	lines.forEach((el, i) => el?.toggleAttribute(CROSSED_ATTR, i >= Math.min(from, to) && i <= Math.max(from, to) + 1));
}

/** Toglie ciò che il trascinamento ha scritto sulle righe. */
function letGo({ list, rows, end }: Drag) {
	end.abort();
	for (const row of rows) {
		row.style.translate = "";
		row.style.transition = "";
		row.removeAttribute(LIFTED_ATTR);
	}
	for (const el of list.querySelectorAll(`[${CROSSED_ATTR}]`)) el.removeAttribute(CROSSED_ATTR);
}

export interface GripProps {
	onPointerDown: (e: ReactPointerEvent<HTMLElement>) => void;
	onPointerMove: (e: ReactPointerEvent<HTMLElement>) => void;
	onPointerUp: (e: ReactPointerEvent<HTMLElement>) => void;
	onPointerCancel: (e: ReactPointerEvent<HTMLElement>) => void;
	onKeyDown: (e: KeyboardEvent<HTMLElement>) => void;
}

/**
 * `keys`: le chiavi delle righe, nell'ordine in cui si vedono. `onMove` mette la riga `from` al posto
 * `to` e cambia lo stato subito, perché le righe si misurano appena torna. `over` è dove cadrebbe la
 * riga adesso, finché è alzata. Sopra la riga `first` non si va: in cima può esserci un titolo (#378).
 */
export function useSortable(
	keys: readonly string[],
	onMove: (from: number, to: number) => void,
	first = 0,
): { list: RefObject<HTMLDivElement | null>; over: Over | null; grip: (index: number) => GripProps } {
	const list = useRef<HTMLDivElement>(null);
	const drag = useRef<Drag | null>(null);
	const order = keys.join();
	const [over, setOver] = useState<(Over & { order: string }) | null>(null);

	// Le righe cambiano sotto il dito (una tolta altrove), o l'elenco se ne va: la presa finisce lì.
	useLayoutEffect(
		() => () => {
			if (!drag.current) return;
			letGo(drag.current);
			drag.current.list.removeAttribute(SORTING_ATTR);
			drag.current = null;
		},
		[order],
	);

	function follow() {
		const now = drag.current;
		if (!now) return;
		const { rows, heights, from } = now;
		const furthest = (to: number) => rowShift(heights, from, from, to);
		const offset = Math.min(Math.max(fingerIn(now) - now.grabbed, furthest(first) - SLACK_PX), furthest(rows.length - 1) + SLACK_PX);
		rows[from].style.translate = `0 ${offset}px`;
		const to = Math.max(first, placeAt(heights, from, offset));
		if (to === now.to) return;
		now.to = to;
		makeRoom(now);
		setOver({ order, from, to });
	}

	/**
	 * Vicino a un bordo, e andando verso di lui, l'elenco scorre di una riga alla volta finché si vede
	 * dove finisce: fermarsi appena la riga ha l'ultimo posto lo lasciava dietro la barra in basso.
	 */
	function scrollOn() {
		const now = drag.current;
		const scroller = now && scrollerOf(now.list);
		if (!now || !scroller) return;
		const page = scroller === document.scrollingElement;
		const { top, bottom } = page ? { top: 0, bottom: window.innerHeight } : scroller.getBoundingClientRect();
		const [high, low] = [top + EDGE_PX, bottom - EDGE_PX];
		const ends = now.list.getBoundingClientRect();
		const moved = fingerIn(now) - now.grabbed;
		const way = moved < 0 && now.y < high && ends.top < high ? -1 : moved > 0 && now.y > low && ends.bottom > low ? 1 : 0;
		if (way !== 0) scroller.scrollBy({ top: way * now.heights[now.from], behavior: scrollBehavior() });
	}

	/** Cambia l'ordine, e ogni riga scivola al suo posto da dove si vedeva; quella mossa passa sopra. */
	function settle(root: HTMLElement, key: string, change: () => void) {
		const panel = root.closest<HTMLElement>("[role=dialog]");
		const panelTop = () => (panel?.getBoundingClientRect().top ?? 0) / appZoom(root);
		const top = panelTop();
		const before = seenAt(root);
		halt(root);
		const held = drag.current;
		drag.current = null;
		flushSync(change);
		if (held) letGo(held);
		const still = () => {
			if (!drag.current) root.removeAttribute(SORTING_ATTR);
		};
		if (prefersReducedMotion()) return still();
		// Una nota comparsa con la mossa allunga il foglio, che sale: senza, l'elenco salterebbe via da sotto il dito.
		const grown = top - panelTop();
		if (grown !== 0) panel?.animate([{ translate: `0 ${grown}px` }, { translate: "0 0" }], { duration: SLIDE_MS, easing: EASE_OUT });
		const from = flipDeltas(before, seenAt(root));
		const slides = rowsOf(root).flatMap((row) => {
			const dy = from.get(keyOf(row));
			if (dy === undefined) return [];
			const zIndex = keyOf(row) === key ? 1 : 0;
			return [row.animate([{ translate: `0 ${dy}px`, zIndex }, { translate: "0 0", zIndex }], { duration: SLIDE_MS, easing: EASE_OUT }).finished];
		});
		void Promise.allSettled(slides).then(still);
	}

	function drop(to: number) {
		const now = drag.current;
		if (!now) return;
		settle(now.list, keyOf(now.rows[now.from]), () => {
			setOver(null);
			if (to !== now.from) onMove(now.from, to);
		});
	}

	return {
		list,
		over: over?.order === order ? over : null,
		grip: (index) => ({
			onPointerDown(e) {
				const root = list.current;
				if (!root || drag.current || e.button !== 0) return;
				halt(root);
				const rows = rowsOf(root);
				const tops = rows.map((row) => row.offsetTop);
				const end = new AbortController();
				const now: Drag = {
					pointerId: e.pointerId,
					list: root,
					rows,
					heights: rows.map((row, i) => (i + 1 < rows.length ? tops[i + 1] - tops[i] : row.offsetHeight + 1)),
					from: index,
					to: index,
					y: e.clientY,
					grabbed: 0,
					end,
				};
				now.grabbed = fingerIn(now);
				drag.current = now;
				e.currentTarget.setPointerCapture(e.pointerId);
				root.setAttribute(SORTING_ATTR, "");
				rows[index].setAttribute(LIFTED_ATTR, "");
				if (!prefersReducedMotion()) {
					for (const row of rows) if (row !== rows[index]) row.style.transition = `translate ${SLIDE_MS}ms ${EASE_OUT}`;
				}
				makeRoom(now);
				window.addEventListener("scroll", follow, { capture: true, passive: true, signal: end.signal });
				const timer = window.setInterval(scrollOn, SCROLL_EVERY_MS);
				end.signal.addEventListener("abort", () => window.clearInterval(timer));
				setOver({ order, from: index, to: index });
			},
			onPointerMove(e) {
				if (drag.current?.pointerId !== e.pointerId) return;
				drag.current.y = e.clientY;
				follow();
			},
			onPointerUp(e) {
				if (drag.current?.pointerId === e.pointerId) drop(drag.current.to);
			},
			// ⚠️ Un gesto del sistema o una chiamata non è un rilascio: la riga torna dov'era.
			onPointerCancel(e) {
				if (drag.current?.pointerId === e.pointerId) drop(drag.current.from);
			},
			onKeyDown(e) {
				const root = list.current;
				const to = index + (e.key === "ArrowUp" ? -1 : e.key === "ArrowDown" ? 1 : 0);
				if (!root || drag.current || to === index || e.altKey || e.ctrlKey || e.metaKey) return;
				e.preventDefault();
				if (to < first || to >= keys.length) return;
				const grip = e.currentTarget;
				settle(root, keys[index], () => onMove(index, to));
				grip.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
			},
		}),
	};
}
