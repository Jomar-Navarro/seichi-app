import { NextResponse } from "next/server";

// The client you created from the Server-Side Auth instructions
import { createClient } from "@/lib/supabase/server";
import { safeNext } from "@/lib/safe-redirect";
import {
	CURRENCY_COOKIE,
	CURRENCY_COOKIE_OPTIONS,
	isCurrency,
	LOCALE_COOKIE,
	LOCALE_COOKIE_OPTIONS,
	normalizeLocale,
	type Currency,
	type Locale,
} from "@/lib/i18n/config";
import { markRecoverySession } from "@/lib/recovery";
import { logServerError } from "@/lib/errors";
import { needsOnboarding, ONBOARDING_START } from "@/lib/onboarding";

const RESET_PATH = "/reimposta-password";

// LIMITE NOTO: qui arriva un `code` opaco, e uno scambio riuscito non dice nulla
// sul tipo di token. Emettere il marcatore di recupero in base al solo `next`
// significa che un login OAuth costruito a mano con `next=/reimposta-password`
// otterrebbe lo stesso marcatore, scavalcando la riautenticazione che protegge
// il cambio password.
//
// La chiusura pulita è far passare il recupero da /auth/confirm, dove
// `type=recovery` è esplicito — ma richiede un template email custom, che
// Supabase concede solo con SMTP personalizzato. Finché non c'è, si accetta
// questo residuo: l'attacco richiede accesso fisico a un dispositivo sbloccato
// più la costruzione manuale dell'URL di authorize.
export async function GET(request: Request) {
	const { searchParams, origin } = new URL(request.url);
	const code = searchParams.get("code");
	// `next` arriva dall'URL: accettiamo solo percorsi interni (no open redirect)
	let next = safeNext(searchParams.get("next"));

	if (code) {
		const supabase = await createClient();
		const { error } = await supabase.auth.exchangeCodeForSession(code);
		if (!error) {
			if (next === RESET_PATH) {
				await markRecoverySession();
			}

			// La lingua salvata sul profilo, da riversare nel cookie più sotto.
			let locale: Locale | null = null;
			// E la valuta (#171): `undefined` = non letta, il cookie non si tocca;
			// `null` = onboarding da fare, il cookie di chi c'era prima si toglie.
			let currency: Currency | null | undefined;

			// Redirect new users (no onboarding completed) to /start
			if (next === "/") {
				const { data: { user } } = await supabase.auth.getUser();
				if (user) {
					const { data: profile, error: profileError } = await supabase
						.from("profiles")
						.select("currency, language")
						.eq("id", user.id)
						.maybeSingle();
					// La lingua viaggia con la query che decide se l'onboarding va
					// FATTO — la stessa di `login` in sign/action.ts, e NON quella
					// del layout di `(onboarding)`, che decide se si può ancora fare
					// (vedi lì perché le due regole differiscono). Nessun viaggio in
					// più al database. È il ramo di ogni accesso vero — conferma email e
					// OAuth arrivano entrambi con next="/" — mentre il recupero
					// password, che non passa di qui, è un flusso di transito in cui
					// la lingua non va toccata.
					//
					// ⚠️ Su una lettura fallita `next` resta "/": un guasto non è
					// "onboarding da fare" (#116, vedi `login` in sign/action.ts).
					// "La riga non c'è" invece sì, ed è ciò che `maybeSingle()`
					// distingue da un errore.
					if (profileError) {
						logServerError("[callback] lettura del profilo:", profileError.message);
					} else {
						locale = normalizeLocale(profile?.language);
						currency = isCurrency(profile?.currency) ? profile.currency : null;
						if (needsOnboarding(profile)) {
							next = ONBOARDING_START;
						}
					}
				}
			}

			const forwardedHost = request.headers.get("x-forwarded-host");
			const isLocalEnv = process.env.NODE_ENV === "development";
			const destination = isLocalEnv
				? `${origin}${next}`
				: forwardedHost
					? `https://${forwardedHost}${next}`
					: `${origin}${next}`;

			const response = NextResponse.redirect(destination);
			// Il cookie si scrive sulla RISPOSTA, non con `cookies()`: qui la
			// risposta è costruita a mano, ed è l'unico oggetto su cui gli header
			// finiscono di sicuro.
			if (locale) {
				response.cookies.set(LOCALE_COOKIE, locale, LOCALE_COOKIE_OPTIONS);
			}
			// Stessa regola di `syncPreferencesFromProfile()`, sulla risposta.
			if (currency) response.cookies.set(CURRENCY_COOKIE, currency, CURRENCY_COOKIE_OPTIONS);
			else if (currency === null) response.cookies.delete(CURRENCY_COOKIE);
			return response;
		}
	}

	// return the user to an error page with instructions
	return NextResponse.redirect(`${origin}/auth/auth-code-error`);
}
