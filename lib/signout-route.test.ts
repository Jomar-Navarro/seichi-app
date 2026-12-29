import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/auth/signout/route";
import { logServerError } from "@/lib/errors";

/*
 * La route dell'uscita (#301, #292), con l'auth-js vero e un servizio di accesso finto, che in
 * Playwright non si può spegnere. ⚠️ Chi la chiama toglie il PIN se l'uscita è riuscita: un «sì» con
 * la sessione ancora nei cookie lascerebbe il dispositivo aperto e senza blocco. Con `local` che i
 * cookie se ne vadano anche a servizio giù lo decide auth-js, quindi si prova lui: un
 * aggiornamento che cambiasse ordine cadrebbe qui.
 *
 * Controprove, ognuna provata togliendo la riga:
 * - senza `{ scope: "local" }` sul client dei cookie cadono le cinque di questo dispositivo, «tutti»
 *   e «a servizio giù»;
 * - senza `await revokeAllKeys()` cadono le tre di «tutti»;
 * - senza `writeKeys([])` in `revokeAllKeys()` cadono le tre di «tutti»;
 * - senza il tetto di tempo (solo `await Promise.all`) cade «tutti, con un rinnovo che non risponde mai»;
 * - senza quello di `switchToNextAccount` cade «col prossimo che non risponde mai»;
 * - senza `switchToNextAccount` cadono «passa al primo che risponde» e «a servizio giù».
 */
const { jar } = vi.hoisted(() => ({ jar: new Map<string, string>() }));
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
vi.mock("@/lib/errors", () => ({ logServerError: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const SESSION = "sb-accesso-auth-token";
const KEYRING = "seichi-portachiavi";
const HOUR = 3600;

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
/** Un token che auth-js sa leggere: `?solo=questo` ne chiede le claims. */
const jwt = (sub: string) =>
	`${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub, exp: Math.floor(Date.now() / 1000) + HOUR })}.ZmlybWE`;

function sessionFor(id: string, accessToken: string, expiresIn = HOUR) {
	return {
		access_token: accessToken,
		refresh_token: `rinnovo-${id}`,
		token_type: "bearer",
		expires_in: HOUR,
		expires_at: Math.floor(Date.now() / 1000) + expiresIn,
		user: { id },
	};
}

function signIn(expiresIn: number, accessToken = "di-accesso") {
	jar.set(SESSION, `base64-${b64(sessionFor("utente", accessToken, expiresIn))}`);
}

const keep = (...ids: string[]) =>
	jar.set(KEYRING, JSON.stringify(ids.map((id) => ({ userId: id, email: `${id}@esempio.it`, refreshToken: `rinnovo-${id}` }))));

/** Un rinnovo si ritenta per mezzo minuto: l'orologio è finto. */
async function call(answer: (url: URL, init?: RequestInit) => Response | Promise<Response>, query = "", wait = 60_000) {
	const asked: string[] = [];
	vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
		asked.push(String(url));
		return answer(new URL(url), init);
	});
	let res: Response | undefined;
	const pending = POST(new NextRequest(`https://seichi.test/auth/signout${query}`, { method: "POST" })).then(
		(r) => (res = r),
	);
	await vi.advanceTimersByTimeAsync(wait);
	expect(res, "la route ha risposto in tempo").toBeDefined();
	await pending;
	return { res: res!, asked };
}

/** Il servizio risponde sempre così. */
const post = (status: number) => call(() => new Response(status === 204 ? null : "{}", { status }));

const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

/** Un servizio che funziona: rinnova ogni chiave tranne quelle in `dead`. */
const service =
	(dead: string[] = []) =>
	(url: URL, init?: RequestInit) => {
		if (url.pathname === "/auth/v1/logout") return new Response(null, { status: 204 });
		if (url.pathname === "/rest/v1/profiles") return json([{ currency: "EUR", language: "it" }]);
		if (url.pathname === "/auth/v1/token") {
			const id = String(JSON.parse(String(init?.body)).refresh_token).replace("rinnovo-", "");
			if (dead.includes(id)) return json({ error_code: "refresh_token_not_found" }, 400);
			return json({ ...sessionFor(id, jwt(id)), refresh_token: `nuovo-${id}` });
		}
		const bearer = new Headers(init?.headers).get("authorization")!.split(" ")[1];
		return json({ id: JSON.parse(Buffer.from(bearer.split(".")[1], "base64url").toString()).sub });
	};

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://accesso.test");
	vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "chiave");
	vi.mocked(logServerError).mockClear();
	jar.clear();
});
afterEach(() => {
	expect(JSON.stringify(vi.mocked(logServerError).mock.calls)).not.toMatch(/rinnovo-|nuovo-|@esempio/);
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
});

