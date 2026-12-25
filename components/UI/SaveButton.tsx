"use client";

import { useLayoutEffect, useRef } from "react";
import Button from "@/components/UI/Button";
import { EASE_DRAW, EASE_OUT, prefersReducedMotion } from "@/lib/motion";

/**
 * Il bottone che salva (29c, #281, scheda `docs/design/schede/movimento.md`
 * §4.2): la scritta si scioglie in un cerchio che gira finché il server
 * risponde, e il cerchio diventa una spunta.
 *
 * - `idle`: la scritta;
 * - `saving`: il cerchio si disegna e gira;
 * - `done`: il cerchio lascia il posto alla spunta, che si disegna.
 *
 * La spunta la comanda chi chiama, e solo DOPO la risposta del server: prima
 * sarebbe una bugia (scheda §4.2).
 */

/**
 * Quanto resta la spunta prima che il foglio si chiuda (scheda §4.2, e §8
 * «La spunta ha bisogno di tempo per essere vista»). È l'unico punto in cui il
 * movimento fa aspettare, ed è la conferma che i soldi sono stati scritti.
 *
 * Vale anche col movimento ridotto: non è un movimento, è un'attesa perché la
 * spunta si veda.
 */
export const SAVE_CHECK_MS = 240;

export type SaveStage = "idle" | "saving" | "done";

/** Il cerchio gira più lento col movimento ridotto (vedi `useLayoutEffect`). */
const SPIN_MS = 620;
const SPIN_REDUCED_MS = 1600;

interface SaveButtonProps {
	stage: SaveStage;
	/** La scritta a riposo. */
	label: string;
	/** Il nome accessibile in attesa (`t.common.saving`). */
	savingLabel: string;
	onClick: () => void;
	/** Spento davvero (modulo non valido): solo a riposo, mai mentre salva. */
	disabled?: boolean;
	/** `secondary` per il secondo modo di salvare (#340): uno solo è pieno. */
	variant?: "primary" | "secondary";
	className?: string;
}

export default function SaveButton({
	stage,
	label,
	savingLabel,
	onClick,
	disabled = false,
	variant,
	className = "",
}: SaveButtonProps) {
	const labelRef = useRef<HTMLSpanElement>(null);
	const circleRef = useRef<SVGCircleElement>(null);
	const spinRef = useRef<SVGSVGElement>(null);
	const checkRef = useRef<SVGPathElement>(null);

	useLayoutEffect(() => {
		/*
		 * Letto al momento del cambio (movimento ridotto, #153). Nessun `fill`:
		 * a fine animazione resta lo stile vero, e lo stato finale lo scrive il
		 * markup qui sotto. Niente `requestAnimationFrame`: si fermerebbe mentre
		 * React monta la pagina, cioè durante il gesto (`movimento.md`, 7).
		 */
		const reduced = prefersReducedMotion();
		const animations: Animation[] = [];

		if (stage === "saving") {
			/*
			 * Movimento ridotto: la scritta cambia di colpo (niente sfocatura), il
			 * cerchio compare intero senza disegnarsi. Il cerchio GIRA comunque,
			 * più lento: è l'indicatore che il server sta lavorando, e non sposta
			 * niente sullo schermo.
			 */
			if (!reduced && labelRef.current) {
				animations.push(
					labelRef.current.animate(
						[
							{ opacity: 1, filter: "blur(0px)" },
							{ opacity: 0, filter: "blur(4px)" },
						],
						{ duration: 140, easing: EASE_OUT },
					),
				);
			}
			if (circleRef.current) {
				if (!reduced) {
					animations.push(
						circleRef.current.animate([{ strokeDashoffset: 78 }, { strokeDashoffset: 0 }], {
							duration: 300,
							easing: EASE_DRAW,
						}),
					);
				}
			}
			/*
			 * Gira l'`<svg>`, non il cerchio: è un box HTML, e la sua rotazione
			 * attorno al centro non dipende da `transform-box` sugli elementi
			 * interni dell'SVG, che WebKit ha gestito a lungo a modo suo.
			 */
			if (spinRef.current) {
				animations.push(
					spinRef.current.animate(
						[{ transform: "rotate(-90deg)" }, { transform: "rotate(270deg)" }],
						{
							duration: reduced ? SPIN_REDUCED_MS : SPIN_MS,
							easing: "linear",
							iterations: Infinity,
						},
					),
				);
			}
		} else if (stage === "done" && !reduced && checkRef.current) {
			// Movimento ridotto: la spunta compare senza disegnarsi.
			animations.push(
				checkRef.current.animate([{ strokeDashoffset: 100 }, { strokeDashoffset: 0 }], {
					duration: 240,
					easing: EASE_DRAW,
				}),
			);
		}

		// Cancellate al cambio di stage e allo smontaggio: mai un'animazione
		// rimasta a girare su un elemento che non c'è più.
		return () => animations.forEach((a) => a.cancel());
	}, [stage]);

	const busy = stage !== "idle";

	return (
		<Button
			variant={variant}
			onClick={busy ? undefined : onClick}
			/*
			 * Con `disabled` vero il bottone si schiarisce (`disabled:opacity-50`):
			 * giusto a riposo con un modulo non valido, sbagliato mentre salva, dove
			 * deve restare pieno. In `saving` e `done` quindi `aria-disabled` e
			 * nessun `onClick`; la guardia di `handleSave` (`isSaving`) fa il resto.
			 */
			disabled={!busy && disabled}
			aria-disabled={busy ? true : undefined}
			aria-busy={stage === "saving" ? true : undefined}
			/*
			 * `pointer-events-none` mentre salva: senza, il bottone rientrerebbe
			 * ancora sotto il dito (`press` esclude solo `:disabled`), come se un
			 * secondo tocco servisse a qualcosa.
			 */
			className={`${className} ${busy ? "pointer-events-none" : ""}`}
		>
			{/* Una cella sola: scritta e icona stanno sovrapposte, il bottone non cambia misura. */}
			<span className="grid items-center justify-items-center">
				<span
					ref={labelRef}
					aria-hidden={busy ? true : undefined}
					className={`col-start-1 row-start-1 whitespace-nowrap ${busy ? "opacity-0" : ""}`}
				>
					{label}
				</span>
				{busy && <span className="sr-only">{savingLabel}</span>}
				{busy && (
					<svg
						aria-hidden="true"
						viewBox="0 0 24 24"
						width="24"
						height="24"
						fill="none"
						stroke="currentColor"
						strokeWidth="2.2"
						strokeLinecap="round"
						strokeLinejoin="round"
						ref={spinRef}
						className="col-start-1 row-start-1"
					>
						{stage === "saving" ? (
							<circle
								ref={circleRef}
								cx="12"
								cy="12"
								r="9"
								pathLength={100}
								strokeDasharray="78 100"
							/>
						) : (
							<path ref={checkRef} d="M5.5 12.5l4.2 4.2 8.8-9.4" pathLength={100} strokeDasharray="100 200" />
						)}
					</svg>
				)}
			</span>
		</Button>
	);
}
