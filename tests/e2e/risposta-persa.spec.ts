import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { choose, newMovement } from "./support/app";
import { localSupabase } from "./support/env";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";

/**
 * Il server ha scritto e la risposta si è persa (#366): ripetere, da sé o perché la ripete Next,
 * non deve creare una seconda riga.
 *
 * Il file intero è stato visto rosso sul codice di prima: due righe in ogni scenario. Le
 * controprove di oggi, una per una:
 *   r1 · `take()` di `useNewRow()` con un id nuovo ogni volta: cadono i «riprovato dopo l'errore»;
 *   r2 · in `saveTransaction()` `ignoreDuplicates` sempre falso: cade «lo ripete Next», la ripetizione
 *        annulla la correzione fatta altrove; sempre vero: cade «corretto e riprovato»;
 *   r3 · in `createRecurringRule()` `upsert` coi valori di partenza: i movimenti generati sono due;
 *   r4 · lì, togliere il confronto fra la regola salvata e quella mandata: cade «cambiata nel frattempo»;
 *   r5 · in `uploadAttachment()` nessun id: cadono le due della ricevuta;
 *   r6 · `createAccount()`, `createCategory()`, `createGoal()` senza il ramo «23505»: il pannello
 *        resta aperto con l'errore, e il nome corretto non si salva;
 *   r7 · in `AttachmentPicker` non togliere dalla coda le ricevute arrivate: cade «una ricevuta col
 *        servizio che risponde male», che ne conta due;
 *   r8 · togliere `onWrite()` dal `catch` di `handleSave`: cade «cambiata nel frattempo», sulla lista.
 */
type Loss = "rete" | "servizio";

/**
 * La prima action che porta `marker` arriva al server, e la sua risposta no. Con la rete che cade
 * Next la ripete da sé; con un 500 il pannello dice l'errore, e riprova chi lo usa. `meanwhile` è
 * ciò che succede altrove prima della ripetizione.
 */
async function loseReply(page: Page, marker: string, how: Loss, meanwhile?: () => Promise<unknown>) {
	let sent = 0;
	await page.route("**/*", async (route) => {
		const request = route.request();
		if (!request.headers()["next-action"] || !request.postDataBuffer()?.toString("latin1").includes(marker)) return route.fallback();
		if (sent++ > 0) return route.fallback();
		const reply = await route.fetch();
		expect(reply.ok(), "il server ha risposto").toBe(true);
		await meanwhile?.();
		return how === "rete" ? route.abort("connectionreset") : route.fulfill({ status: 500, body: "" });
	});
	return () => sent;
}

const wizard = (page: Page) => page.getByRole("dialog", { name: "Nuovo movimento" });
const note = (page: Page) => wizard(page).getByPlaceholder("Es. Trenord, Esselunga…");

async function start(page: Page, account: TestAccount, path = "/?conto=") {
	await seedBasic(account);
	await login(page, account);
	await open(page, path);
}

const movements = (account: TestAccount) =>
	account.rest<{ id: string; amount: number; notes: string | null; recurring_rule_id: string | null }[]>(
		"GET",
		"transactions?select=id,amount,notes,recurring_rule_id",
	);

const PNG_1X1 = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
	"base64",
);

test("un movimento, la rete cade e lo ripete Next: resta uno, com'è stato corretto altrove", async ({ page, account }) => {
	await start(page, account);
	await newMovement(page, "Spesa", "37");
	await choose(page, "Categoria", "Alimentari");
	await note(page).fill("Mercato");
	const sent = await loseReply(page, "Mercato", "rete", () => account.rest("PATCH", "transactions?notes=eq.Mercato", { amount: 73 }));
	await wizard(page).getByRole("button", { name: "Salva movimento" }).click();

	await expect(wizard(page)).toHaveCount(0, { timeout: 30_000 });
	expect(sent(), "Next l'ha mandata due volte").toBe(2);
	expect(await movements(account)).toEqual([expect.objectContaining({ amount: 73, notes: "Mercato" })]);
});

