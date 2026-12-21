import { createServerClient } from "@supabase/ssr";
import type { AppDatabase } from "@/types/database-app";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { CURRENCY_COOKIE, CURRENCY_COOKIE_OPTIONS, isCurrency } from "@/lib/i18n/config";
import { logServerError } from "@/lib/errors";
import { gateAppliesTo, needsOnboarding, ONBOARDING_START } from "@/lib/onboarding";

/**
 * Percorsi raggiungibili senza sessione. Il recupero password ci deve stare:
 * chi ha dimenticato la password è per definizione sloggato, e senza questa
 * voce il link ricevuto via email finirebbe su /welcome.
 */
const PUBLIC_PATHS = [
	"/auth",
	"/sign",
	"/callback",
	"/welcome",
	"/error",
	"/recupera-password",
	"/reimposta-password",
	// Il link di conferma cambio email può essere aperto da un browser dove non
	// c'è sessione (client di posta, altro dispositivo)
	"/email-confermata",
	// Fase 25 — fallback offline: il service worker può servirla a chiunque,
	// autenticato o no, quando la rete manca. Senza questa voce un utente
	// sloggato che apre l'app offline verrebbe rimandato su /welcome — e
	// PEGGIO, il service worker la precacherebbe DAVVERO come /welcome
	// all'installazione (fetch() segue i redirect di default), spedendo
	// chiunque vada offline sulla schermata di login invece che su un
	// messaggio onesto. Vedi anche il matcher in proxy.ts per le rotte PWA
	// che non passano proprio da qui (manifest, icone, service worker).
	"/~offline",
	// Fase 30 (#241) — il catalogo dei pezzi della v2, che non legge né scrive
	// dati: pubblico perché lo si guardi senza un account, per gli screenshot.
	// Solo in `next dev`, l'unico ambiente in cui la pagina esiste
	// (`app/pezzi/page.tsx` risponde 404 altrove): in produzione il prefisso
	// non è pubblico, così una rotta futura che cominci per `/pezzi` non lo
	// diventa per sbaglio.
	...(process.env.NODE_ENV === "development" ? ["/pezzi"] : []),
];

