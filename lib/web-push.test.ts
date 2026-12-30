import { createECDH, createPublicKey, verify } from "node:crypto";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/site-url", () => ({ SITE_URL: "https://seichi.test" }));
import { encryptPush, isPushEndpoint, sendPush, vapidHeader } from "@/lib/web-push";

const b64 = (s: string) => Buffer.from(s, "base64url");
// RFC 8291, sezione 5 e appendice A.
const DEVICE = {
	p256dh: "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
	auth: "BTBZMqHH6r4Tts7J_aSIgg",
};
const PRIVATE = "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw";

describe("encryptPush", () => {
	it("dà, byte per byte, l'esempio dello standard", () => {
		const out = encryptPush("When I grow up, I want to be a watermelon", DEVICE, {
			salt: b64("DGv6ra1nlYgDCS1FRnbzlw"),
			privateKey: b64(PRIVATE),
		});
		expect(out.toString("base64url")).toBe(
			"DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
		);
	});

	it("due messaggi uguali non si somigliano: chiave e sale sono nuovi", () => {
		expect(encryptPush("x", DEVICE).equals(encryptPush("x", DEVICE))).toBe(false);
	});
});

describe("vapidHeader", () => {
	it("si verifica con la chiave che porta con sé, e vale per quel servizio solo", () => {
		const now = Date.parse("2027-01-04T08:00:00Z");
		const header = vapidHeader("https://web.push.apple.com/abc", PRIVATE, "https://seichi.test", now);
		const [, t, k] = header.match(/^vapid t=(\S+), k=(\S+)$/)!;
		const [head, body, signature] = t.split(".");
		expect(JSON.parse(b64(body).toString())).toEqual({
			aud: "https://web.push.apple.com",
			exp: now / 1000 + 43200,
			sub: "https://seichi.test",
		});
		const point = b64(k);
		const pair = createECDH("prime256v1");
		pair.setPrivateKey(b64(PRIVATE));
		expect(point.equals(pair.getPublicKey())).toBe(true);
		const key = createPublicKey({
			format: "jwk",
			key: { kty: "EC", crv: "P-256", x: point.subarray(1, 33).toString("base64url"), y: point.subarray(33).toString("base64url") },
		});
		const ok = (data: string) => verify("sha256", Buffer.from(data), { key, dsaEncoding: "ieee-p1363" }, b64(signature));
		expect(ok(`${head}.${body}`)).toBe(true);
		expect(ok(`${head}.${body}x`)).toBe(false);
	});
});

describe("isPushEndpoint", () => {
	it.each([
		"https://fcm.googleapis.com/fcm/send/x",
		"https://web.push.apple.com/x",
		"https://updates.push.services.mozilla.com/wpush/v2/x",
		"https://wns2-par02p.notify.windows.com/w/?token=x",
	])("sì: %s", (url) => expect(isPushEndpoint(url)).toBe(true));
	it.each([
		"http://fcm.googleapis.com/x",
		"https://169.254.169.254/latest",
		"https://fcm.googleapis.com.evil.test/x",
		"https://fcm.googleapis.com@evil.test/x",
		"https://evil.test/https://fcm.googleapis.com/",
		"https://a.b.notify.windows.com.evil.test/",
		null,
	])("no: %s", (url) => expect(isPushEndpoint(url)).toBe(false));
});

describe("sendPush", () => {
	afterEach(() => vi.unstubAllGlobals());
	const device = { ...DEVICE, endpoint: "https://web.push.apple.com/x" };
	const message = { title: "t", url: "/", tag: "1" };
	const answer = (status: number) => {
		const fetch = vi.fn(async () => new Response(status === 201 ? null : "no", { status }));
		vi.stubGlobal("fetch", fetch);
		return fetch;
	};

	it.each([
		[201, "sent"],
		[404, "gone"],
		[410, "gone"],
		[403, "retry"],
		[429, "retry"],
		[500, "retry"],
	])("%i → %s", async (status, result) => {
		vi.stubEnv("VAPID_PRIVATE_KEY", PRIVATE);
		const fetch = answer(status);
		expect((await sendPush(device, message, 60)).result).toBe(result);
		expect(fetch).toHaveBeenCalledOnce();
	});

	it("un indirizzo qualunque non si chiama", async () => {
		vi.stubEnv("VAPID_PRIVATE_KEY", PRIVATE);
		const fetch = answer(201);
		expect((await sendPush({ ...device, endpoint: "https://evil.test/" }, message, 60)).result).toBe("retry");
		expect(fetch).not.toHaveBeenCalled();
	});

	it("senza chiave non si spedisce, e si dice", async () => {
		vi.stubEnv("VAPID_PRIVATE_KEY", "");
		expect(await sendPush(device, message, 60)).toEqual({ result: "retry", reason: "VAPID_PRIVATE_KEY mancante" });
	});
});
