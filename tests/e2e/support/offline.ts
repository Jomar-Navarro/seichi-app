import type { Page } from "@playwright/test";
import { randomUUID } from "node:crypto";
import type { TestAccount } from "./accounts";
import { expect, login } from "./fixtures";

/**
 * Annotare una spesa senza rete (#309, #351): ciò che serve sia agli scenari del viaggio sia a
 * quelli della home.
 *
 * ⚠️ «Da app chiusa» vuol dire aprire `/` senza rete: il service worker risponde con la sua
 * pagina e l'indirizzo resta quello, com'è toccando l'icona sul telefono.
 */
export const BOOKMARK = "seichi-offline-bookmark";
export const notesKey = (id: string) => `seichi-offline-notes:${id}`;
export const stored = (page: Page, key: string) => page.evaluate((k) => localStorage.getItem(k), key);

export const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
export const note = (page: Page) => page.getByRole("button", { name: "Annota una spesa" });
export const toConfirm = (page: Page) => page.getByRole("button", { name: /spes[ae] da confermare/ });

/** Entra: il worker è in funzione, e il telefono sa chi può annotare. */
export async function enterOnPhone(page: Page, account: TestAccount) {
	await login(page, account);
	await expect.poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null), { timeout: 30_000 }).toBe(true);
	await expect.poll(() => stored(page, BOOKMARK)).toContain(account.id);
}

/** L'app si riapre dalla sua icona, senza rete. */
export async function reopenOffline(page: Page) {
	await page.context().setOffline(true);
	await page.goto("/");
	await expect(page.getByRole("heading", { name: "Sei offline" })).toBeVisible();
}

export type Note = { id: string; amount: number; currency: string; notes: string; at: string; outside?: true; trip?: string };

/** Annotazioni già sul telefono, nella forma di `lib/offline-notes.ts`. */
export async function jot(page: Page, account: string, notes: Note[]) {
	await page.evaluate(([key, value]) => localStorage.setItem(key, value), [notesKey(account), JSON.stringify(notes)] as const);
}
export const ramen = (day: string): Note => ({ id: randomUUID(), amount: 1200, currency: "JPY", notes: "Ramen", at: `${day}T13:42:00` });
export const market = (day: string): Note => ({ id: randomUUID(), amount: 12.5, currency: "EUR", notes: "Mercato", at: `${day}T12:10:00`, outside: true });

/** Il giorno del browser, che sta a Roma. */
export const dayOf = (page: Page, daysAgo = 0) =>
	page.evaluate((n) => {
		const d = new Date();
		d.setDate(d.getDate() - n);
		return d.toLocaleDateString("sv-SE");
	}, daysAgo);
