"use client";

import { useEffect, useLayoutEffect, useRef, type PointerEvent as ReactPointerEvent, type RefObject } from "react";
import { prefersReducedMotion } from "@/lib/motion";
import {
	releaseVelocity,
	rubberBand,
	sheetProgress,
	shouldDismiss,
	trimSamples,
	type PointerSample,
} from "@/lib/sheet-gesture";
import {
	cancelRun,
	claimPage,
	exitSheet,
	fadeIn,
	isWide,
	OPEN_RESPONSE,
	pageAt,
	placeSheet,
	playSheet,
	runNow,
	settleStill,
	sheetMode,
	takeOver,
	type SheetKind,
	type SheetMode,
	type SheetRun,
} from "./sheet-motion";

/**
 * Il movimento di un pannello (#280, scheda `docs/design/schede/movimento.md` §4.1).
 * Il meccanismo sta in `sheet-motion.ts`; qui c'è il legame con il montaggio e
 * con il dito.
 *
 * - All'apertura il foglio sale con la molla (calma, D28), e la pagina dietro
 *   arretra quanto lui è salito. Sul computer, nelle conferme e con il
 *   movimento ridotto sfuma e basta.
 * - Si prende dalla maniglia e dall'intestazione (`grab`), mai dal contenuto,
 *   che scorre: anche mentre sale o torna su. Al rilascio conta dove andrebbe a
 *   finire: oltre il 42% dell'altezza si chiude, chiamando `onClose` come la X
 *   (scheda §4.1: trascinare perde le stesse cose che perde lei).
 * - Alla chiusura, qualunque sia (X, velo, Esc, Indietro, salvataggio), il
 *   pannello si smonta come prima, e una sua copia esce da dove si trovava.
 *
 * Movimento ridotto (scheda §7): sfuma, e la pagina non arretra. Il trascinamento
 * resta, perché è il dito a muovere e non l'app; lasciato, il foglio torna a
 * posto di colpo, o sfuma se si chiude.
 */
export function useSheetMotion({
	kind,
	rootRef,
	carrierRef,
	scrimRef,
	onClose,
}: {
	kind: SheetKind;
	/** L'elemento più esterno, velo compreso: è lui che si copia. */
	rootRef: RefObject<HTMLElement | null>;
	/** Ciò che si muove: il pannello e la sua continuazione sotto il bordo. */
	carrierRef: RefObject<HTMLElement | null>;
	scrimRef: RefObject<HTMLElement | null>;
	onClose: () => void;
}) {
	const state = useRef<Motion | null>(null);
	const closeRef = useRef(onClose);
	useEffect(() => {
		closeRef.current = onClose;
	});

	useLayoutEffect(() => {
		const root = rootRef.current;
		const carrier = carrierRef.current;
		const scrim = scrimRef.current;
		if (!root || !carrier || !scrim) return;

		const mode = sheetMode(kind);
		const motion: Motion = {
			mode,
			carrier,
			scrim,
			height: carrier.offsetHeight,
			offset: 0,
			run: null,
			fades: [],
			pageToken: null,
			drag: null,
			// Sul computer il foglio è un dialog centrato: niente maniglia, niente gesto.
			draggable: kind === "sheet" && !isWide(),
			unmounted: false,
		};
		state.current = motion;

		const inherited = takeOver(kind, mode);
		if (mode === "slide") {
			// La guida della pagina: quella della copia ripresa, o la pagina libera.
			// Un foglio aperto sopra un altro la trova presa, e non la tocca.
			const token = {};
			motion.pageToken = inherited?.pageToken ?? (claimPage(token) ? token : null);
			const from = (inherited?.fraction ?? 1) * motion.height;
			motion.run = playSheet(
				carrier,
				scrim,
				{ from, to: 0, velocity: inherited?.velocity ?? 0, response: OPEN_RESPONSE },
				motion.height,
				motion.pageToken !== null,
			);
		} else {
			motion.fades = fadeIn(carrier, scrim, inherited?.opacity ?? 0);
		}

		return () => {
			motion.unmounted = true;
			const now = motion.drag
				? { value: motion.offset, velocity: motion.drag.releaseVelocity }
				: motion.run
					? runNow(motion.run)
					: { value: motion.offset, velocity: 0 };
			cancelRun(motion.run);
			exitSheet({
				kind,
				mode,
				root,
				carrier,
				scrim,
				offset: now.value,
				velocity: motion.release ?? now.velocity,
				height: carrier.offsetHeight || motion.height,
				pageToken: motion.pageToken,
				// Le legge e poi le ferma: la copia sfuma da dove era arrivata.
				fades: motion.fades,
			});
		};
		// Montaggio == apertura (`react.md`, Confini 2): gira una volta per pannello.
	}, [kind, rootRef, carrierRef, scrimRef]);

	function onPointerDown(e: ReactPointerEvent<HTMLElement>) {
		const motion = state.current;
		if (!motion?.draggable || motion.drag || e.button !== 0 || !isGrab(e.target, e.currentTarget)) return;

		// Preso al volo: la molla si ferma dove si trova, e il dito riparte da lì.
		const now = motion.run ? runNow(motion.run).value : motion.offset;
		cancelRun(motion.run);
		motion.run = null;
		motion.fades.forEach((animation) => animation.cancel());
		motion.fades = [];
		motion.height = motion.carrier.offsetHeight || motion.height;
		motion.offset = now;
		motion.release = undefined;
		follow(motion, now);

		// ⚠️ Il punto dove il dito si posa è il primo campione: un colpo rapido può
		// arrivare come un solo `pointermove` (`lib/sheet-gesture.ts`).
		motion.drag = {
			pointerId: e.pointerId,
			startY: e.clientY,
			startOffset: now,
			samples: [{ y: e.clientY, t: e.timeStamp }],
			releaseVelocity: 0,
		};
		e.currentTarget.setPointerCapture(e.pointerId);
	}

	function onPointerMove(e: ReactPointerEvent<HTMLElement>) {
		const motion = state.current;
		if (!motion?.drag || e.pointerId !== motion.drag.pointerId) return;
		const { drag } = motion;
		const raw = drag.startOffset + (e.clientY - drag.startY);
		// Oltre la cima fa resistenza: segue sempre meno.
		const offset = raw < 0 ? -rubberBand(-raw, motion.height) : raw;
		motion.offset = offset;
		follow(motion, offset);
		motion.drag = { ...drag, samples: trimSamples([...drag.samples, { y: e.clientY, t: e.timeStamp }], e.timeStamp) };
	}

	function onPointerUp(e: ReactPointerEvent<HTMLElement>) {
		const motion = state.current;
		if (!motion?.drag || e.pointerId !== motion.drag.pointerId) return;
		// ⚠️ Un tocco annullato (un gesto del sistema, una chiamata) non è un
		// rilascio: il foglio torna su, anche oltre il 42%. Chiuderlo perderebbe
		// ciò che c'è scritto per una scelta che nessuno ha fatto.
		const cancelled = e.type === "pointercancel";
		const velocity = cancelled ? 0 : releaseVelocity(motion.drag.samples, e.timeStamp);
		motion.drag = { ...motion.drag, releaseVelocity: velocity };

		if (!cancelled && shouldDismiss(motion.offset, velocity, motion.height)) {
			// La stessa strada della X: smontaggio, cronologia, fuoco. La copia
			// parte da qui, con la velocità del dito.
			motion.release = velocity;
			closeRef.current();
			motion.drag = null;
			// Chi non si chiude (un salvataggio in corso lo trattiene) torna su, e
			// dimentica la velocità del colpo: la chiusura vera, più tardi, partirà
			// da ferma, non con quello slancio.
			requestAnimationFrame(() => {
				if (motion.unmounted) return;
				motion.release = undefined;
				if (!motion.drag && !motion.run) settle(motion, 0);
			});
			return;
		}
		motion.drag = null;
		settle(motion, velocity);
	}

	return {
		/** Da stendere sull'area da cui il foglio si prende. */
		grab: {
			onPointerDown,
			onPointerMove,
			onPointerUp,
			onPointerCancel: onPointerUp,
		},
	};
}

