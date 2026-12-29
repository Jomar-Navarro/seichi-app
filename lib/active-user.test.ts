import { describe, expect, it } from "vitest";
import { createServerClient } from "@supabase/ssr";
import { activeUserId } from "@/lib/active-user";

const URL_BASE = "https://accesso.test";
const KEY = "sb-accesso-auth-token";

const b64 = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");

/** Il cookie di sessione come lo scrive `@supabase/ssr`, con l'utente che risponde GoTrue. */
async function sessionCookies(user: object): Promise<string> {
	const jar = new Map<string, string>();
	const client = createServerClient(URL_BASE, "chiave", {
		cookies: {
			getAll: () => [...jar].map(([name, value]) => ({ name, value })),
			setAll: (all) => all.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
		},
		global: { fetch: async () => Response.json(user) },
	});
	const exp = Math.floor(Date.now() / 1000) + 3600;
	const { error } = await client.auth.setSession({
		access_token: `${b64({ alg: "HS256", typ: "JWT" })}.${b64({ sub: "x", exp })}.ZmlybWE`,
		refresh_token: "rinnovo",
	});
	expect(error).toBeNull();
	return ["seichi-lang=it", ...[...jar].map(([name, value]) => `${name}=${value}`), "seichi-currency=EUR"].join("; ");
}

describe("activeUserId", () => {
	it("legge il cookie intero, anche con un nome accentato", async () => {
		const cookies = await sessionCookies({ id: "anna", user_metadata: { full_name: "Nicolò 整地" } });
		expect(cookies).toContain(`${KEY}=`);
		expect(activeUserId(cookies, URL_BASE)).toBe("anna");
	});

	it("legge il cookie a pezzi", async () => {
		const cookies = await sessionCookies({ id: "anna", user_metadata: { nota: "è".repeat(4000) } });
		expect(cookies).toContain(`${KEY}.2=`);
		expect(activeUserId(cookies, URL_BASE)).toBe("anna");
	});

	it("non guarda la sessione di un altro progetto", async () => {
		const cookies = await sessionCookies({ id: "anna" });
		expect(activeUserId(cookies, "https://altro.test")).toBeNull();
	});

	it("senza sessione, o con un cookie che non si legge, non dice niente", async () => {
		const cookies = await sessionCookies({ id: "anna", user_metadata: { nota: "è".repeat(4000) } });
		for (const raw of ["", "seichi-lang=it", `${KEY}=`, `${KEY}=base64-%%`, `${KEY}=base64-bnVsbA`, `${KEY}=${"{}"}`]) {
			expect(activeUserId(raw, URL_BASE), raw).toBeNull();
		}
		// Un pezzo che manca: mezzo cookie di prima e mezzo di dopo.
		expect(activeUserId(cookies.replace(`${KEY}.1=`, "altro="), URL_BASE)).toBeNull();
	});
});
