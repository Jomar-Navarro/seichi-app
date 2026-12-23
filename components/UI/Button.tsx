import Link from "next/link";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import DangerButton from "./DangerButton";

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
 * `size="compact"` lo tiene a 44 a ogni larghezza: solo per un bottone DENTRO
 * un gruppo (Primi passi, lo stato vuoto di una lista), dove uno da 52 pesa
 * quanto il contenuto che accompagna. Deciso con Jomar nella 30b, guardando il
 * canvas della home, e scritto nella v2 §8.
 *
 * Con `href` è un link (next/link), altrimenti un `<button>`, `type="button"`
 * se non detto altro: un bottone dentro un form che invia per sbaglio è il
 * difetto più facile da non vedere.
 */

/**
 * `danger`: pieno nell'accento aka, testo `--on-accent`. Solo nella conferma di
 * un'eliminazione (v2 §6), dentro `ConfirmActions`; il comando che la chiede è
 * un `CommandRow` con `tone="danger"`. Appena comparso non prende tocchi: vedi `useArmed`.
 */
type Variant = "primary" | "secondary" | "danger";
type Size = "regular" | "compact";

interface CommonProps {
	variant?: Variant;
	size?: Size;
	/** Un'icona Lucide a 20, prima dell'etichetta. */
	icon?: ReactNode;
	children: ReactNode;
	/** Larghezza e margini li decide chi lo usa: il bottone non ne ha. */
	className?: string;
}

type AsLink = CommonProps & {
	href: string;
	/** Porta fuori da Seichi, in un'altra app o scheda (Google Maps, #320). */
	external?: boolean;
};
type AsButton = CommonProps & { href?: undefined } & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "className" | "children">;

export type ButtonProps = AsLink | AsButton;

const SIZE: Record<Size, string> = {
	regular: "h-13 lg:h-11 px-6",
	compact: "h-11 px-5",
};

const BASE =
	"inline-flex items-center justify-center gap-2.5 rounded-full text-body font-medium select-none press disabled:opacity-50 disabled:cursor-not-allowed enabled:cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground";

const VARIANT: Record<Variant, string> = {
	primary: "bg-cta text-cta-text",
	secondary: "surface-stone text-foreground",
	danger: "bg-aka text-on-accent",
};

export default function Button(props: ButtonProps) {
	const { variant = "primary", size = "regular", icon, children, className = "" } = props;
	const classes = `${BASE} ${SIZE[size]} ${VARIANT[variant]} ${className}`;

	if (props.href !== undefined && props.external) {
		return (
			<a href={props.href} target="_blank" rel="noopener noreferrer" className={classes}>
				{icon}
				{children}
			</a>
		);
	}
	if (props.href !== undefined) {
		return (
			<Link href={props.href} className={classes}>
				{icon}
				{children}
			</Link>
		);
	}

	const Tag = variant === "danger" ? DangerButton : "button";
	return (
		<Tag {...buttonAttributes(props)} className={classes}>
			{icon}
			{children}
		</Tag>
	);
}

/** Gli attributi nativi, senza le prop del pezzo; `type` di default `"button"`. */
function buttonAttributes(props: AsButton): ButtonHTMLAttributes<HTMLButtonElement> {
	const attributes: Record<string, unknown> = { ...props };
	for (const own of ["variant", "size", "icon", "children", "className", "href"]) delete attributes[own];
	return { ...(attributes as ButtonHTMLAttributes<HTMLButtonElement>), type: props.type ?? "button" };
}
