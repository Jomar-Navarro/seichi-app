"use client";

import { ChevronLeft, X } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import { useI18n } from "@/components/features/I18nProvider";
import { InSheetLayer } from "./SheetLayer";
import { enterStep, leaveStep, type StepChange, type StepId } from "./step-motion";
import { useDialog } from "./useDialog";
import { useSheetMotion } from "./useSheetMotion";

/**
 * Il pannello a passi della 30d, alto quasi quanto lo schermo: il movimento, la spesa e il
 * rimborso di un viaggio (#305). Porta il guscio, l'intestazione e il cambio di passo; il
 * contenuto di ogni passo lo scrive chi lo usa, figlio diretto del pannello: un'area che
 * scorre (`StepBody`) e il fondo col bottone (`WizardFooter`).
 */

/** Il passo che si vede, e come si cambia. `carrierRef` va a `StepSheet`: il pannello è il suo primo figlio. */
export function useSteps(initial: StepId | (() => StepId)) {
	const [step, setStep] = useState<StepId>(initial);
	const carrierRef = useRef<HTMLDivElement>(null);
	/*
	 * Il cambio di passo (29c, #281, scheda §4.5). `leaveStep` va PRIMA di
	 * `setStep`, quando il passo che se ne va è ancora nella pagina: ne fa la copia
	 * che esce e misura l'importo. `enterStep` gira dopo, nel layout effect.
	 * Nessuna animazione ritarda lo stato.
	 */
	const stepChange = useRef<StepChange | null>(null);
	function goTo(next: StepId) {
		if (next === step) return;
		const panel = carrierRef.current?.firstElementChild;
		if (panel instanceof HTMLElement) stepChange.current = leaveStep(panel, step, next);
		setStep(next);
	}
	useLayoutEffect(() => {
		const change = stepChange.current;
		stepChange.current = null;
		const panel = carrierRef.current?.firstElementChild;
		// All'apertura non c'è un cambio: il foglio sta già salendo.
		if (change && panel instanceof HTMLElement) enterStep(panel, change);
	}, [step]);

	return { step, goTo, carrierRef };
}

interface StepSheetProps {
	onClose: () => void;
	/** Il passo precedente, se c'è. */
	onBack?: () => void;
	title: string;
	/** Sopra il titolo: il tipo scelto, nel suo inchiostro. */
	caption?: ReactNode;
	/** Sotto il titolo, in testo secondario. */
	subtitle?: string;
	/** Da `useSteps`. */
	carrierRef: RefObject<HTMLDivElement | null>;
	/** Riceve l'id del titolo, per comporre gli id del contenuto. */
	children: (titleId: string) => ReactNode;
}

