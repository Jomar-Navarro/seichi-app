"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient, type SupabaseServerClient } from "@/lib/supabase/server";
import { authErrorMessage, genericError, logServerError } from "@/lib/errors";
import { PASSWORD_MIN_LENGTH, validateNewPassword } from "@/lib/password";
import { requireLiveUser } from "@/lib/auth";
import { consumeRateLimit, rateLimitMessage } from "@/lib/rate-limit";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { fill } from "@/lib/i18n/format";
import { clearCurrencyCookie } from "@/lib/i18n/server";
import { switchToNextAccount } from "@/lib/portachiavi-server";
import { SITE_URL } from "@/lib/site-url";
import { RECEIPT_BUCKET } from "@/lib/attachments";
import { purgeStorageFolder } from "@/lib/storage-files";

const AVATAR_BUCKET = "avatars";

const AVATAR_MAX_BYTES = 2 * 1024 * 1024; // deve restare allineato al file_size_limit del bucket
const AVATAR_MIME: Record<string, string> = {
	"image/jpeg": "jpg",
	"image/png": "png",
	"image/webp": "webp",
};

export type ActionResult = { error: string } | { success: true };

/* ------------------------------------------------------------------ */
/* Helper                                                              */
/* ------------------------------------------------------------------ */

/*
 * Ogni server action è raggiungibile con una POST diretta, non solo dalla UI:
 * l'autenticazione va verificata qui dentro, sempre. Le action di questo file
 * cominciano da `requireLiveUser()` (`lib/auth.ts`), che interroga GoTrue: dopo
 * un cambio email le claims restano indietro, e `deleteAccount()` confronta
 * proprio l'indirizzo. Spostata in `lib/` dalla #162, perché serve anche
 * all'archivio completo: esportata da questo file `"use server"` sarebbe
 * diventata una server action, raggiungibile da chiunque con una POST.
 */

/**
 * Riautenticazione: Supabase permette di cambiare password ed email senza
 * riconfermare le credenziali. Su un dispositivo lasciato sbloccato basterebbe
 * quindi aprire l'app per prendere possesso dell'account. Prima di ogni
 * operazione sensibile richiediamo la password attuale.
 *
 * signInWithPassword rinnova la sessione dello stesso utente: i cookie vengono
 * riscritti, l'utente non se ne accorge.
 *
 * ⚠️ `wrongPassword` è la frase per le credenziali sbagliate, e la sceglie il
 * chiamante ("la password attuale" in un cambio password). Fino alla #124 ogni
 * errore diventava quella frase: un servizio che non risponde o troppi
 * tentativi dicevano "password non corretta" a chi l'aveva digitata giusta.
 */
async function reauthenticate(
	email: string,
	password: string,
	t: Dictionary,
	wrongPassword: string,
): Promise<string | null> {
	const supabase = await createClient();
	const { error } = await supabase.auth.signInWithPassword({ email, password });
	if (!error) return null;
	return authErrorMessage("riautenticazione", error, t, { wrongCredentials: wrongPassword });
}

/* ------------------------------------------------------------------ */
/* Profilo — nome                                                      */
/* ------------------------------------------------------------------ */

export async function updateFullName(fullName: string): Promise<ActionResult> {
	const { supabase, user, t, denied } = await requireLiveUser();
	if (!user) return { error: denied };

	const name = fullName.trim().replace(/\s+/g, " ");
	if (name.length > 80) return { error: t.errors.nameTooLong };

	// upsert e non update: chi si è registrato prima del trigger e ha
	// abbandonato l'onboarding non ha una riga in profiles. Un UPDATE su zero
	// righe non è un errore per Postgres, quindi l'app direbbe "salvato" senza
	// aver salvato niente.
	const { error } = await supabase
		.from("profiles")
		.upsert({ id: user.id, full_name: name || null });

	if (error) return { error: genericError("account: nome", error, t) };

	revalidatePath("/", "layout");
	return { success: true };
}

/* ------------------------------------------------------------------ */
/* Profilo — avatar                                                    */
/* ------------------------------------------------------------------ */

