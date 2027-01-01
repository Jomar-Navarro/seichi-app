import { deleteRecurringRule, deleteTransaction } from "@/app/(main)/action";
import { deleteAttachment } from "@/app/(main)/attachment-actions";
import { deleteCategory } from "@/app/(main)/impostazioni/actions";
import { isUuid } from "@/lib/accounts";
import type { DeletionKind } from "@/lib/pending-deletion";

/**
 * L'eliminazione in sospeso (#164) quando la pagina sta sparendo.
 *
 * Perché una route, quando ogni scrittura passa da una Server Action: la
 * richiesta di un'action muore con la pagina che la fa, e la riga che si è
 * vista sparire tornerebbe alla riapertura. `keepalive` la fa arrivare, e solo
 * una `fetch` nostra può chiederlo. Non è una seconda strada: chiama le stesse
 * action, che autenticano da sé (regola 10) e cancellano solo le righe di chi
 * ha la sessione.
 */
const DELETE: Record<DeletionKind, (id: string) => Promise<{ error?: string }>> = {
	movement: deleteTransaction,
	rule: deleteRecurringRule,
	category: deleteCategory,
	receipt: deleteAttachment,
};

export async function POST(request: Request) {
	// Solo JSON: un <form> di un altro sito non può mandarlo senza preflight CORS.
	if (!request.headers.get("content-type")?.startsWith("application/json")) {
		return new Response(null, { status: 415 });
	}
	const body: unknown = await request.json().catch(() => null);
	const { kind, id } = (body ?? {}) as Record<string, unknown>;
	if (typeof kind !== "string" || !Object.hasOwn(DELETE, kind) || typeof id !== "string" || !isUuid(id)) {
		return new Response(null, { status: 400 });
	}
	const { error } = await DELETE[kind as DeletionKind](id);
	return Response.json({ error });
}
