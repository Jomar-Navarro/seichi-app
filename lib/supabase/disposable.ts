import { createClient } from "@supabase/supabase-js";

/**
 * Un client senza cookie, per rinnovare o provare una sessione che non è quella attiva (#292).
 *
 * ⚠️ Mai quello dei cookie: se GoTrue rifiuta il rinnovo e il token d'accesso dell'attivo è
 * scaduto, auth-js toglie la sessione che trova, cioè quella sbagliata.
 */
export function createDisposableClient() {
	return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
		auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
	});
}
