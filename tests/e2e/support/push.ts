import type { Page } from "@playwright/test";

export const PUSH_ENDPOINT = "https://updates.push.services.mozilla.com/wpush/v2/e2e-";

/** Un dispositivo finto: `answer` è ciò che l'utente risponde alla domanda del permesso. */
export async function fakePush(page: Page, answer: "granted" | "denied", id: string) {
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
		[answer, PUSH_ENDPOINT + id],
	);
}
