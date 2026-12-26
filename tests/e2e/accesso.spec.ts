import { randomBytes, randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { localSql } from "./support/db";
import { localSupabase } from "./support/env";
import { BASE_URL, expect, test } from "./support/fixtures";

/**
 * L'arrivo da `/callback`, cioè dal link di un'email o da Google (#367). Il codice che GoTrue
 * spedirebbe si scrive nel database locale: da lì in poi la strada è quella vera.
 *
 * Si guarda la risposta e non la pagina: chi non ha una valuta a /start ce lo porta anche il
 * proxy, e uno scenario che aspettasse solo /start passerebbe per merito suo.
 *
 * Controprove:
 *   k1 · in `afterSignIn` togliere `syncPreferencesFromProfile`: cadono tutti e due, coi cookie di
 *        chi usava il dispositivo prima;
 *   k2 · lì, rendere sempre "/": cade chi non ha finito l'onboarding.
 */

/** Il browser di chi ha chiesto l'accesso, e che prima lo usava un altro. */
async function arrive(page: Page, account: TestAccount) {
	const verifier = randomBytes(32).toString("hex");
	const code = randomUUID();
	localSql(`
		insert into auth.flow_state (id, user_id, auth_code, code_challenge_method, code_challenge, provider_type,
			provider_access_token, provider_refresh_token, authentication_method, created_at, updated_at,
			auth_code_issued_at, email_optional)
		values (gen_random_uuid(), '${account.id}'::uuid, '${code}', 'plain', '${verifier}', 'email', '', '', 'magiclink',
			now(), now(), now(), false);
	`);
	const project = new URL(localSupabase().url).hostname.split(".")[0];
	await page.context().addCookies([
		{ name: `sb-${project}-auth-token-code-verifier`, value: `base64-${Buffer.from(JSON.stringify(verifier)).toString("base64url")}`, url: BASE_URL },
		{ name: "seichi-currency", value: "JPY", url: BASE_URL },
		{ name: "seichi-lang", value: "it", url: BASE_URL },
	]);
	const res = await page.request.get(`/callback?code=${code}`, { maxRedirects: 0 });
	const cookies = Object.fromEntries((await page.context().cookies()).map((c) => [c.name, c.value]));
	return { to: new URL(res.headers().location, BASE_URL).pathname, cookies, signedIn: Object.keys(cookies).some((n) => /auth-token(\.0)?$/.test(n)) };
}

test("chi arriva da un link trova la sua lingua e la sua valuta", async ({ page, account }) => {
	await account.rest("PATCH", `profiles?id=eq.${account.id}`, { currency: "USD", language: "en" });
	const { to, cookies, signedIn } = await arrive(page, account);
	expect(signedIn, "la sessione è aperta").toBe(true);
	expect(to).toBe("/");
	expect(cookies["seichi-currency"]).toBe("USD");
	expect(cookies["seichi-lang"]).toBe("en");
});

test("chi non ha finito l'onboarding va a /start, senza la valuta di chi c'era prima", async ({ page, account }) => {
	const { to, cookies, signedIn } = await arrive(page, account);
	expect(signedIn, "la sessione è aperta").toBe(true);
	expect(to).toBe("/start");
	expect(cookies["seichi-currency"]).toBeUndefined();
});
