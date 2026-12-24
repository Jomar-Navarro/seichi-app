import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import type { TestAccount } from "./support/accounts";
import { expect, login, open, test } from "./support/fixtures";
import { seedBasic, seedTrip, todayNoon } from "./support/seed";

/**
 * Il riepilogo da mandare al gruppo (#308; scheda `docs/design/schede/viaggi.md`, § 2). Come si
 * scrive lo prova `lib/trip-summary.test.ts`; qui che parta davvero, e che l'esito dica il vero.
 *
 * Controprove:
 *   r1 · `share()` che non riconosce `AbortError`: cade «chiudere la condivisione», alla chiusura;
 *   r2 · `send()` senza il confronto con `ARM_MS`: cade lo stesso, sul doppio tocco;
 *   r3 · la copia subito dopo una condivisione rifiutata, senza cambiare bottone: cade «una
 *        condivisione non riuscita», su una copia che il browser rifiuta;
 *   r4 · `copy()` che risponde sempre `true`: cade «senza condivisione», quando gli appunti
 *        non ci sono;
 *   r5 · `getProfileName()` che dà `displayName`: cade lo stesso, su «Io»: al suo posto c'è
 *        l'inizio dell'indirizzo email;
 *   r6 · il bottone solo con dei pagamenti da fare: cade «a viaggio chiuso»;
 *   r7 · un'attesa prima di `share()` o `copy()`, come sarebbe chiedere il nome alla rete:
 *        cadono tutti. A tocco finito la richiesta non c'è ancora, e quando arriva è rifiutata.
 */

/** Cosa fa il foglio di condivisione del telefono finto. */
type Answer = "mandato" | "resta aperto" | "rifiutato" | "non c'è";

/** Ciò che l'app ha chiesto al telefono, anche quando si è sentita dire di no. */
interface Phone {
	taps: number;
	shares: ShareData[];
	copies: string[];
	/** Chiude il foglio senza mandare niente. */
	close: () => void;
}

const HINT = "Un messaggio di testo, per chi non usa Seichi.";
const COPIED = "Riepilogo copiato: incollalo nella chat del gruppo.";

/**
 * Un telefono finto, col permesso più severo, quello di Safari: vale finché dura il tocco, e
 * condividere lo consuma. Gli appunti sono quelli veri del browser.
 */
async function fakePhone(page: Page, answer: Answer) {
	await page.context().grantPermissions(["clipboard-read", "clipboard-write"]);
	await page.addInitScript((answer) => {
		const refuse = (name: string) => Promise.reject(new DOMException("telefono finto", name));
		const phone: Phone = { taps: 0, shares: [], copies: [], close: () => {} };
		let touch = false;
		let busy = false;
		window.addEventListener("click", () => void ((touch = true), phone.taps++), true);
		window.addEventListener("click", () => void (touch = false));
		const share = (data: ShareData) => {
			phone.shares.push(data);
			// Nell'ordine della specifica: il permesso si consuma prima di sapere com'è andata.
			if (busy) return refuse("InvalidStateError");
			if (!touch) return refuse("NotAllowedError");
			touch = false;
			if (answer === "rifiutato") return refuse("DataError");
			if (answer === "mandato") return Promise.resolve();
			busy = true;
			return new Promise<void>((_, reject) => {
				phone.close = () => {
					busy = false;
					reject(new DOMException("telefono finto", "AbortError"));
				};
			});
		};
		Object.defineProperty(navigator, "share", { value: answer === "non c'è" ? undefined : share });
		// Nella pagina vuota da cui si parte gli appunti non ci sono: non è un contesto sicuro.
		const write = navigator.clipboard?.writeText.bind(navigator.clipboard);
		if (write) {
			navigator.clipboard.writeText = (text) => {
				phone.copies.push(text);
				return touch ? write(text) : refuse("NotAllowedError");
			};
		}
		Object.assign(window, { phone });
	}, answer);
}