test("un movimento corretto e riprovato dopo l'errore: resta uno, corretto", async ({ page, account }) => {
	await start(page, account);
	await newMovement(page, "Spesa", "37");
	await choose(page, "Categoria", "Alimentari");
	await note(page).fill("Mercato");
	const sent = await loseReply(page, "Mercato", "servizio");
	const save = wizard(page).getByRole("button", { name: "Salva movimento" });
	await save.click();
	await expect(wizard(page).getByRole("alert")).toBeVisible();
	await note(page).fill("Mercato coperto");
	await save.click();

	await expect(wizard(page)).toHaveCount(0);
	expect(sent()).toBe(2);
	expect(await movements(account)).toEqual([expect.objectContaining({ amount: 37, notes: "Mercato coperto" })]);
});

test("una ricevuta, la rete cade e la ripete Next: resta una, e un solo file", async ({ page, account }) => {
	await start(page, account);
	await newMovement(page, "Spesa", "37");
	await choose(page, "Categoria", "Alimentari");
	await wizard(page).locator('input[type="file"]').setInputFiles({ name: "scontrino.png", mimeType: "image/png", buffer: PNG_1X1 });
	await expect(wizard(page).getByText("1 ricevuta")).toBeVisible();
	const sent = await loseReply(page, "transactionId", "rete");
	await wizard(page).getByRole("button", { name: "Salva movimento" }).click();

	await expect(wizard(page)).toHaveCount(0, { timeout: 30_000 });
	expect(sent(), "Next l'ha mandata due volte").toBe(2);
	const rows = await account.rest<{ storage_path: string }[]>("GET", "attachments?select=storage_path");
	expect(rows).toHaveLength(1);
	expect(await receiptFiles(account)).toEqual([rows[0].storage_path]);
});

test("una ricevuta col servizio che risponde male: se ne vede una, e riprovando resta una", async ({ page, account }) => {
	await start(page, account);
	await newMovement(page, "Spesa", "37");
	await wizard(page).locator('input[type="file"]').setInputFiles({ name: "scontrino.png", mimeType: "image/png", buffer: PNG_1X1 });
	await expect(wizard(page).getByText("1 ricevuta")).toBeVisible();
	const sent = await loseReply(page, "transactionId", "servizio");
	await wizard(page).getByRole("button", { name: "Salva movimento" }).click();
	// Creato il movimento, il pannello rilegge le sue ricevute, e lì c'è anche quella arrivata.
	const save = wizard(page).getByRole("button", { name: "Salva modifiche" });
	await expect(save).toBeEnabled();
	await expect(wizard(page).locator('img[src*="/storage/"]')).toHaveCount(1);
	await expect(wizard(page).getByText("1 ricevuta")).toBeVisible();
	await save.click();

	await expect(wizard(page)).toHaveCount(0);
	expect(sent()).toBeGreaterThan(0);
	expect(await account.rest("GET", "attachments?select=id")).toHaveLength(1);
	expect(await movements(account)).toHaveLength(1);
});

test.describe("una ricorrenza", () => {
	// Come in `ricorrenti.spec.ts`: a Roma, dopo mezzanotte, per il server «oggi» è ancora ieri.
	test.use({ timezoneId: "UTC" });

	async function fill(page: Page, account: TestAccount, path?: string) {
		await start(page, account, path);
		await newMovement(page, "Spesa", "37");
		await choose(page, "Categoria", "Alimentari");
		await note(page).fill("Palestra");
		await wizard(page).getByRole("switch", { name: "Ripeti" }).click();
	}
	const rules = (account: TestAccount) =>
		account.rest<{ id: string; notes: string }[]>("GET", "recurring_rules?select=id,notes");

	test("la rete cade e la ripete Next: una regola, e un movimento solo", async ({ page, account }) => {
		await fill(page, account);
		const sent = await loseReply(page, "Palestra", "rete");
		await wizard(page).getByRole("button", { name: "Crea ricorrenza" }).click();

		await expect(wizard(page)).toHaveCount(0, { timeout: 30_000 });
		expect(sent(), "Next l'ha mandata due volte").toBe(2);
		const [rule, ...others] = await rules(account);
		expect(others).toEqual([]);
		expect(await movements(account)).toEqual([expect.objectContaining({ amount: 37, recurring_rule_id: rule.id })]);
	});

	test("cambiata nel frattempo: si dice che c'è già, e resta com'era", async ({ page, account }) => {
		await fill(page, account, "/transazioni");
		await loseReply(page, "Palestra", "servizio");
		const create = wizard(page).getByRole("button", { name: "Crea ricorrenza" });
		await create.click();
		await expect(wizard(page).getByRole("alert")).toBeVisible();
		await note(page).fill("Palestra e piscina");
		await create.click();

		await expect(wizard(page).getByRole("alert")).toHaveText(
			"Questa ricorrenza è già salvata, con i dati di prima. Per cambiarla, chiudi e aprila da Impostazioni, Ricorrenti.",
		);
		expect(await rules(account)).toEqual([expect.objectContaining({ notes: "Palestra" })]);
		expect(await movements(account)).toHaveLength(1);

		await wizard(page).getByRole("button", { name: "Chiudi" }).first().click();
		await expect(wizard(page)).toHaveCount(0);
		await expect(page.getByRole("button", { name: /Palestra/ }), "la lista sotto si è riletta").toHaveCount(1);
	});
});

