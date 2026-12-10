"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getTransactions } from "@/app/(main)/action";
import { logClientError } from "@/lib/client-errors";
import { TRANSACTIONS_PAGE_SIZE } from "@/lib/transaction-utils";
import { useUIStore } from "@/store/useUIStore";
import type { Transaction } from "@/types";

interface TransactionPagesOptions {
	/** Il conto: la lista è il suo estratto (origine o destinazione). */
	conto?: string;
	categoria?: string;
	tipo?: string;
	/** Conta anche le ricevute di ogni riga, nella stessa query (#148). */
	withAttachmentCounts?: boolean;
	/** L'etichetta del guasto nel registro: «[conto] movimenti:». */
	logLabel: string;
}

/**
 * Una lista di movimenti a pagine, per una pagina che guarda una cosa sola: un
 * conto (`AccountDetailClient`) o un obiettivo (`GoalDetailClient`, 30h). Era
 * scritta dentro il dettaglio del conto; copiata nell'obiettivo, la guardia
 * contro la corsa qui sotto sarebbe esistita due volte.
 *
 * Movimenti non la usa: ha la ricerca, la memoria di modulo e una action sua
 * (`getMovimentiData`).
 *
 * ⚠️ `requestId` è la guardia contro una CORSA fra due caricamenti. «Carica
 * altri» parte; prima che risponda, un movimento viene salvato altrove e
 * `transactionSavedAt` fa ripartire la lista dalla prima pagina. Se la risposta
 * del primo arriva DOPO, appenderebbe righe con un offset ormai sbagliato sopra
 * la lista appena azzerata: doppioni o buchi, a seconda dell'ordine. Ogni
 * chiamata si numera, e solo l'ultima può scrivere lo stato.
 */
export function useTransactionPages({
	conto,
	categoria,
	tipo,
	withAttachmentCounts = false,
	logLabel,
}: TransactionPagesOptions) {
	const [transactions, setTransactions] = useState<Transaction[]>([]);
	const [attachmentCounts, setAttachmentCounts] = useState<Record<string, number>>({});
	const [hasMore, setHasMore] = useState(false);
	const [loading, setLoading] = useState(true);
	/** Una lettura fallita non è una lista vuota (#124). */
	const [loadError, setLoadError] = useState<"page" | "more" | null>(null);
	const transactionSavedAt = useUIStore((s) => s.transactionSavedAt);
	const requestId = useRef(0);

	const loadPage = useCallback(
		async (offset: number, append: boolean) => {
			const myRequest = ++requestId.current;
			const fail = () => {
				// `hasMore` resta solo dopo un «carica altri» fallito: là il bottone è
				// il riprova. Vedi la stessa nota in `/transazioni`.
				if (!append) {
					setTransactions([]);
					setHasMore(false);
				}
				setLoadError(append ? "more" : "page");
			};
			setLoading(true);
			setLoadError(null);
			try {
				const result = await getTransactions({
					conto,
					categoria,
					tipo,
					limit: TRANSACTIONS_PAGE_SIZE,
					offset,
					withAttachmentCounts,
				});
				if (myRequest !== requestId.current) return; // superata da una richiesta più recente
				if ("error" in result) {
					fail();
					return;
				}
				const rows = (result.data as Transaction[]) ?? [];
				const counts = ("attachmentCounts" in result && result.attachmentCounts) || {};
				setTransactions((prev) => (append ? [...prev, ...rows] : rows));
				setHasMore(result.hasMore);
				setAttachmentCounts((prev) => (append ? { ...prev, ...counts } : counts));
			} catch (e) {
				if (myRequest !== requestId.current) return;
				logClientError(logLabel, e);
				fail();
			} finally {
				if (myRequest === requestId.current) setLoading(false);
			}
		},
		[conto, categoria, tipo, withAttachmentCounts, logLabel],
	);

	// Riparte dalla prima pagina all'ingresso e dopo ogni salvataggio: un
	// movimento appena scritto va in cima, non nella pagina che si sta guardando.
	// eslint-disable-next-line react-hooks/set-state-in-effect
	useEffect(() => { loadPage(0, false); }, [loadPage, transactionSavedAt]);

	return {
		transactions,
		attachmentCounts,
		/** La prima pagina non è ancora arrivata. */
		loading: loading && transactions.length === 0,
		/** «Carica altri» sta leggendo. */
		loadingMore: loading && transactions.length > 0,
		failed: loadError === "page",
		loadMoreFailed: loadError === "more",
		hasMore: hasMore && loadError !== "page",
		loadMore: useCallback(() => loadPage(transactions.length, true), [loadPage, transactions.length]),
		retry: useCallback(() => loadPage(0, false), [loadPage]),
	};
}
