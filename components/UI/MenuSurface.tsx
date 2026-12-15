"use client";

import { useLayoutEffect, useRef, type CSSProperties, type ReactNode, type RefObject } from "react";
import { enterMenu, exitMenu, MENU_CONTENT, MENU_FADE_ATTR } from "./menu-motion";

/**
 * Il guscio di ogni tendina (#283): la scelta di un filtro, le righe delle
 * impostazioni, il conto, le notifiche, il profilo, le liste di `Select`, il
 * calendario. Si monta aperto e si smonta chiuso (`react.md`), e il movimento lo
 * fa da sé (`menu-motion.ts`): nasce dal comando, esce verso di lui.
 *
 * ⚠️ QUATTRO pezzi, e servono tutti:
 *   · il guscio (`className`): la posizione, la misura, lo z-index. È lui che
 *     cresce, e non sfuma mai;
 *   · il materiale (`surface`): fondo, ombra, anello, su uno strato suo. Era il
 *     guscio a portarli, ma un'opacità sul guscio staccherebbe il vetro da ciò
 *     che ha dietro per tutta la dissolvenza (`movimento.md` regola 10);
 *   · il ritaglio, con il raggio: arrotonda il vetro e il contenuto;
 *   · il vetro (`glass`) e il contenuto (`contentClassName`), ognuno per sé
 *     (#81: il raggio e la sfocatura su elementi diversi, o Firefox disegna i
 *     quadrati agli angoli).
 * Il vetro sfoca anche il materiale, che sta sotto di lui come prima stava il
 * fondo del guscio: a schermo è la stessa tendina.
 *
 * Il velo (`veil`) è ciò che sta sotto la tendina a schermo intero: un tocco lì
 * la chiude. Trasparente per un filtro (la lista resta leggibile), scuro per il
 * conto e le notifiche; entra ed esce con lei.
 */
export default function MenuSurface({
	anchor,
	className,
	style,
	radius,
	surface,
	glass,
	glassStyle,
	contentClassName = "",
	contentStyle,
	veil,
	panelRef,
	id,
	children,
}: {
	/** Il comando che ha aperto la tendina: lei nasce da lì (`lib/menu-origin.ts`). */
	anchor: HTMLElement | RefObject<HTMLElement | null> | null;
	/** Il guscio: posizione, misura, z-index. Niente fondo, niente raggio. */
	className: string;
	style?: CSSProperties;
	/** Il raggio, scritto per intero: «rounded-2xl». */
	radius: string;
	/** Il materiale: fondo, ombra e anello. */
	surface: string;
	/** Il vetro, se c'è: fondo e sfocatura. */
	glass?: string;
	glassStyle?: CSSProperties;
	contentClassName?: string;
	contentStyle?: CSSProperties;
	/** Il velo sotto la tendina; con `label` è un bottone (un velo che si vede si annuncia). */
	veil?: { className: string; onClose: () => void; label?: string };
	/** Per chi deve sapere se un nodo sta dentro la tendina. */
	panelRef?: RefObject<HTMLDivElement | null>;
	id?: string;
	children: ReactNode;
}) {
	const ownRef = useRef<HTMLDivElement>(null);
	const ref = panelRef ?? ownRef;
	const veilRef = useRef<HTMLElement>(null);

	useLayoutEffect(() => {
		const panel = ref.current;
		if (!panel) return;
		const from = anchor instanceof HTMLElement ? anchor : (anchor?.current ?? null);
		const veilEl = veilRef.current;
		const running = enterMenu(panel, from, veilEl);
		return () => exitMenu(panel, from, veilEl, running);
		// Montaggio == apertura: gira una volta per tendina, e il comando non cambia.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	return (
		<>
			{veil &&
				(veil.label ? (
					<button
						ref={(el) => {
							veilRef.current = el;
						}}
						type="button"
						aria-label={veil.label}
						onClick={veil.onClose}
						className={veil.className}
					/>
				) : (
					<div
						ref={(el) => {
							veilRef.current = el;
						}}
						aria-hidden
						onClick={veil.onClose}
						className={veil.className}
					/>
				))}
			<div ref={ref} id={id} className={className} style={style}>
				<div aria-hidden {...{ [MENU_FADE_ATTR]: "" }} className={`absolute inset-0 ${radius} ${surface}`} />
				<div className={`relative ${radius} overflow-hidden`}>
					{glass !== undefined && (
						<div aria-hidden {...{ [MENU_FADE_ATTR]: "" }} className={`absolute inset-0 ${glass}`} style={glassStyle} />
					)}
					<div {...{ [MENU_FADE_ATTR]: MENU_CONTENT }} className={`relative ${contentClassName}`} style={contentStyle}>
						{children}
					</div>
				</div>
			</div>
		</>
	);
}
