"use client";

import { useLayoutEffect, useRef } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import { FRAME_SECONDS, springAt, springFrameCount, type Spring } from "@/lib/spring";
import { BACK, FRONT } from "./Pebble";

/**
 * Il fondo del chip scelto che scivola fino al chip toccato (#283, scelta di
 * Jomar: la scheda del movimento §4.4 rimandava alla 29e se e come il periodo di
 * Analisi dovesse scivolare). È il ciottolo della barra (`Pebble`) per voci di
 * larghezze diverse: il bordo davanti è più pronto di quello dietro, quindi
 * partendo si allunga e arrivando si raccoglie, e toccando un altro chip a metà
 * corsa riparte da dove si trova.
 *
 * ⚠️ TRE PEZZI, e solo `transform`, come `Pebble`: due tondi alti quanto il chip
 * agli estremi e un rettangolo fra i loro centri. Una forma sola che cambia
 * larghezza si ridisegnerebbe a ogni fotogramma sul filo principale. Il fondo è
 * `--selected`, pieno nei due temi, e l'anello lo disegnano i pezzi: i tondi per
 * intero, il rettangolo sopra e sotto, e il rettangolo copre la metà interna dei
 * tondi. A riposo è identico a `surface-selected`.
 *
 * ⚠️ Sta SOPRA i fondi dei chip e SOTTO le loro scritte: i chip sono pietra,
 * pieni, e un fondo che passasse sotto di loro si vedrebbe solo negli spazi. Per
 * questo il chiamante scrive la scritta di ogni chip in uno `<span
 * className="relative">`, e il ciottolo, posizionato, sta prima dei chip.
 *
 * Le misure arrivano dopo il primo disegno (`offsetLeft` dei chip): finché non ci
 * sono, il chip scelto si disegna da sé. Poi la riga è segnata
 * `data-chip-pebble="ready"`, e il chip scelto lascia fondo e anello al ciottolo
 * (`globals.css`). Movimento ridotto: il fondo passa di colpo.
 *
 * Il contenitore è la riga (`ChipRow`), `relative`; i chip sono i suoi `radio`.
 */

/** Mezzo pixel. */
const PRECISION = 0.5;
/** La larghezza di partenza del rettangolo, che poi si scala: più di un pixel, per un disegno pulito. */
const BASE = 100;
const READY_ATTR = "data-chip-pebble";

interface Edges {
	left: number;
	right: number;
	top: number;
	height: number;
}

type Moving = { left: Spring; right: Spring; animations: Animation[] };

export default function ChipPebble({ index }: { index: number }) {
	const root = useRef<HTMLDivElement>(null);
	const rest = useRef<Edges | null>(null);
	const moving = useRef<Moving | null>(null);
	const shown = useRef(index);
	/** Rimisura da fermo: la chiama anche la fine di un viaggio. */
	const settleRef = useRef<(() => void) | null>(null);

	// Le misure, al primo disegno e a ogni cambio di larghezza dei chip (la
	// lingua, i caratteri, lo zoom): solo da fermo, senza movimento.
	useLayoutEffect(() => {
		const el = root.current;
		const row = el?.parentElement;
		if (!el || !row) return;
		const settle = () => {
			if (moving.current) return;
			const edges = measure(row, shown.current);
			if (!edges) return;
			rest.current = edges;
			place(el, edges.left, edges.right, edges);
			row.setAttribute(READY_ATTR, "ready");
		};
		settle();
		settleRef.current = settle;
		const observer = new ResizeObserver(settle);
		for (const chip of radios(row)) observer.observe(chip);
		return () => {
			observer.disconnect();
			settleRef.current = null;
			row.removeAttribute(READY_ATTR);
		};
	}, []);

	useLayoutEffect(() => {
		const el = root.current;
		const row = el?.parentElement;
		const from = shown.current;
		shown.current = index;
		if (!el || !row || index === from) return;

		const previous = moving.current;
		moving.current = null;
		// Interrogata prima di annullarla: dopo, il tempo è perso.
		const now = previous ? edgesNow(previous) : null;
		previous?.animations.forEach((animation) => animation.cancel());

		const target = measure(row, index);
		const start = rest.current;
		if (!target) return;
		rest.current = target;
		if (!start || prefersReducedMotion()) {
			place(el, target.left, target.right, target);
			return;
		}

		const left = now?.left ?? { value: start.left, velocity: 0 };
		const right = now?.right ?? { value: start.right, velocity: 0 };
		const forward = target.left > left.value;
		const springs = {
			left: { from: left.value, velocity: left.velocity, to: target.left, response: forward ? BACK : FRONT },
			right: { from: right.value, velocity: right.velocity, to: target.right, response: forward ? FRONT : BACK },
		};
		// La meta resta scritta nello stile: senza `fill`, a fine corsa è già lì.
		place(el, target.left, target.right, target);
		const animations = play(el, springs.left, springs.right, target);
		moving.current = { ...springs, animations };
		animations[0].finished.then(
			() => {
				if (moving.current?.animations !== animations) return;
				moving.current = null;
				// Un chip cambiato di larghezza durante il viaggio (i caratteri, la
				// lingua, lo zoom) non è stato misurato: lo si fa ora.
				settleRef.current?.();
			},
			() => {},
		);
	}, [index]);

	return (
		<div ref={root} aria-hidden data-chip-pebble-shape className="absolute left-0 top-0 pointer-events-none">
			<div className="absolute left-0 top-0 rounded-full surface-selected" />
			<div className="absolute left-0 top-0 rounded-full surface-selected" />
			<div
				className="absolute left-0 top-0 origin-left bg-selected"
				style={{ width: BASE, boxShadow: "inset 0 1px 0 var(--ring-selected), inset 0 -1px 0 var(--ring-selected)" }}
			/>
		</div>
	);
}

