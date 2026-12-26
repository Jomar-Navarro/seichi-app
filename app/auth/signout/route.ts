import { createClient } from "@/lib/supabase/server";
import { clearCurrencyCookie } from "@/lib/i18n/server";
import { logServerError } from "@/lib/errors";
import { revokeAllKeys, switchToNextAccount } from "@/lib/portachiavi-server";
import { revalidatePath } from "next/cache";
import { type NextRequest, NextResponse } from "next/server";

/**
 * L'uscita, con un indirizzo fisso (#301): quello di una server action cambia a
 * ogni deploy, questo no. La chiama `useSignOut()`, o il browser da sé quando «Esci»
 * si tocca prima dell'idratazione (#341): il rimando a `/sign` è per lui.
 *
 * Chiude tutti gli account di questo dispositivo (#292): la sessione attiva e ogni
 * chiave del portachiavi. Perché: è anche la strada di «Hai dimenticato il PIN?», e il
 * PIN li copre tutti. Con `?solo=questo` chiude l'attivo e passa al primo account che
 * risponde. Le sessioni sugli altri dispositivi le chiude `signOutOtherDevices()`.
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
	const onlyThis = req.nextUrl.searchParams.get("solo") === "questo";
	// Chi sta uscendo, letto finché la sessione c'è.
	const leavingId = onlyThis ? (await supabase.auth.getClaims()).data?.claims.sub : undefined;

	const { error } = await supabase.auth.signOut({ scope: "local" });
	if (error) logServerError("[uscita] sessione non revocata sul server:", error.message);
	// La valuta è dei dati di chi esce, non del dispositivo (#171).
	await clearCurrencyCookie();

	let destination = "/sign";
	if (onlyThis) destination = (await switchToNextAccount(supabase, leavingId)) ?? destination;
	else await revokeAllKeys();

	revalidatePath("/", "layout");
	return NextResponse.redirect(new URL(destination, req.url), {
		status: 302,
	});
}
