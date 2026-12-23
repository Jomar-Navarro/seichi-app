"use client";

import { useRef, type ReactNode } from "react";
import { useDialog } from "./useDialog";
import { useArmed } from "./useArmed";
import { useSheetMotion } from "./useSheetMotion";
import { InSheetLayer } from "./SheetLayer";

interface ConfirmDialogProps {
	/** Il titolo visibile, che è anche il nome del dialog. */
	title: string;
	onClose: () => void;
	/** Il corpo e i comandi: la domanda, l'eventuale errore, Annulla e conferma. */
	children: ReactNode;
}

/**
 * Il guscio delle conferme centrate (#165): eliminare una categoria, eliminare
 * una ricorrente.
 *
 * Fino alla #165 i due blocchi erano ricopiati a mano in `CategoryManager` e
 * `RecurringManager`, e nessuno dei due era un dialog: niente ruolo, niente
 * nome, sfondo raggiungibile col Tab. Un guscio solo, perché la correzione non
 * si applichi a uno e non al suo gemello (lezione 3 di CLAUDE.md).
 *
 * Si monta all'apertura, come ogni pannello: `{pending && <ConfirmDialog />}`.
 *
 * ⚠️ TRE livelli — issue #81. Guscio → vetro → contenuto. Dalla #280 l'ombra
 * e l'anello stanno su uno strato accanto al guscio, perché sfumi anche lei.
 */
export default function ConfirmDialog({ title, onClose, children }: ConfirmDialogProps) {
	const { rootRef, dialogProps, titleId } = useDialog(onClose);
	// Il tocco che l'ha aperta, arrivato doppio, si ferma sul pannello: né conferma né chiude.
	const armed = useArmed();

	// #280 — una conferma non viene da nessun bordo: sfuma, entrando e uscendo
	// (scheda §4.1). Vedi useSheetMotion.
	const carrierRef = useRef<HTMLDivElement>(null);
	const scrimRef = useRef<HTMLDivElement>(null);
	useSheetMotion({ kind: "dialog", rootRef, carrierRef, scrimRef, onClose });

	return (
		<InSheetLayer>
			<div ref={rootRef} className="fixed inset-0 z-50 flex items-center justify-center px-8">
				<div ref={scrimRef} className="absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={onClose} />
				{/*
					#280 — sfumano gli strati, non il guscio: un guscio che sfuma
					toglierebbe la sfocatura al vetro dentro di lui, e la ridarebbe di
					scatto alla fine (`sheet-motion.ts`, `fadeTargets`). Per questo
					l'ombra e l'anello stanno su uno strato loro, dietro il guscio.
				*/}
				<div ref={carrierRef} className="relative w-full max-w-xs">
					<div
						aria-hidden
						data-sheet-fade=""
						className="absolute inset-0 pointer-events-none rounded-3xl modal-shadow-ring"
					/>
					{/* `outline-none`: il fuoco arriva sul pannello all'apertura. */}
					<div {...dialogProps} className="relative rounded-3xl overflow-hidden outline-none">
						<div data-sheet-fade="" className="absolute inset-0 bg-modal backdrop-blur-2xl" />
						<div data-sheet-fade="" className={armed ? "relative p-6" : "relative p-6 pointer-events-none"}>
							<h3 id={titleId} className="text-[17px] font-semibold mb-2">
								{title}
							</h3>
							{children}
						</div>
					</div>
				</div>
			</div>
		</InSheetLayer>
	);
}
