import { randomUUID } from "node:crypto";
import type { Locator, Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { insertMovements, seedBasic } from "./support/seed";
import { day, POINT, seedStop, seedStopsTrip } from "./support/stops";

/**
 * Il calendario si vede intero in ogni pannello che chiede una data (#394): si apre sotto il campo
 * senza occupare spazio, e in un foglio basso se ne vedeva una riga. Un pannello nuovo entra qui.
 *
 * Controprova: `roomInSheet()` che non fa niente: cade sull'avviso dei regali.
 */
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const click = (page: Page, name: string | RegExp) => page.getByRole("button", { name }).filter({ visible: true }).first().click();

async function seed(account: TestAccount) {
	const s = await seedBasic(account);
	await insertMovements(account, [{ type: "spesa", amount: 23, account_id: s.accounts.principale, category_id: s.cat("Ristoranti") }]);
	await account.rest("POST", "recurring_rules", { user_id: account.id, account_id: s.accounts.principale, category_id: s.cat("Spotify"), type: "abbonamento", amount: 11, frequency: "mensile", start_date: day(-3), next_run: day(-3) });
	const trip = await seedStopsTrip(account, s.accounts.principale, -10, -20);
	await seedStop(account, trip, "Tokyo", -10, -20, POINT.tokyo);
	const row = { user_id: account.id, trip_id: trip };
	await account.rest("POST", "trip_tasks", { ...row, id: randomUUID(), kind: "regalo", title: "Kit Kat", leg: "ritorno" });
	await account.rest("POST", "trip_tasks", { ...row, id: randomUUID(), kind: "regalo", title: "Olio", leg: "andata" });
	await account.rest("POST", "trip_tasks", { ...row, id: randomUUID(), kind: "ricordare", title: "Adattatore" });
	return trip;
}

/** Pannello, i nomi dei campi con una data, e come ci si arriva. */
const panels = (trip: string): { name: string; fields: string[]; reach: (page: Page) => Promise<void> }[] => [
	{ name: "Avviso per tutti i regali", fields: ["Data"], reach: async (p) => (await open(p, `/viaggi/${trip}/promemoria`), click(p, /^Avvisami di tutti i regali per l'andata/)) },
	{ name: "Avviso per tutti i regali", fields: ["Data"], reach: async (p) => (await open(p, `/viaggi/${trip}`), click(p, /^Avvisami di tutti i regali per il ritorno/)) },
	{ name: "Regalo", fields: ["Data"], reach: async (p) => (await open(p, `/viaggi/${trip}/promemoria`), click(p, /^Kit Kat/)) },
	{ name: "Da ricordare", fields: ["Data"], reach: async (p) => (await open(p, `/viaggi/${trip}/promemoria`), click(p, /^Adattatore/)) },
	{ name: "Nuovo viaggio", fields: ["Dal", "Al"], reach: async (p) => (await open(p, "/viaggi"), click(p, "Nuovo viaggio")) },
	{ name: "Nuova tappa", fields: ["Dal", "Al"], reach: async (p) => (await open(p, `/viaggi/${trip}/tappe`), click(p, "Aggiungi una tappa")) },
	{ name: "Nuovo volo", fields: ["Parte il", "Arriva il"], reach: async (p) => (await open(p, `/viaggi/${trip}/tappe`), click(p, "Aggiungi un volo")) },
	{ name: "Nuovo obiettivo", fields: ["Scadenza (facoltativa)"], reach: async (p) => (await open(p, "/risparmi"), click(p, /Nuovo obiettivo/)) },
	{ name: "Modifica movimento", fields: ["Data"], reach: async (p) => (await open(p, "/?conto="), click(p, /Ristoranti/)) },
	{ name: "Modifica ricorrenza", fields: ["Prossima data"], reach: async (p) => (await open(p, "/impostazioni/ricorrenti"), click(p, "Modifica")) },
];

/** Il campo della data accanto alla sua etichetta. */
const dateField = (panel: Locator, label: string) => panel.getByText(label, { exact: true }).locator("..").getByRole("button").first();

for (const size of [{ width: 393, height: 852 }, { width: 375, height: 667 }]) {
	test(`in ogni pannello il calendario si vede intero, a ${size.width}×${size.height}`, async ({ page, account }) => {
		test.setTimeout(240_000);
		await page.setViewportSize(size);
		const trip = await seed(account);
		await login(page, account);
		for (const { name, fields, reach } of panels(trip)) {
			await reach(page);
			const panel = sheet(page, name);
			await expect(panel, name).toBeVisible();
			for (const label of fields) {
				const where = `${name}, «${label}»`;
				await dateField(panel, label).click();
				const back = panel.getByRole("button", { name: "Mese precedente" });
				const last = back.locator("xpath=../following-sibling::div[last()]").getByRole("button").last();
				await expect.soft(back, `${where}: il mese`).toBeInViewport({ ratio: 1 });
				await expect.soft(last, `${where}: l'ultimo giorno`).toBeInViewport({ ratio: 1 });
				await page.keyboard.press("Escape");
				await expect(back, where).toHaveCount(0);
			}
		}
	});
}
