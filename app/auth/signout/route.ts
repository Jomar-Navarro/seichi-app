import { createClient } from "@/lib/supabase/server";
import { clearCurrencyCookie } from "@/lib/i18n/server";
import { logServerError } from "@/lib/errors";
import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

/**
 * L'uscita, con un indirizzo fisso (#301): quello di una server action cambia a
 * ogni deploy, questo no. La chiama `useSignOut()`, o il browser da sé quando «Esci»
 * si tocca prima dell'idratazione (#341): il rimando a `/sign` è per lui.
 *
 * ⚠️ Deve dire se è riuscita, perché chi chiama toglie il PIN solo allora. Se
 * `signOut()` restituisce `error` (il servizio non risponde) la sessione resta
 * nei cookie, e la risposta è un 503. Di suo auth-js considera già usciti i
 * 401, 403 e 404 e la sessione mancante. Si chiama senza guardare prima le
 * claims: con il token scaduto e il servizio giù sarebbero vuote, e sembrerebbe
 * che non ci fosse nessuno da far uscire.
 */
export async function POST(req: NextRequest) {
	const supabase = await createClient();

	const { error } = await supabase.auth.signOut();
	if (error) {
		logServerError("[uscita] signOut:", error.message);
		return new NextResponse(null, { status: 503 });
	}
	// La valuta è dei dati di chi esce, non del dispositivo (#171).
	await clearCurrencyCookie();

	revalidatePath("/", "layout");
	return NextResponse.redirect(new URL("/sign", req.url), {
		status: 302,
	});
}
