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
	/*
	 * 29c, #281: dopo un salvataggio, con gli stessi filtri e le righe già a
	 * schermo, la prima pagina si rilegge IN SILENZIO: le righe vecchie restano
	 * finché arrivano le nuove. Con lo scheletro al posto della lista la riga nuova
	 * non avrebbe posizioni vecchie da cui far posto (`useInkDrop`). `refreshing`
	 * spegne «carica altri» come `loading`, o la sua richiesta numerata scarterebbe
	 * quella dell'aggiornamento (`requestId`).
	 */
	const [refreshing, setRefreshing] = useState(false);
	/** Per quali filtri c'è una prima pagina a schermo: `null` = nessuna (all'ingresso, o dopo un errore). */
	const shownFor = useRef<string | null>(null);
	const requestId = useRef(0);

	const loadPage = useCallback(
		async (offset: number, append: boolean, silent = false) => {
			const myRequest = ++requestId.current;
			const filtersKey = `${conto}|${categoria}|${tipo}`;
			const fail = () => {
				// `hasMore` resta solo dopo un «carica altri» fallito: là il bottone è
				// il riprova. Vedi la stessa nota in `/transazioni`.
				if (!append) {
					setTransactions([]);
					setHasMore(false);
					shownFor.current = null;
				}
				setLoadError(append ? "more" : "page");
			};
			// Il ramo d'errore resta com'era: una lettura fallita è `LoadError`, mai un vuoto (#124).
			if (silent && !append) setRefreshing(true);
			else setLoading(true);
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
				// Senza righe non c'è niente da tenere a schermo: il prossimo ricaricamento è quello di prima.
				if (!append) shownFor.current = rows.length > 0 ? filtersKey : null;
			} catch (e) {
				if (myRequest !== requestId.current) return;
				logClientError(logLabel, e);
				fail();
			} finally {
				if (myRequest === requestId.current) {
					setLoading(false);
					setRefreshing(false);
				}
			}
		},
		[conto, categoria, tipo, withAttachmentCounts, logLabel],
	);

	// Riparte dalla prima pagina all'ingresso e dopo ogni salvataggio: un
	// movimento appena scritto va in cima, non nella pagina che si sta guardando.
	// Silenzioso solo se i filtri sono quelli già a schermo (29c, #281): un altro
	// conto, categoria o tipo mostrerebbe per un istante righe di un altro filtro.
	useEffect(() => {
		// eslint-disable-next-line react-hooks/set-state-in-effect
		loadPage(0, false, shownFor.current === `${conto}|${categoria}|${tipo}`);
	}, [loadPage, transactionSavedAt, conto, categoria, tipo]);

	return {
		transactions,
		attachmentCounts,
		/** La prima pagina non è ancora arrivata. */
		loading: loading && transactions.length === 0,
		/** «Carica altri» sta leggendo. */
		loadingMore: (loading && transactions.length > 0) || refreshing,
		failed: loadError === "page",
		loadMoreFailed: loadError === "more",
		hasMore: hasMore && loadError !== "page",
		loadMore: useCallback(() => loadPage(transactions.length, true), [loadPage, transactions.length]),
		retry: useCallback(() => loadPage(0, false), [loadPage]),
	};
}
