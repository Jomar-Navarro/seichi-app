"use server";

import { redirect } from "next/navigation";
import { isAuthRetryableFetchError } from "@supabase/supabase-js";

import { createClient } from "@/lib/supabase/server";
import { clearCurrencyCookie, getDictionary, syncPreferencesFromProfile } from "@/lib/i18n/server";
import { fill } from "@/lib/i18n/format";
import { PASSWORD_MIN_LENGTH } from "@/lib/password";
import { SITE_URL } from "@/lib/site-url";
import { authErrorMessage, logServerError } from "@/lib/errors";
import { needsOnboarding, ONBOARDING_START } from "@/lib/onboarding";

export async function login(_prevState: { error: string }, formData: FormData) {
	const supabase = await createClient();

	const data = {
		email: formData.get("email") as string,
		password: formData.get("password") as string,
	};

	const { data: { user }, error } = await supabase.auth.signInWithPassword(data);

	if (error) {
		/*
		 * ⚠️ Non "credenziali errate" per ogni errore (#124): un servizio che non
		 * risponde, troppi tentativi e un'email non ancora confermata mandavano
		 * tutti a ridigitare una password giusta. Le credenziali sbagliate restano
		 * l'unico caso che lo dice.
		 */
		const t = await getDictionary();
		return {
			error: authErrorMessage("login", error, t, {
				wrongCredentials: t.auth.errors.wrongCredentials,
			}),
		};
	}

	if (user) {
		/*
		 * ⚠️ `maybeSingle()` e l'`error` letto: sono due domande diverse (#116).
		 * "La riga non c'è" (utente precedente al trigger, mai passato dall'
		 * onboarding) è un fatto, e porta a /start. "Non sono riuscito a leggerla"
		 * no: con `.single()` e l'errore ignorato un guasto passeggero finiva in
		 * `!profile?.currency` e mandava nell'onboarding un utente già configurato
		 * — la strada che fino alla #116 portava a cancellargli tutti i dati. Nel
		 * dubbio si entra nell'app, che rifà le proprie letture.
		 */
		const { data: profile, error: profileError } = await supabase
			.from("profiles")
			.select("currency, language")
			.eq("id", user.id)
			.maybeSingle();

		if (profileError) {
			logServerError("[login] lettura del profilo:", profileError.message);
			redirect("/");
		}

		// `language` viaggia con la query che c'era già per il gate dell'onboarding
		// (valuta NULL → /start; il layout di `(onboarding)` ne ha un altro, vedi lì):
		// è il momento in cui la preferenza salvata sul profilo diventa la lingua di
		// questa sessione, ed è ciò che la rende valida su un dispositivo nuovo.
		// Lo stesso per la valuta (#171).
		await syncPreferencesFromProfile(profile);
		if (needsOnboarding(profile)) {
			redirect(ONBOARDING_START);
		}
	}

	redirect("/");
}