/**
 * Svuota la cartella di un utente dentro un bucket, saltando `keep` (il file
 * appena caricato, nel caso dell'avatar).
 *
 * Ritorna l'errore invece di ingoiarlo: per upload e rimozione un fallimento è
 * innocuo (resta un file di troppo), ma nell'eliminazione account significa
 * abbandonare dati personali nel bucket, ed è il chiamante a doverlo decidere.
 * I due chiamanti infatti scelgono diversamente — vedi `deleteAccount()` contro
 * `undoImport()`.
 *
 * ⚠️ `list()` è PIATTA: elenca ciò che sta direttamente dentro `{userId}/`, e su
 * una struttura annidata restituirebbe le sottocartelle invece dei file. È il
 * motivo per cui sia gli avatar sia le ricevute usano un percorso a un solo
 * livello (`{user_id}/{uuid}.{ext}`) — vedi la nota nella `20260818`.
 *
 * ⚠️ E fino alla #120 si fermava a 100 file — il default di `list()` — senza
 * dirlo: chi eliminava l'account con 250 ricevute ne lasciava 150 nel bucket.
 * Paginazione, rimozione a blocchi e rilettura finale stanno ora in
 * `purgeStorageFolder()` (`lib/storage-files.ts`).
 *
 * Generalizzata nella Fase 22: la logica era identica per i due bucket, e
 * ricopiarla avrebbe significato due punti da correggere il giorno in cui la
 * cancellazione cambia. `purgeAvatarFiles` resta come nome parlante per il
 * chiamante, come `isAccountId` accanto a `isUuid`.
 */
function purgeUserFiles(
	supabase: SupabaseServerClient,
	bucket: string,
	userId: string,
	keep?: string,
): Promise<{ error: string | null }> {
	return purgeStorageFolder(supabase, bucket, userId, { keep });
}

function purgeAvatarFiles(
	supabase: SupabaseServerClient,
	userId: string,
	keep?: string,
): Promise<{ error: string | null }> {
	return purgeUserFiles(supabase, AVATAR_BUCKET, userId, keep);
}

export async function uploadAvatar(formData: FormData): Promise<ActionResult> {
	const { supabase, user, t, locale, denied } = await requireLiveUser();
	if (!user) return { error: denied };

	const file = formData.get("avatar");
	if (!(file instanceof File) || file.size === 0) return { error: t.errors.noFileSelected };

	// I limiti sono anche sul bucket, ma controllarli qui dà un errore leggibile
	// invece di un 413 opaco dallo storage.
	if (file.size > AVATAR_MAX_BYTES) {
		return {
			error: fill(t.account.profile.imageTooLarge, {
				max: AVATAR_MAX_BYTES / 1024 / 1024,
			}),
		};
	}

	const ext = AVATAR_MIME[file.type];
	if (!ext) return { error: t.errors.unsupportedFormat };

	// #161 · il tetto, dopo i controlli gratuiti e prima del caricamento.
	const limit = await consumeRateLimit(supabase, "avatar");
	if ("error" in limit) return { error: genericError("account: limite avatar", limit.error, t) };
	if (limit.wait > 0) return { error: rateLimitMessage(t, locale, "avatar", limit.wait) };

	// Nome casuale: il bucket è pubblico in lettura, quindi il path non deve
	// essere ricostruibile conoscendo solo lo user_id.
	const path = `${user.id}/${crypto.randomUUID()}.${ext}`;

	// Ordine deliberato: carica → aggiorna il puntatore → solo allora cancella il
	// vecchio file. Cancellare per primo significherebbe che un upload fallito
	// lascia `avatar_url` puntato a un oggetto che non esiste più, cioè un avatar
	// rotto senza possibilità di tornare indietro.
	const { error: uploadError } = await supabase.storage
		.from(AVATAR_BUCKET)
		.upload(path, file, { contentType: file.type, upsert: false });

	if (uploadError) return { error: genericError("account: caricamento avatar", uploadError, t) };

	const {
		data: { publicUrl },
	} = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path);

	const { error } = await supabase
		.from("profiles")
		.upsert({ id: user.id, avatar_url: publicUrl });

	if (error) {
		// Il puntatore non è stato salvato: rimuoviamo il file appena caricato e
		// lasciamo intatto quello vecchio, che è ancora quello referenziato.
		await supabase.storage.from(AVATAR_BUCKET).remove([path]);
		return { error: genericError("account: puntatore avatar", error, t) };
	}

	await purgeAvatarFiles(supabase, user.id, path);

	revalidatePath("/", "layout");
	return { success: true };
}

export async function removeAvatar(): Promise<ActionResult> {
	const { supabase, user, t, denied } = await requireLiveUser();
	if (!user) return { error: denied };

	// Stesso principio di uploadAvatar, al contrario: prima si toglie il
	// puntatore, poi si cancellano i file. Invertendo l'ordine, un update fallito
	// lascerebbe `avatar_url` a puntare a un oggetto ormai inesistente.
	const { error } = await supabase
		.from("profiles")
		.upsert({ id: user.id, avatar_url: null });

	if (error) return { error: genericError("account: rimozione avatar", error, t) };

	await purgeAvatarFiles(supabase, user.id);

	revalidatePath("/", "layout");
	return { success: true };
}

/* ------------------------------------------------------------------ */
/* Email                                                               */
/* ------------------------------------------------------------------ */

