"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import { lastNavigation } from "@/lib/last-navigation";
import { prefersReducedMotion } from "@/lib/motion";

/**
 * L'ingresso di una pagina (#279): dopo un tocco il contenuto nuovo prende corpo
 * in 300 ms, salendo di poco. Il titolo c'è da subito: dice dove si è arrivati, e
 * non si aspetta.
 *
 * È un `template` perché Next lo rimonta quando cambia la pagina di primo
 * livello (da Conti a Movimenti), e non dentro una pagina: dalla lista al
 * dettaglio c'è un altro movimento, e cambiare periodo in Analisi non è
 * cambiare pagina.
 *
 * ⚠️ Solo in avanti (`push`). Non all'apertura dell'app, dove nessun gesto l'ha
 * chiesto, e non tornando indietro: su iOS il gesto dal bordo ha già la sua
 * animazione, e le due si sommerebbero.
 *
 * ⚠️ I dati possono arrivare a metà ingresso, e allora il contenuto prende il posto
 * dello scheletro: senza guardare la pagina cambiare, l'ingresso restava sui nodi
 * tolti e i dati comparivano di colpo. Chi arriva prosegue dallo stesso punto, e
 * dopo i 300 ms nessuno si muove più: lo scheletro che diventa pagina è fermo.
 *
 * ⚠️ Niente `fill`: a fine corsa non resta nessuna trasformazione, o gli
 * elementi `fixed` dentro la pagina (pannelli, tendine) si sposterebbero.
 *
 * Movimento ridotto: sfuma, non sale.
 */
export default function Template({ children }: { children: ReactNode }) {
	const root = useRef<HTMLDivElement>(null);

	useLayoutEffect(() => {
		const page = root.current;
		if (!page || lastNavigation() !== "push") return;

		const still = prefersReducedMotion();
		const duration = still ? 160 : 300;
		const started = performance.now();
		const entering = new Set<Element>();

		function enter() {
			const elapsed = performance.now() - started;
			// Senza titolo (lo scheletro della home) entra la pagina intera, e basta lei.
			if (!page || elapsed >= duration || entering.has(page)) return;
			for (const block of belowTitle(page)) {
				if (entering.has(block)) continue;
				entering.add(block);
				const animation = block.animate(
					still ? { opacity: [0.3, 1] } : { opacity: [0.3, 1], translate: ["0 8px", "0 0"] },
					{ duration, easing: "cubic-bezier(0.23, 1, 0.32, 1)" },
				);
				animation.currentTime = elapsed;
			}
		}

		enter();
		const arrivals = new MutationObserver(enter);
		arrivals.observe(page, { childList: true, subtree: true });
		const over = setTimeout(() => arrivals.disconnect(), duration);
		return () => {
			clearTimeout(over);
			arrivals.disconnect();
		};
	}, []);

	// Le stesse classi di `MainContentShell`: per le pagine qui non c'è un livello in più.
	return (
		<div ref={root} className="flex flex-col flex-1 min-w-0">
			{children}
		</div>
	);
}

/**
 * Tutto ciò che non sta sulla linea del titolo, a qualunque profondità sia il titolo.
 * Non i `fixed`: un pannello aperto mentre la pagina entra è un fratello dei suoi
 * blocchi, ma ha il suo movimento, e i due si sommerebbero.
 */
function belowTitle(root: HTMLElement): Element[] {
	const row = root.querySelector("h1")?.parentElement;
	if (!row || !root.contains(row) || row === root) return [root];
	const blocks: Element[] = [];
	for (let node: HTMLElement = row; node !== root && node.parentElement; node = node.parentElement) {
		for (const sibling of node.parentElement.children) {
			if (sibling !== node && getComputedStyle(sibling).position !== "fixed") blocks.push(sibling);
		}
	}
	return blocks;
}
