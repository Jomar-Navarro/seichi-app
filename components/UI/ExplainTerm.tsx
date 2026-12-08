"use client";

import type { ReactNode } from "react";

/**
 * Il nome che si tocca per leggerne la spiegazione, dentro una riga (D5, 30f):
 * «Uscite fisse», «Disponibile» in Impostazioni. Gemello di `ExplainLabel`
 * (`HeroFigure.tsx`), che sta sopra una cifra grande a 14 nel testo secondario;
 * qui il nome è il titolo di una riga, 16 a 500 nell'inchiostro principale.
 *
 * Il bottone è solo il nome: lo stato aperto e la frase li tiene la riga, che
 * mette la frase sotto la sua linea, allineata al testo, e non accanto al
 * valore. `aria-controls` è dato solo ad aperto, quando la frase esiste.
 */
export default function ExplainTerm({
	children,
	open,
	onToggle,
	noteId,
}: {
	children: ReactNode;
	open: boolean;
	onToggle: () => void;
	/** L'id della frase, che la riga mostra solo quando `open`. */
	noteId: string;
}) {
	return (
		<button
			type="button"
			onClick={onToggle}
			aria-expanded={open}
			aria-controls={open ? noteId : undefined}
			// Alto quanto il testo, bersaglio da 44: i 11 sopra e sotto sporgono.
			className="py-3 -my-3 text-body font-medium text-foreground text-left underline decoration-dotted decoration-line-strong underline-offset-4 cursor-pointer focus-visible:outline-2 focus-visible:outline-foreground rounded-inner"
		>
			{children}
		</button>
	);
}
