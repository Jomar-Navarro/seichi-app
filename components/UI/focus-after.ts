import { flushSync } from "react-dom";

/**
 * Una modifica che toglie da schermo l'elemento a fuoco: si applica subito, e il fuoco passa a chi
 * dice `next`. Senza, finirebbe sul `body`, e chi usa la tastiera o ascolta ricomincerebbe dall'alto.
 */
export function focusAfter<T>(change: () => T, next: (result: T) => HTMLElement | null | undefined) {
	const result = flushSync(change);
	next(result)?.focus({ preventScroll: true });
}
