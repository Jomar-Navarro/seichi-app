import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic } from "./support/seed";
import { seedStopsTrip } from "./support/stops";

/**
 * I regali di un viaggio (#372): ciò che si porta all'andata e ciò che si riporta al ritorno, a chi
 * si fanno, e quelli scritti prima che si potesse dire.
 *
 * Chi vede e scrive che cosa lo prova il database (`supabase/tests/regali.test.sql`).
 *
 * Controprove:
 *   r1 · `leg` tolto da `saveTripTask()`: cade «si scrive nella sua sezione», riaprendo;
 *   r2 · `setPerson(null)` dopo aver aggiunto: cade lo stesso, su Yuki che resta scelta;
 *   r3 · `after` ignorato da `saveTripTask()`: cadono «smistare» e «dal pannello», sull'ultimo posto;
 *   r4 · l'errore di «Da smistare» dentro il gruppo che se ne va: cade «smistare», sull'avviso;
 *   r5 · `remindersOf` per `kind` e non con `taskList()`: cade «smistare», sui conteggi;
 *   r6 · `person: null` in `send()`: cade «rifiutato»;
 *   r7 · `removeGiftPerson()` che non toglie niente: cade «tolta una persona»;
 *   r8 · i comandi anche a viaggio chiuso: cade «chiuso»;
 *   r9 · `preventDefault()` tolto dai nomi: cade «si scrive nella sua sezione», su Invio dopo il tocco;
 *   r10 · `-inset-x-1` anche da ferma in `SortRow`: cade «si scrive nella sua sezione», sul foglio che scivola;
 *   r11 · `pick: setPerson` senza chiudere il nome a metà: cade «dal pannello», che salva «Ad»;
 *   r12 · `isComposing()` tolto dal pannello: cade «dal pannello», sul campo che si chiude;
 *   r13 · chi non è in elenco fra le scelte solo da scelto: cade «dal pannello», su Marco che sparisce;
 *   r14 · `lost` tolto da `useGiftPeople()`: cade «un nome rifiutato»;
 *   r15 · `forgive()` che non fa niente: cade «un nome rifiutato», sull'avviso che resta;
 *   r16 · il campo del nome vuoto che non si chiude tornando alla riga, e `autoFocus` sempre: cade «si scrive nella sua sezione»;
 *   r17 · `sortTripGift()` che passa da `upsert`: cade «tolto altrove», che lo ricrea;
 *   r18 · `focusAfter()` che non mette il fuoco: cadono «smistare», «dal pannello» e «tolta una persona»;
 *   r19 · chi è tolto dall'elenco che resta scelto: cade «tolta una persona»;
 *   r20 · le righe con la maniglia anche a viaggio chiuso (`readOnly` ignorato da `TaskRow`): cade «chiuso».
 */
const sheet = (page: Page, name: string) => page.getByRole("dialog", { name });
const group = (page: Page, name: string) => page.getByRole("group", { name, exact: true }).filter({ visible: true });
const field = (page: Page, leg: "l'andata" | "il ritorno") => page.getByRole("textbox", { name: `Aggiungi un regalo per ${leg}` }).filter({ visible: true });
const said = (page: Page) => page.locator(".sr-only[data-dialog-keep-alive]");
/** I regali di un gruppo, dal primo all'ultimo. */
const expectGifts = (page: Page, name: string, wanted: string[], why?: string) =>
	expect.poll(() => group(page, name).getByRole("checkbox").evaluateAll((els) => els.map((el) => el.getAttribute("aria-label"))), why).toEqual(wanted);

type Row = { title: string; leg: string | null; person: string | null; done: boolean };
const saved = (a: TestAccount) => a.rest<Row[]>("GET", "trip_tasks?select=title,leg,person,done&order=title");
const seedGift = (a: TestAccount, trip: string, title: string, rest: { leg?: string; person?: string; done?: boolean; position?: number } = {}) =>
	a.rest("POST", "trip_tasks", { id: randomUUID(), user_id: a.id, trip_id: trip, kind: "regalo", title, ...rest });
const seedPeople = (a: TestAccount, ...names: string[]) =>
	a.rest("POST", "gift_people", names.map((name, i) => ({ user_id: a.id, name, created_at: new Date(Date.UTC(2026, 0, 1 + i)).toISOString() })));
