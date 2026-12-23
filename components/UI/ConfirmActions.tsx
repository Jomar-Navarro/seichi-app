"use client";

import type { ReactNode } from "react";
import { useArmed } from "./useArmed";

/**
 * I comandi di una conferma scritta dentro un pannello, affiancati: «Annulla» e il bottone rosso.
 * Appena comparsi non prendono tocchi (`useArmed`). Il rosso si difende anche da solo
 * (`DangerButton`); qui si ferma anche «Annulla», su cui cadeva il secondo di un doppio tocco:
 * la domanda si richiudeva da sola, e il comando sembrava non fare niente.
 */
export default function ConfirmActions({ children }: { children: ReactNode }) {
	const armed = useArmed();
	return <div className={armed ? "flex gap-3" : "flex gap-3 pointer-events-none"}>{children}</div>;
}
