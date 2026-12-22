/**
 * Un tocco solo che arriva due volte (26a, #306).
 *
 * Trovato sul telefono vero, prima nel PIN e poi nel tastierino degli importi: digitando in
 * fretta un solo tocco può consegnare due eventi, e la cifra si scrive doppia. Da qui la
 * causa non si vede, quindi si guarda il risultato: lo STESSO tasto due volte in meno di
 * `DUPLICATE_PRESS_MS` non è un dito.
 *
 * ⚠️ 80 e non 300: «100» si scrive ribattendo lo zero in fretta, e deve funzionare.
 */
export const DUPLICATE_PRESS_MS = 80;

export interface LastPress {
	key: string;
	time: number;
}

/** Vero se `key` ripete la pressione di prima troppo presto. In ogni caso ricorda questa. */
export function isDuplicatePress(ref: { current: LastPress | null }, key: string, time: number = Date.now()): boolean {
	const last = ref.current;
	ref.current = { key, time };
	return last !== null && last.key === key && time - last.time < DUPLICATE_PRESS_MS;
}
