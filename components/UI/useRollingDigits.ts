"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { remember, startDigits, type DigitsMemory, type DigitsRun } from "@/components/UI/digit-motion";
import { INK_DROP_TTL_MS } from "@/lib/ink-drop";
import { prefersReducedMotion } from "@/lib/motion";
import { useUIStore } from "@/store/useUIStore";

/**
 * Fa girare le cifre di un numero già formattato quando cambia per un gesto
 * (29c, #281; scheda del movimento §5.1, D27). L'elemento resta quello vero, e
 * il suo testo non cambia mai forma: si anima una copia muta sopra di lui
 * (`digit-motion.ts`).
 *
 * Gira solo se:
 * - `enabled` (il chiamante lo spegne quando l'occhio copre gli importi);
 * - c'è un «prima»: all'apertura non si anima mai;
 * - il cambio arriva da un gesto: un salvataggio, un'eliminazione, un import
 *   appena fatti (`transactionSavedAt`, che scade);
 * - niente movimento ridotto, letto adesso: con `prefers-reduced-motion` il
 *   numero cambia di colpo (scheda §7).
 *
 * Il testo si legge da `textContent`: gli indici di `planDigits` coincidono con i
 * caratteri a schermo, qualunque sia la struttura interna.
 */
export function useRollingDigits(ref: RefObject<HTMLElement | null>, { value, enabled }: { value: number; enabled: boolean }) {
	const memory = useRef<DigitsMemory | null>(null);
	const running = useRef<DigitsRun | null>(null);

	// Senza dipendenze di proposito: a ogni commit si confronta il testo vero.
	useLayoutEffect(() => {
		const el = ref.current;
		if (!el) return;
		const text = el.textContent ?? "";
		const before = memory.current;

		// Lo stesso testo mentre gira: un altro render, il giro non si tocca.
		if (before && running.current && before.text === text) return;

		// Un secondo cambio toglie subito le copie e riporta l'originale com'era,
		// poi si decide sul testo vero (mai su quello di una copia).
		running.current?.stop();
		running.current = null;

		const gesture = Date.now() - useUIStore.getState().transactionSavedAt <= INK_DROP_TTL_MS;
		const animate = enabled && before !== null && before.enabled && before.text !== text && gesture && !prefersReducedMotion();

		// Presa prima che l'originale si nasconda: è il «prima» del cambio dopo.
		const next = remember(el, value, enabled);
		if (animate && before) {
			running.current = startDigits(el, before, { text, value }, next.snapshot);
		}
		memory.current = next;
	});

	useLayoutEffect(
		() => () => {
			running.current?.stop();
			running.current = null;
		},
		[],
	);
}