export async function signup(
	_prevState: { error: string; emailSent: boolean; email: string },
	formData: FormData,
) {
	const supabase = await createClient();

	const email = formData.get("email") as string;
	const password = formData.get("password") as string;
	const confirmPassword = formData.get("confirm-password") as string;
	const privacy = formData.get("privacy");
	const t = await getDictionary();

	if (!privacy) {
		return { error: t.auth.errors.acceptTerms, emailSent: false, email: "" };
	}

	// La soglia arriva da PASSWORD_MIN_LENGTH: era scritta a mano sia nel
	// confronto sia nel messaggio, e le due potevano divergere in silenzio.
	if (password.length < PASSWORD_MIN_LENGTH) {
		return {
			error: fill(t.auth.errors.passwordTooShort, { n: PASSWORD_MIN_LENGTH }),
			emailSent: false,
			email: "",
		};
	}

	if (password !== confirmPassword) {
		return { error: t.auth.errors.passwordMismatch, emailSent: false, email: "" };
	}

	const { data, error } = await supabase.auth.signUp({
		email,
		password,
		options: {
			// Senza questo il link di conferma atterra sul Site URL, cioè "/", che
			// non scambia il `code`: l'utente finisce su /welcome senza sessione,
			// come se la conferma non fosse servita a niente. /callback lo scambia
			// e poi instrada a /start perché profiles.currency è ancora NULL.
			//
			// ⚠️ Quel "è ancora NULL" ha smesso di essere vero per cinque
			// settimane: dalla Fase 16 il trigger on_auth_user_created crea la
			// riga, e `currency` aveva `default 'EUR'` — quindi il gate di
			// /callback non scattava e chi confermava l'email (o entrava con
			// OAuth) saltava l'onboarding. Il default è stato rimosso dalla
			// migration 20260813; il commento torna a descrivere la realtà.
			emailRedirectTo: `${SITE_URL}/callback`,
			data: {
				name: formData.get("name") as string,
				surname: formData.get("surname") as string,
			},
		},
	});

	if (error) {
		// Il testo di GoTrue è in inglese e non si mostra (#124): vedi `authErrorMessage`.
		return {
			error: authErrorMessage("registrazione", error, t, {
				emailTaken: t.auth.errors.alreadyRegistered,
			}),
			emailSent: false,
			email: "",
		};
	}

	// Con la conferma email DISATTIVATA su Supabase, signUp restituisce già una
	// sessione: l'utente è loggato. Mostrargli "controlla la tua email" lo
	// lascerebbe fermo davanti a un messaggio per una mail che non arriverà mai.
	// Con la conferma attiva `session` è null e si passa al ramo successivo.
	if (data.session) {
		// Un account nuovo non ha una valuta: quella nel cookie è di chi usava il
		// dispositivo prima, se la sua sessione è scaduta senza «Esci». Il proxy
		// legge il profilo solo quando il cookie manca: col cookie di un altro non
		// si accorgerebbe che l'onboarding è da fare (#294).
		await clearCurrencyCookie();
		redirect(ONBOARDING_START);
	}

	return { error: "", emailSent: true, email };
}

/**
 * Rimanda il link di verifica a chi si è appena registrato (30g, «Controlla la
 * tua email»).
 *
 * ⚠️ **Senza il tetto di `consumeRateLimit()`, e non per dimenticanza.** Il
 * tetto conta per `auth.uid()` (`consume_rate_limit()` solleva `28000` senza
 * sessione) e scrive `rate_events.user_id`, che punta a un utente: chi chiede di
 * nuovo il link non ha una sessione, perché non ha ancora confermato. Metterlo
 * vorrebbe dire dare `execute` ad `anon` su una funzione `security definer`
 * (CLAUDE.md, «Dati, sicurezza, server», regola 2) o un contatore per indirizzo
 * fuori dallo schema: scelte da fare con Jomar, non qui. Intanto limitano
 * GoTrue (per utente, non più di un invio al minuto, e il tetto orario dell'SMTP
 * di Supabase) e il conto alla rovescia del client. Storia: `fase-30g-presentazione`.
 *
 * Risponde come il recupero password: sempre «inviato», salvo il guasto di
 * rete (`status === 0`). Dire un limite di frequenza direbbe «questo indirizzo
 * esiste», e farebbe del form un oracolo (vedi `requestPasswordReset`).
 */
export async function resendSignupLink(email: string): Promise<{ error: string } | { success: true }> {
	const supabase = await createClient();
	const address = typeof email === "string" ? email.trim().toLowerCase() : "";
	const t = await getDictionary();

	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) return { error: t.errors.invalidEmail };

	const { error } = await supabase.auth.resend({
		type: "signup",
		email: address,
		options: { emailRedirectTo: `${SITE_URL}/callback` },
	});

	if (error) {
		if (isAuthRetryableFetchError(error) && error.status === 0) {
			return { error: authErrorMessage("nuovo invio del link", error, t) };
		}
		logServerError("[nuovo invio del link]", error.code ?? "", error.message);
	}
	return { success: true };
}

export async function signInWithGoogle() {
	const supabase = await createClient();

	const { data } = await supabase.auth.signInWithOAuth({
		provider: "google",
		options: {
			queryParams: {
				access_type: "offline",
				prompt: "consent",
			},
			redirectTo: `${SITE_URL}/callback`,
		},
	});
	if (data.url) {
		redirect(data.url);
	}
}

export async function signInWithFacebook() {
	const supabase = await createClient();

	const { data } = await supabase.auth.signInWithOAuth({
		provider: "facebook",
		options: {
			redirectTo: `${SITE_URL}/callback`,
		},
	});
	if (data.url) {
		redirect(data.url);
	}
}
