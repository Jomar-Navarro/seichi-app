import Link from "next/link";
import type { ReactNode } from "react";

/**
 * L'azione di testo della v2 (§8): «Vedi tutti →», «Ho capito».
 *
 * Nell'inchiostro principale, mai colorata (v2 §6: i comandi non sono
 * colorati, il colore resta ai significati), riconoscibile dal peso e dalla
 * freccia. Il disegno è una riga di testo; il bersaglio è alto 44.
 *
 * La freccia è un carattere e non un'icona, come nei canvas: sta nella frase e
 * ne segue la misura. Si scrive nel dizionario («Vedi tutti →»), non qui.
 */

interface CommonProps {
	children: ReactNode;
	/** 14 di norma; 16 quando l'azione sta da sola sotto un blocco di testo. */
	size?: "note" | "body";
	/**
	 * `danger`: l'inchiostro aka, solo per ciò che perde dati e non si annulla
	 * (v2 §6), come «Elimina il conto» (30e). È l'eccezione al «mai colorata».
	 */
	tone?: "default" | "danger";
	className?: string;
}

type TextActionProps =
	| (CommonProps & { href: string; onClick?: undefined })
	| (CommonProps & {
			href?: undefined;
			onClick: () => void;
			disabled?: boolean;
			/** L'id della frase che spiega il gesto, letta col bottone (30d). */
			describedBy?: string;
	  });

export default function TextAction(props: TextActionProps) {
	const { children, size = "note", tone = "default", className = "" } = props;
	const classes = `inline-flex items-center min-h-11 font-medium ${tone === "danger" ? "text-aka-ink" : "text-foreground"} active:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground rounded-inner ${
		size === "body" ? "text-body" : "text-note"
	} ${className}`;

	if (props.href !== undefined) {
		return (
			<Link href={props.href} className={classes}>
				{children}
			</Link>
		);
	}
	return (
		<button
			type="button"
			onClick={props.onClick}
			disabled={props.disabled}
			aria-describedby={props.describedBy}
			className={`${classes} disabled:opacity-50 enabled:cursor-pointer`}
		>
			{children}
		</button>
	);
}