export default function StepSheet({ onClose, onBack, title, caption, subtitle, carrierRef, children }: StepSheetProps) {
	const { t } = useI18n();

	// La pagina dietro non scorre. Montaggio e smontaggio sono apertura e
	// chiusura, quindi il ripristino è un normale cleanup.
	useEffect(() => {
		const prev = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = prev;
		};
	}, []);

	// #165 — ruolo, nome dal titolo, fuoco, sfondo inerte, Esc, e la voce nella
	// cronologia (#86, #214). Vedi useDialog. La tastiera fisica del passo
	// dell'importo non tocca Esc, che arriva qui.
	const { rootRef, dialogProps, titleId } = useDialog(onClose);

	// #280 — sale, si prende col dito, e una sua copia esce. Vedi useSheetMotion.
	const scrimRef = useRef<HTMLDivElement>(null);
	const { grab } = useSheetMotion({ kind: "sheet", rootRef, carrierRef, scrimRef, onClose });

	return (
		<InSheetLayer>
			<div ref={rootRef} className="fixed inset-0 z-50 flex items-end lg:items-center lg:justify-center lg:p-6">
				{/* La pagina sotto, velata (v2 §8, pannelli). #280: sul telefono il velo
				    sfuma mentre il foglio sale e la pagina arretra, senza sfocatura, che si
				    ricalcolerebbe a ogni fotogramma. */}
				<div ref={scrimRef} className="absolute inset-0 bg-black/30 lg:backdrop-blur-[2px]" onClick={onClose} />

				{/*
					#280 — ciò che si muove: il pannello e, sotto il suo bordo, la sua
					continuazione, che si vede solo tirandolo oltre la cima.
				*/}
				<div ref={carrierRef} className="relative w-full lg:max-w-[560px]">
					{/*
						Il pannello della 30d (scheda §2): dal basso sul telefono, alto quasi
						quanto lo schermo, raggio 28 in alto; sul computer un dialogo di 560,
						raggio 28 tutto intorno. Fra la sua cima e quella dello schermo resta
						almeno la safe area: il pannello non finisce più sotto la notch, e il
						raggio torna a dire «questo galleggia sopra la pagina».

						`surface-sheet` è opaco: niente sfocatura, quindi niente tre livelli
						(`stili.md`), e `overflow-hidden` ritaglia gli angoli da solo.
						`outline-none`: il fuoco arriva sul pannello all'apertura (#165).
					*/}
					<div
						{...dialogProps}
						className="relative w-full flex flex-col overflow-hidden rounded-t-glass surface-sheet outline-none h-[calc(100dvh-max(2.25rem,env(safe-area-inset-top)))] lg:h-[min(780px,calc(90dvh/var(--app-zoom,1)))] lg:rounded-glass"
					>
						{/*
							#280 — la maniglia e l'intestazione sono il punto da cui il foglio si
							prende (scheda §4.1); il contenuto no, perché scorre. `touch-none`: un
							dito che le trascina muove il foglio. Indietro e la X restano tocchi.
							⚠️ `select-none`: il primo trascinamento selezionava il titolo, e il
							secondo trascinava la selezione al posto del foglio.
						*/}
						<div data-sheet-grab="" {...grab} className="shrink-0 touch-none select-none">
							{/* La maniglia: nessuno swipe da mouse su un dialogo centrato. */}
							<div aria-hidden className="w-9 h-1 rounded-full mx-auto mt-2 shrink-0 bg-modal-handle lg:hidden" />

							{/* L'intestazione: indietro, titolo, chiusura (scheda §2). */}
							<div className="flex items-start gap-1 shrink-0 px-5 pt-3 pb-3 lg:px-7 lg:pt-6">
								{onBack && (
									<button
										type="button"
										onClick={onBack}
										aria-label={t.common.back}
										className="w-11 h-11 -ml-3 -mt-1.5 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
									>
										<ChevronLeft size={20} strokeWidth={1.75} />
									</button>
								)}
								<div className="flex-1 min-w-0 flex flex-col gap-0.5">
									{caption}
									<h2 id={titleId} className="text-section text-foreground">
										{title}
									</h2>
									{subtitle && <p className="text-note text-muted">{subtitle}</p>}
								</div>
								<button
									type="button"
									onClick={onClose}
									aria-label={t.common.close}
									className="w-11 h-11 -mr-3 -mt-1.5 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
								>
									<X size={20} strokeWidth={1.75} />
								</button>
							</div>
						</div>

						{children(titleId)}
					</div>
				<div aria-hidden className="absolute inset-x-0 top-[calc(100%-1px)] h-[50dvh] bg-sheet lg:hidden" />
				</div>
			</div>
		</InSheetLayer>
	);
}

/** L'area di un passo che scorre, sopra il fondo. */
export function StepBody({ children, scrollRef }: { children: ReactNode; scrollRef?: Ref<HTMLDivElement> }) {
	return (
		<div ref={scrollRef} className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-5 pb-6 lg:px-7">
			{children}
		</div>
	);
}

/**
 * Il fondo del pannello: sta fuori dall'area che scorre, così il bottone non finisce sotto
 * la piega del form (prima andava riportata in vista con `scrollIntoView`).
 */
export function WizardFooter({ children }: { children: ReactNode }) {
	return (
		<div
			data-step-footer
			className="shrink-0 flex flex-col gap-3 px-5 pt-3 pb-[max(2rem,env(safe-area-inset-bottom))] shadow-[inset_0_1px_0_var(--line)] lg:px-7 lg:pt-4 lg:pb-6">
			{children}
		</div>
	);
}