it("chiude la sessione di questo dispositivo, non le altre, e porta all'accesso", async () => {
	signIn(HOUR);
	const { res, asked } = await post(204);
	expect(asked).toEqual(["https://accesso.test/auth/v1/logout?scope=local"]);
	expect(jar.has(SESSION)).toBe(false);
	expect(res.status).toBe(302);
	expect(res.headers.get("location")).toBe("https://seichi.test/sign");
});

it.each([
	["rifiuta la revoca", HOUR, 500],
	["non risponde", HOUR, 503],
	["rifiuta il rinnovo di un token scaduto", -60, 500],
	["non risponde, e il token è scaduto", -60, 503],
])("se il servizio di accesso %s, da questo dispositivo si è usciti lo stesso", async (_, expiresIn, status) => {
	signIn(expiresIn);
	const { res, asked } = await post(status);
	expect(asked.length, "il servizio è stato chiamato").toBeGreaterThan(0);
	expect(jar.has(SESSION)).toBe(false);
	expect(res.status).toBe(302);
});

it("tutti: revoca ogni chiave del portachiavi e lo toglie", async () => {
	signIn(HOUR);
	keep("bruno", "carla");
	const { res, asked } = await call(service());
	expect(asked.filter((url) => url.endsWith("/logout?scope=local"))).toHaveLength(3);
	expect(jar.has(KEYRING)).toBe(false);
	expect(jar.has(SESSION)).toBe(false);
	expect(res.headers.get("location")).toBe("https://seichi.test/sign");
	expect(logServerError).not.toHaveBeenCalled();
});

it("tutti, a servizio giù: il portachiavi sparisce lo stesso e si registra", async () => {
	signIn(HOUR);
	keep("bruno", "carla");
	const { res } = await call(() => new Response("{}", { status: 503 }));
	expect(jar.has(KEYRING)).toBe(false);
	expect(res.status).toBe(302);
	expect(logServerError).toHaveBeenCalledWith("[uscita] chiavi non revocate sul server:", "2 di 2");
});

it("tutti, con un rinnovo che non risponde mai: dopo quattro secondi si esce", async () => {
	signIn(HOUR);
	keep("bruno");
	const working = service();
	const { res } = await call(
		(url, init) => (url.pathname === "/auth/v1/token" ? new Promise<Response>(() => {}) : working(url, init)),
		"",
		4100,
	);
	expect(res.status).toBe(302);
	expect(jar.has(KEYRING)).toBe(false);
});

it("solo questo: passa al primo account che risponde", async () => {
	signIn(HOUR, jwt("utente"));
	keep("bruno", "carla", "dario");
	const { res } = await call(service(["bruno"]), "?solo=questo");
	expect(res.headers.get("location")).toBe("https://seichi.test/");
	expect(jar.has(SESSION)).toBe(true);
	// bruno è finito, carla è attiva, dario resta.
	expect(JSON.parse(jar.get(KEYRING)!).map((k: { userId: string }) => k.userId)).toEqual(["dario"]);
});

it("solo questo, senza altri account: all'accesso", async () => {
	signIn(HOUR, jwt("utente"));
	const { res } = await call(service(), "?solo=questo");
	expect(res.headers.get("location")).toBe("https://seichi.test/sign");
	expect(jar.has(SESSION)).toBe(false);
});

it("solo questo, col prossimo che non risponde mai: dopo sei secondi si esce lo stesso, e le chiavi restano", async () => {
	signIn(HOUR, jwt("utente"));
	keep("bruno");
	const working = service();
	const { res } = await call(
		(url, init) => (url.pathname === "/auth/v1/token" ? new Promise<Response>(() => {}) : working(url, init)),
		"?solo=questo",
		6100,
	);
	expect(res.headers.get("location")).toBe("https://seichi.test/sign");
	expect(jar.has(SESSION)).toBe(false);
	expect(JSON.parse(jar.get(KEYRING)!)).toHaveLength(1);
});

it("solo questo, a servizio giù: all'accesso, e le chiavi restano", async () => {
	signIn(HOUR, jwt("utente"));
	keep("bruno", "carla");
	const { res, asked } = await call(() => new Response("{}", { status: 503 }), "?solo=questo");
	expect(res.headers.get("location")).toBe("https://seichi.test/sign");
	expect(jar.has(SESSION)).toBe(false);
	expect(JSON.parse(jar.get(KEYRING)!)).toHaveLength(2);
	expect(asked.some((url) => url.includes("grant_type=refresh_token"))).toBe(true);
});