/** Passo 1: conferma dell'identità prima di mostrare il campo nuova email. */
export async function verifyCurrentPassword(password: string): Promise<ActionResult> {
	const { user, t, denied } = await requireLiveUser();
	if (!user?.email) return { error: denied };
	if (!password) return { error: t.errors.enterPassword };

	const error = await reauthenticate(user.email, password, t, t.errors.wrongPassword);
	return error ? { error } : { success: true };
}

/** Passo 2: richiede il cambio email. Supabase invia il link di conferma. */
export async function requestEmailChange(
	newEmail: string,
	password: string,
): Promise<ActionResult> {
	const { supabase, user, t, denied } = await requireLiveUser();
	if (!user?.email) return { error: denied };

	const email = newEmail.trim().toLowerCase();
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return { error: t.errors.invalidEmail };
	if (email === user.email.toLowerCase()) return { error: t.errors.sameEmail };

	// La riautenticazione va ripetuta: il passo 1 e il passo 2 sono due richieste
	// distinte, e fidarsi di uno stato tenuto sul client renderebbe il controllo
	// aggirabile chiamando direttamente questa action.
	const authError = await reauthenticate(user.email, password, t, t.errors.wrongPassword);
	if (authError) return { error: authError };

	// NON /callback: il cambio email non è un flusso PKCE (la sessione esiste
	// già, quindi nessun code_verifier viene generato) e Supabase reindirizza
	// senza `code`. /callback lo pretende e finirebbe su /auth/auth-code-error,
	// dicendo "accesso non riuscito" a fronte di un cambio andato a buon fine.
	const { error } = await supabase.auth.updateUser(
		{ email },
		{ emailRedirectTo: `${SITE_URL}/email-confermata` },
	);

	if (error) return { error: authErrorMessage("account: cambio email", error, t) };
	return { success: true };
}

/* ------------------------------------------------------------------ */
/* Password                                                            */
/* ------------------------------------------------------------------ */

export async function changePassword(
	currentPassword: string,
	newPassword: string,
	confirmPassword: string,
): Promise<ActionResult> {
	const { supabase, user, t, denied } = await requireLiveUser();
	if (!user?.email) return { error: denied };

	// `validateNewPassword` restituisce un codice, non una frase: la frase la
	// compone chi conosce la lingua dell'utente.
	const invalid = validateNewPassword(newPassword, confirmPassword);
	if (invalid) {
		return {
			error:
				invalid === "tooShort"
					? fill(t.account.passwordCommon.tooShort, { min: PASSWORD_MIN_LENGTH })
					: t.account.passwordCommon.mismatch,
		};
	}

	if (newPassword === currentPassword) {
		return { error: t.errors.samePassword };
	}

	const authError = await reauthenticate(user.email, currentPassword, t, t.errors.wrongCurrentPassword);
	if (authError) return { error: authError };

	const { error } = await supabase.auth.updateUser({ password: newPassword });
	if (error) return { error: authErrorMessage("account: cambio password", error, t) };

	return { success: true };
}

/* ------------------------------------------------------------------ */
/* Uscita dagli altri dispositivi                                      */
/* ------------------------------------------------------------------ */

/**
 * Chiude le altre sessioni e lascia questa (#292). «Esci» chiude solo il dispositivo che
 * si ha in mano: per un telefono perso c'è questa.
 *
 * Non riautentica, a differenza di password, email ed eliminazione: non dà accesso a niente
 * e non perde niente, e la password chi è entrato con Google non ce l'ha.
 *
 * ⚠️ `requireLiveUser()` non è un controllo in più. Se questa sessione è già stata chiusa da un
 * altro dispositivo, GoTrue risponde 403 e auth-js, con `others`, lo legge come riuscito: si
 * direbbe «fatto» a chi ha ancora il telefono perso dentro l'account.
 */
export async function signOutOtherDevices(): Promise<ActionResult> {
	const { supabase, user, t, denied, unreachable, gone } = await requireLiveUser("uscita dagli altri dispositivi");
	if (gone) return leaveDeletedAccount(supabase);
	if (unreachable) return { error: denied };
	// auth-js ha già tolto la sessione dai cookie, e con lei se ne va la pagina: detta nella conferma,
	// la frase resterebbe a schermo un istante. La dice l'accesso, dove si può anche rientrare.
	if (!user) redirect("/sign?sessione=chiusa");

	const { error } = await supabase.auth.signOut({ scope: "others" });
	if (error) return { error: authErrorMessage("uscita dagli altri dispositivi", error, t) };

	return { success: true };
}

/* ------------------------------------------------------------------ */
/* Eliminazione account                                                */
/* ------------------------------------------------------------------ */

/** L'uscita da un account che non esiste più. */
async function leaveDeletedAccount(supabase: SupabaseServerClient): Promise<never> {
	// Da leggere prima dell'uscita: serve a toglierlo dal portachiavi.
	const deletedId = (await supabase.auth.getClaims()).data?.claims.sub;
	// Ovunque: l'account non c'è più su nessun dispositivo (#292).
	await supabase.auth.signOut({ scope: "global" });
	// La valuta era dei dati appena eliminati (#171).
	await clearCurrencyCookie();
	const next = await switchToNextAccount(supabase, deletedId);
	revalidatePath("/", "layout");
	redirect(next ?? "/welcome");
}

