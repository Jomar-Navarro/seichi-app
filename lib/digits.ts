/**
 * Il piano delle cifre che girano (29c, #281; scheda del movimento §5.1, D27).
 *
 * «Girano le cifre di un numero che è cambiato per un gesto dell'utente, ognuna
 * dalla vecchia alla nuova. Mai un conteggio, mai all'apertura di una pagina.»
 *
 * Lavora sul testo GIÀ formattato (lingua e valuta sono già state applicate), e
 * decide cosa si muove. Le regole, nell'ordine:
 *
 * 1. stessa stringa, o nessun «prima» (l'apertura di una pagina): fermo;
 * 2. `other` (un altro periodo, un altro conto): si scambia intero;
 * 3. lunghezza diversa, contata in caratteri e non in unità UTF-16: si scambia
 *    intero. Cifra per cifra, per un istante si leggerebbe un importo mai
 *    esistito («12.677» → «1.973» mostrava «2.677»);
 * 4. qualunque differenza che non sia da cifra a cifra (un segno, un simbolo, un
 *    separatore spostato): si scambia intero, per lo stesso motivo;
 * 5. altrimenti girano le cifre cambiate, da destra a sinistra.
 *
 * La direzione la dà il valore, non le cifre: un saldo che scende gira verso il
 * basso anche se la cifra scritta è più grande («− € 12» → «− € 15»).
 */

export interface DigitsText {
	/** Il numero com'è scritto a schermo. */
	text: string;
	/** Il suo valore, per la direzione. */
	value: number;
}

export interface DigitChange {
	/** La posizione in caratteri (code point) nel testo. */
	index: number;
	from: string;
	to: string;
}

export type DigitDirection = "up" | "down";

export type DigitPlan =
	| { kind: "still" }
	| { kind: "swap"; direction: DigitDirection }
	| { kind: "roll"; direction: DigitDirection; changes: DigitChange[] };

const isDigit = (char: string) => char >= "0" && char <= "9" && char.length === 1;

export function planDigits(before: DigitsText | null, after: DigitsText, options: { other?: boolean } = {}): DigitPlan {
	if (!before || before.text === after.text) return { kind: "still" };

	const direction: DigitDirection = after.value >= before.value ? "up" : "down";
	if (options.other) return { kind: "swap", direction };

	const a = [...before.text];
	const b = [...after.text];
	if (a.length !== b.length) return { kind: "swap", direction };

	const changes: DigitChange[] = [];
	for (let i = a.length - 1; i >= 0; i--) {
		if (a[i] === b[i]) continue;
		if (!isDigit(a[i]) || !isDigit(b[i])) return { kind: "swap", direction };
		changes.push({ index: i, from: a[i], to: b[i] });
	}
	return { kind: "roll", direction, changes };
}
