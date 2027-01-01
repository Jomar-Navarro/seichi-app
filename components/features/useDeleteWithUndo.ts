"use client";

import { useRouter } from "next/navigation";
import { deleteRecurringRule, deleteTransaction } from "@/app/(main)/action";
import { deleteAttachment } from "@/app/(main)/attachment-actions";
import { deleteCategory } from "@/app/(main)/impostazioni/actions";
import { announce } from "@/components/UI/Announcer";
import { logClientError } from "@/lib/client-errors";
import { deletions, type Deletion, type DeletionKind } from "@/lib/pending-deletion";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";

const ACTION: Record<DeletionKind, (id: string) => Promise<{ error?: string }>> = {
	movement: deleteTransaction,
	rule: deleteRecurringRule,
	category: deleteCategory,
	receipt: deleteAttachment,
};

/** La stessa action, per una pagina che sta sparendo: vedi `app/api/elimina`. */
async function requestLeaving(kind: DeletionKind, id: string): Promise<{ error?: string }> {
	const res = await fetch("/api/elimina", {
		method: "POST",
		headers: { "content-type": "application/json" },
		body: JSON.stringify({ kind, id }),
		keepalive: true,
		// A sessione finita il proxy rimanda a `/welcome`, che risponderebbe 200.
		redirect: "manual",
	});
	if (!res.ok) throw new Error(`eliminazione rifiutata: ${res.status}`);
	return res.json();
}

/**
 * Elimina con «Annulla» invece che con una conferma (#164), per le cose
 * piccole: un movimento, una regola, una categoria, una ricevuta. La riga
 * sparisce subito (`useVisibleRows`), la barra è `UndoBar`, e l'eliminazione
 * vera parte dopo `UNDO_MS`, uscendo dalla pagina, o con l'eliminazione dopo.
 *
 * ⚠️ Mai per ciò che si porta via altro (un obiettivo coi versamenti, un conto,
 * un viaggio, l'account): cinque secondi non bastano a capire che cosa è sparito.
 *
 * @param own Chi elimina da sé: una ricevuta ancora da caricare, che il server non conosce.
 */
export function useDeleteWithUndo() {
	const { t } = useI18n();
	const router = useRouter();

	return function deleteWithUndo(kind: DeletionKind, id: string, own?: () => void) {
		const { notifyTransactionSaved } = useUIStore.getState();

		const run: Deletion["run"] = async (leaving) => {
			if (own) {
				own();
				return {};
			}
			try {
				const result = leaving ? await requestLeaving(kind, id) : await ACTION[kind](id);
				if (result.error) return { error: result.error };
				// Le liste e i totali si rileggono, e la copia ricordata di Movimenti si butta (#148).
				notifyTransactionSaved();
				// L'action riporta la pagina aggiornata, la route no.
				if (leaving) router.refresh();
				return {};
			} catch (e) {
				logClientError(`[elimina] ${kind}:`, e);
				return { error: t.common.genericError };
			}
		};

		deletions.begin({
			kind,
			id,
			run,
			onUndo: () => {
				announce(t.undo.restored[kind]);
				// Una ricevuta aggiunta prima di eliminare il movimento: le liste non la sanno ancora.
				if (kind === "movement") notifyTransactionSaved();
			},
		});
		announce(`${t.undo.deleted[kind]}. ${t.undo.hint}`);
	};
}
