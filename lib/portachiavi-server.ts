import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { AuthSessionMissingError, isAuthRetryableFetchError, type AuthError, type Session } from "@supabase/supabase-js";
import { ACCOUNT_COOKIE } from "@/lib/accounts";
import { activeUserId } from "@/lib/active-user";
import { afterSignIn } from "@/lib/after-sign-in";
import { logServerError } from "@/lib/errors";
import { clearCurrencyCookie } from "@/lib/i18n/server";
import {
	isEnded,
	KEYRING_COOKIE,
	KEYRING_COOKIE_OPTIONS,
	MAX_ACCOUNTS,
	parseKeyring,
	publicAccounts,
	putFirst,
	removeKey,
	toLabel,
	type Chiave,
	type Etichetta,
	type DeviceAccounts,
} from "@/lib/portachiavi";
import { clearRecoverySession } from "@/lib/recovery";
import { createDisposableClient } from "@/lib/supabase/disposable";
import type { SupabaseServerClient } from "@/lib/supabase/server";

/*
 * Il portachiavi dal lato della richiesta (#292). Fuori da un file `"use server"`: là ogni funzione
 * esportata sarebbe una POST, e `activate()` accetta una sessione qualsiasi.
 */

/** Quanto l'uscita aspetta le revoche: chi la chiama si arrende dopo 10 secondi. */
const REVOKE_TIMEOUT_MS = 4000;
/** E il passaggio al prossimo account: a servizio giù auth-js ritenterebbe per mezzo minuto. */
const NEXT_TIMEOUT_MS = 6000;

export async function readKeys(): Promise<Chiave[]> {
	return parseKeyring((await cookies()).get(KEYRING_COOKIE)?.value);
}

/**
 * Gli altri account, per l'elenco a schermo. Senza rete: chi è attivo lo dice il cookie di sessione, e
 * serve solo a non mostrarlo due volte, se ne fosse rimasta una chiave.
 */
export async function readDeviceAccounts(): Promise<DeviceAccounts> {
	const store = await cookies();
	const jar = store.getAll().map(({ name, value }) => `${name}=${value}`).join("; ");
	const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
	const others = publicAccounts(await readKeys(), activeUserId(jar, url), url);
	return { others, full: others.length >= MAX_ACCOUNTS - 1 };
}

/** Come si chiama chi si sta mettendo da parte. Se non si legge resta l'email, e il cambio va avanti. */
export async function readLabel(supabase: SupabaseServerClient, userId: string): Promise<Etichetta> {
	const { data, error } = await supabase.from("profiles").select("full_name, avatar_url").eq("id", userId).maybeSingle();
	if (error) logServerError("[cambio account] etichetta:", error.message);
	return toLabel(data?.full_name, data?.avatar_url);
}

export async function writeKeys(keys: Chiave[]) {
	const store = await cookies();
	if (keys.length) store.set(KEYRING_COOKIE, JSON.stringify(keys), KEYRING_COOKIE_OPTIONS);
	else store.delete(KEYRING_COOKIE);
}

type Refreshed = { client: ReturnType<typeof createDisposableClient>; session: Session } | { error: AuthError };

async function refresh(refreshToken: string): Promise<Refreshed> {
	const client = createDisposableClient();
	const { data, error } = await client.auth.refreshSession({ refresh_token: refreshToken });
	if (error || !data.session) return { error: error ?? new AuthSessionMissingError() };
	return { client, session: data.session };
}

/**
 * Rinnova una chiave. Il refresh token si usa una volta sola (riusato, GoTrue chiude la sessione):
 * quello nuovo va nel cookie subito, prima di qualunque altro passo che possa fallire. Una sessione
 * finita si toglie; con ogni altro errore la chiave resta.
 */
export async function renewKey(key: Chiave) {
	const renewed = await refresh(key.refreshToken);
	if ("error" in renewed) {
		if (isEnded(renewed.error)) await writeKeys(removeKey(await readKeys(), key.userId));
		return renewed;
	}
	// Ci si fida di GoTrue, non dell'etichetta nel cookie.
	const { user, refresh_token } = renewed.session;
	const { name, avatar, oauth } = user.id === key.userId ? key : {};
	await writeKeys(
		putFirst(removeKey(await readKeys(), key.userId), {
			name,
			avatar,
			oauth,
			userId: user.id,
			email: user.email ?? "",
			refreshToken: refresh_token,
		}),
	);
	return renewed;
}

/** Chiude sul server la sessione di una chiave. `null`: chiusa, adesso o già prima. */
export async function revoke(refreshToken: string): Promise<AuthError | null> {
	const renewed = await refresh(refreshToken);
	if ("error" in renewed) return isEnded(renewed.error) ? null : renewed.error;
	const { error } = await renewed.client.auth.signOut({ scope: "local" });
	return error;
}

