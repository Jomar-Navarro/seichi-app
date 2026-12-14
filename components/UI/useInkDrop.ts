"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";
import { inkDropFor } from "@/lib/ink-drop";
import { useUIStore } from "@/store/useUIStore";
import { measureRows, playInkDrop } from "./ink-motion";

/**
 * La riga appena salvata si posa con la goccia, e la lista fa posto (29c, #281;
 * scheda del movimento §4.2). Una lista di movimenti lo chiama con le righe che
 * mostra e un ref al suo contenitore; le righe portano `data-row-key`
 * (`ListRow`, `ListDay` con `rowKey`).
 *
 * - **Gioca** quando arrivano righe NUOVE dopo il salvataggio (l'array cambia
 *   identità: `router.refresh()`, o la rilettura della pagina) e fra loro c'è il
 *   movimento che lo store ricorda (`inkDrop`), ancora valido. Il FLIP gira SOLO
 *   con la goccia: una lista che cambia per un'eliminazione, un filtro o «carica
 *   altri» non si muove (l'eliminazione è la #164).
 * - **Consuma** il ricordo solo dopo averla posata. Se la riga non è qui non fa
 *   niente e non consuma: un'altra lista potrebbe mostrarla, e il ricordo scade
 *   da solo (`INK_DROP_TTL_MS`).
 *
 * ⚠️ Solo con righe arrivate DOPO il salvataggio, non a ogni render. Un
 * movimento corretto è già nella lista quando lo store lo ricorda: la goccia
 * partiva subito, sui dati di prima, e la riga saltava poi al suo posto nuovo
 * (un'altra data) senza far posto a niente.
 *
 * ⚠️ Il «prima» del FLIP si congela finché il pannello del movimento è aperto, e
 * poi finché c'è una goccia da posare: è ciò che si è visto per ultimo. La server
 * action fa `revalidatePath`, quindi in home la riga nuova arriva DIETRO il
 * foglio, durante la spunta; e il render della chiusura arriva prima di
 * `router.refresh()`. Misurata in uno dei due momenti, la lista avrebbe già
 * fatto posto quando nessuno guardava. Il congelamento finisce quando la goccia
 * è posata o scade.
 *
 * ⚠️ Il ricordo si rilegge dallo store dentro l'effetto, non dalla closure: in
 * sviluppo React esegue l'effetto due volte con lo stesso render, e la seconda
 * rifarebbe una goccia già consumata.
 */
export function useInkDrop(rows: readonly { id: string }[], containerRef: RefObject<HTMLElement | null>) {
	const before = useRef<Map<string, number> | null>(null);
	const lastRows = useRef(rows);
	/** Quando sono arrivate le righe che la lista mostra ora. */
	const rowsArrivedAt = useRef(0);

	// Senza dipendenze di proposito: le posizioni vanno registrate a ogni commit.
	useLayoutEffect(() => {
		if (rows !== lastRows.current) {
			lastRows.current = rows;
			rowsArrivedAt.current = Date.now();
		}
		const container = containerRef.current;
		if (!container) {
			before.current = null;
			return;
		}
		const { inkDrop: drop, isTransactionModalOpen: covered } = useUIStore.getState();
		if (covered) return;

		const pending = drop !== null && inkDropFor(drop, drop.id, Date.now());
		if (
			pending &&
			rowsArrivedAt.current >= drop.at &&
			rows.some((row) => row.id === drop.id) &&
			playInkDrop(container, drop.id, before.current)
		) {
			useUIStore.getState().consumeInkDrop(drop.id);
		} else if (pending && before.current) {
			// Una goccia aspetta ancora le sue righe: il «prima» resta quello visto.
			return;
		}
		before.current = measureRows(container);
	});
}
