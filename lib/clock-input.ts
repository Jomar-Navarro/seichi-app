/**
 * Un'ora scritta a mano, come sul biglietto (#340): i due punti si mettono da sé, perché la
 * tastiera dei numeri del telefono non li ha.
 */

/** Il testo del campo dopo una lettera in più: «1050» → «10:50», «930» → «9:30». */
export function typeTime(raw: string): string {
	const text = raw.trim();
	const spoken = /^(\d{1,2})\D+(\d*)/.exec(text);
	if (spoken) return `${spoken[1]}:${spoken[2].slice(0, 2)}`;
	const digits = text.replace(/\D/g, "");
	// L'ora finisce alla seconda cifra, se con lei è ancora un'ora: «24» sono le 2 e quaranta e qualcosa.
	const end = Number(digits.slice(0, 2)) > 23 ? 1 : 2;
	const minutes = digits.slice(end, end + 2);
	return minutes ? `${digits.slice(0, end)}:${minutes}` : digits.slice(0, end);
}

/** «9:30» → «09:30», o `null` finché non ci sono anche i minuti. */
export function parseTime(text: string): string | null {
	const match = /^(\d{1,2}):(\d{2})$/.exec(text.trim());
	if (!match || Number(match[1]) > 23 || Number(match[2]) > 59) return null;
	return `${match[1].padStart(2, "0")}:${match[2]}`;
}

/** Come `parseTime`, quando si è finito di scrivere: «9» sono le nove. */
export function finishTime(text: string): string | null {
	const hour = /^(\d{1,2}):?$/.exec(text.trim());
	return parseTime(hour ? `${hour[1]}:00` : text);
}
