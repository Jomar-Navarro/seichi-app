/**
 * La ricerca a parole delle librerie: le icone (#147) e le valute (#344). Ogni parola cercata
 * dev'essere l'INIZIO di una parola di ciò che si cerca: un pezzo qualunque farebbe rumore,
 * e «ape» troverebbe le scarpe.
 */

/** Le parole di un testo, minuscole e senza accenti: «Caffè, bar» → «caffe» e «bar». */
export function wordsOf(text: string): string[] {
	return text
		.normalize("NFD")
		.replace(/\p{M}/gu, "")
		.toLowerCase()
		.split(/[^\p{L}\p{N}]+/u)
		.filter(Boolean);
}

export type WordMatch = (word: string, token: string) => boolean;

export const startsWith: WordMatch = (word, token) => word.startsWith(token);

/** Ogni parola cercata ne trova una. */
export function matchesAll(words: readonly string[], tokens: readonly string[], matches: WordMatch): boolean {
	return tokens.every((token) => words.some((word) => matches(word, token)));
}