const phone = (page: Page) => page.evaluate(() => (({ taps, shares, copies }) => ({ taps, shares, copies }))((window as unknown as { phone: Phone }).phone));
/** Due fotogrammi: un esito sbagliato, a questo punto, sarebbe a schermo. */
const settled = (page: Page) => page.evaluate(() => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))));
const clipboard = async (page: Page) => (await page.evaluate(() => navigator.clipboard.readText())).replaceAll("\r\n", "\n");
/** Il messaggio senza la prima riga, dove il giorno della partenza cambia con quello della prova. */
const body = (text = "") => {
	const [first, ...rest] = text.split("\n");
	expect(first).toMatch(/^Giappone, dal \d{1,2} [a-z]+( \d{4})?$/);
	return rest.join("\n");
};

async function openGroup(page: Page, account: TestAccount, trip: string) {
	await login(page, account);
	await open(page, `/viaggi/${trip}`);
	await page.getByRole("button", { name: /^Con il gruppo/ }).click();
	return page.getByRole("dialog", { name: "Con il gruppo" });
}

/* Il «caso di prova» di `docs/progetti/viaggi/modello.md` (§ 2): la cena c'è già, le altre quattro spese qui. */
test("il messaggio che parte ha i numeri del pannello e la firma del profilo", async ({ page, account }) => {
	await fakePhone(page, "mandato");
	const s = await seedBasic(account);
	// Ci si è registrati con un altro nome: vale quello scritto nel profilo.
	await account.rest("PATCH", `profiles?id=eq.${account.id}`, { full_name: "Sara" });
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const [me, anna, marco] = people;
	const add = (payer: string, amount: number, who: string[]) =>
		account.rest("POST", "rpc/save_trip_expense", {
			p_expense_id: randomUUID(),
			p_trip_id: trip,
			p_kind: "spesa",
			p_date: todayNoon(),
			p_payer_id: payer,
			p_original_amount: amount,
			p_currency: "EUR",
			p_amount: amount,
			p_split: "uguali",
			p_shares: who.map((person_id) => ({ person_id })),
			p_account_id: payer === me ? s.accounts.principale : null,
			p_category_id: s.cat("Ristoranti"),
		});
	await add(anna, 540, people);
	await add(marco, 90, people);
	await add(me, 40, [me, anna]);
	await add(me, 10, [me]);

	const panel = await openGroup(page, account, trip);
	await panel.getByRole("button", { name: "Manda il riepilogo" }).click();
	const { shares } = await phone(page);
	expect(shares).toEqual([{ text: expect.any(String) }]);
	expect(body(shares[0].text)).toBe(`Speso in tutto € 740,00

La parte di ognuno
Anna € 250,00, ha pagato € 540,00
Marco € 230,00, ha pagato € 90,00
Sara € 260,00, ha pagato € 110,00

Per pareggiare
Marco → Anna € 140,00
Sara → Anna € 150,00`);

	const shown = (await panel.innerText()).replace(/\s+/g, " ");
	for (const line of ["Speso in tutto € 740,00", "La tua parte € 260,00", "Hai pagato tu € 110,00", "Tu → Anna € 150,00", "Marco → Anna € 140,00"]) {
		expect.soft(shown, "gli stessi numeri, nel pannello").toContain(line);
	}
	await settled(page);
	await expect(panel.getByRole("status")).toHaveText(HINT);
});

test("chiudere la condivisione non è un errore, e un doppio tocco nemmeno", async ({ page, account }) => {
	await fakePhone(page, "resta aperto");
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const panel = await openGroup(page, account, trip);
	const send = panel.getByRole("button", { name: "Manda il riepilogo" });
	const { taps } = await phone(page);

	await send.dblclick();
	await settled(page);
	const open = await phone(page);
	expect(open.taps - taps, "i tocchi sono arrivati tutti e due").toBe(2);
	expect(open.shares, "e il foglio si è chiesto una volta").toHaveLength(1);
	await expect(send).toBeVisible();
	await expect(panel.getByRole("status")).toHaveText(HINT);

	await page.evaluate(() => (window as unknown as { phone: Phone }).phone.close());
	await settled(page);
	await expect(send).toBeVisible();
	await expect(panel.getByRole("status")).toHaveText(HINT);
	expect((await phone(page)).copies, "niente finisce negli appunti").toEqual([]);
});