function radios(row: HTMLElement): HTMLElement[] {
	return Array.from(row.querySelectorAll<HTMLElement>(':scope > [role="radio"]'));
}

/** I bordi di un chip nella riga, nelle misure del layout (`offset*` non conta lo zoom né la scala del tocco). */
function measure(row: HTMLElement, index: number): Edges | null {
	const chip = radios(row)[index];
	if (!chip) return null;
	return { left: chip.offsetLeft, right: chip.offsetLeft + chip.offsetWidth, top: chip.offsetTop, height: chip.offsetHeight };
}

/** Le tre trasformazioni, dati i due bordi. */
function frames(left: number, right: number, { top, height }: Edges) {
	const first = Math.min(left, right);
	const last = Math.max(left, right);
	const span = Math.max(0, last - first - height);
	return {
		start: `translate(${first}px, ${top}px)`,
		end: `translate(${last - height}px, ${top}px)`,
		// Dal centro del primo tondo al centro dell'ultimo.
		middle: `translate(${first + height / 2}px, ${top}px) scaleX(${span / BASE})`,
	};
}

function place(el: HTMLElement, left: number, right: number, edges: Edges) {
	const [start, end, middle] = Array.from(el.children) as HTMLElement[];
	const at = frames(left, right, edges);
	for (const piece of [start, end, middle]) piece.style.height = `${edges.height}px`;
	start.style.width = end.style.width = `${edges.height}px`;
	start.style.transform = at.start;
	end.style.transform = at.end;
	middle.style.transform = at.middle;
}

function edgesNow({ left, right, animations }: Moving) {
	const [animation] = animations;
	const ms = animation.playState === "finished" ? Infinity : Number(animation.currentTime ?? 0);
	const read = (spring: Spring) => (ms === Infinity ? { value: spring.to, velocity: 0 } : springAt(spring, ms / 1000));
	return { left: read(left), right: read(right) };
}

function play(el: HTMLElement, left: Spring, right: Spring, edges: Edges): Animation[] {
	const count = Math.max(springFrameCount(left, PRECISION), springFrameCount(right, PRECISION), 1);
	const steps = Array.from({ length: count + 1 }, (_, i) =>
		i === count
			? frames(left.to, right.to, edges)
			: frames(springAt(left, i * FRAME_SECONDS).value, springAt(right, i * FRAME_SECONDS).value, edges),
	);
	const [start, end, middle] = Array.from(el.children);
	const run = (piece: Element, key: "start" | "end" | "middle") =>
		piece.animate(
			steps.map((step) => ({ transform: step[key] })),
			{ duration: count * FRAME_SECONDS * 1000 },
		);
	return [run(start, "start"), run(end, "end"), run(middle, "middle")];
}
