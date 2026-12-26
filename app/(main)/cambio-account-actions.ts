"use server";

import { revalidatePath } from "next/cache";
import { AuthSessionMissingError, type AuthError } from "@supabase/supabase-js";
import { requireUser } from "@/lib/auth";
import { authErrorMessage, logServerError } from "@/lib/errors";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { isEnded, isFull, removeKey } from "@/lib/portachiavi";
import { activate, readKeys, renewKey, revoke, writeKeys, type Previous } from "@/lib/portachiavi-server";
import { createDisposableClient } from "@/lib/supabase/disposable";

/*
 * Il cambio account (#292). Qui solo funzioni async esportate: ognuna è raggiungibile con una POST,
 * e si autentica da sé. Nessun token torna al client. La navigazione piena a `next` la fa lui.
 */

export type SwitchResult = { success: true; next: string } | { error: string; expired?: true; email?: string };
export type ForgetResult = { success: true } | { error: string };

/** Chi è attivo adesso, col refresh token ATTUALE: va letto prima di toccare la sessione. */
async function whoAmI() {
	const { supabase, user, t } = await requireUser();
	const {
		data: { session },
	} = await supabase.auth.getSession();
	const previous: Previous | null =
		user && session
			? { userId: user.id, email: user.email, refreshToken: session.refresh_token, accessToken: session.access_token }
			: null;
	return { supabase, user, t, previous };
}

/** Sessione finita e servizio che non risponde sono due cause, e due frasi. */
function failure(error: AuthError, email: string, t: Dictionary): SwitchResult {
	if (isEnded(error)) return { error: t.accountSwitch.sessionExpired, expired: true, email };
	return { error: authErrorMessage("cambio account", error, t) };
}

export async function switchAccount(userId: string): Promise<SwitchResult> {
	const { supabase, user, t, previous } = await whoAmI();
	if (!user) return { error: t.errors.notAuthenticated };
	// Il secondo tocco, o due schede: la chiave non c'è più perché è già l'account attivo.
	if (userId === user.id) return { success: true, next: "/" };

	const key = (await readKeys()).find((item) => item.userId === userId);
	if (!key) return { error: t.accountSwitch.notOnDevice };

	const renewed = await renewKey(key);
	if ("error" in renewed) return failure(renewed.error, key.email, t);
	const result = await activate(supabase, renewed.session, previous);
	if ("error" in result) return failure(result.error, key.email, t);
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
	const result = await activate(supabase, data.session, previous);
	if ("error" in result) {
		await discard();
		return failure(result.error, email, t);
	}
	// Dopo, non prima: se il passaggio fallisce la chiave di prima deve valere ancora.
	if (old) {
		const failed = await revoke(old.refreshToken);
		if (failed) logServerError("[cambio account] chiave sostituita non revocata:", failed.message);
	}
	return { success: true, next: result.next };
}

export async function forgetAccount(userId: string): Promise<ForgetResult> {
	const { user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const key = (await readKeys()).find((item) => item.userId === userId);
	if (!key) return { error: t.accountSwitch.notOnDevice };

	// Dimenticare non basta: la sessione va chiusa sul server, o la chiave si tiene.
	const renewed = await renewKey(key);
	if ("error" in renewed) {
		if (!isEnded(renewed.error)) return { error: authErrorMessage("cambio account: rimozione", renewed.error, t) };
	} else {
		const { error } = await renewed.client.auth.signOut({ scope: "local" });
		if (error) return { error: authErrorMessage("cambio account: rimozione", error, t) };
		await writeKeys(removeKey(await readKeys(), renewed.session.user.id));
	}

	revalidatePath("/", "layout");
	return { success: true };
}
