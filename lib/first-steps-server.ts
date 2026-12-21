import { createClient } from "@/lib/supabase/server";
import { getFirstStepsVisibility } from "@/lib/account";
import { firstStepsFromRow, type FirstStepsState } from "@/lib/first-steps";
import { logServerError } from "@/lib/errors";
import { hasNoCategories, ONBOARDING_CATEGORY_TYPES } from "@/lib/onboarding";

/**
 * Lo stato della card «Primi passi» per la home (#163), o `null` se la card
 * non va mostrata.
 *
 * ⚠️ La RPC parte SOLO se la card è aperta: la home ha già pagato per le sue
 * richieste (storia: costo-richieste-supabase), e a card chiusa resta a sette.
 * Lo stato di chiusura arriva dalla lettura del profilo che la home fa
 * comunque (`cache()`), quindi saperlo non costa niente.
 *
 * Dalla #294 conta anche le categorie, per invitare chi si è fermato prima di
 * sceglierle: una richiesta in più accanto alla RPC, anche lei solo a card
 * aperta. Se il conteggio fallisce la card resta e l'invito non c'è: dire
 * «mancano le categorie» a chi le ha sarebbe falso.
 *
 * ⚠️ `null` anche su un guasto, mai le voci a «non fatto». Una lettura fallita
 * trasformata in «crea un obiettivo» inviterebbe a rifare ciò che esiste già:
 * il difetto della #124 (una lettura fallita non è uno stato vuoto). E non è un
 * `LoadError`: la card è un aiuto facoltativo, non il contenuto della pagina.
 *
 * Non solleva mai: la home la avvia PRIMA di aspettare le sue letture, e una
 * promise che rifiuta senza che nessuno la aspetti (la home può fermarsi su un
 * `LoadError` o un `redirect`) sarebbe un rifiuto non gestito.
 */
export async function loadFirstSteps(): Promise<FirstStepsState | null> {
	try {
		if ((await getFirstStepsVisibility()) !== "open") return null;

		const supabase = await createClient();
		const [{ data, error }, categories] = await Promise.all([
			supabase.rpc("first_steps").single(),
			// Senza filtro sull'utente: lo mette la RLS, come per la RPC.
			supabase
				.from("categories")
				.select("id", { count: "exact", head: true })
				.in("type", ONBOARDING_CATEGORY_TYPES),
		]);
		if (error) {
			logServerError("[home] first_steps:", error.message);
			return null;
		}
		if (categories.error) logServerError("[home] conteggio categorie:", categories.error.message);
		return firstStepsFromRow(data, categories.count !== null && hasNoCategories(categories.count));
	} catch (error) {
		logServerError("[home] primi passi:", error);
		return null;
	}
}
