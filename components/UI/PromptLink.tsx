import Link from "next/link";

/**
 * La riga «Hai già un account? **Accedi**» (scheda 30g): una domanda in testo
 * secondario e, accanto, l'azione di testo nell'inchiostro principale,
 * sottolineata. Un comando non è colorato (v2 §6): lo distingue la forma.
 *
 * Il bersaglio è alto 44 anche se il disegno è una riga da 14 (`min-h-11`).
 * Con `href` è un link, con `onClick` un bottone: l'altra strada dentro la
 * stessa pagina (accesso ⇄ registrazione) non cambia indirizzo.
 */
const ACTION =
	"inline-flex items-center min-h-11 px-1 font-medium text-foreground underline underline-offset-3 decoration-line-strong focus-visible:outline-2 focus-visible:outline-foreground rounded-inner";

export default function PromptLink({
	text,
	action,
	href,
	onClick,
	className = "",
}: {
	text: string;
	action: string;
	href?: string;
	onClick?: () => void;
	className?: string;
}) {
	return (
		<p className={`text-center text-note text-muted ${className}`}>
			{text}{" "}
			{href !== undefined ? (
				<Link href={href} className={ACTION}>
					{action}
				</Link>
			) : (
				<button type="button" onClick={onClick} className={`${ACTION} cursor-pointer`}>
					{action}
				</button>
			)}
		</p>
	);
}
