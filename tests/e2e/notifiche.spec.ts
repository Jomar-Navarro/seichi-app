import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { E2E_PUSH_SECRET } from "./support/env";
import { BASE_URL, expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * Gli avvisi sul telefono (#167), dal browser in giù: la pagina «Notifiche», il worker che mostra
 * l'avviso, la route che lo consegna. Quando un avviso è dovuto lo decide il database
 * (`supabase/tests/avvisi-telefono.test.sql`), e la cifratura ha i vettori dello standard
 * (`lib/web-push.test.ts`).
 *
 * ⚠️ Il Chromium dei test non sa iscriversi a un servizio vero, e un test non deve chiamarlo: il
 * permesso e l'iscrizione sono finti (`fakePush`). Quelli veri si provano sul telefono.
 *
 * Controprove:
 *   c1 · in `PushSettings` chiedere il permesso al montaggio: cade «non chiede niente da sé»;
 *   c2 · in `PushSync` togliere il confronto sulla sessione: cade «chi rientra le ritrova»;
 *   c3 · in `removePushDevice` togliere il filtro sull'indirizzo: cade «spegne solo questo»;
 *   c4 · in `app/sw.ts` togliere l'ascoltatore `push`: cade «il worker mostra l'avviso»;
 *   c5 · in `connectDevice` togliere il ramo `gone`: cade «un'iscrizione morta si rifà»;
 *   c6 · nella route togliere `hasBearer`: cade «senza segreto».
 */

const ENDPOINT = "https://updates.push.services.mozilla.com/wpush/v2/e2e-";

/** Un dispositivo finto: `answer` è ciò che l'utente risponde alla domanda del permesso. */
async function fakePush(page: Page, answer: "granted" | "denied", id: string) {
	await page.addInitScript(
		([answer, endpoint]) => {
			const get = (k: string) => localStorage.getItem(k);
			Object.defineProperty(Notification, "permission", { get: () => get("e2e-permesso") ?? "default" });
			Notification.requestPermission = async () => {
				localStorage.setItem("e2e-domande", String(Number(get("e2e-domande") ?? 0) + 1));
				localStorage.setItem("e2e-permesso", answer);
				return answer as NotificationPermission;
			};
			// Come il browser: la stessa finché non la si disdice, poi una nuova.
			const subscription = {
				get endpoint() {
					return endpoint + (get("e2e-rifatta") ?? "");
				},
				options: { applicationServerKey: null },
				toJSON: () => ({ endpoint: endpoint + (get("e2e-rifatta") ?? ""), keys: { p256dh: "A".repeat(87), auth: "B".repeat(22) } }),
				unsubscribe: async () => (localStorage.removeItem("e2e-iscritto"), localStorage.setItem("e2e-rifatta", "-nuova"), true),
			} as unknown as PushSubscription;
			PushManager.prototype.getSubscription = async () => (get("e2e-iscritto") ? subscription : null);
			PushManager.prototype.subscribe = async () => (localStorage.setItem("e2e-iscritto", "1"), subscription);
		},
		[answer, ENDPOINT + id],
	);
}

const devices = async (a: TestAccount) =>
	(await a.rest("GET", "push_subscriptions?select=endpoint,renewals,time_zone,session_id&order=endpoint")) as {
		endpoint: string;
		renewals: boolean;
		time_zone: string;
		session_id: string;
	}[];

const main = (page: Page) => page.getByRole("switch", { name: "Notifiche su questo dispositivo" });
const renewals = (page: Page) => page.getByRole("switch", { name: "Rinnovi degli abbonamenti" });
const row = (page: Page) => page.getByRole("link", { name: /^Notifiche/ });

async function enter(page: Page, account: TestAccount) {
	await seedBasic(account);
	await login(page, account);
}

test("si accendono con un tocco, si scelgono i rinnovi, e si spengono", async ({ page, account }) => {
	await fakePush(page, "granted", account.id);
	await enter(page, account);
	await open(page, "/impostazioni");
	await expect(row(page)).toContainText("Spente");
	await row(page).click();

	await expect(main(page)).not.toBeChecked();
	await expect(main(page)).toBeEnabled();
	await expect(renewals(page)).toBeHidden();
	expect(await page.evaluate(() => localStorage.getItem("e2e-domande")), "non chiede niente da sé").toBeNull();

	await main(page).click();
	await expect(main(page)).toBeChecked();
	await expect(renewals(page)).toBeChecked();
	await expect.poll(() => devices(account)).toMatchObject([{ endpoint: ENDPOINT + account.id, renewals: true, time_zone: "Europe/Rome" }]);

	await renewals(page).click();
	await expect.poll(async () => (await devices(account))[0].renewals).toBe(false);
	await page.reload();
	await expect(main(page)).toBeChecked();
	await expect(renewals(page)).not.toBeChecked();

	await page.getByRole("link", { name: "Indietro" }).click();
	await expect(row(page)).toContainText("Attive");
	// Il passo avanti torna sulla pagina di prima, non su quella col vecchio interruttore.
	await page.goBack();
	await expect(renewals(page)).not.toBeChecked();

	// Un altro dispositivo dello stesso account: spegnere qui non lo tocca.
	const [{ session_id }] = await devices(account);
	await account.rest("POST", "push_subscriptions", {
		user_id: account.id,
		session_id,
		endpoint: `${ENDPOINT}altro`,
		p256dh: "A".repeat(87),
		auth: "B".repeat(22),
		time_zone: "Asia/Tokyo",
	});
	await main(page).click();
	await expect(main(page)).not.toBeChecked();
	await expect.poll(async () => (await devices(account)).map((d) => d.endpoint), "spegne solo questo").toEqual([`${ENDPOINT}altro`]);
	await open(page, "/impostazioni");
	await expect(row(page)).toContainText("Spente");
});

test("chi esce e rientra le ritrova accese, com'erano", async ({ page, account }) => {
	await fakePush(page, "granted", account.id);
	await enter(page, account);
	await open(page, "/impostazioni/notifiche");
	await main(page).click();
	await renewals(page).click();
	await expect.poll(async () => (await devices(account))[0]?.renewals).toBe(false);
	const [before] = await devices(account);

	await open(page, "/impostazioni");
	await page.getByRole("button", { name: "Esci", exact: true }).filter({ visible: true }).click();
	await expect(page).toHaveURL(/\/welcome$/);
	await login(page, account);

	await expect.poll(async () => (await devices(account))[0]?.session_id).not.toBe(before.session_id);
	expect(await devices(account)).toMatchObject([{ endpoint: before.endpoint, renewals: false }]);
});

test("un'iscrizione morta si rifà da sé, il giorno dopo", async ({ page, account }) => {
	await fakePush(page, "granted", account.id);
	await enter(page, account);
	await open(page, "/impostazioni/notifiche");
	await main(page).click();
	await expect(renewals(page)).toBeVisible();
	// Il servizio ha risposto che non c'è più, e l'ultimo controllo è di ieri.
	await account.rest("PATCH", `push_subscriptions?user_id=eq.${account.id}`, { gone_at: new Date().toISOString() });
	await page.evaluate((key) => {
		const note = JSON.parse(localStorage.getItem(key)!);
		localStorage.setItem(key, JSON.stringify({ ...note, checked: note.checked - 25 * 3_600_000 }));
	}, `seichi-push:${account.id}`);

	await open(page, "/impostazioni");
	await expect.poll(async () => (await devices(account)).map((d) => d.endpoint)).toEqual([`${ENDPOINT}${account.id}-nuova`]);
	await open(page, "/impostazioni/notifiche");
	await expect(main(page)).toBeChecked();
});

test("rifiutato il permesso, la pagina dice dove si riconsente", async ({ page, account }) => {
	await fakePush(page, "denied", account.id);
	await enter(page, account);
	await open(page, "/impostazioni/notifiche");
	await main(page).click();
	await expect(page.getByText("Le hai bloccate per Seichi.")).toBeVisible();
	await expect(main(page)).toBeDisabled();
	expect(await devices(account)).toEqual([]);

	// Riconsentite fuori dall'app: al ritorno si possono accendere.
	await page.evaluate(() => {
		localStorage.setItem("e2e-permesso", "granted");
		document.dispatchEvent(new Event("visibilitychange"));
	});
	await expect(main(page)).toBeEnabled();
	await expect(page.getByText("Le hai bloccate per Seichi.")).toBeHidden();
});

test("un salvataggio fallito rimette l'interruttore, e lo dice", async ({ page, account }) => {
	await fakePush(page, "granted", account.id);
	await enter(page, account);
	await open(page, "/impostazioni/notifiche");
	await page.route("**/impostazioni/notifiche", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 500 }) : r.continue()));
	await main(page).click();
	await expect(page.getByRole("status").filter({ hasText: "Non è stato possibile salvare. Riprova." })).toBeVisible();
	await expect(main(page)).not.toBeChecked();
});