export async function deleteAccount(confirmEmail: string, password: string) {
	const { supabase, user, t, denied, gone } = await requireLiveUser();
	// Eliminato già al tentativo di prima, e la risposta si è persa: lo ripete chi legge «riprova»,
	// o Next da solo quando la rete torna (#341). Un errore direbbe che l'account c'è ancora.
	if (gone) return leaveDeletedAccount(supabase);
	if (!user?.email) return { error: denied };

	if (confirmEmail.trim().toLowerCase() !== user.email.toLowerCase()) {
		return { error: t.errors.emailMismatch };
	}

	// Gli account creati solo via OAuth non hanno password: per loro la conferma
	// è la sola digitazione dell'indirizzo.
	const hasPasswordIdentity = user.identities?.some((i) => i.provider === "email") ?? false;
	if (hasPasswordIdentity) {
		const authError = await reauthenticate(user.email, password, t, t.errors.wrongPassword);
		if (authError) return { error: authError };
	}

	// Prova a vuoto prima di distruggere qualsiasi cosa: dry_run non cancella
	// niente ma percorre autenticazione, grant ed esistenza della funzione. È il
	// modo per accorgersi che la migrazione non è mai stata eseguita PRIMA di
	// cancellare l'avatar, che invece è irreversibile.
	const { error: probeError } = await supabase.rpc("delete_current_user", { dry_run: true });
	if (probeError) return { error: genericError("account: eliminazione, prova a vuoto", probeError, t) };

	// I file dell'avatar vanno rimossi QUI, con l'API storage: Supabase vieta il
	// DELETE diretto su storage.objects, e dopo la RPC la sessione non esiste più
	// per autorizzare la cancellazione. Se fallisce ci fermiamo — distruggere
	// l'account lasciando la foto nel bucket, irraggiungibile e non più
	// cancellabile da nessuno, è il contrario di ciò che l'utente ha chiesto.
	const purge = await purgeAvatarFiles(supabase, user.id);
	if (purge.error) {
		return { error: t.errors.avatarRemoveFailed };
	}

	/*
	 * ⚠️ E le RICEVUTE, dalla Fase 22 — stessa ragione, stesso momento.
	 *
	 * `delete_current_user()` cancella le righe di `attachments`, ma i file dello
	 * Storage in SQL non si toccano affatto: Supabase vieta il DELETE diretto su
	 * `storage.objects`. Dopo la RPC la sessione non esiste più per autorizzare
	 * la cancellazione, quindi o si fa adesso o non si fa mai.
	 *
	 * ⚠️ Un fallimento FERMA tutto, al contrario di `undoImport`: una ricevuta è
	 * un documento personale — dice cosa hai comprato, dove e quando — e
	 * distruggere l'account lasciandola nel bucket, irraggiungibile e non più
	 * cancellabile da nessuno, è il contrario di ciò che l'utente ha chiesto.
	 *
	 * ⚠️ E "fallimento" comprende un file rimasto: `purgeStorageFolder` rilegge la
	 * cartella dopo aver rimosso, quindi un elenco troncato o un `remove()` che
	 * non ha tolto niente fermano l'eliminazione come un errore vero (#120).
	 */
	const purgeReceipts = await purgeUserFiles(supabase, RECEIPT_BUCKET, user.id);
	if (purgeReceipts.error) {
		logServerError("[account] ricevute non rimosse:", purgeReceipts.error);
		// Compensazione, come per la RPC fallita qui sotto: la foto è già stata
		// rimossa, e l'account che sopravvive non deve puntare a un file che non
		// c'è più (review della #120 — la rilettura rende questo ramo più facile
		// da raggiungere di prima).
		await supabase.from("profiles").upsert({ id: user.id, avatar_url: null });
		revalidatePath("/", "layout");
		return { error: t.errors.receiptsRemoveFailed };
	}

	// delete_current_user() è SECURITY DEFINER e cancella solo auth.uid():
	// evita di dover tenere la service_role key nel backend.
	// Vedi supabase/migrations/20260729_account_security.sql
	const { error } = await supabase.rpc("delete_current_user", { dry_run: false });
	if (error) {
		// Compensazione: i file non ci sono più, quindi il puntatore non deve
		// restare o l'account sopravvissuto mostrerebbe un avatar rotto ovunque.
		await supabase.from("profiles").upsert({ id: user.id, avatar_url: null });
		revalidatePath("/", "layout");
		return { error: genericError("account: eliminazione", error, t) };
	}

	return leaveDeletedAccount(supabase);
}

