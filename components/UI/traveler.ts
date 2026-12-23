import type { StopMode } from "@/lib/trip-stops";

/**
 * Il mezzo che fa la strada fra due tappe (#326, #320): nell'elenco e sulla mappa è lo stesso. Un
 * aereo si alza, gira con la rotta e lascia l'ombra a terra; ogni altro mezzo è un disco
 * d'inchiostro con la sua icona, e senza mezzo un punto.
 *
 * Qui c'è la forma, e che aspetto ha a un certo punto della strada; dove si trova lo dice chi lo muove.
 */

export interface TravelerPart {
	el: HTMLElement;
	/** `t`: quanta strada ha fatto, da 0 a 1. `turn`: il verso della rotta in gradi, 0 verso destra. */
	frame: (t: number, turn: number) => { transform: string; opacity: number };
}

/** Un elemento che c'è solo per la durata di un movimento. */
export function floating(style: Partial<CSSStyleDeclaration>): HTMLElement {
	const el = document.createElement("span");
	Object.assign(el.style, { position: "absolute", pointerEvents: "none", ...style });
	return el;
}

/** Esce crescendo dal numero nel primo decimo, rientra nell'ultimo ventesimo. */
const size = (t: number) => Math.min(1, t / 0.1, (1 - t) / 0.05);
const height = (t: number) => Math.sin(Math.PI * t);

/** `icon` è un'icona già disegnata da React, da copiare; `edge` il colore del contorno. */
export function traveler(mode: StopMode | null, icon: SVGElement | null, edge: string): { el: HTMLElement; parts: TravelerPart[] } {
	const el = floating({ left: "0", top: "0", width: "0", height: "0", zIndex: "2" });
	const parts: TravelerPart[] = [];
	if (mode === "aereo" && icon) {
		// La sagoma di Lucide guarda in alto a destra: per seguire la rotta gira di altri 45 gradi.
		const plane = (shadow: boolean) => {
			const shape = centered(30, icon, 30);
			shape.style.color = shadow ? "#000" : "var(--cta-bg)";
			if (shadow) shape.style.filter = "blur(2px)";
			const svg = shape.firstElementChild as SVGElement;
			svg.style.overflow = "visible";
			for (const path of svg.querySelectorAll<SVGElement>("path")) {
				Object.assign(path.style, { fill: "currentColor", stroke: shadow ? "none" : edge, strokeWidth: "3", paintOrder: "stroke" });
			}
			return shape;
		};
		parts.push(
			{
				el: plane(true),
				frame: (t, turn) => ({
					transform: `translateY(${9 * height(t)}px) rotate(${turn + 45}deg) scale(${0.35 + 0.45 * size(t) + 0.1 * height(t)})`,
					opacity: 0.34 * height(t),
				}),
			},
			{
				el: plane(false),
				frame: (t, turn) => ({
					transform: `translateY(${-9 * height(t)}px) rotate(${turn + 45}deg) scale(${0.35 + 0.5 * size(t) + 0.4 * height(t)})`,
					opacity: Math.min(1, size(t) * 2),
				}),
			},
		);
	} else {
		const disc = centered(icon ? 30 : 10, icon, 18);
		Object.assign(disc.style, { borderRadius: "50%", background: "var(--cta-bg)", color: "var(--cta-text)" });
		if (icon) disc.style.boxShadow = `0 0 0 2px ${edge}, 0 6px 14px rgb(0 0 0 / 0.3)`;
		parts.push({ el: disc, frame: (t) => ({ transform: `scale(${0.93 * (0.35 + 0.65 * size(t))})`, opacity: Math.min(1, size(t) * 2) }) });
	}
	el.append(...parts.map((part) => part.el));
	return { el, parts };
}

/** Centrato sul punto in cui si trova. */
function centered(side: number, icon: SVGElement | null, iconSize: number): HTMLElement {
	const el = floating({
		left: `${-side / 2}px`,
		top: `${-side / 2}px`,
		width: `${side}px`,
		height: `${side}px`,
		display: "flex",
		alignItems: "center",
		justifyContent: "center",
	});
	if (icon) {
		const copy = icon.cloneNode(true) as SVGElement;
		copy.setAttribute("width", String(iconSize));
		copy.setAttribute("height", String(iconSize));
		el.append(copy);
	}
	return el;
}
