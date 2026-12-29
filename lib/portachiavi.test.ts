import { describe, expect, it } from "vitest";
import { AuthApiError, AuthRetryableFetchError, AuthSessionMissingError } from "@supabase/supabase-js";
import { isEnded, isFull, parseKeyring, publicAccounts, putFirst, removeKey, toLabel, type Chiave } from "@/lib/portachiavi";

const chiave = (id: string, token = `token-${id}`): Chiave => ({ userId: id, email: `${id}@esempio.it`, refreshToken: token });

const BASE = "https://progetto.test";
const PHOTO = (path: string) => `${BASE}/storage/v1/object/public/avatars/${path}`;

describe("parseKeyring", () => {
	it.each([undefined, "", "{", "null", "3", '"testo"', "{}", "[null, 1, []]"])("%s: elenco vuoto", (raw) => {
		expect(parseKeyring(raw)).toEqual([]);
	});

	it("salta le voci malformate e tiene le altre, coi soli campi noti", () => {
		const raw = JSON.stringify([
			{ userId: "a" },
			{ userId: "", email: "x", refreshToken: "t" },
			{ userId: "b", email: "b@esempio.it", refreshToken: "" },
			{ ...chiave("c"), accessToken: "di-troppo" },
		]);
		expect(parseKeyring(raw)).toEqual([chiave("c")]);
	});

	it("dei doppioni tiene il primo, e si ferma a quattro chiavi", () => {
		const raw = JSON.stringify([chiave("a"), chiave("a", "vecchio"), ...["b", "c", "d", "e"].map((id) => chiave(id))]);
		expect(parseKeyring(raw)).toEqual(["a", "b", "c", "d"].map((id) => chiave(id)));
	});
});

describe("portachiavi", () => {
	const keys = ["a", "b", "c", "d"].map((id) => chiave(id));

	it("mette in testa sostituendo la stessa", () => {
		expect(putFirst(keys, chiave("c", "nuovo"))).toEqual([chiave("c", "nuovo"), chiave("a"), chiave("b"), chiave("d")]);
		expect(putFirst(keys, chiave("e"))).toHaveLength(4);
	});

	it("toglie", () => {
		expect(removeKey(keys, "b").map((k) => k.userId)).toEqual(["a", "c", "d"]);
	});

	it("è pieno con quattro chiavi di altri", () => {
		expect(isFull(keys, "io")).toBe(true);
		expect(isFull(keys, "a")).toBe(false);
		expect(isFull(keys.slice(1), "io")).toBe(false);
	});

	it("al client va l'etichetta, senza token e senza l'attivo", () => {
		const named = { ...chiave("c"), name: "Carla Riva", avatar: "c/foto.webp", oauth: 1 as const };
		expect(publicAccounts([chiave("a"), chiave("bea"), named], "a", BASE)).toEqual([
			{ userId: "bea", email: "bea@esempio.it", displayName: "bea", initials: "BE", avatarUrl: null, hasPassword: true },
			{ userId: "c", email: "c@esempio.it", displayName: "Carla Riva", initials: "CR", avatarUrl: PHOTO("c/foto.webp"), hasPassword: false },
		]);
	});

	it("l'etichetta: il nome si accorcia, della foto resta il percorso", () => {
		expect(toLabel("  Anna  ", PHOTO("a/foto.webp"))).toEqual({ name: "Anna", avatar: "a/foto.webp" });
		expect(toLabel("è".repeat(60), null)).toEqual({ name: "è".repeat(36) });
		expect(toLabel(" ", "https://altrove.test/a/foto.webp")).toEqual({});
		expect(toLabel(null, PHOTO("../receipts/x"))).toEqual({});
	});

	it("quattro chiavi, tutto lungo quanto può essere, stanno nei 4096 byte di un cookie", () => {
		const id = "0".repeat(36);
		const full = { userId: id, email: `${"e".repeat(243)}@esempio.it`, refreshToken: "t".repeat(24), oauth: 1 };
		const label = toLabel("🌱".repeat(60), PHOTO(`${id}/${id}.webp`));
		expect(label.avatar).toBeDefined();
		const value = encodeURIComponent(JSON.stringify(Array.from({ length: 4 }, () => ({ ...full, ...label }))));
		expect(`seichi-portachiavi=${value}`.length).toBeLessThan(4096);
	});

	it("distingue la sessione finita dal servizio che non risponde", () => {
		expect(isEnded(new AuthSessionMissingError())).toBe(true);
		expect(isEnded(new AuthApiError("x", 400, "refresh_token_already_used"))).toBe(true);
		expect(isEnded(new AuthApiError("x", 429, "over_request_rate_limit"))).toBe(false);
		expect(isEnded(new AuthRetryableFetchError("x", 503))).toBe(false);
	});
});
