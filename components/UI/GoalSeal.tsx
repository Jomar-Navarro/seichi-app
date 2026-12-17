"use client";

import { useId, useLayoutEffect, useRef } from "react";
import { drawSeal } from "@/components/UI/seal-motion";
import { ENSO_PATH } from "@/lib/enso";

/**
 * Il sigillo di un obiettivo raggiunto (29f, #284; scheda del movimento §4.8):
 * l'ensō in oro, fermo accanto alla cifra, come un timbro. Si disegna solo
 * quando `drawToken` differisce da `settledToken` (il traguardo appena superato,
 * decide `lib/seal.ts`); su un obiettivo già raggiunto è intero.
 *
 * Decorativo: la riga «Raggiunto il …» lo dice già a parole. È un segno
 * grafico, non testo: l'accento pieno va bene (regola «accento ≠ inchiostro»).
 * Movimento ridotto: vedi `seal-motion.ts` (compare, non si disegna).
 */
export default function GoalSeal({ drawToken, settledToken }: { drawToken: number; settledToken: number }) {
	// `useId` porta caratteri (`_`, `:`, «») fragili dentro `url(#…)`.
	const maskId = `seal-${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
	const rootRef = useRef<SVGSVGElement>(null);
	const maskRef = useRef<SVGPathElement>(null);
	// Il gettone già disegnato fino in fondo: se gli effetti si rimontano sullo
	// stesso componente (una pagina tenuta montata e ri-mostrata), il sigillo non
	// si ridisegna, e la scheda (§4.8) lo vuole disegnato una volta sola.
	// ⚠️ Difesa non provata: con Indietro Next rimonta la pagina intera, e
	// togliendo questo ref lo scenario resta verde (`momenti-rari.spec.ts`, 3).
	const drawn = useRef<number | null>(null);

	// Il sigillo nasce nel render del disegno: si disegna se il gettone non è
	// quello già assorbito (aperto su un obiettivo raggiunto, sono uguali).
	useLayoutEffect(() => {
		if (drawToken === settledToken || drawn.current === drawToken) return;
		const mask = maskRef.current;
		const root = rootRef.current;
		if (!mask || !root) return;
		const runs = drawSeal(mask, root);
		drawn.current = drawToken;
		return () => {
			// Interrotto a metà (la pagina nascosta, React in sviluppo che rimonta):
			// resta intero, e al prossimo montaggio può ancora disegnarsi.
			if (runs.some((a) => a.playState === "running")) drawn.current = null;
			runs.forEach((a) => a.cancel());
		};
	}, [drawToken, settledToken]);

	return (
		<svg
			ref={rootRef}
			width={56}
			height={56}
			viewBox="0 0 100 100"
			fill="currentColor"
			aria-hidden
			className="shrink-0 text-kin"
		>
			<defs>
				<mask id={maskId} maskUnits="userSpaceOnUse" x={0} y={0} width={100} height={100}>
					<path
						ref={maskRef}
						d="M69 13.5A37.6 37.6 0 1 0 85.3 47"
						fill="none"
						stroke="#fff"
						strokeWidth={17}
						pathLength={100}
						strokeDasharray="100 200"
						strokeDashoffset={0}
					/>
				</mask>
			</defs>
			<path d={ENSO_PATH} mask={`url(#${maskId})`} />
		</svg>
	);
}
