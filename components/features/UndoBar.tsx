"use client";

import { useEffect, useLayoutEffect, useRef } from "react";
import { usePathname } from "next/navigation";
import { X } from "lucide-react";
import { announce } from "@/components/UI/Announcer";
import TextAction from "@/components/UI/TextAction";
import { useArmed } from "@/components/UI/useArmed";
import { KEEP_ALIVE_ATTR } from "@/components/UI/useDialog";
import { useNavHidden } from "@/components/UI/useNavVisibility";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";
import { deletions, useDeletions } from "@/lib/pending-deletion";
import { useI18n } from "./I18nProvider";

/**
 * Copre lo schermo per `ARM_MS` dopo un'eliminazione: ferma il secondo di un
 * doppio tocco. Senza, cadrebbe sulla riga salita al posto di quella sparita, e
 * la eliminerebbe confermando la prima; o sulla `BottomNav` dietro il pannello
 * appena chiuso, e cambiare pagina conferma.
 */
function DoubleTapShield() {
	return useArmed() ? null : <div data-undo-shield="" className="fixed inset-0 pointer-events-auto" />;
}

/** Dove va il fuoco quando la barra sparisce con lui dentro: il pannello aperto, o il titolo della pagina. */
function restingPlace(): HTMLElement | null {
	const panels = document.querySelectorAll<HTMLElement>('[role="dialog"]');
	const place = panels[panels.length - 1] ?? document.querySelector<HTMLElement>("h1");
	if (place && !place.hasAttribute("tabindex")) place.tabIndex = -1;
	return place;
}

/**
 * «Movimento eliminato · Annulla» (#164): la barra unica dell'app, montata dal
 * layout. Che cosa si può annullare lo sa `lib/pending-deletion.ts`.
 *
 * - Sopra la `BottomNav`, e quindi sopra il fondo di un pannello aperto: una
 *   ricevuta si toglie da lì, e «Salva» deve restare libero.
 * - `z-62` come l'avviso di versione: sopra i pannelli (50), sotto il velo del
 *   PIN (65).
 * - Il tempo si ferma col mouse sopra, o col fuoco da tastiera.
 * - La leggono i lettori di schermo dall'`Announcer`: una regione viva anche qui
 *   la direbbe due volte.
 *
 * ⚠️ Lasciare la pagina conferma: cambiare indirizzo, e anche mettere l'app in
 * secondo piano, perché su un telefono può essere l'ultimo istante in cui gira.
 */
export default function UndoBar() {
	const { t } = useI18n();
	const { bar } = useDeletions();
	const navHidden = useNavHidden();
	const pathname = usePathname();
	const cardRef = useRef<HTMLDivElement>(null);
	const key = bar && `${bar.id}:${bar.error ?? ""}`;
	const error = bar?.error;

	useEffect(() => () => deletions.confirm(), [pathname]);

	useEffect(() => {
		const onHidden = () => {
			if (document.visibilityState === "hidden") deletions.confirm(true);
		};
		const onPageHide = () => deletions.confirm(true);
		document.addEventListener("visibilitychange", onHidden);
		// Safari, chiudendo una scheda, non sempre avvisa con `visibilitychange`.
		window.addEventListener("pagehide", onPageHide);
		return () => {
			document.removeEventListener("visibilitychange", onHidden);
			window.removeEventListener("pagehide", onPageHide);
		};
	}, []);

	// Sale di poco e sfuma. Movimento ridotto: compare e basta.
	useLayoutEffect(() => {
		if (!key || prefersReducedMotion()) return;
		cardRef.current?.animate([{ opacity: 0, translate: "0 12px" }, { opacity: 1, translate: "0 0" }], {
			duration: 220,
			easing: EASE_OUT,
		});
	}, [key]);

	// La riga toccata non c'è più, e il fuoco con lei: passa al primo comando della barra.
	useEffect(() => {
		if (!key) return;
		const card = cardRef.current;
		if (document.activeElement === document.body) card?.querySelector("button")?.focus({ preventScroll: true });
	}, [key]);

	useEffect(() => {
		if (error) announce(error);
	}, [error, key]);

	/** Un comando che chiude la barra: se aveva il fuoco, lo passa a `next`. */
	function close(change: () => void, next: () => HTMLElement | null) {
		change();
		requestAnimationFrame(() => {
			if (document.activeElement === document.body) next()?.focus({ preventScroll: true });
		});
	}

	return (
		<div
			className={`no-print fixed inset-x-4 z-62 pointer-events-none lg:left-auto lg:right-6 lg:bottom-6 lg:w-96 ${
				navHidden ? "bottom-6" : "bottom-[calc(max(24px,env(safe-area-inset-bottom)-10px)+80px)]"
			}`}
			{...{ [KEEP_ALIVE_ATTR]: "" }}
		>
			{bar && (
				<div
					ref={cardRef}
					key={key}
					role="group"
					aria-label={error ? t.undo.failed[bar.kind] : t.undo.deleted[bar.kind]}
					onPointerEnter={(e) => e.pointerType === "mouse" && deletions.hold()}
					onPointerLeave={(e) => e.pointerType === "mouse" && deletions.resume()}
					onFocus={(e) => e.target.matches(":focus-visible") && deletions.hold()}
					onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && deletions.resume()}
					// Non è nella pila di `useDialog`: Esc da qui chiuderebbe il pannello sotto.
					onKeyDown={(e) => e.key === "Escape" && e.preventDefault()}
					className="pointer-events-auto surface-float-solid rounded-card flex items-center gap-1 min-h-14 py-1.5 ps-5 pe-1.5"
				>
					<div className="min-w-0 flex-1 py-1">
						<p className="text-note font-medium text-foreground">
							{error ? t.undo.failed[bar.kind] : t.undo.deleted[bar.kind]}
						</p>
						{error ? (
							<p className="text-note text-muted">{error}</p>
						) : (
							bar.kind === "rule" && <p className="text-note text-muted">{t.undo.ruleNote}</p>
						)}
					</div>
					{!error && (
						<TextAction
							className="shrink-0 px-3"
							onClick={() =>
								close(deletions.undo, () =>
									document.querySelector<HTMLElement>(`button[data-row-key="${bar.id}"], [data-row-key="${bar.id}"] button`),
								)
							}
						>
							{t.undo.action}
						</TextAction>
					)}
					<button
						type="button"
						onClick={() => close(error ? deletions.dismiss : () => deletions.confirm(), restingPlace)}
						aria-label={t.common.close}
						className="shrink-0 flex h-11 w-11 items-center justify-center rounded-full text-muted cursor-pointer active:opacity-70 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
					>
						<X size={16} strokeWidth={1.8} aria-hidden />
					</button>
				</div>
			)}
			{bar && !error && <DoubleTapShield key={bar.id} />}
		</div>
	);
}
