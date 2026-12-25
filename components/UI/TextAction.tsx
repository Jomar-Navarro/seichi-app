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
	className?: string;
}

type TextActionProps =
	| (CommonProps & {
			href: string;
			/** Un caricamento vero della pagina, non una navigazione di Next (#309). */
			reload?: boolean;
			onClick?: undefined;
			submit?: undefined;
	  })
	/** Il comando di un `<form action>`: funziona anche prima dell'idratazione. */
	| (CommonProps & { submit: true; href?: undefined; onClick?: undefined })
	| (CommonProps & {
			href?: undefined;
			submit?: undefined;
			onClick: () => void;
			disabled?: boolean;
			/** L'id della frase che spiega il gesto, letta col bottone (30d). */
			describedBy?: string;
	  });

export default function TextAction(props: TextActionProps) {
	const { children, size = "note", className = "" } = props;
	const classes = `inline-flex items-center min-h-11 font-medium text-foreground active:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground rounded-inner ${
		size === "body" ? "text-body" : "text-note"
	} ${className}`;

	if (props.href !== undefined && props.reload) {
		return (
			<a href={props.href} className={classes}>
				{children}
			</a>
		);
	}
	if (props.href !== undefined) {
		return (
			<Link href={props.href} className={classes}>
				{children}
			</Link>
		);
	}
	if (props.submit) {
		return (
			<button type="submit" className={`${classes} cursor-pointer`}>
				{children}
			</button>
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