/** I tre pannelli che creano una riga sola: il nome si corregge dopo l'errore, e la riga è quella. */
for (const { what, path, door, title, label, create, table } of [
	{ what: "un conto", path: "/conti", door: "Nuovo conto", title: "Nuovo conto", label: "Nome", create: "Salva conto", table: "accounts" },
	{ what: "una categoria", path: "/impostazioni/categorie", door: "Nuova spesa", title: "Nuova categoria", label: "Nome", create: "Crea categoria", table: "categories" },
	{ what: "un obiettivo", path: "/risparmi", door: "Nuovo obiettivo", title: "Nuovo obiettivo", label: "Nome", create: "Crea obiettivo", table: "categories" },
]) {
	test(`${what}: riprovato dopo l'errore, resta uno`, async ({ page, account }) => {
		await seedBasic(account);
		await login(page, account);
		await open(page, path);
		await page.getByRole("button", { name: door }).filter({ visible: true }).first().click();
		const sheet = page.getByRole("dialog", { name: title });
		await sheet.getByLabel(label).first().fill("Prova persa");
		const sent = await loseReply(page, "Prova persa", "servizio");
		await sheet.getByRole("button", { name: create }).click();
		await expect(sheet.getByRole("alert")).toBeVisible();
		await sheet.getByLabel(label).first().fill("Prova persa, corretta");
		await sheet.getByRole("button", { name: create }).click();

		await expect(sheet).toHaveCount(0);
		expect(sent()).toBe(2);
		const rows = await account.rest<{ name: string }[]>("GET", `${table}?name=like.Prova*&select=name`);
		expect(rows).toEqual([{ name: "Prova persa, corretta" }]);
	});
}

const CSV = [
	"date,type,asset_class,name,amount,fee,tax,description,transaction_id,counterparty_name,counterparty_iban,payment_reference",
	"2026-01-10,BUY,FUND,Vanguard FTSE All-World,-500.000000,-1.000000,,Buy trade,e2e-buy,,,",
].join("\n");

test("un conto creato durante l'import: l'errore si legge, e riprovando resta uno", async ({ page, account }) => {
	await start(page, account, "/impostazioni/importa");
	await page.locator('input[type="file"]').setInputFiles({ name: "trade-republic.csv", mimeType: "text/csv", buffer: Buffer.from(CSV, "utf8") });
	await expect(page.getByText(/^Estratto Trade Republic/)).toBeVisible();
	await choose(page, "Conto dell'estratto", "Nuovo conto");
	const name = page.getByPlaceholder("Nome del conto");
	await name.fill("Prova persa");
	await loseReply(page, "Prova persa", "servizio");
	const create = page.getByRole("button", { name: "Crea", exact: true });
	await create.click();
	await expect(page.getByText("Si è verificato un errore. Riprova.")).toBeVisible();
	await create.click();
	await expect(name).toHaveCount(0);
	expect(await account.rest("GET", "accounts?name=eq.Prova%20persa&select=id")).toHaveLength(1);
});

/** I file nella cartella dell'utente, letti col suo token. */
async function receiptFiles(account: TestAccount) {
	const sb = localSupabase();
	const res = await fetch(`${sb.url}/storage/v1/object/list/receipts`, {
		method: "POST",
		headers: { apikey: sb.publishableKey, Authorization: `Bearer ${account.token}`, "Content-Type": "application/json" },
		body: JSON.stringify({ prefix: account.id }),
	});
	if (!res.ok) throw new Error(`receipts → ${res.status} ${await res.text()}`);
	return ((await res.json()) as { name: string }[]).map((f) => `${account.id}/${f.name}`);
}
