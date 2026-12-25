import { Children, Fragment, isValidElement, type ReactNode } from "react";

/**
 * I due livelli di superficie della v2 che contengono qualcosa (D12, §3):
 *
 * - `GlassCard`: **il vetro**, la cosa più importante della schermata, una sola
 *   per pagina (in home: saldo e flusso). Raggio 28 e l'unica ombra.
 * - `StoneGroup`: **la pietra piatta**, un gruppo di righe (una lista, un
 *   elenco di comandi). Solo l'anello, raggio 24, nessuna ombra.
 *
 * Il terzo livello, «nessuna superficie», è il fondo: titoli di sezione e
 * intestazioni non hanno un componente perché non hanno una superficie.
 *
 * Una superficie è un oggetto o un gruppo, mai una sezione (v2 §3): una pagina
 * non avvolge le sue sezioni in una card.
 */

interface GlassCardProps {
	children: ReactNode;
	/** Il nome della regione, se la card non ha un titolo visibile. */
	"aria-label"?: string;
	className?: string;
}

export function GlassCard({ children, className = "", ...aria }: GlassCardProps) {
	return (
		<section
			aria-label={aria["aria-label"]}
			// Dentro una card: 20 sul telefono, 24 dal computer (v2 §7).
			className={`surface-glass rounded-glass p-5 lg:p-6 ${className}`}
		>
			{children}
		</section>
	);
}

interface StoneGroupProps {
	children: ReactNode;
	/**
	 * Dove comincia il divisore fra due righe. `"icon"` lo fa partire dopo
	 * l'icona, allineato al testo, come nei canvas (20 di margine, 22 di icona,
	 * 14 di spazio): è il divisore delle righe con l'icona. `"text"` lo fa partire
	 * dal margine, per righe senza icona (le tipologie di Investimenti, 30i), come
	 * `ListRows`. `"number"` è per le tappe (#319), il cui numero è largo 28. `"full"` lo
	 * porta da bordo a bordo.
	 */
	divider?: "icon" | "text" | "number" | "full";
	className?: string;
}

// Classi per intero: lo scanner di Tailwind legge il testo, non il codice.
const DIVIDER_INSET = { icon: "ml-14", text: "ml-5", number: "ml-15.5", full: "" };

/**
 * Il gruppo mette da sé un divisore fra un figlio e l'altro: chi lo usa mette
 * solo le righe. I figli vuoti (`false`, `null`) non contano, così una riga
 * condizionale non lascia un divisore orfano.
 *
 * Mentre una riga si sposta (#345, `useSortable`) il gruppo non ritaglia, perché lei
 * esce di qualche punto, e i divisori su cui passano le righe spariscono.
 */
export function StoneGroup({ children, divider = "icon", className = "" }: StoneGroupProps) {
	const rows = Children.toArray(children);

	return (
		<div className={`surface-stone rounded-card overflow-hidden in-data-sorting:overflow-visible ${className}`}>
			{rows.map((row, i) => (
				<Fragment key={isValidElement(row) && row.key != null ? row.key : i}>
					{i > 0 && <div aria-hidden className={`h-px bg-line transition-opacity data-crossed:opacity-0 ${DIVIDER_INSET[divider]}`} />}
					{row}
				</Fragment>
			))}
		</div>
	);
}