async function refuse(page: Page, path: string) {
	await page.route(`**${path}*`, async (route) => {
		if (route.request().method() === "POST") await route.fulfill({ status: 500, body: "guasto" });
		else await route.continue();
	});
	return () => page.unroute(`**${path}*`);
}

test("un regalo si scrive nella sua sezione, e il nome di chi lo riceve si mette con un tocco", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -10);
	await login(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await expect(page.getByRole("heading", { name: "Regali", exact: true })).toBeVisible();
	await expect(page.getByRole("button", { name: "Persone" }), "senza nomi non c'è un elenco da aprire").toHaveCount(0);
	await expect(page.getByText("Da smistare")).toHaveCount(0);

	// Il primo nome si scrive lì, una volta: poi si torna al regalo.
	const back = field(page, "il ritorno");
	await back.click();
	const names = group(page, "Per il ritorno").getByRole("group", { name: "Per chi" });
	await names.getByRole("button", { name: "Aggiungi un nome" }).click();
	await page.keyboard.type("Yuki");
	await page.keyboard.press("Enter");
	await expect(back).toBeFocused();
	await expect(names.getByRole("button", { name: "Yuki" })).toHaveAttribute("aria-pressed", "true");
	await page.keyboard.type("Tè verde");
	await page.keyboard.press("Enter");
	// Resta scelta per quello dopo, finché non la si tocca di nuovo. Toccarla non toglie il fuoco a chi scrive.
	await page.keyboard.type("Bacchette");
	await page.keyboard.press("Enter");
	await page.keyboard.type("Una cartolina");
	await names.getByRole("button", { name: "Yuki" }).click();
	await expect(names.getByRole("button", { name: "Yuki" })).toHaveAttribute("aria-pressed", "false");
	await page.keyboard.press("Enter");
	await expectGifts(page, "Per il ritorno", ["Tè verde", "Bacchette", "Una cartolina"]);
	// Niente sporge di lato, nemmeno le righe che si alzano: o il fuoco su un campo farebbe scivolare il foglio.
	const gifts = page.locator(".rounded-card.surface-stone").filter({ has: back });
	expect(await gifts.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);

	// Nell'altra sezione lo stesso nome è già a un tocco, e lì non è ancora scelto.
	await field(page, "l'andata").click();
	await expect(names).toHaveCount(0);
	const out = group(page, "Per l'andata").getByRole("group", { name: "Per chi" }).getByRole("button", { name: "Yuki" });
	await expect(out).toHaveAttribute("aria-pressed", "false");
	// Un campo del nome lasciato vuoto non si riprende il fuoco: ciò che si scrive dopo è un regalo.
	await group(page, "Per l'andata").getByRole("button", { name: "Aggiungi un nome" }).click();
	await field(page, "il ritorno").click();
	await field(page, "l'andata").click();
	await expect(field(page, "l'andata")).toBeFocused();
	await out.click();
	await page.keyboard.type("Caffè in grani");
	await page.keyboard.press("Enter");
	const wanted = [
		{ title: "Bacchette", leg: "ritorno", person: "Yuki", done: false },
		{ title: "Caffè in grani", leg: "andata", person: "Yuki", done: false },
		{ title: "Tè verde", leg: "ritorno", person: "Yuki", done: false },
		{ title: "Una cartolina", leg: "ritorno", person: null, done: false },
	];
	await expect.poll(() => saved(account)).toEqual(wanted);

	await page.reload();
	await expectGifts(page, "Per l'andata", ["Caffè in grani"], "riaprendo");
	await expectGifts(page, "Per il ritorno", ["Tè verde", "Bacchette", "Una cartolina"], "riaprendo");
	await expect(page.getByRole("button", { name: "Persone" })).toBeVisible();
	// I nomi stanno in colonna anche dove c'è un regalo solo, senza maniglia.
	const right = (name: string) => group(page, name).getByText("Yuki", { exact: true }).first().evaluate((el) => Math.round(el.getBoundingClientRect().right));
	expect(await right("Per l'andata")).toBe(await right("Per il ritorno"));
	expect(await account.rest("GET", "gift_people?select=name")).toEqual([{ name: "Yuki" }]);
});