/** L'account che si sta lasciando. Il token d'accesso serve a rimetterlo al suo posto. */
export type Previous = Chiave & { accessToken: string };

/**
 * L'unico punto che mette attiva una sessione: cookie di Supabase, portachiavi, ciò che era
 * dell'account di prima, lingua e valuta.
 */
export async function activate(
	supabase: SupabaseServerClient,
	session: Session,
	previous: Previous | null,
): Promise<{ next: string } | { error: AuthError }> {
	const { data, error } = await supabase.auth.setSession(session);
	if (error || !data.user) {
		const cause = error ?? new AuthSessionMissingError();
		if (isEnded(cause)) await writeKeys(removeKey(await readKeys(), session.user.id));
		// Se GoTrue risponde `session_not_found`, auth-js toglie la sessione che c'era: la si rimette.
		if (previous && !(await supabase.auth.getSession()).data.session) {
			await supabase.auth.setSession({ access_token: previous.accessToken, refresh_token: previous.refreshToken });
		}
		return { error: cause };
	}

	const userId = data.user.id;
	let keys = removeKey(await readKeys(), userId);
	if (previous && previous.userId !== userId) keys = putFirst(keys, previous);
	await writeKeys(keys);

	// Il conto guardato, il recupero della password e la valuta erano dell'account di prima.
	(await cookies()).delete(ACCOUNT_COOKIE);
	await clearRecoverySession();
	await clearCurrencyCookie();
	const next = await afterSignIn(supabase, userId, "cambio account");
	revalidatePath("/", "layout");
	return { next };
}

/** Il servizio non risponde o rifiuta per troppi tentativi: con le altre chiavi farebbe lo stesso. */
const isServiceDown = (error: AuthError) => isAuthRetryableFetchError(error) || error.status === 429;

/**
 * Passa al primo account del portachiavi che risponde, dopo che l'attivo è uscito. Torna dove
 * andare, o `null` se non ce n'è o non risponde in tempo: chi è uscito deve saperlo comunque.
 */
export async function switchToNextAccount(supabase: SupabaseServerClient, leavingId?: string): Promise<string | null> {
	let timer: ReturnType<typeof setTimeout> | undefined;
	const deadline = new AbortController();
	const tooLate = new Promise<null>((resolve) => {
		timer = setTimeout(() => {
			deadline.abort();
			resolve(null);
		}, NEXT_TIMEOUT_MS);
	});
	return Promise.race([firstToAnswer(supabase, deadline.signal, leavingId), tooLate]).finally(() => clearTimeout(timer));
}

async function firstToAnswer(supabase: SupabaseServerClient, deadline: AbortSignal, leavingId?: string): Promise<string | null> {
	// Una chiave rimasta di chi sta uscendo lo farebbe rientrare.
	const stale = (await readKeys()).find((key) => key.userId === leavingId);
	if (stale) {
		await writeKeys(removeKey(await readKeys(), stale.userId));
		const failed = await revoke(stale.refreshToken);
		if (failed) logServerError("[cambio account] chiave di chi esce non revocata:", failed.message);
	}

	for (const key of await readKeys()) {
		// Scaduto il tempo la risposta è partita: il token nuovo di un'altra chiave non arriverebbe nel cookie.
		if (deadline.aborted) break;
		const renewed = await renewKey(key);
		const result = "error" in renewed ? renewed : await activate(supabase, renewed.session, null);
		if ("next" in result) return result.next;
		logServerError("[cambio account] passaggio al prossimo:", result.error.message);
		if (isServiceDown(result.error)) break;
	}
	return null;
}

/**
 * Chiude tutti gli account del portachiavi, in parallelo e con un tetto di tempo. Il cookie si toglie
 * comunque: chi esce non deve lasciare chiavi sul dispositivo.
 */
export async function revokeAllKeys() {
	const keys = await readKeys();
	await writeKeys([]);
	if (!keys.length) return;

	let left = keys.length;
	let timer: ReturnType<typeof setTimeout> | undefined;
	const revocations = keys.map(async (key) => {
		try {
			if (!(await revoke(key.refreshToken))) left -= 1;
		} catch {
			// resta contata fra le non revocate
		}
	});
	await Promise.race([
		Promise.all(revocations),
		new Promise<void>((resolve) => {
			timer = setTimeout(resolve, REVOKE_TIMEOUT_MS);
		}),
	]);
	clearTimeout(timer);
	if (left) logServerError("[uscita] chiavi non revocate sul server:", `${left} di ${keys.length}`);
}
