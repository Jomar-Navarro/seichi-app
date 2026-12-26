"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import { FRAME_SECONDS, springAt, springFrameCount, type Spring } from "@/lib/spring";

/**
 * Il ciottolo (#279): il fondo della voce scelta, che scivola sotto le voci
 * invece di spegnersi di qua e accendersi di là. Lo usano la barra in basso e
 * la barra laterale.
 *
 * Il bordo davanti è più pronto di quello dietro, quindi partendo si allunga e
 * arrivando si raccoglie. Toccando un'altra voce a metà corsa riparte da dove
 * si trova, con la velocità che ha.
 *
 * ⚠️ TRE PEZZI, e si muovono solo con `transform`: i due estremi e un
 * rettangolo fra i loro centri. Una forma sola che cambia larghezza (o il suo
 * `clip-path`) si ridisegna a ogni fotogramma sul filo principale, che in quel
 * momento sta montando la pagina nuova: il ciottolo perderebbe colpi proprio
 * quando serve. `transform` lo compone la scheda grafica. Funziona perché
 * `--selected` è pieno nei due temi: traslucido, i pezzi sovrapposti si
 * vedrebbero.
 *
 * Le posizioni sono in voci, non in pixel: ogni pezzo è grande quanto una voce,
 * e `translate` in percentuale è la propria misura. Così il primo disegno, dal
 * server, è già al posto giusto, e ruotando il telefono ci resta.
 *
 * Movimento ridotto: salta alla voce nuova, senza scivolare.
 *
 * Il contenitore è `relative`, le voci sono tutte uguali e `relative` anche
 * loro, o il ciottolo le coprirebbe.
 */

/** La voce scelta raggiunta dal bordo davanti, e da quello dietro (secondi). Anche `ChipPebble`. */
export const FRONT = 0.27;
export const BACK = 0.42;
/** Un duecentesimo di voce: meno di mezzo pixel. */
const PRECISION = 0.005;

interface PebbleProps {
	/** La voce scelta, da zero; `null` se nessuna lo è: il ciottolo svanisce. */
	index: number | null;
	axis: "x" | "y";
	/** Quanto è grande una voce lungo l'asse, distanza dalla prossima compresa. */
	size: string;
	/** L'altezza, il raggio e il margine che lo stacca dal bordo della voce. */
	shape: string;
	/** Dove comincia la prima voce, dentro il contenitore. */
	className: string;
}

type Edges = { start: Spring; end: Spring };
type Moving = Edges & { animations: Animation[] };

export default function Pebble({ index, axis, size, shape, className }: PebbleProps) {
	const root = useRef<HTMLDivElement>(null);
	const moving = useRef<Moving | null>(null);
	const shown = useRef(index);

	/*
	 * Senza voce scelta resta dov'era: sta SFUMANDO, quindi si vede ancora. Tornando a zero,
	 * passando a una voce di un altro elenco (nella barra laterale, Impostazioni) compariva
	 * un'ombra sulla prima voce (#295). `setState` durante il render, non in un effetto: è
	 * la forma di React per ricordare un valore di prima.
	 */
	const [last, setLast] = useState(index ?? 0);
	if (index !== null && index !== last) setLast(index);
	const at = index ?? last;

	useLayoutEffect(() => {
		const from = shown.current;
		shown.current = index;
		if (index === from) return;

		const previous = moving.current;
		moving.current = null;
		// Interrogata prima di annullarla: dopo, il tempo è perso.
		const now = previous && edgesNow(previous);
		previous?.animations.forEach((animation) => animation.cancel());

		// Comparire non è spostarsi: da «nessuna voce» il ciottolo si accende al suo posto.
		if (index === null || from === null || !root.current || prefersReducedMotion()) return;

		const start = now?.start ?? { value: from, velocity: 0 };
		const end = now?.end ?? { value: from, velocity: 0 };
		const forward = index > start.value;
		const edges: Edges = {
			start: { from: start.value, velocity: start.velocity, to: index, response: forward ? BACK : FRONT },
			end: { from: end.value, velocity: end.velocity, to: index, response: forward ? FRONT : BACK },
		};
		moving.current = { ...edges, animations: play(root.current, edges, axis) };
	}, [index, axis]);

	const length = axis === "x" ? { width: size } : { height: size };
	const piece = axis === "x" ? "absolute inset-y-0 left-0" : "absolute inset-x-0 top-0";

	return (
		<div
			ref={root}
			aria-hidden
			data-pebble
			className={`absolute pointer-events-none transition-opacity ${index === null ? "opacity-0" : ""} ${className}`}
		>
			<div className={piece} style={{ ...length, transform: place(axis, at, at).start }}>
				<div className={`bg-selected ${shape}`} />
			</div>
			<div className={piece} style={{ ...length, transform: place(axis, at, at).end }}>
				<div className={`bg-selected ${shape}`} />
			</div>
			<div
				className={`${piece} ${axis === "x" ? "origin-left" : "origin-top"}`}
				style={{ ...length, transform: place(axis, at, at).middle }}
			>
				<div className="h-full bg-selected" />
			</div>
		</div>
	);
}

/** Le tre trasformazioni, dati i due estremi in voci. */
function place(axis: "x" | "y", start: number, end: number) {
	const [move, scale] = axis === "x" ? ["translateX", "scaleX"] : ["translateY", "scaleY"];
	const first = Math.min(start, end);
	const last = Math.max(start, end);
	return {
		start: `${move}(${first * 100}%)`,
		end: `${move}(${last * 100}%)`,
		// Dal centro del primo estremo al centro dell'ultimo: da fermo non c'è.
		middle: `${move}(${(first + 0.5) * 100}%) ${scale}(${last - first})`,
	};
}

function edgesNow({ start, end, animations }: Moving) {
	const [animation] = animations;
	// Finita: ferma alla meta.
	const ms = animation.playState === "finished" ? Infinity : Number(animation.currentTime ?? 0);
	const read = (spring: Spring) =>
		ms === Infinity ? { value: spring.to, velocity: 0 } : springAt(spring, ms / 1000);
	return { start: read(start), end: read(end) };
}

function play(root: HTMLElement, { start, end }: Edges, axis: "x" | "y"): Animation[] {
	const count = Math.max(springFrameCount(start, PRECISION), springFrameCount(end, PRECISION), 1);
	const frames = Array.from({ length: count + 1 }, (_, i) =>
		i === count
			? place(axis, start.to, end.to)
			: place(axis, springAt(start, i * FRAME_SECONDS).value, springAt(end, i * FRAME_SECONDS).value),
	);
	const [first, last, middle] = root.children;
	const run = (el: Element, key: "start" | "end" | "middle") =>
		el.animate(
			frames.map((frame) => ({ transform: frame[key] })),
			// Senza `fill`: alla fine resta lo stile di React, che è già la meta.
			{ duration: count * FRAME_SECONDS * 1000 },
		);
	return [run(first, "start"), run(last, "end"), run(middle, "middle")];
}
