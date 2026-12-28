"use client";

import { useLayoutEffect, useRef, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode, type Ref } from "react";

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
 * Per un filtro il chiamante passa `aria-pressed`. Per una scelta esclusiva
 * passa `role="radio"` e `aria-checked`, dentro una `ChipRow` con
 * `role="radiogroup"`: allora il chip scelto è l'unico punto di Tab del gruppo
 * e le frecce spostano la scelta, come vuole il pattern dei radio. `selected`
 * decide solo l'aspetto: ciò che si legge con uno screen reader lo dice
 * l'attributo.
 */

interface ChipProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className"> {
	selected?: boolean;
	/** Il pallino del colore di un conto, a sinistra. */
	dot?: string;
	/** Un segno a destra: la «⌄» di un chip che apre una tendina. */
	trailing?: ReactNode;
	children: ReactNode;
	className?: string;
	/** Per riportare il fuoco sul chip che ha aperto una tendina (React 19: una prop). */
	ref?: Ref<HTMLButtonElement>;
}

export default function Chip({ selected = false, dot, trailing, children, className = "", type = "button", ...rest }: ChipProps) {
	// In un gruppo di radio solo il chip scelto entra nel giro del Tab; agli
	// altri si arriva con le frecce (`ChipRow`).
	const tabIndex = rest.tabIndex ?? (rest.role === "radio" ? (selected ? 0 : -1) : undefined);

	return (
		<button
			type={type}
			{...rest}
			tabIndex={tabIndex}
			className={`shrink-0 inline-flex items-center gap-2 h-9 my-1 px-3.5 rounded-full text-note text-foreground whitespace-nowrap press enabled:cursor-pointer disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground ${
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
 * In un `radiogroup` le frecce passano al chip prima o dopo e lo scelgono,
 * come fanno i radio nativi; Home e Fine vanno al primo e all'ultimo.
 */
export function moveInRadioGroup(e: KeyboardEvent<HTMLDivElement>) {
	const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
	if (step === undefined && e.key !== "Home" && e.key !== "End") return;
	const radios = [...e.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]:not(:disabled)')];
	if (radios.length === 0) return;
	const current = radios.indexOf(document.activeElement as HTMLButtonElement);
	const next =
		e.key === "Home"
			? 0
			: e.key === "End"
				? radios.length - 1
				: (Math.max(current, 0) + (step ?? 0) + radios.length) % radios.length;
	e.preventDefault();
	radios[next].focus();
	radios[next].click();
}

/**
 * Una riga di chip: scorre in orizzontale invece di andare a capo (v2 §8).
 *
 * ⚠️ `overflow-x-auto` ritaglia anche in verticale (`stili.md`): per questo i
 * chip hanno lo spazio sopra e sotto dentro di sé (`my-1`), e la riga ha 4 di
 * margine ai lati, ripresi con un margine negativo, perché il contorno del
 * fuoco del primo e dell'ultimo chip non venga tagliato.
 *
 * Una scelta esclusiva (`radiogroup`, o `group` di `aria-pressed` se può anche
 * mancare) si apre sul chip scelto: aprendo un abbonamento il suo tipo, l'ultimo
 * della riga, stava fuori dal bordo, e sembrava che nessuno fosse scelto (#147).
 */
export function ChipRow({
	children,
	className = "",
	bleed = false,
	...aria
}: {
	children: ReactNode;
	className?: string;
	/**
	 * La riga scorre fino al bordo dello schermo invece di fermarsi al margine
	 * di pagina (Movimenti, 30c): un chip che esce si vede tagliato dal bordo,
	 * e si capisce che la riga continua. Il primo chip resta allineato al
	 * margine, perché il margine diventa il padding della riga. Vale dentro il
	 * contenitore delle pagine (20 sul telefono, 40 da `lg:`).
	 */
	bleed?: boolean;
	role?: string;
	"aria-label"?: string;
	"aria-labelledby"?: string;
}) {
	const rowRef = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const row = rowRef.current;
		const chosen = row?.querySelector<HTMLElement>('[role="radio"][aria-checked="true"], [role="group"] > [aria-pressed="true"]');
		const first = row?.firstElementChild;
		if (!row || !chosen || !(first instanceof HTMLElement)) return;
		// `scrollLeft` e non `scrollIntoView`, che farebbe scorrere anche il
		// pannello. Di colpo: la riga nasce già lì, niente si muove.
		row.scrollLeft = chosen.offsetLeft - first.offsetLeft - (row.clientWidth - chosen.offsetWidth) / 2;
	}, []);

	return (
		<div
			{...aria}
			ref={rowRef}
			onKeyDown={aria.role === "radiogroup" ? moveInRadioGroup : undefined}
			className={`flex gap-2 overflow-x-auto scrollbar-none ${bleed ? "-mx-5 px-5 lg:-mx-10 lg:px-10" : "-mx-1 px-1"} ${className}`}
		>
			{children}
		</div>
	);
}
