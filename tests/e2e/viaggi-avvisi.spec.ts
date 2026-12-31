import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { fakePush } from "./support/push";
import { seedBasic } from "./support/seed";
import { day, pickDay, POINT, seedStop, seedStopsTrip } from "./support/stops";

/**
 * I promemoria di un viaggio che avvisano (#394): si scelgono giorno, ora e anticipo, l'app dice quando
 * arriverà davvero o perché no, e l'avviso porta alla sua riga.
 *
 * Quando un avviso è dovuto, e che cosa conta, lo prova il database (`supabase/tests/promemoria-avvisi.test.sql`).
 *
 * Controprove:
 *   a1 · `fillZones()` che non scrive niente: cade «all'ora di là», sul fuso della tappa;
 *   a2 · `alertMoment()` che non nomina mai il posto: cade «all'ora di là», sulla frase;
 *   a3 · `setDate("")` che non toglie ora e avviso: cade «all'ora di là», in fondo;
 *   a4 · `coming()` sempre vero: cade «già passato», sulla campanella della riga;
 *   a5 · `pointAt()` che non fa niente: cade «porta alla sua riga».
 */
// Il giorno di chi guarda e quello dei dati sono lo stesso a ogni ora; Tokyo resta un altro fuso.
test.use({ timezoneId: "UTC" });

const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const line = (page: Page, title: string) => page.getByRole("button", { name: new RegExp(`^${title}`) }).filter({ visible: true });
const words = (iso: string, options: Intl.DateTimeFormatOptions) => new Date(`${iso}T12:00:00Z`).toLocaleDateString("it-IT", { timeZone: "UTC", ...options });
const long = (iso: string) => words(iso, { weekday: "long", day: "numeric", month: "long" });
const task = (a: TestAccount) => a.rest<Record<string, string | null>[]>("GET", "trip_tasks?select=due_date,due_time,alert,time_zone&title=eq.Kit%20Kat");

/** Un viaggio fra dieci giorni, con Tokyo sulla mappa e un regalo da riportare. */
async function seed(page: Page, account: TestAccount) {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, -10, -20);
	await seedStop(account, id, "Tokyo", -10, -20, POINT.tokyo);
	const row = randomUUID();
	await account.rest("POST", "trip_tasks", { id: row, user_id: account.id, trip_id: id, kind: "regalo", title: "Kit Kat", leg: "ritorno", person: "Anna" });
	await login(page, account);
	return { id, row };
}

