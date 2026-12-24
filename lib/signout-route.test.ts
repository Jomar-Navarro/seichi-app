import { NextRequest } from "next/server";
import { expect, it, vi } from "vitest";
import { POST } from "@/app/auth/signout/route";

/*
 * La route dell'uscita (#301). È l'unica prova con dipendenze finte, perché il servizio di accesso
 * che non risponde non si può accendere in Playwright, che finge la risposta della route e non la
 * esegue. ⚠️ Chi la chiama toglie il PIN se l'uscita è riuscita: un «sì» falso lascia la sessione
 * aperta e nessun blocco.
 */
const { signOut } = vi.hoisted(() => ({ signOut: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ auth: { signOut } }) }));
vi.mock("@/lib/i18n/server", () => ({ clearCurrencyCookie: vi.fn() }));
vi.mock("@/lib/errors", () => ({ logServerError: vi.fn() }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

const post = () => POST(new NextRequest("https://seichi.test/auth/signout", { method: "POST" }));

it("se il servizio di accesso non risponde, l'uscita dice di no e non rimanda da nessuna parte", async () => {
	signOut.mockResolvedValue({ error: { message: "fetch failed" } });
	const res = await post();
	expect(res.status).toBe(503);
	expect(res.headers.get("location")).toBeNull();
});

it("a uscita riuscita porta all'accesso", async () => {
	signOut.mockResolvedValue({ error: null });
	const res = await post();
	expect(res.status).toBe(302);
	expect(res.headers.get("location")).toBe("https://seichi.test/sign");
});