test("i regali scritti prima si smistano con un tocco, e i conteggi li seguono", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -10);
	// Com'erano prima: senza verso, messi in ordine, uno già fatto.
	await seedGift(account, id, "Ventaglio", { person: "Giulia", position: 1, done: true });
	await seedGift(account, id, "Biscotti", { person: "Yuki", position: 2 });
	await seedGift(account, id, "Cioccolatini", { leg: "andata", position: 1 });
	await seedGift(account, id, "Olio", { leg: "andata" });
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	const row = (name: string) => page.getByRole("link", { name: new RegExp(`^${name}`) });
	await expect(row("Regali da smistare")).toContainText("1 su 2");
	await expect(row("Regali per l'andata")).toContainText("0 su 2");
	await expect(row("Regali per il ritorno")).not.toContainText("su");
	await row("Regali da smistare").click();

	await expectGifts(page, "Da smistare", ["Ventaglio", "Biscotti"]);
	const unsorted = group(page, "Da smistare");
	await expect(unsorted.getByRole("textbox")).toHaveCount(0);
	await expect(unsorted.getByRole("button", { name: /^Sposta/ })).toHaveCount(0);
	await unsorted.getByRole("button", { name: "Ventaglio: per l'andata" }).click();
	await expect(said(page)).toHaveText("Ventaglio: per l'andata");
	await expect(unsorted.getByRole("checkbox", { name: "Biscotti" }), "il fuoco passa al prossimo").toBeFocused();
	await expectGifts(page, "Per l'andata", ["Cioccolatini", "Olio", "Ventaglio"], "in fondo, non al posto che aveva");

	// L'ultimo, rifiutato: il gruppo torna, e dice perché.
	const works = await refuse(page, `/viaggi/${id}/promemoria`);
	await unsorted.getByRole("button", { name: "Biscotti: per il ritorno" }).click();
	const alert = page.getByRole("alert").filter({ hasText: "Non è stato possibile salvare" });
	await expect(alert).toBeInViewport();
	await expectGifts(page, "Da smistare", ["Biscotti"]);
	await works();
	await unsorted.getByRole("button", { name: "Biscotti: per il ritorno" }).click();
	await expectGifts(page, "Per il ritorno", ["Biscotti"]);
	await expect(unsorted).toHaveCount(0);
	await expect(page.getByRole("checkbox", { name: "Biscotti" }), "smistato l'ultimo, il fuoco lo segue").toBeFocused();

	await page.reload();
	await expectGifts(page, "Per l'andata", ["Cioccolatini", "Olio", "Ventaglio"], "riaprendo");
	await expect(page.getByRole("checkbox", { name: "Ventaglio" }), "la spunta resta").toBeChecked();
	await page.getByRole("link", { name: "Indietro" }).or(page.getByRole("button", { name: "Indietro" })).first().click();
	await expect(row("Regali per l'andata")).toContainText("1 su 3");
	await expect(row("Regali per il ritorno")).toContainText("0 su 1");
	await expect(row("Regali da smistare")).toHaveCount(0);
});

test("un regalo tolto altrove non torna, smistandolo da una pagina rimasta aperta", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -10);
	await seedGift(account, id, "Biscotti", { person: "Yuki" });
	await seedGift(account, id, "Olio", { leg: "andata" });
	await login(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await account.rest("DELETE", "trip_tasks?title=eq.Biscotti");
	await page.getByRole("button", { name: "Biscotti: per l'andata" }).click();
	await expect(page.getByRole("alert").filter({ hasText: "Non è stato possibile salvare" })).toBeVisible();
	expect(await saved(account)).toEqual([{ title: "Olio", leg: "andata", person: null, done: false }]);
});

