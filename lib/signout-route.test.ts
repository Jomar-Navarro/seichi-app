import { NextRequest } from "next/server";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { POST } from "@/app/auth/signout/route";

/*
 * La route dell'uscita (#301, #292), con l'auth-js vero e un servizio di accesso finto, che in
 * Playwright non si può spegnere. ⚠️ Chi la chiama toglie il PIN se l'uscita è riuscita: un «sì» con
 * la sessione ancora nei cookie lascerebbe il dispositivo aperto e senza blocco. Con `local` che i
 * cookie se ne vadano anche a servizio giù lo decide auth-js, quindi si prova lui: un
 * aggiornamento che cambiasse ordine cadrebbe qui.
 *
 * Controprova: senza `{ scope: "local" }` cadono tutte.
 */
const { jar } = vi.hoisted(() => ({ jar: new Map<string, string>() }));
vi.mock("next/headers", () => ({
	cookies: async () => ({
		getAll: () => [...jar].map(([name, value]) => ({ name, value })),
		set: (name: string, value: string, options?: { maxAge?: number }) =>
			options?.maxAge === 0 ? jar.delete(name) : jar.set(name, value),
	}),
}));
vi.mock("@/lib/i18n/server", () => ({ clearCurrencyCookie: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logServerError: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const SESSION = "sb-accesso-auth-token";
const HOUR = 3600;

function signIn(expiresIn: number) {
	const session = {
		access_token: "di-accesso",
		refresh_token: "di-rinnovo",
		token_type: "bearer",
		expires_in: HOUR,
		expires_at: Math.floor(Date.now() / 1000) + expiresIn,
		user: { id: "utente" },
	};
	jar.set(SESSION, `base64-${Buffer.from(JSON.stringify(session)).toString("base64url")}`);
}

/** Il servizio risponde sempre così. Un rinnovo si ritenta per mezzo minuto: l'orologio è finto. */
async function post(status: number) {
	const asked: string[] = [];
	vi.stubGlobal("fetch", async (url: string) => {
		asked.push(url);
		return new Response(status === 204 ? null : "{}", { status });
	});
	const answer = POST(new NextRequest("https://seichi.test/auth/signout", { method: "POST" }));
	await vi.advanceTimersByTimeAsync(60_000);
	return { res: await answer, asked };
}

beforeEach(() => {
	vi.useFakeTimers();
	vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://accesso.test");
	vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "chiave");
	jar.clear();
});
afterEach(() => {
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
