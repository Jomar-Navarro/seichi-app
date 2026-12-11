"use server";

import { isAccountId } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { genericError } from "@/lib/errors";
import { INVESTMENT_MOVEMENT_TYPES, riepilogoInvestimenti, type InvestmentRow, type InvestmentSummary } from "@/lib/investments";
import { readAll } from "@/lib/read-all";

/**
 * Il capitale VERSATO, al netto delle vendite, diviso per posizione e per
 * tipologia. I numeri li fa `riepilogoInvestimenti()` (`lib/investments.ts`);
 * qui si leggono le righe.
 *
 * ⚠️ Non è il valore di mercato: Seichi non ha quotazioni (#52).
 *
 * @param accountId conto su cui restringere, o `null`/assente per tutti (#53).
 *   Filtra su `account_id`, cioè il conto su cui il movimento AGISCE: per un
 *   acquisto è quello da cui il denaro esce, per una vendita quello in cui
 *   rientra. È lo stesso criterio con cui filtrano home e `/analisi`.
 */
export async function getInvestments(
	accountId?: string | null,
): Promise<{ data: InvestmentSummary } | { error: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	// ⚠️ A blocchi, ordinati per id (#121): in una query sola, oltre le 1000 righe
	// PostgREST taglia in silenzio, e un solo estratto Trade Republic ne aggiunge
	// centinaia per volta. L'ordine non conta per le somme.
	const { rows, error } = await readAll<InvestmentRow>((from, to) => {
		let query = supabase
			.from("transactions")
			.select("category_id, amount, type, investment_type, date, categories(name, icon)")
			.eq("user_id", user.id)
			// ⚠️ Anche le vendite: senza, il totale cresce e non cala mai (#52).
			.in("type", INVESTMENT_MOVEMENT_TYPES);

		// ⚠️ `isAccountId()` prima di usarlo: un id malformato produrrebbe un 22P02
		// che si presenta all'utente come «Errore».
		if (isAccountId(accountId)) query = query.eq("account_id", accountId);
		return query.order("id", { ascending: true }).range(from, to);
	}, "investimenti");

	if (error) return { error: genericError("investimenti: lettura", error, t) };
	return { data: riepilogoInvestimenti(rows, new Date()) };
}