interface Motion {
	mode: SheetMode;
	carrier: HTMLElement;
	scrim: HTMLElement;
	height: number;
	/** Dove sta, da fermo o sotto il dito: la distanza dalla posizione aperta. */
	offset: number;
	run: SheetRun | null;
	fades: Animation[];
	/** La guida della pagina, se è questo foglio a farla arretrare. */
	pageToken: object | null;
	drag: {
		pointerId: number;
		startY: number;
		startOffset: number;
		samples: PointerSample[];
		releaseVelocity: number;
	} | null;
	/** La velocità del dito che ha chiuso il foglio: la copia parte con lei. */
	release?: number;
	draggable: boolean;
	unmounted: boolean;
}

/** Il foglio sotto il dito: lui, il suo velo e, se la guida, la pagina. */
function follow(motion: Motion, offset: number) {
	placeSheet(motion.carrier, motion.scrim, offset, motion.height);
	if (motion.pageToken) pageAt(sheetProgress(offset, motion.height));
}

/** Lasciato senza chiudersi, il foglio torna su: con la molla, o di colpo col movimento ridotto. */
function settle(motion: Motion, velocity: number) {
	const from = motion.offset;
	motion.offset = 0;
	if (motion.mode === "fade" || prefersReducedMotion()) {
		settleStill(motion.carrier, motion.scrim);
		if (motion.pageToken) pageAt(1);
		return;
	}
	motion.run = playSheet(
		motion.carrier,
		motion.scrim,
		{ from, to: 0, velocity, response: OPEN_RESPONSE },
		motion.height,
		motion.pageToken !== null,
	);
}

/**
 * Il dito ha preso l'area giusta? La maniglia e l'intestazione sì; i comandi
 * che stanno lì (la X, Indietro) no: sono tocchi, non prese.
 */
function isGrab(target: EventTarget, area: HTMLElement): boolean {
	if (!(target instanceof Element) || !area.contains(target)) return false;
	if (target.closest("button, a, input, textarea, select, [role='button']")) return false;
	return target.closest("[data-sheet-grab]") !== null;
}
