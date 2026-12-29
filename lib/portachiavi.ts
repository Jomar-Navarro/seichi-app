import { isAuthSessionMissingError, type AuthError } from "@supabase/supabase-js";
import { getDisplayName, getInitials } from "./profile";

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

/**
 * `name` e `avatar` sono un'etichetta per l'elenco, com'erano quando l'account è stato messo da parte.
 * Della foto solo il percorso nel bucket: l'indirizzo intero occuperebbe il doppio in un cookie che
 * viaggia a ogni richiesta, e un host diverso farebbe sollevare `next/image`.
 */
export type Etichetta = {
	name?: string;
	avatar?: string;
	/** Entra solo con Google o Facebook: una password da chiedergli non c'è. */
	oauth?: 1;
};
export type Chiave = { userId: string; email: string; refreshToken: string } & Etichetta;

const AVATARS = "/storage/v1/object/public/avatars/";
/** Un cookie oltre i 4096 byte il browser lo butta, e con lui ogni account. */
const NAME_MAX = 36;
const AVATAR_PATH = /^[\w-]{1,40}\/[\w.-]{1,60}$/;

export function toLabel(fullName: string | null | undefined, avatarUrl: string | null | undefined): Etichetta {
	const name = [...(fullName ?? "").trim()].slice(0, NAME_MAX).join("");
	const avatar = avatarUrl?.split(AVATARS)[1];
	return { ...(name && { name }), ...(avatar && AVATAR_PATH.test(avatar) && { avatar }) };
}

function isChiave(value: unknown): value is Chiave {
	if (typeof value !== "object" || value === null) return false;
	const { userId, email, refreshToken } = value as Record<string, unknown>;
	return (
		typeof userId === "string" && userId !== "" &&
		typeof email === "string" &&
		typeof refreshToken === "string" && refreshToken !== ""
	);
}

/** Solo questi campi: ciò che arriva in più (un token d'accesso) non deve finire nel cookie. */
const clean = ({ userId, email, refreshToken, name, avatar, oauth }: Chiave): Chiave => ({
	userId,
	email,
	refreshToken,
	...toLabel(typeof name === "string" ? name : null, typeof avatar === "string" ? AVATARS + avatar : null),
	...(oauth && { oauth: 1 as const }),
});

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

/** Un altro account di questo dispositivo, come lo vede il client: senza il refresh token. */
export type OtherAccount = {
	userId: string;
	email: string;
	displayName: string;
	initials: string;
	avatarUrl: string | null;
	/** `false`: entra solo con Google o Facebook. */
	hasPassword: boolean;
};

/** `full`: non se ne possono aggiungere altri. */
export type DeviceAccounts = { others: OtherAccount[]; full: boolean };

export function publicAccounts(keys: Chiave[], activeId: string | null, supabaseUrl: string): OtherAccount[] {
	return keys
		.filter((key) => key.userId !== activeId)
		.map(({ userId, email, name, avatar, oauth }) => ({
			userId,
			email,
			displayName: getDisplayName(name, email),
			initials: getInitials(name, email),
			avatarUrl: avatar ? supabaseUrl + AVATARS + avatar : null,
			hasPassword: !oauth,
		}));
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