export async function updateSession(request: NextRequest) {
	let supabaseResponse = NextResponse.next({
		request,
	});

	/*
	 * Gli header che `@supabase/ssr` impone accanto ai cookie di sessione:
	 * `Cache-Control: private, no-cache, no-store, must-revalidate, max-age=0`,
	 * `Expires: 0`, `Pragma: no-cache`.
	 *
	 * ⚠️ Vanno TENUTI DA PARTE, non solo applicati a `supabaseResponse`. La
	 * documentazione della libreria è esplicita sul perché: *"Responses that set
	 * auth cookies must not be cached by CDNs or reverse proxies, otherwise one
	 * user's session token can be served to a different user."* Il ramo di
	 * redirect qui sotto costruisce una risposta NUOVA, e prima copiava solo i
	 * cookie: usciva un 307 con dei token di sessione in `Set-Cookie` e nessuna
	 * direttiva di cache — esattamente la forma che la libreria dice di non
	 * produrre mai.
	 */
	let authHeaders: Record<string, string> = {};

	// With Fluid compute, don't put this client in a global environment
	// variable. Always create a new one on each request.
	const supabase = createServerClient<AppDatabase>(
		process.env.NEXT_PUBLIC_SUPABASE_URL!,
		process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
		{
			cookies: {
				getAll() {
					return request.cookies.getAll();
				},
				setAll(cookiesToSet, headers) {
					cookiesToSet.forEach(({ name, value }) =>
						request.cookies.set(name, value),
					);
					supabaseResponse = NextResponse.next({
						request,
					});
					cookiesToSet.forEach(({ name, value, options }) =>
						supabaseResponse.cookies.set(name, value, options),
					);
					authHeaders = { ...authHeaders, ...headers };
					Object.entries(headers).forEach(([key, value]) =>
						supabaseResponse.headers.set(key, value),
					);
				},
			},
		},
	);

	// Do not run code between createServerClient and
	// supabase.auth.getClaims(). A simple mistake could make it very hard to debug
	// issues with users being randomly logged out.

	// IMPORTANT: If you remove getClaims() and you use server-side rendering
	// with the Supabase client, your users may be randomly logged out.
	const { data, error } = await supabase.auth.getClaims();

	/*
	 * ⚠️ **Un guasto di rete non è un logout, e qui la differenza si vedeva.**
	 *
	 * L'`error` veniva scartato, quindi un JWKS irraggiungibile o un GoTrue lento
	 * finivano nello stesso cesto di "token non valido": l'utente, con una
	 * sessione perfettamente buona, veniva spedito su /welcome. Un redirect è una
	 * **affermazione** — dice "non sei autenticato" — e lì era falsa.
	 *
	 * Su un guasto passeggero si lascia passare la richiesta. Non è un buco:
	 * il proxy è una comodità di navigazione, NON il perimetro di sicurezza.
	 * Quello sono la RLS sul database e il controllo che ogni pagina e ogni
	 * action rifanno per conto proprio — necessario comunque, perché una server
	 * action è raggiungibile con una POST diretta. A valle `getSessionUser()`
	 * incontrerà lo stesso guasto e solleverà, quindi si vede una pagina di
	 * errore: sgradevole ma **vera e ricaricabile**, invece di un logout che
	 * mente e costringe a ridigitare le credenziali.
	 */
	if (error && isAuthRetryableFetchError(error)) {
		logServerError("[proxy] getClaims non raggiungibile:", error.message);
		return supabaseResponse;
	}

	/*
	 * Un redirect porta con sé i cookie di sessione e le loro direttive di cache:
	 * il perché di ognuno dei due è nel ramo di /welcome, qui sotto.
	 */
	const redirectTo = (url: URL) => {
		const redirect = NextResponse.redirect(url);
		supabaseResponse.cookies.getAll().forEach((cookie) => {
			redirect.cookies.set(cookie);
		});
		Object.entries(authHeaders).forEach(([key, value]) => {
			redirect.headers.set(key, value);
		});
		return redirect;
	};

	const user = data?.claims;

	const isPublic = PUBLIC_PATHS.some((path) => request.nextUrl.pathname.startsWith(path));

	if (!user && !isPublic) {
		const url = request.nextUrl.clone();
		url.pathname = "/welcome";

		/*
		 * ⚠️ I cookie di `supabaseResponse` vanno RICOPIATI, non abbandonati —
		 * ma il motivo NON è quello che diceva la versione precedente di questo
		 * commento, e vale la pena scriverlo giusto perché la differenza cambia
		 * il giudizio su cosa fa questo blocco.
		 *
		 * Il commento vecchio parlava di "salvare la rotazione". **Quella non
		 * passa quasi mai di qui**: se il refresh riesce, `getClaims()` torna le
		 * claims, `user` è valorizzato e la funzione esce dall'altro ramo. E
		 * sosteneva che un redirect nudo "cancellasse il cookie buono": un
		 * `NextResponse.redirect()` senza `Set-Cookie` non cancella nulla — non
		 * ha alcun header con cui farlo.
		 *
		 * Ciò che davvero arriva qui è l'opposto: il refresh è FALLITO, auth-js
		 * ha dismesso la sessione e `setAll` ha scritto delle CANCELLAZIONI.
		 * Inoltrarle è la cosa giusta — il token è morto, e ripulire impedisce al
		 * browser di ripresentarlo a ogni richiesta successiva. Abbandonarle
		 * lasciava cookie zombie che facevano ritentare un refresh destinato a
		 * fallire per sempre.
		 *
		 * ⚠️ Il rischio residuo, dichiarato: sotto concorrenza una richiesta che
		 * perde la corsa potrebbe cancellare i cookie buoni appena scritti da una
		 * sorella. È mitigato **da GoTrue, non da questo codice** — il
		 * *refresh token reuse interval* (10 secondi di default) fa sì che le
		 * richieste parallele con lo stesso refresh token ricevano tutte la
		 * STESSA sessione nuova invece di un errore: esiste esattamente per il
		 * burst di prefetch dell'hard refresh. Oltre quella finestra un
		 * fallimento significa che il token è morto davvero, e allora cancellare
		 * è corretto. Se un giorno quell'intervallo venisse portato a 0 nelle
		 * impostazioni Auth del progetto, questo blocco va rivisto.
		 *
		 * I cookie senza le loro direttive di cache sono la metà pericolosa del
		 * travaso: una risposta con `Set-Cookie` di sessione e nessun `no-store`
		 * è memorizzabile da un CDN, e il token finirebbe a un altro utente.
		 */
		return redirectTo(url);
	}

	/*
	 * La valuta che manca (#171). Ogni importo la legge dal cookie, che scrivono
	 * il login e le action delle preferenze; ma un utente può essere autenticato
	 * senza averlo — chi era già dentro quando il cookie è nato, o chi l'ha
	 * cancellato. Il ripiego di `getCurrency()` scriverebbe allora € a chi ha
	 * scelto $: un numero col simbolo sbagliato è un'affermazione falsa.
	 *
	 * Qui la si ricava dal profilo, UNA volta per dispositivo: dalla richiesta
	 * dopo il cookie c'è, e questo ramo non parte più. Si scrive anche sulla
	 * richiesta, perché il render di QUESTA pagina la veda già.
	 *
	 * Un profilo senza valuta è un onboarding mai cominciato, e la stessa lettura
	 * lo dice già (#294): chi apre una pagina dell'app va a `/start`. Prima ci
	 * mandava solo il login, e chi usciva da lì a metà girava per l'app senza una
	 * valuta, senza un conto e senza una strada per tornare. Quali richieste, lo
	 * decide `gateAppliesTo()`.
	 *
	 * ⚠️ Una lettura FALLITA invece lascia passare: un rimando direbbe «non hai
	 * finito» a chi ha finito, la strada della #116.
	 *
	 * Il costo dichiarato: durante l'onboarding OGNI richiesta autenticata paga
	 * questa lettura — pagine, prefetch RSC e server action — finché
	 * `savePreferences()` non scrive il cookie. Una volta nella vita
	 * dell'account, e per poche pagine. Limitarla alle sole navigazioni di
	 * documento lascerebbe un prefetch RSC renderizzato col ripiego, e la cache
	 * del router lo riuserebbe: il simbolo sbagliato tornerebbe a schermo.
	 */
	if (user && !isCurrency(request.cookies.get(CURRENCY_COOKIE)?.value)) {
		const { data: profile, error: profileError } = await supabase
			.from("profiles")
			.select("currency")
			.eq("id", user.sub)
			.maybeSingle();
		if (profileError) logServerError("[proxy] valuta dal profilo:", profileError.message);
		else if (needsOnboarding(profile) && !isPublic && gateAppliesTo(request.method, request.nextUrl.pathname)) {
			const url = request.nextUrl.clone();
			url.pathname = ONBOARDING_START;
			url.search = "";
			return redirectTo(url);
		}
		const currency = profile?.currency;
		if (isCurrency(currency)) {
			request.cookies.set(CURRENCY_COOKIE, currency);
			// La risposta nuova segue le quattro regole qui sotto: la richiesta
			// passata, i cookie di sessione ricopiati, le loro direttive di cache.
			const healed = NextResponse.next({ request });
			supabaseResponse.cookies.getAll().forEach((cookie) => healed.cookies.set(cookie));
			Object.entries(authHeaders).forEach(([key, value]) => healed.headers.set(key, value));
			healed.cookies.set(CURRENCY_COOKIE, currency, CURRENCY_COOKIE_OPTIONS);
			return healed;
		}
	}

	// IMPORTANT: You *must* return the supabaseResponse object as it is. If you're
	// creating a new response object with NextResponse.next() make sure to:
	// 1. Pass the request in it, like so:
	//    const myNewResponse = NextResponse.next({ request })
	// 2. Copy over the cookies, like so:
	//    myNewResponse.cookies.setAll(supabaseResponse.cookies.getAll())
	// 3. Change the myNewResponse object to fit your needs, but avoid changing
	//    the cookies!
	// 4. Finally:
	//    return myNewResponse
	// If this is not done, you may be causing the browser and server to go out
	// of sync and terminate the user's session prematurely!

	return supabaseResponse;
}