test("il worker mostra l'avviso, anche illeggibile", async ({ page, context }) => {
	await page.goto("/welcome");
	await page.evaluate(() => navigator.serviceWorker.ready.then(() => null));
	// Il Chromium senza finestra nega sempre il permesso: si raccoglie ciò che il worker mostrerebbe.
	const [worker] = context.serviceWorkers();
	await worker.evaluate(() => {
		const scope = self as unknown as { shown: object[]; registration: ServiceWorkerRegistration };
		scope.shown = [];
		scope.registration.showNotification = async (title, options) => void scope.shown.push({ title, ...options });
	});

	const cdp = await context.newCDPSession(page);
	const registration = new Promise<string>((resolve) =>
		cdp.on("ServiceWorker.workerRegistrationUpdated", ({ registrations }) => registrations[0] && resolve(registrations[0].registrationId)),
	);
	await cdp.send("ServiceWorker.enable");
	const registrationId = await registration;
	for (const data of [
		JSON.stringify({ title: "Domani si rinnova Palestra", body: "Abbonamento mensile", url: "/impostazioni/ricorrenti", tag: "1" }),
		"non è JSON",
	]) {
		await cdp.send("ServiceWorker.deliverPushMessage", { origin: BASE_URL, registrationId, data });
	}
	await expect
		.poll(() => worker.evaluate(() => (self as unknown as { shown: object[] }).shown))
		.toEqual([
			{ title: "Domani si rinnova Palestra", body: "Abbonamento mensile", tag: "1", icon: "/icon-192.png", data: { url: "/impostazioni/ricorrenti" } },
			{ title: "Seichi", icon: "/icon-192.png", data: {} },
		]);
});

test("la route: senza segreto niente, e l'esito sta nel corpo", async ({ request }) => {
	const call = (authorization: string, kind = "renewal") =>
		request.post("/api/cron/avvisi", {
			maxRedirects: 0,
			headers: { authorization },
			// Un indirizzo che non è di un browser: la route non lo chiama.
			data: { id: "1", kind, payload: { name: "Palestra", frequency: "mensile" }, language: "it", ttl: 60, subscription: { endpoint: "https://evil.test/", p256dh: "", auth: "" } },
		});
	expect((await call("")).status(), "senza segreto").toBe(401);
	expect((await call("Bearer undefined")).status()).toBe(401);
	for (const kind of ["renewal", "un tipo di domani"]) {
		const res = await call(`Bearer ${E2E_PUSH_SECRET}`, kind);
		expect(res.status()).toBe(200);
		expect(await res.json()).toEqual({ result: "retry" });
	}
});
