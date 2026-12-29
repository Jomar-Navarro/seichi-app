/**
 * Il cambio di account (#292), con l'auth-js vero, un GoTrue finto che ricorda (sessioni, rotazione
 * dei token, riuso rifiutato) e i cookie in memoria.
 *
 * Controprove, ognuna provata togliendo la riga:
 * - in `activate()` senza `keys = putFirst(keys, previous)`: cadono «andata e ritorno», «etichetta
 *   falsa», «password giusta» e «già nel portachiavi»;
 * - senza `clearRecoverySession()` o senza `delete(ACCOUNT_COOKIE)`: cade «andata e ritorno»;
 * - in `renewKey()` senza la scrittura del token nuovo: cadono «il servizio cade» ed «etichetta falsa»;
 * - senza il ripristino di `previous` in `activate()`: cade «la sessione è appena stata chiusa»;
 * - in `renewKey()` togliendo la chiave a ogni errore: cadono «servizio giù», «troppi tentativi» e
 *   «col servizio giù» (togliere);
 * - in `refresh()` col client dei cookie al posto di quello usa e getta: cadono «il servizio cade» e
 *   «la revoca arriva al servizio»;
 * - in `switchAccount()` senza `userId === user.id`: cade «il secondo tocco»;
 * - in `renewKey()` senza `name` e `avatar`: cade «porta il suo nome»;
 * - in `renewKey()` con l'etichetta della chiave al posto di quella di GoTrue: cade «etichetta falsa»;
 * - in `forgetAccount()` senza il `signOut`: cade «la revoca arriva al servizio»;
 * - in `addAccount()` senza `isFull`: cade «pieno».
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { jar, queued } = vi.hoisted(() => ({ jar: new Map<string, string>(), queued: [] as unknown[] }));

vi.mock("next/headers", () => ({
	cookies: async () => ({
		get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
		getAll: () => [...jar].map(([name, value]) => ({ name, value })),
		set: (name: string, value: string, options?: { maxAge?: number }) =>
			options?.maxAge === 0 ? jar.delete(name) : jar.set(name, value),
		delete: (name: string) => jar.delete(name),
	}),
	headers: async () => new Headers(),
}));
vi.mock("next/cache", () => ({ revalidatePath: () => {} }));
vi.mock("@/lib/error-sink", () => ({ queueReport: (...args: unknown[]) => queued.push(args) }));

import { forgetAccount } from "@/app/(main)/cambio-account-actions";
import { addAccount, switchAccount } from "@/lib/cambio-account";
import { it as italiano } from "@/lib/i18n/dictionaries/it";

const URL_BASE = "https://accesso.test";
const SESSION = "sb-accesso-auth-token";
const KEYRING = "seichi-portachiavi";

type Utente = { id: string; email: string; password: string; currency: string; language: string };
const utente = (id: string, currency = "EUR", language = "it"): Utente => ({
	id,
	email: `${id}@esempio.it`,
	password: `password-${id}`,
	currency,
	language,
});
const users = new Map(
	[utente("anna"), utente("bruno", "JPY", "en"), ...["carla", "dario", "elsa", "fabio"].map((id) => utente(id))].map(
		(u) => [u.id, u],
	),
);

/* --- il GoTrue finto -------------------------------------------------- */

const sessions = new Map<string, string>(); // session_id -> user id
const tokens = new Map<string, { sessionId: string; used: boolean; at?: number; answer?: object }>();
let counter = 0;
let asked: string[] = [];
/** Un guasto da servire al posto della risposta, se la richiesta corrisponde. */
let fault: (path: string) => Response | null = () => null;

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
const claims = (jwt: string) => JSON.parse(Buffer.from(jwt.split(".")[1], "base64url").toString());
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const refused = (code: string, status = 400) => json({ error_code: code, msg: code }, status);
const publicUser = (u: Utente) => ({
	id: u.id,
	email: u.email,
	aud: "authenticated",
	role: "authenticated",
	identities: [{ provider: u.id === "carla" ? "google" : "email" }],
});

function issue(userId: string, sessionId = `s${++counter}`, expiresIn = 3600) {
	sessions.set(sessionId, userId);
	const u = users.get(userId)!;
	const expires_at = Math.floor(Date.now() / 1000) + expiresIn;
	const refresh_token = `rinnovo-${userId}-${++counter}`;
	tokens.set(refresh_token, { sessionId, used: false });
	const head = b64({ alg: "HS256", typ: "JWT" });
	const access_token = `${head}.${b64({ sub: userId, email: u.email, exp: expires_at, session_id: sessionId })}.ZmlybWE`;
	return { access_token, refresh_token, expires_in: expiresIn, expires_at, token_type: "bearer", user: publicUser(u) };
}