test("una condivisione non riuscita lascia copiare, con un tocco suo", async ({ page, account }) => {
	await fakePhone(page, "rifiutato");
	const s = await seedBasic(account);
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const panel = await openGroup(page, account, trip);
	const outcome = panel.getByRole("status");

	await panel.getByRole("button", { name: "Manda il riepilogo" }).click();
	await expect(outcome).toHaveText("La condivisione non è riuscita: puoi copiare il riepilogo.");
	const refused = await phone(page);
	expect(refused.shares).toHaveLength(1);
	expect(refused.copies, "nessuna copia tentata a tocco finito").toEqual([]);

	// Più di un doppio tocco (`ARM_MS`), o non vale.
	await page.waitForTimeout(500);
	await panel.getByRole("button", { name: "Copia il riepilogo" }).click();
	await expect(outcome).toHaveText(COPIED);
	expect(await clipboard(page)).toBe(refused.shares[0].text);
});

test("senza condivisione il bottone copia, e se non può lo dice", async ({ page, account }) => {
	await fakePhone(page, "non c'è");
	const s = await seedBasic(account);
	await account.rest("PATCH", `profiles?id=eq.${account.id}`, { full_name: null });
	const { trip } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const panel = await openGroup(page, account, trip);
	const outcome = panel.getByRole("status");
	const copy = panel.getByRole("button", { name: "Copia il riepilogo" });

	await expect(outcome).toHaveText(HINT);
	await expect(panel.getByRole("button", { name: "Manda il riepilogo" })).toHaveCount(0);
	await copy.click();
	await expect(outcome).toHaveText(COPIED);
	expect(body(await clipboard(page))).toBe(`Speso in tutto € 60,00

La parte di ognuno
Anna € 20,00, ha pagato € 0,00
Marco € 20,00, ha pagato € 0,00
Io € 20,00, ho pagato € 60,00

Per pareggiare
Anna → me € 20,00
Marco → me € 20,00`);

	// Fuori da un contesto sicuro gli appunti non esistono.
	await page.evaluate(() => Object.defineProperty(navigator, "clipboard", { value: undefined }));
	await page.waitForTimeout(500);
	await copy.click();
	await expect(outcome).toHaveText("Non è stato possibile copiare il riepilogo: il browser non lo permette.");
});

test("a viaggio chiuso c'è ancora, coi rimborsi fatti e i conti pari", async ({ page, account }) => {
	await fakePhone(page, "mandato");
	const s = await seedBasic(account);
	const { trip, people } = await seedTrip(account, s.accounts.principale, s.cat("Ristoranti"));
	const [me, ...others] = people;
	for (const payer of others) {
		await account.rest("POST", "rpc/save_trip_expense", {
			p_expense_id: randomUUID(),
			p_trip_id: trip,
			p_kind: "rimborso",
			p_date: todayNoon(),
			p_payer_id: payer,
			p_payee_id: me,
			p_original_amount: 20,
			p_currency: "EUR",
			p_amount: 20,
			p_split: null,
			p_shares: [],
			p_to_account_id: s.accounts.principale,
		});
	}
	await account.rest("POST", "rpc/close_trip", { p_trip_id: trip, p_closed: true });

	const panel = await openGroup(page, account, trip);
	await expect(page.getByText("Viaggio chiuso: si legge, non si cambia.")).toBeVisible();
	await panel.getByRole("button", { name: "Manda il riepilogo" }).click();
	const { shares } = await phone(page);
	expect(body(shares[0].text)).toBe(`Speso in tutto € 60,00

La parte di ognuno
Anna € 20,00, ha pagato € 0,00
Marco € 20,00, ha pagato € 0,00
Prova Collaudo € 20,00, ha pagato € 60,00

Rimborsi già fatti
Anna → Prova Collaudo € 20,00
Marco → Prova Collaudo € 20,00

Siamo pari.`);
});