test("dal pannello un regalo passa dall'andata al ritorno, e cambia persona", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -10);
	await seedPeople(account, "Yuki", "Ada");
	await seedGift(account, id, "Tè verde", { leg: "andata", position: 1, done: true, person: "Marco" });
	await seedGift(account, id, "Ventaglio", { leg: "ritorno", position: 1 });
	await seedGift(account, id, "Bacchette", { leg: "ritorno", position: 2 });
	await login(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await page.getByRole("button", { name: "Tè verde Per Marco" }).click();
	const gift = sheet(page, "Regalo");
	// Marco non è in elenco, e il suo regalo lo dice lo stesso.
	await expect(gift.getByRole("button", { name: "Marco" })).toHaveAttribute("aria-pressed", "true");
	// Un nome a metà: l'Invio che conferma i caratteri non è per noi, e la scelta fatta dopo vince.
	await gift.getByRole("button", { name: "Aggiungi un nome" }).click();
	const name = gift.getByRole("textbox", { name: "Nome" });
	await name.fill("Ad");
	await name.dispatchEvent("keydown", { key: "Enter", isComposing: true });
	await expect(name).toHaveValue("Ad");
	await gift.getByRole("button", { name: "Ada" }).click();
	await expect(gift.getByRole("button", { name: "Ada" })).toHaveAttribute("aria-pressed", "true");
	await expect(name).toHaveCount(0);
	// Confermato con Invio il campo se ne va, e il fuoco passa al nome scelto.
	await gift.getByRole("button", { name: "Aggiungi un nome" }).click();
	await name.fill("ada");
	await page.keyboard.press("Enter");
	await expect(gift.getByRole("button", { name: "Ada" })).toBeFocused();
	// Toccato un altro nome, a Marco si può ancora tornare.
	await expect(gift.getByRole("button", { name: "Marco" })).toHaveAttribute("aria-pressed", "false");
	await expect(gift.getByRole("button", { name: "Andata" })).toHaveAttribute("aria-pressed", "true");
	await gift.getByRole("button", { name: "Ritorno" }).click();
	await gift.getByRole("button", { name: "Salva modifiche" }).click();
	await expect(gift).toHaveCount(0);
	await expectGifts(page, "Per il ritorno", ["Ventaglio", "Bacchette", "Tè verde"], "in fondo, non al posto che aveva");
	await expect(group(page, "Per l'andata")).toBeVisible();
	await expectGifts(page, "Per l'andata", []);
	expect((await saved(account)).at(0)).toEqual({ title: "Bacchette", leg: "ritorno", person: null, done: false });
	expect((await saved(account)).at(1)).toEqual({ title: "Tè verde", leg: "ritorno", person: "Ada", done: true });
	expect(await account.rest("GET", "gift_people?select=name&order=created_at")).toEqual([{ name: "Yuki" }, { name: "Ada" }]);
});

test("tolta una persona i suoi regali tengono il nome, e l'elenco è lo stesso in ogni viaggio", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -10);
	const other = await seedStopsTrip(account, s.accounts.principale, -30, -40);
	await seedPeople(account, "Yuki", "Ada");
	await seedGift(account, id, "Tè verde", { leg: "ritorno", person: "Ada" });
	await login(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await field(page, "l'andata").click();
	const names = page.getByRole("group", { name: "Per chi" }).filter({ visible: true }).getByRole("button");
	await names.filter({ hasText: "Ada" }).click();
	await expect(names.filter({ hasText: "Ada" })).toHaveAttribute("aria-pressed", "true");
	await page.getByRole("button", { name: "Persone" }).click();
	const people = sheet(page, "A chi fai i regali");
	await people.getByRole("button", { name: "Togli Ada" }).click();
	await expect(said(page)).toHaveText("Nome tolto: Ada.");
	await expect(people.getByRole("button", { name: "Togli Ada" })).toHaveCount(0);
	await expect(people.getByRole("button", { name: "Aggiungi un nome" }), "tolto l'ultimo della fila, il fuoco va al comando dopo").toBeFocused();
	// Lo stesso nome scritto in un altro modo non fa un'altra persona.
	const add = people.getByRole("textbox", { name: "Un altro nome" });
	for (const name of ["yuki", "Nonna Rosa"]) {
		await add.fill(name);
		await page.keyboard.press("Enter");
		await expect(add).toHaveValue("");
	}
	await expect(people.getByRole("button", { name: /^Togli/ })).toHaveCount(2);
	await expect.poll(async () => account.rest("GET", "gift_people?select=name&order=created_at")).toEqual([{ name: "Yuki" }, { name: "Nonna Rosa" }]);
	await people.getByRole("button", { name: "Chiudi" }).click();
	await expect(page.getByRole("button", { name: "Tè verde Per Ada" })).toBeVisible();
	// Era scelta per il regalo dopo: tolta, non lo è più.
	await expect(names).toHaveText(["Yuki", "Nonna Rosa", "Nome"]);

	await open(page, `/viaggi/${other}`);
	await field(page, "l'andata").click();
	await expect(names).toHaveText(["Yuki", "Nonna Rosa", "Nome"]);
});

