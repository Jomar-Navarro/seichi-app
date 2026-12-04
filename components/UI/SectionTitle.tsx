import type { ReactNode } from "react";

/**
 * Il titolo di sezione della v2 (§8): 18 a 600 a sinistra, sul fondo e non in
 * una card, e a destra un'azione di testo facoltativa sulla stessa linea.
 * Sostituisce le etichette in maiuscolo spaziato (v2 §4: le etichette di
 * sezione sono titoli di sezione).
 *
 * Fra il titolo e il suo contenuto ci sono 12 (v2 §7), già qui sotto: chi lo
 * usa non aggiunge margini propri. `id` serve a dare il nome alla sezione con
 * `aria-labelledby`.
 */

interface SectionTitleProps {
	children: ReactNode;
	id?: string;
	/** Una `TextAction`, al massimo una. */
	action?: ReactNode;
	className?: string;
}

export default function SectionTitle({ children, id, action, className = "" }: SectionTitleProps) {
	return (
		<div className={`flex items-baseline justify-between gap-3 mb-3 ${className}`}>
			<h2 id={id} className="text-section">
				{children}
			</h2>
			{action}
		</div>
	);
}
