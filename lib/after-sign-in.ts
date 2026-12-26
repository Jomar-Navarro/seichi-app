import { syncPreferencesFromProfile } from "@/lib/i18n/server";
import { logServerError } from "@/lib/errors";
import { needsOnboarding, ONBOARDING_START } from "@/lib/onboarding";
import type { SupabaseServerClient } from "@/lib/supabase/server";

/**
 * Il «dopo il login», per login, `/callback` e cambio account: allinea i cookie di lingua e valuta
 * al profilo, e dice dove andare. Scrive cookie: solo da un'action o da un route handler.
 *
 * ⚠️ `maybeSingle()` e l'`error` letto: sono due domande diverse (#116). "La riga non c'è" (utente
 * precedente al trigger, mai passato dall'onboarding) è un fatto, e porta a /start. "Non sono
 * riuscito a leggerla" no: con `.single()` e l'errore ignorato un guasto passeggero finiva in
 * `!profile?.currency` e mandava nell'onboarding un utente già configurato — la strada che fino
 * alla #116 portava a cancellargli tutti i dati. Nel dubbio si entra nell'app, che rifà le proprie
 * letture, e i cookie non si toccano.
 *
 * `language` viaggia con la query del gate dell'onboarding (valuta NULL → /start; il layout di
 * `(onboarding)` ne ha un altro, vedi lì): è il momento in cui la preferenza salvata sul profilo
 * diventa la lingua di questa sessione, e la rende valida su un dispositivo nuovo. Lo stesso per
 * la valuta (#171).
 */
export async function afterSignIn(supabase: SupabaseServerClient, userId: string, scope: string): Promise<string> {
	const { data: profile, error } = await supabase
		.from("profiles")
		.select("currency, language")
		.eq("id", userId)
		.maybeSingle();

	if (error) {
		logServerError(`[${scope}] lettura del profilo:`, error.message);
		return "/";
	}

	await syncPreferencesFromProfile(profile);
	return needsOnboarding(profile) ? ONBOARDING_START : "/";
}
