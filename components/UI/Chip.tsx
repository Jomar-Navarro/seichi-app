import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Il chip della v2 (§8): una pastiglia da 36 di altezza, testo da 14, per
 * filtri, scelte fra poche voci e il selettore del conto.
 *
 * Il bersaglio è 44: i 4 sopra e sotto (`my-1`) fanno parte dello spazio del
 * chip, come nel canvas, così una riga di chip non è più bassa del tocco.
 *
 * A riposo è pietra; scelto prende il fondo della voce scelta e un anello più
 * deciso (`surface-selected`) e il peso 500. Mai un colore d'accento: un chip
 * non dice un tipo, dice una scelta.
 *
 * Per una scelta esclusiva il chiamante passa `role="radio"` e
 * `aria-checked`; per un filtro, `aria-pressed`. `selected` decide solo
 * l'aspetto: ciò che si legge con uno screen reader lo dice l'attributo.
 */

interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> {
	selected?: boolean;
	/** Il pallino del colore di un conto, a sinistra. */
	dot?: string;
	/** Un segno a destra: la «⌄» di un chip che apre una tendina. */
	trailing?: ReactNode;
	children: ReactNode;
	className?: string;
}

export default function Chip({ selected = false, dot, trailing, children, className = "", type = "button", ...rest }: ChipProps) {
	return (
		<button
			type={type}
			{...rest}
			className={`shrink-0 inline-flex items-center gap-2 h-9 my-1 px-3.5 rounded-full text-note text-foreground whitespace-nowrap enabled:cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground ${
				selected ? "surface-selected font-medium" : "surface-stone font-normal"
			} ${className}`}
		>
			{dot && (
				<span
					aria-hidden
					className="w-2 h-2 rounded-full shrink-0"
					// Il colore di un conto è un dato dell'utente, non un token.
					style={{ background: dot }}
				/>
			)}
			{children}
			{trailing}
		</button>
	);
}

/**
 * Una riga di chip: scorre in orizzontale invece di andare a capo (v2 §8).
 *
 * ⚠️ `overflow-x-auto` ritaglia anche in verticale (`stili.md`): per questo i
 * chip hanno lo spazio sopra e sotto dentro di sé (`my-1`) e nessuna ombra che
 * esca. Il bordo sinistro e destro del ritaglio li decide il chiamante.
 */
export function ChipRow({ children, className = "", ...aria }: { children: ReactNode; className?: string; role?: string; "aria-label"?: string; "aria-labelledby"?: string }) {
	return (
		<div {...aria} className={`flex gap-2 overflow-x-auto scrollbar-none ${className}`}>
			{children}
		</div>
	);
}