async function gotrue(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
	const url = new URL(String(input));
	const path = url.pathname + url.search;
	asked.push(path);
	const broken = fault(path);
	if (broken) return broken;
	const body = init?.body ? JSON.parse(String(init.body)) : {};
	const bearer = new Headers(init?.headers).get("authorization")?.replace("Bearer ", "") ?? "";

	if (url.pathname === "/auth/v1/token" && url.searchParams.get("grant_type") === "password") {
		const u = [...users.values()].find((x) => x.email === body.email && x.password === body.password);
		return u ? json(issue(u.id)) : refused("invalid_credentials");
	}
	if (url.pathname === "/auth/v1/token") {
		const token = tokens.get(body.refresh_token);
		if (!token || !sessions.has(token.sessionId)) return refused("refresh_token_not_found");
		// Come GoTrue: entro dieci secondi il riuso rende la stessa risposta (in un test due client
		// rinnovano insieme, perché `cache()` non agisce fuori da React).
		if (token.used) return Date.now() - token.at! < 10_000 ? json(token.answer) : refused("refresh_token_already_used");
		const answer = issue(sessions.get(token.sessionId)!, token.sessionId);
		Object.assign(token, { used: true, at: Date.now(), answer });
		return json(answer);
	}
	if (url.pathname === "/rest/v1/profiles") {
		const u = users.get(url.searchParams.get("id")!.replace("eq.", ""))!;
		return json([
			{
				currency: u.currency,
				language: u.language,
				full_name: `Nome di ${u.id}`,
				avatar_url: `${URL_BASE}/storage/v1/object/public/avatars/${u.id}/foto.webp`,
			},
		]);
	}
	const { session_id } = claims(bearer);
	if (!sessions.has(session_id)) return refused("session_not_found", 403);
	if (url.pathname === "/auth/v1/logout") {
		sessions.delete(session_id);
		return new Response(null, { status: 204 });
	}
	return json(publicUser(users.get(sessions.get(session_id)!)!));
}

/* --- il dispositivo --------------------------------------------------- */

function signedIn(userId: string, expiresIn = 3600) {
	const session = issue(userId, undefined, expiresIn);
	jar.set(SESSION, "base64-" + Buffer.from(JSON.stringify(session)).toString("base64url"));
	return session;
}
const active = () => JSON.parse(Buffer.from(jar.get(SESSION)!.slice("base64-".length), "base64url").toString());
const activeId = () => active().user.id as string;
const keyring = (): { userId: string; email: string; refreshToken: string }[] => JSON.parse(jar.get(KEYRING) ?? "[]");
/** Una chiave com'è dopo un accesso fatto altrove: sessione viva sul server. */
const key = (userId: string) => ({ userId, email: users.get(userId)!.email, refreshToken: issue(userId).refresh_token });
const keep = (...keys: ReturnType<typeof key>[]) => jar.set(KEYRING, JSON.stringify(keys));
const sessionOf = (refreshToken: string) => tokens.get(refreshToken)!.sessionId;
const alive = (refreshToken: string) => !tokens.get(refreshToken)!.used && sessions.has(sessionOf(refreshToken));

/** I rinnovi si ritentano per mezzo minuto: il tempo è finto. */
async function run<T>(promise: Promise<T>): Promise<T> {
	await vi.advanceTimersByTimeAsync(60_000);
	return promise;
}

let logs: unknown[] = [];
beforeEach(() => {
	vi.useFakeTimers();
	jar.clear();
	sessions.clear();
	tokens.clear();
	queued.length = 0;
	asked = [];
	logs = [];
	fault = () => null;
	vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", URL_BASE);
	vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "chiave");
	vi.stubGlobal("fetch", gotrue);
	for (const level of ["error", "warn", "log"] as const) {
		vi.spyOn(console, level).mockImplementation((...args) => void logs.push(args));
	}
});
afterEach(() => {
	// ⚠️ Nessun refresh token nei log né fra gli eventi mandati fuori.
	expect(JSON.stringify([logs, queued])).not.toContain("rinnovo-");
	vi.useRealTimers();
	vi.unstubAllEnvs();
	vi.unstubAllGlobals();
	vi.restoreAllMocks();
});

