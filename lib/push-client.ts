import type { PushDevice } from "@/lib/web-push";

/**
 * Le notifiche viste dal browser (#167): che cosa può questo dispositivo, l'iscrizione, e il
 * promemoria di averle accese. Solo client.
 *
 * L'iscrizione del browser è UNA per dispositivo, e può servire più account (#292): spegnerle per un
 * account toglie la sua riga dal database, mai l'iscrizione.
 */

/** Ciò che il server sa di questo dispositivo per questo account. */
export type SavedDevice = PushDevice & { timeZone: string; renewals: boolean };
/** Il promemoria: ciò che è stato salvato, in quale sessione, e quando il server l'ha confermato. */
type Note = Pick<SavedDevice, "endpoint" | "timeZone" | "renewals"> & { sessionId: string; checked: number };

const CHANGED = "seichi-push";

/** Di chi è la pagina aperta, detto da `PushSync`: chi accende le notifiche fuori dalle Preferenze lo legge qui (#394). */
type Viewer = { userId: string; sessionId: string };
let viewer: Viewer | null = null;
export const pushViewer = () => viewer;
export function setPushViewer(next: Viewer | null): void {
	viewer = next;
	window.dispatchEvent(new Event(CHANGED));
}

export type PushSupport = "yes" | "install" | "no";

export function pushSupport(): PushSupport {
	if ("serviceWorker" in navigator && "PushManager" in window && "Notification" in window) return "yes";
	// Su iPhone e iPad `PushManager` c'è solo nell'app installata. L'iPad si presenta come un Mac.
	const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
	return ios ? "install" : "no";
}

/** L'iscrizione che c'è già, o `null`. In sviluppo non c'è worker, e `ready` aspetterebbe per sempre. */
export async function currentSubscription(): Promise<PushSubscription | null> {
	const registration = await navigator.serviceWorker.getRegistration();
	return (await registration?.pushManager.getSubscription()) ?? null;
}

const READY_MS = 10_000;

/** Iscrive il dispositivo, o ridà l'iscrizione che c'è. Il permesso dev'essere già dato: chiederlo vuole un gesto. */
export async function subscribeDevice(): Promise<PushSubscription> {
	const registration = await Promise.race([
		navigator.serviceWorker.ready,
		new Promise<never>((_, reject) => setTimeout(() => reject(new Error("nessun service worker")), READY_MS)),
	]);
	const key = Uint8Array.from(atob(process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));
	// Fatta con un'altra chiave non riceverebbe niente, e `subscribe()` rifiuterebbe questa.
	const old = await registration.pushManager.getSubscription();
	const oldKey = old?.options.applicationServerKey;
	if (old && oldKey && !sameBytes(new Uint8Array(oldKey), key)) await old.unsubscribe();
	return registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
}

const sameBytes = (a: Uint8Array, b: Uint8Array) => a.length === b.length && a.every((byte, i) => byte === b[i]);

export function describe(subscription: PushSubscription): PushDevice & { timeZone: string } {
	const { endpoint, keys } = subscription.toJSON();
	return {
		endpoint: endpoint!,
		p256dh: keys!.p256dh,
		auth: keys!.auth,
		timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
	};
}

// ---------------------------------------------------------------------------
// Il promemoria
// ---------------------------------------------------------------------------
// Serve a due cose: a dire «Attive» in Preferenze senza chiedere a nessuno, e a riaccenderle a chi
// rientra, perché il database toglie l'iscrizione quando la sessione finisce.

const noteKey = (userId: string) => `seichi-push:${userId}`;

export function readNote(userId: string): Note | null {
	try {
		return JSON.parse(localStorage.getItem(noteKey(userId)) ?? "null");
	} catch {
		return null;
	}
}

export function writeNote(userId: string, note: Note | null): void {
	try {
		if (note) localStorage.setItem(noteKey(userId), JSON.stringify(note));
		else localStorage.removeItem(noteKey(userId));
	} catch {
		// Memoria bloccata: gli avvisi arrivano lo stesso, la riga in Preferenze dirà «Spente».
	}
	window.dispatchEvent(new Event(CHANGED));
}

/** La riga in Preferenze. */
export function pushSummary(userId: string): "on" | "off" | "blocked" {
	if (pushSupport() !== "yes") return "off";
	if (Notification.permission === "denied") return "blocked";
	return Notification.permission === "granted" && readNote(userId) ? "on" : "off";
}

/** Il permesso si cambia fuori dall'app: si rilegge a ogni ritorno. */
export function subscribePushSummary(onChange: () => void): () => void {
	window.addEventListener(CHANGED, onChange);
	document.addEventListener("visibilitychange", onChange);
	return () => {
		window.removeEventListener(CHANGED, onChange);
		document.removeEventListener("visibilitychange", onChange);
	};
}
