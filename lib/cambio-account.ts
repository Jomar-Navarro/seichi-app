import { AuthSessionMissingError, type AuthError } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { authErrorMessage, logServerError } from "@/lib/errors";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { isEnded, isFull } from "@/lib/portachiavi";
import { activate, readKeys, readLabel, renewKey, revoke, type Previous } from "@/lib/portachiavi-server";
import { createDisposableClient } from "@/lib/supabase/disposable";

/*
 * Passare a un altro account (#292). Li chiama la route `/auth/cambio`, il perché è lì. Ognuna si
 * autentica da sé, e nessun token torna al client. La navigazione piena a `next` la fa lui.
 */

/** `expired`: la sessione è finita, e per rientrare serve la password. */
export type SwitchResult = { success: true; next: string } | { error: string; expired?: true };

/** Chi è attivo adesso, col refresh token ATTUALE: va letto prima di toccare la sessione. */
async function whoAmI() {
	const { supabase, user, t } = await requireUser();
	const {
		data: { session },
	} = await supabase.auth.getSession();
	const identities = session?.user.identities ?? [];
	const previous: Previous | null =
		user && session
			? {
					userId: user.id,
					email: user.email,
					refreshToken: session.refresh_token,
					accessToken: session.access_token,
					// Un elenco che manca non dice niente: allora si chiede la password, come a tutti.
					...(identities.length > 0 && identities.every((i) => i.provider !== "email") && { oauth: 1 as const }),
				}
			: null;
	return { supabase, user, t, previous };
}

/** Sessione finita e servizio che non risponde sono due cause, e due frasi. */
function failure(error: AuthError, t: Dictionary): SwitchResult {
	if (isEnded(error)) return { error: t.accountSwitch.sessionExpired, expired: true };
	return { error: authErrorMessage("cambio account", error, t) };
}

export async function switchAccount(userId: string): Promise<SwitchResult> {
	const { supabase, user, t, previous } = await whoAmI();
	if (!user) return { error: t.errors.notAuthenticated };
	// Il secondo tocco, o due schede: la chiave non c'è più perché è già l'account attivo.
	if (userId === user.id) return { success: true, next: "/" };

	const key = (await readKeys()).find((item) => item.userId === userId);
	// Tolta da un'altra scheda, o finita al tentativo di prima: si rientra con la password.
	if (!key) return { error: t.accountSwitch.sessionExpired, expired: true };

	const [renewed, label] = await Promise.all([renewKey(key), readLabel(supabase, user.id)]);
	if ("error" in renewed) return failure(renewed.error, t);
	const result = await activate(supabase, renewed.session, previous && { ...previous, ...label });
	if ("error" in result) return failure(result.error, t);
	return { success: true, next: result.next };
}

export async function addAccount(email: string, password: string): Promise<SwitchResult> {
	const { supabase, user, t, previous } = await whoAmI();
	if (!user) return { error: t.errors.notAuthenticated };
	const keys = await readKeys();
	if (isFull(keys, user.id)) return { error: t.accountSwitch.tooMany };

	// Col client usa e getta un accesso sbagliato lascia tutto com'era.
	const client = createDisposableClient();
	const { data, error } = await client.auth.signInWithPassword({ email, password });
	if (error || !data.session) {
		return {
			error: authErrorMessage("cambio account: accesso", error ?? new AuthSessionMissingError(), t, {
				wrongCredentials: t.auth.errors.wrongCredentials,
			}),
		};
	}

	/** La sessione appena nata che non si userà. */
	const discard = async () => {
		const { error: discardError } = await client.auth.signOut({ scope: "local" });
		if (discardError) logServerError("[cambio account] sessione di troppo non chiusa:", discardError.message);
	};

	if (data.user.id === user.id) {
		await discard();
		return { error: t.accountSwitch.alreadyActive };
	}

	const old = keys.find((key) => key.userId === data.user.id);
	const result = await activate(supabase, data.session, previous && { ...previous, ...(await readLabel(supabase, user.id)) });
	if ("error" in result) {
		await discard();
		return failure(result.error, t);
	}
	// Dopo, non prima: se il passaggio fallisce la chiave di prima deve valere ancora.
	if (old) {
		const failed = await revoke(old.refreshToken);
		if (failed) logServerError("[cambio account] chiave sostituita non revocata:", failed.message);
	}
	return { success: true, next: result.next };
}