describe("cambiare account", () => {
	it("andata e ritorno senza password, con lingua e valuta dell'account giusto", async () => {
		signedIn("anna");
		keep(key("bruno"));
		jar.set("seichi-account", "conto-di-anna");
		jar.set("seichi_pw_recovery", "1");

		expect(await run(switchAccount("bruno"))).toEqual({ success: true, next: "/" });
		expect(activeId()).toBe("bruno");
		expect(jar.get("seichi-currency")).toBe("JPY");
		expect(jar.get("seichi-lang")).toBe("en");
		expect(jar.has("seichi-account")).toBe(false);
		expect(jar.has("seichi_pw_recovery")).toBe(false);
		expect(keyring().map((k) => k.userId)).toEqual(["anna"]);

		expect(await run(switchAccount("anna"))).toEqual({ success: true, next: "/" });
		expect(activeId()).toBe("anna");
		expect(jar.get("seichi-currency")).toBe("EUR");
		expect(jar.get("seichi-lang")).toBe("it");
		expect(keyring().map((k) => k.userId)).toEqual(["bruno"]);
		expect(asked.filter((path) => path.includes("grant_type=password"))).toEqual([]);
	});

	it("il secondo tocco non fa niente", async () => {
		signedIn("anna");
		keep(key("bruno"));
		await run(switchAccount("bruno"));
		asked = [];
		expect(await run(switchAccount("bruno"))).toEqual({ success: true, next: "/" });
		expect(asked.filter((path) => path.includes("token"))).toEqual([]);
		expect(activeId()).toBe("bruno");
	});

	it("chiave revocata con il token dell'attivo scaduto: l'attivo resta", async () => {
		signedIn("anna", -60);
		const bruno = key("bruno");
		keep(bruno);
		sessions.delete(sessionOf(bruno.refreshToken));

		expect(await run(switchAccount("bruno"))).toEqual({
			error: italiano.accountSwitch.sessionExpired,
			expired: true,
		});
		expect(activeId()).toBe("anna");
		expect(keyring()).toEqual([]);
	});

	it.each([
		["servizio giù", 503, italiano.errors.authUnavailable],
		["troppi tentativi", 429, italiano.errors.tooManyAttempts],
	])("%s: la chiave resta", async (_name, status, frase) => {
		signedIn("anna");
		const bruno = key("bruno");
		keep(bruno);
		fault = (path) => (path.includes("grant_type=refresh_token") ? refused("guasto", status) : null);

		expect(await run(switchAccount("bruno"))).toEqual({ error: frase });
		expect(activeId()).toBe("anna");
		expect(keyring()).toEqual([bruno]);
	});

	it.each([
		["il servizio cade", () => refused("guasto", 500)],
		["la sessione è appena stata chiusa", () => refused("session_not_found", 403)],
	])("il passaggio fallisce dopo il rinnovo perché %s", async (name, response) => {
		signedIn("anna");
		const bruno = key("bruno");
		keep(bruno);
		let users = 0;
		// La prima `/user` è di requireUser (HS256), la seconda di setSession sull'altro.
		fault = (path) => (path === "/auth/v1/user" && ++users === 2 ? response() : null);

		expect(await run(switchAccount("bruno"))).toHaveProperty("error");
		expect(activeId()).toBe("anna");
		if (name === "il servizio cade") {
			expect(keyring()[0].refreshToken).not.toBe(bruno.refreshToken);
			expect(alive(keyring()[0].refreshToken)).toBe(true);
		} else {
			expect(keyring()).toEqual([]);
		}
	});

	it("un'etichetta falsa nel cookie viene riscritta con ciò che dice GoTrue", async () => {
		signedIn("anna");
		keep({ ...key("bruno"), userId: "carla", email: "falsa@esempio.it" });
		fault = (path) => (path === "/auth/v1/logout?scope=local" ? refused("guasto", 500) : null);

		await run(switchAccount("carla"));
		expect(activeId()).toBe("bruno");
		expect(jar.get("seichi-currency")).toBe("JPY");
		expect(keyring().map((k) => [k.userId, k.email])).toEqual([["anna", "anna@esempio.it"]]);
	});

	it("una chiave che non c'è più: serve la password", async () => {
		signedIn("anna");
		expect(await run(switchAccount("bruno"))).toEqual({ error: italiano.accountSwitch.sessionExpired, expired: true });
		expect(activeId()).toBe("anna");
	});

	it("chi si mette da parte porta il suo nome e la sua foto, e al rinnovo li tiene", async () => {
		signedIn("anna");
		keep(key("bruno"));
		await run(switchAccount("bruno"));
		const label = { name: "Nome di anna", avatar: "anna/foto.webp" };
		expect(keyring()[0]).toMatchObject(label);
		expect(keyring()[0]).not.toHaveProperty("oauth");

		// Il passaggio cade dopo il rinnovo: la chiave è riscritta, l'etichetta no.
		const before = keyring()[0].refreshToken;
		let users = 0;
		fault = (path) => (path === "/auth/v1/user" && ++users === 2 ? refused("guasto", 500) : null);
		await run(switchAccount("anna"));
		expect(keyring()[0].refreshToken).not.toBe(before);
		expect(keyring()[0]).toMatchObject(label);
	});

	it("chi entra con Google resta segnato, anche dopo un rinnovo", async () => {
		signedIn("carla");
		keep(key("bruno"));
		await run(switchAccount("bruno"));
		expect(keyring()[0]).toMatchObject({ userId: "carla", oauth: 1 });
		let users = 0;
		fault = (path) => (path === "/auth/v1/user" && ++users === 2 ? refused("guasto", 500) : null);
		await run(switchAccount("carla"));
		expect(keyring()[0]).toMatchObject({ userId: "carla", oauth: 1 });
	});

	it("il profilo non si legge: si passa lo stesso, senza etichetta", async () => {
		signedIn("anna");
		keep(key("bruno"));
		fault = (path) => (path.includes("full_name") ? refused("guasto", 500) : null);
		expect(await run(switchAccount("bruno"))).toEqual({ success: true, next: "/" });
		expect(Object.keys(keyring()[0]).sort()).toEqual(["email", "refreshToken", "userId"]);
	});
});