test("un regalo rifiutato resta a schermo, e riparte con la sua sezione e la sua persona", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -10);
	await seedPeople(account, "Yuki");
	await login(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	const works = await refuse(page, `/viaggi/${id}/promemoria`);
	await field(page, "il ritorno").click();
	await page.getByRole("button", { name: "Yuki", exact: true }).click();
	await page.keyboard.type("Tè verde");
	await page.keyboard.press("Enter");
	await expect(page.getByText("Non salvati: Tè verde")).toBeInViewport();
	// Intanto si sceglie nessuno: il regalo di prima è ancora per Yuki.
	await page.getByRole("button", { name: "Yuki", exact: true }).click();
	await works();
	await page.getByRole("button", { name: "Riprova" }).click();
	await expectGifts(page, "Per il ritorno", ["Tè verde"]);
	await expect.poll(() => saved(account)).toEqual([{ title: "Tè verde", leg: "ritorno", person: "Yuki", done: false }]);
});

test("un nome rifiutato si riprova, e l'avviso di uno troppo lungo se ne va cambiando scelta", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 2, -10);
	await seedPeople(account, "Yuki");
	await login(page, account);
	await open(page, `/viaggi/${id}/promemoria`);
	await field(page, "il ritorno").click();
	await page.getByRole("button", { name: "Aggiungi un nome" }).click();
	const name = page.getByRole("textbox", { name: "Aggiungi un nome" });
	await name.fill("N".repeat(51));
	await page.keyboard.press("Enter");
	const alert = page.getByRole("alert").filter({ hasText: "50" });
	await expect(alert).toBeVisible();
	await page.keyboard.press("Escape");
	await expect(page.getByRole("button", { name: "Yuki", exact: true })).toBeVisible();
	await expect(alert).toHaveCount(0);
	await expect(field(page, "il ritorno")).toBeFocused();

	const works = await refuse(page, `/viaggi/${id}/promemoria`);
	await page.getByRole("button", { name: "Persone" }).click();
	const people = sheet(page, "A chi fai i regali");
	const add = people.getByRole("textbox", { name: "Un altro nome" });
	for (const person of ["Ada", "Nonna Rosa"]) {
		await add.fill(person);
		await page.keyboard.press("Enter");
	}
	await expect(people.getByText("Non salvati: Ada, Nonna Rosa")).toBeVisible();
	await works();
	await people.getByRole("button", { name: "Riprova" }).click();
	await expect.poll(async () => ((await account.rest("GET", "gift_people?select=name")) as { name: string }[]).map((row) => row.name).sort()).toEqual(["Ada", "Nonna Rosa", "Yuki"]);
	await expect(people.getByText(/Non salvati/)).toHaveCount(0);
});

test("a viaggio chiuso i regali si leggono soltanto", async ({ page, account }) => {
	const s = await seedBasic(account);
	const id = await seedStopsTrip(account, s.accounts.principale, 12, 2);
	await seedPeople(account, "Yuki");
	await seedGift(account, id, "Biscotti", { person: "Yuki" });
	await seedGift(account, id, "Tè verde", { leg: "ritorno", person: "Yuki" });
	await seedGift(account, id, "Ventaglio", { leg: "ritorno" });
	await account.rest("POST", "rpc/close_trip", { p_trip_id: id, p_closed: true });
	await login(page, account);
	await open(page, `/viaggi/${id}`);
	await expect(page.getByRole("link", { name: /^Regali/ })).toHaveText([/^Regali da smistare0 su 1/, /^Regali per il ritorno0 su 2/]);
	await page.getByRole("link", { name: /^Regali per il ritorno/ }).click();
	await expect(group(page, "Per il ritorno").getByText("Tè verde")).toBeVisible();
	await expect(group(page, "Da smistare").getByText("Per Yuki")).toBeVisible();
	await expect(group(page, "Per l'andata")).toHaveCount(0);
	const commands = page.getByRole("button", { name: /Persone|andata|ritorno|Sposta/ });
	await expect(page.getByRole("textbox")).toHaveCount(0);
	await expect(page.getByRole("checkbox")).toHaveCount(0);
	await expect(commands).toHaveCount(0);
	// Riaperto, gli stessi comandi ci sono: le assenze di prima hanno guardato nel posto giusto.
	await account.rest("POST", "rpc/close_trip", { p_trip_id: id, p_closed: false });
	await page.reload();
	await expect(page.getByRole("textbox")).toHaveCount(3);
	await expect(page.getByRole("checkbox")).toHaveCount(3);
	await expect(commands, "coi due regali da riportare c'è anche il loro avviso").toHaveCount(6);
});
