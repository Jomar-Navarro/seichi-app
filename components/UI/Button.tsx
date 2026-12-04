import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";

/**
 * Il bottone della v2 (`docs/design/zen-glass-v2.md` §8), in due varianti.
 *
 * - **principale**: pieno nell'inchiostro principale, testo color carta. Uno per
 *   schermata al massimo; sul telefono sta in fondo allo schermo solo se è
 *   l'unico comando (D18), e questo lo decide la pagina, non il bottone;
 * - **secondario**: pietra con l'anello, stessa forma.
 *
 * Alto 52 sul telefono e 44 dal computer (`lg:`), raggio pieno, testo da 16 a
 * 500, minuscolo di frase: l'etichetta la scrive il dizionario così com'è.
 *
 * Con `href` è un link (next/link), altrimenti un `<button>`, `type="button"`
 * se non detto altro: un bottone dentro un form che invia per sbaglio è il
 * difetto più facile da non vedere.
 */

type Variant = "primary" | "secondary";

interface CommonProps {
	variant?: Variant;
	/** Un'icona Lucide a 20, prima dell'etichetta. */
	icon?: ReactNode;
	children: ReactNode;
	/** Larghezza e margini li decide chi lo usa: il bottone non ne ha. */
	className?: string;
}

type AsLink = CommonProps & { href: string };
type AsButton = CommonProps & { href?: undefined } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">;

export type ButtonProps = AsLink | AsButton;

const BASE =
	"inline-flex items-center justify-center gap-2.5 h-13 lg:h-11 px-6 rounded-full text-body font-medium select-none transition-opacity active:opacity-80 disabled:opacity-50 disabled:cursor-not-allowed enabled:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

const VARIANT: Record<Variant, string> = {
	primary: "bg-cta text-cta-text",
	secondary: "surface-stone text-foreground",
};

export default function Button(props: ButtonProps) {
	const { variant = "primary", icon, children, className = "" } = props;
	const classes = `${BASE} ${VARIANT[variant]} ${className}`;

	if (props.href !== undefined) {
		return (
			<Link href={props.href} className={classes}>
				{icon}
				{children}
			</Link>
		);
	}

	return (
		<button {...buttonAttributes(props)} className={classes}>
			{icon}
			{children}
		</button>
	);
}

/** Gli attributi nativi, senza le prop del pezzo; `type` di default `"button"`. */
function buttonAttributes(props: AsButton): ButtonHTMLAttributes<HTMLButtonElement> {
	const attributes: Record<string, unknown> = { ...props };
	for (const own of ["variant", "icon", "children", "className", "href"]) delete attributes[own];
	return { ...(attributes as ButtonHTMLAttributes<HTMLButtonElement>), type: props.type ?? "button" };
}
