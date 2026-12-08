import type { ReactNode } from "react";
import Enso from "@/components/UI/Enso";

/**
 * Una pagina di esito (30g, scheda §3): l'ensō da 40, il titolo, una frase, un
 * bottone secondario. Centrata, perché non c'è un modulo da cui cominciare.
 *
 * Va dentro `AuthShell`, che dà il fondo e la colonna. Nessun riquadro tinto
 * attorno al segno e nessun colore per l'esito: la frase dice cosa è
 * successo, e il colore resta ai significati (v2 §6). Lo usano anche
 * `/~offline` e l'errore del link, che prendono il marchio e il fondo senza
 * tavole proprie (scheda §9).
 */
export default function AuthStatus({
	title,
	description,
	children,
}: {
	title: string;
	description?: string;
	/** Il comando: di norma un `Button variant="secondary"` con `href`. */
	children?: ReactNode;
}) {
	return (
		<div className="flex-1 lg:flex-none flex flex-col items-center justify-center text-center">
			<Enso size={40} />
			<h1 className="mt-6 text-title">{title}</h1>
			{description && <p className="mt-2 text-body text-muted">{description}</p>}
			{children && <div className="mt-8 w-full">{children}</div>}
		</div>
	);
}
