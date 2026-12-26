import { isAuthSessionMissingError, type AuthError } from "@supabase/supabase-js";

/**
 * Il portachiavi del cambio account (#292): gli altri account di questo dispositivo, ognuno col suo
 * refresh token. L'account attivo sta nei cookie di Supabase e qui non c'è.
 *
 * ⚠️ Il refresh token è una credenziale: non va nei log, né in ciò che torna al client.
 */
export const KEYRING_COOKIE = "seichi-portachiavi";

export const KEYRING_COOKIE_OPTIONS = {
	httpOnly: true,
	sameSite: "lax",
	secure: process.env.NODE_ENV === "production",
	path: "/",
	maxAge: 60 * 60 * 24 * 400,
} as const;

/** L'attivo compreso: nel portachiavi ce n'è uno di meno. */
export const MAX_ACCOUNTS = 5;

export type Chiave = { userId: string; email: string; refreshToken: string };

function isChiave(value: unknown): value is Chiave {
	if (typeof value !== "object" || value === null) return false;
	const { userId, email, refreshToken } = value as Record<string, unknown>;
	return (
		typeof userId === "string" && userId !== "" &&
		typeof email === "string" &&
		typeof refreshToken === "string" && refreshToken !== ""
	);
}

/** Solo i tre campi: ciò che arriva in più (un token d'accesso) non deve finire nel cookie. */
const clean = ({ userId, email, refreshToken }: Chiave): Chiave => ({ userId, email, refreshToken });

/** Il cookie lo può scrivere chiunque abbia il dispositivo: qualsiasi stringa si legge senza sollevare. */
export function parseKeyring(raw: string | undefined): Chiave[] {
	let value: unknown;
	try {
		value = JSON.parse(raw ?? "");
	} catch {
		return [];
	}
	if (!Array.isArray(value)) return [];
	const keys = new Map<string, Chiave>();
	for (const item of value) {
		if (isChiave(item) && !keys.has(item.userId)) keys.set(item.userId, clean(item));
	}
	return [...keys.values()].slice(0, MAX_ACCOUNTS - 1);
}

export function removeKey(keys: Chiave[], userId: string): Chiave[] {
	return keys.filter((key) => key.userId !== userId);
}

export function putFirst(keys: Chiave[], key: Chiave): Chiave[] {
	return [clean(key), ...removeKey(keys, key.userId)].slice(0, MAX_ACCOUNTS - 1);
}

/** Una chiave rimasta dell'account attivo non occupa un posto: il cambio la riscrive. */
export function isFull(keys: Chiave[], activeId: string): boolean {
	return removeKey(keys, activeId).length >= MAX_ACCOUNTS - 1;
}

/** Ciò che il client può vedere. */
export function publicAccounts(keys: Chiave[], activeId: string): { userId: string; email: string }[] {
	return removeKey(keys, activeId).map(({ userId, email }) => ({ userId, email }));
}

const ENDED = new Set([
	"refresh_token_not_found",
	"refresh_token_already_used",
	"session_not_found",
	"session_expired",
	"user_not_found",
	"user_banned",
]);

/** La sessione non esiste più, e riprovare non serve. auth-js toglie il codice a `session_not_found`. */
export function isEnded(error: AuthError): boolean {
	return isAuthSessionMissingError(error) || ENDED.has(error.code ?? "");
}
