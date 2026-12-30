import { createCipheriv, createECDH, createPrivateKey, hkdfSync, randomBytes, sign } from "node:crypto";
import { SITE_URL } from "@/lib/site-url";

/**
 * Spedire una notifica al servizio del telefono (#167): il messaggio cifrato (RFC 8291) e la firma
 * che dice chi lo manda (VAPID, RFC 8292). Sono due pagine di standard fermo dal 2017 con i suoi
 * vettori di prova, che `web-push.test.ts` ripete: per questo non c'è una dipendenza.
 *
 * ⚠️ Solo server: legge `VAPID_PRIVATE_KEY`.
 */

export type PushDevice = { endpoint: string; p256dh: string; auth: string };

/** Ciò che il service worker mostra (`app/sw.ts`). */
export type PushMessage = {
	title: string;
	body?: string;
	/** Dove porta il tocco: un percorso dell'app. */
	url: string;
	/** Due avvisi con lo stesso `tag` diventano uno: un invio ripetuto non raddoppia. */
	tag: string;
};

/**
 * - `sent`: il servizio l'ha preso in consegna;
 * - `gone`: quel dispositivo non c'è più, e l'iscrizione si toglie;
 * - `retry`: un guasto, da ritentare.
 */
export type PushResult = "sent" | "gone" | "retry";

const TIMEOUT_MS = 10_000;

/**
 * ⚠️ L'indirizzo lo dà il client, e l'app ci fa una POST: solo i servizi dei browser. Gemella del
 * vincolo `push_subscriptions_endpoint_check`.
 */
const ENDPOINT =
	/^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|web\.push\.apple\.com|[a-z0-9-]+\.notify\.windows\.com)\//;

export function isPushEndpoint(value: unknown): value is string {
	return typeof value === "string" && value.length <= 1000 && ENDPOINT.test(value);
}

const curve = () => createECDH("prime256v1");
const hkdf = (salt: Uint8Array, key: Uint8Array, info: string | Uint8Array, length: number) =>
	Buffer.from(hkdfSync("sha256", key, salt, info, length));

/** Il corpo cifrato, in un record solo. `fixed` serve ai vettori dello standard. */
export function encryptPush(
	text: string,
	device: Pick<PushDevice, "p256dh" | "auth">,
	fixed?: { salt: Buffer; privateKey: Buffer },
): Buffer {
	const theirs = Buffer.from(device.p256dh, "base64url");
	const sender = curve();
	if (fixed) sender.setPrivateKey(fixed.privateKey);
	else sender.generateKeys();
	const ours = sender.getPublicKey();
	const salt = fixed?.salt ?? randomBytes(16);

	const shared = sender.computeSecret(theirs);
	const info = Buffer.concat([Buffer.from("WebPush: info\0"), theirs, ours]);
	const key = hkdf(Buffer.from(device.auth, "base64url"), shared, info, 32);
	const cipher = createCipheriv(
		"aes-128-gcm",
		hkdf(salt, key, "Content-Encoding: aes128gcm\0", 16),
		hkdf(salt, key, "Content-Encoding: nonce\0", 12),
	);

	const recordSize = Buffer.alloc(4);
	recordSize.writeUInt32BE(4096);
	return Buffer.concat([
		salt,
		recordSize,
		Buffer.from([ours.length]),
		ours,
		cipher.update(text),
		// Il delimitatore dell'ultimo record.
		cipher.update(Buffer.from([2])),
		cipher.final(),
		cipher.getAuthTag(),
	]);
}

/** L'intestazione `Authorization`, per il solo servizio di quell'indirizzo e per dodici ore. */
export function vapidHeader(endpoint: string, privateKey: string, subject: string, now: number): string {
	const pair = curve();
	pair.setPrivateKey(privateKey, "base64url");
	const point = pair.getPublicKey();
	const key = createPrivateKey({
		format: "jwk",
		key: {
			kty: "EC",
			crv: "P-256",
			d: privateKey,
			x: point.subarray(1, 33).toString("base64url"),
			y: point.subarray(33).toString("base64url"),
		},
	});
	const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
	const unsigned = `${encode({ typ: "JWT", alg: "ES256" })}.${encode({
		aud: new URL(endpoint).origin,
		exp: Math.floor(now / 1000) + 12 * 3600,
		sub: subject,
	})}`;
	const signature = sign("sha256", Buffer.from(unsigned), { key, dsaEncoding: "ieee-p1363" });
	return `vapid t=${unsigned}.${signature.toString("base64url")}, k=${point.toString("base64url")}`;
}

/** Spedisce. `ttl` in secondi: oltre, il servizio butta l'avviso invece di consegnarlo tardi. */
export async function sendPush(
	device: PushDevice,
	message: PushMessage,
	ttl: number,
): Promise<{ result: PushResult; reason?: string }> {
	const privateKey = process.env.VAPID_PRIVATE_KEY;
	if (!privateKey) return { result: "retry", reason: "VAPID_PRIVATE_KEY mancante" };
	if (!isPushEndpoint(device.endpoint)) return { result: "retry", reason: "indirizzo non ammesso" };
	try {
		const res = await fetch(device.endpoint, {
			method: "POST",
			headers: {
				authorization: vapidHeader(device.endpoint, privateKey, SITE_URL, Date.now()),
				"content-encoding": "aes128gcm",
				"content-type": "application/octet-stream",
				ttl: String(Math.max(0, Math.floor(ttl))),
				// Un telefono fermo da un po' rimanda gli avvisi normali: questi hanno un'ora.
				urgency: "high",
			},
			body: new Uint8Array(encryptPush(JSON.stringify(message), device)),
			redirect: "error",
			signal: AbortSignal.timeout(TIMEOUT_MS),
		});
		if (res.ok) return { result: "sent" };
		if (res.status === 404 || res.status === 410) return { result: "gone" };
		// ⚠️ Mai l'indirizzo: chi ce l'ha riconosce il telefono.
		return { result: "retry", reason: `HTTP ${res.status} ${(await res.text()).slice(0, 200)}` };
	} catch (e) {
		return { result: "retry", reason: e instanceof Error ? e.message : String(e) };
	}
}
