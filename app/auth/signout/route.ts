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
 * Chiude la sessione di questo dispositivo e basta (#292): le altre le chiude
 * `signOutOtherDevices()`, in Impostazioni.
 *
 * ⚠️ Con `local` un `error` non vuol dire «sei ancora dentro», come con `global`:
 * auth-js toglie la sessione dai cookie PRIMA della richiesta, e l'errore dice solo
 * che il server non l'ha revocata. Da qui si è usciti lo stesso, e rispondere di no
 * lascerebbe il PIN su un dispositivo senza sessione. Che i cookie se ne vadano
 * davvero lo prova `lib/signout-route.test.ts`, con l'auth-js vero: chi chiama
 * toglie il PIN sulla parola di questa risposta.
 */
export async function POST(req: NextRequest) {
	const supabase = await createClient();

	const { error } = await supabase.auth.signOut({ scope: "local" });
	if (error) logServerError("[uscita] sessione non revocata sul server:", error.message);
	// La valuta è dei dati di chi esce, non del dispositivo (#171).
	await clearCurrencyCookie();

	revalidatePath("/", "layout");
	return NextResponse.redirect(new URL("/sign", req.url), {
		status: 302,
	});
}