describe("togliere un account", () => {
	it("la revoca arriva al servizio, l'attivo resta", async () => {
		const anna = signedIn("anna", -60);
		const bruno = key("bruno");
		keep(bruno);

		expect(await run(forgetAccount("bruno"))).toEqual({ success: true });
		expect(sessions.has(sessionOf(bruno.refreshToken))).toBe(false);
		expect(sessions.has(sessionOf(anna.refresh_token))).toBe(true);
		expect(activeId()).toBe("anna");
		expect(keyring()).toEqual([]);
	});

	it("già tolta da un'altra scheda: non è un errore", async () => {
		signedIn("anna");
		expect(await run(forgetAccount("bruno"))).toEqual({ success: true });
	});

	it("col servizio giù la chiave resta", async () => {
		signedIn("anna");
		const bruno = key("bruno");
		keep(bruno);
		fault = (path) => (path.includes("grant_type=refresh_token") ? refused("guasto", 503) : null);

		expect(await run(forgetAccount("bruno"))).toEqual({ error: italiano.errors.authUnavailable });
		expect(keyring()).toEqual([bruno]);
	});
});

describe("aggiungere un account", () => {
	it("password sbagliata: tutto com'era", async () => {
		signedIn("anna");
		const before = [...jar];
		expect(await run(addAccount("bruno@esempio.it", "no"))).toEqual({ error: italiano.auth.errors.wrongCredentials });
		expect([...jar]).toEqual(before);
	});

	it("password giusta: diventa attivo, e l'altro va nel portachiavi", async () => {
		signedIn("anna");
		expect(await run(addAccount("bruno@esempio.it", "password-bruno"))).toEqual({ success: true, next: "/" });
		expect(activeId()).toBe("bruno");
		expect(keyring().map((k) => k.userId)).toEqual(["anna"]);
	});

	it("già nel portachiavi: la chiave vecchia si revoca", async () => {
		signedIn("anna");
		const vecchia = key("bruno");
		keep(vecchia);
		await run(addAccount("bruno@esempio.it", "password-bruno"));
		expect(sessions.has(sessionOf(vecchia.refreshToken))).toBe(false);
		expect(keyring().map((k) => k.userId)).toEqual(["anna"]);
	});

	it("è l'account attivo: la sessione appena nata si chiude", async () => {
		signedIn("anna");
		expect(await run(addAccount("anna@esempio.it", "password-anna"))).toEqual({
			error: italiano.accountSwitch.alreadyActive,
		});
		expect(sessions.size).toBe(1);
	});

	it("pieno: rifiuta prima di chiamare GoTrue", async () => {
		signedIn("anna");
		keep(key("bruno"), key("carla"), key("dario"), key("elsa"));
		expect(await run(addAccount("fabio@esempio.it", "password-fabio"))).toEqual({
			error: italiano.accountSwitch.tooMany,
		});
		expect(asked.filter((path) => path.includes("grant_type=password"))).toEqual([]);
	});
});