test("un promemoria scritto qui avvisa all'ora di là", async ({ page, account }) => {
	await fakePush(page, "granted", account.id);
	const { id } = await seed(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await line(page, "Kit Kat").click();
	const panel = sheet(page, "Regalo");
	await expect(panel.getByRole("textbox", { name: "Ora" }), "senza un giorno non c'è un'ora").toHaveCount(0);
	await panel.getByText("Data", { exact: true }).locator("..").getByRole("button").first().click();
	await expect(panel.getByRole("button", { name: /^Il giorno prima di tornare/ })).toBeVisible();
	await panel.getByRole("button", { name: /^L'ultimo giorno del viaggio/ }).click();
	// La copia del calendario che sfuma tiene alto il foglio: quando va via, il foglio scorre e chiude la tendina.
	await expect(panel.getByText("L'ultimo giorno del viaggio")).toHaveCount(0);
	await panel.getByRole("textbox", { name: "Ora" }).fill("18:30");
	await panel.getByRole("button", { name: "Avviso Nessuno" }).click();
	await page.getByRole("option", { name: "1 ora prima" }).click();

	// Spente: lo dice, e si accendono da qui senza perdere ciò che è scritto.
	await expect(panel.getByText("Su questo dispositivo le notifiche sono spente: qui l'avviso resta nella campanella.")).toBeVisible();
	await panel.getByRole("button", { name: "Attiva le notifiche" }).click();
	await expect(panel.getByText(`Arriva ${long(day(-20))} alle 17:30, ora di Tokyo.`)).toBeVisible();
	await expect(panel.locator(":focus"), "il comando se n'è andato, il fuoco resta nel pannello").toHaveCount(1);
	expect(await account.rest("GET", "push_subscriptions?select=id")).toHaveLength(1);
	await panel.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(panel).toHaveCount(0);
	const written = words(day(-20), { day: "numeric", month: "long" });
	await expect(line(page, "Kit Kat")).toContainText(`${written}, 18:30`);
	await expect(line(page, "Kit Kat")).toContainText("con avviso");
	expect(await task(account)).toEqual([{ due_date: day(-20), due_time: "18:30:00", alert: "1h", time_zone: "UTC" }]);
	expect(await account.rest("GET", "trip_stops?select=time_zone"), "la tappa scritta prima ha il suo fuso").toEqual([{ time_zone: "Asia/Tokyo" }]);

	// Senza un'ora l'anticipo si conta in giorni, senza un giorno non resta niente.
	await line(page, "Kit Kat").click();
	await panel.getByRole("textbox", { name: "Ora" }).fill("");
	await expect(panel.getByRole("button", { name: "Avviso Il giorno stesso, alle 09:00" })).toBeVisible();
	await panel.getByRole("button", { name: "Togli la data" }).click();
	await expect(panel.getByRole("button", { name: /^Avviso/ })).toHaveCount(0);
	await panel.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(panel).toHaveCount(0);
	expect(await task(account)).toEqual([{ due_date: null, due_time: null, alert: null, time_zone: null }]);
});

test("l'avviso di un elenco di regali si mette, si legge e si toglie", async ({ page, account }) => {
	await fakePush(page, "denied", account.id);
	const { id } = await seed(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await expect(page.getByRole("button", { name: "Avvisami dei regali per l'andata" }), "niente da portare, niente da ricordare").toHaveCount(0);
	await page.getByRole("button", { name: "Avvisami dei regali per il ritorno" }).filter({ visible: true }).click();
	const panel = sheet(page, "Avviso dei regali");
	await expect(panel.getByRole("button", { name: "Salva avviso" })).toBeDisabled();
	await panel.getByText("Data", { exact: true }).locator("..").getByRole("button").first().click();
	await panel.getByRole("button", { name: /^Il giorno prima di tornare/ }).click();
	await panel.getByRole("button", { name: "Attiva le notifiche" }).click();
	await expect(panel.getByText(/^Le hai bloccate per Seichi/), "rifiutate: dice dove riconsentirle").toBeVisible();
	await panel.getByRole("button", { name: "Salva avviso" }).click();
	await expect(panel).toHaveCount(0);
	const set = page.getByRole("button", { name: `Avviso dei regali per il ritorno: ${words(day(-19), { day: "numeric", month: "short" })}, 09:00` }).filter({ visible: true });
	await expect(set).toBeVisible();
	expect(await account.rest("GET", "trip_gift_alerts?select=leg,due_date,due_time")).toEqual([{ leg: "ritorno", due_date: day(-19), due_time: null }]);

	await set.click();
	await panel.getByRole("button", { name: "Togli l'avviso" }).click();
	await expect(panel.getByRole("button", { name: "Annulla" })).toBeVisible();
	await page.waitForTimeout(450);
	await panel.getByRole("button", { name: "Togli l'avviso" }).click();
	await expect(panel).toHaveCount(0);
	await expect(page.getByRole("button", { name: "Avvisami dei regali per il ritorno" }).filter({ visible: true })).toBeVisible();
	expect(await account.rest("GET", "trip_gift_alerts?select=leg")).toEqual([]);
});

test("un momento già passato si dice, e la riga non promette niente", async ({ page, account }) => {
	const { id } = await seed(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await line(page, "Kit Kat").click();
	const panel = sheet(page, "Regalo");
	await pickDay(panel, "Data", day(0));
	await panel.getByRole("textbox", { name: "Ora" }).fill("00:00");
	await panel.getByRole("button", { name: "Avviso Nessuno" }).click();
	await page.getByRole("option", { name: "All'ora stabilita" }).click();
	await expect(panel.getByText("Questo momento è già passato: l'avviso non arriverà.")).toBeVisible();
	await panel.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(panel).toHaveCount(0);
	await expect(line(page, "Kit Kat")).toContainText("00:00");
	await expect(line(page, "Kit Kat")).not.toContainText("con avviso");
});

test("l'avviso porta alla sua riga, o al suo elenco", async ({ page, account }) => {
	const { id, row } = await seed(page, account);
	for (let i = 0; i < 14; i++) await account.rest("POST", "trip_tasks", { user_id: account.id, trip_id: id, kind: "ricordare", title: `Cosa ${i}` });
	const gift = page.getByRole("checkbox", { name: "Kit Kat" }).filter({ visible: true });
	for (const query of [`riga=${row}`, "elenco=ritorno"]) {
		await open(page, `/viaggi/${id}/promemoria?${query}`);
		await expect(gift, query).toBeInViewport();
		await expect(gift, query).toBeFocused();
	}
	// Una cosa tolta nel frattempo: la pagina si apre lo stesso.
	await open(page, `/viaggi/${id}/promemoria?riga=${randomUUID()}`);
	await expect(page.getByRole("heading", { name: "Regali", exact: true })).toBeVisible();
	await expect(gift).not.toBeFocused();
});
