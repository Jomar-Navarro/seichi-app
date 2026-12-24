import { randomUUID } from "node:crypto";
import type { TestAccount } from "./accounts";

/**
 * Lo stato di partenza comune: profilo configurato (`currency` è il cancello
 * dell'onboarding), due conti e una categoria per tipo. I movimenti li scrive
 * ogni scenario, con importi scelti perché ogni difetto dia un numero diverso.
 */
export type Seeded = {
	accounts: { principale: string; revolut: string };
	cat: (name: SeedCategory) => string;
};

export type SeedCategory = "Alimentari" | "Ristoranti" | "Stipendio" | "ETF" | "Spotify" | "Vacanza";

export async function seedBasic(a: TestAccount): Promise<Seeded> {
	// ⚠️ Una PATCH che non trova la riga risponde 200 con zero righe.
	const profile = await a.rest<unknown[]>("PATCH", `profiles?id=eq.${a.id}`, { currency: "EUR", language: "it" });
	if (!profile.length) throw new Error("profilo assente: il trigger handle_new_user() non è scattato?");

	const accounts = await a.rest<{ id: string; name: string }[]>("POST", "accounts", [
		{ user_id: a.id, name: "Conto principale", type: "corrente", initial_balance: 1500 },
		{ user_id: a.id, name: "Revolut", type: "corrente", initial_balance: 300 },
	]);
	// ⚠️ Un insert multiplo vuole le STESSE chiavi su ogni riga (`PGRST102`).
	const cats = await a.rest<{ id: string; name: SeedCategory }[]>(
		"POST",
		"categories",
		(
			[
				{ name: "Alimentari", icon: "ShoppingCart", color: "aka", type: "spesa" },
				{ name: "Ristoranti", icon: "Utensils", color: "aka", type: "spesa" },
				{ name: "Stipendio", icon: "Banknote", color: "midori", type: "entrata" },
				{ name: "ETF", icon: "TrendingUp", color: "ao", type: "investimento" },
				{ name: "Spotify", icon: "Music", color: "murasaki", type: "abbonamento" },
				{ name: "Vacanza", icon: "Plane", color: "kin", type: "risparmio", target_amount: 1000 },
			] as const
		).map((c) => ({ user_id: a.id, target_amount: null, ...c })),
	);
	const byName = (n: string) => accounts.find((x) => x.name === n)!.id;
	return {
		accounts: { principale: byName("Conto principale"), revolut: byName("Revolut") },
		cat: (name) => cats.find((c) => c.name === name)!.id,
	};
}

/**
 * Un istante di OGGI a mezzogiorno, nel formato della colonna `date`
 * (`timestamp without time zone`, letta come UTC: vedi `dbInstant()`).
 * Mezzogiorno e oggi: lontano da ogni confine di giorno e di mese, sia nel fuso
 * del browser sia in quello del server, che in CI è UTC.
 */
export function todayNoon(daysAgo = 0) {
	const d = new Date();
	d.setDate(d.getDate() - daysAgo);
	d.setHours(12, 0, 0, 0);
	return d.toISOString().slice(0, 19);
}

export type Movement = {
	type: string;
	amount: number;
	account_id: string;
	category_id?: string | null;
	to_account_id?: string | null;
	notes?: string | null;
	date?: string;
	investment_type?: string | null;
};

export async function insertMovements(a: TestAccount, rows: Movement[]) {
	return a.rest<{ id: string }[]>(
		"POST",
		"transactions",
		rows.map((r) => ({
			user_id: a.id,
			category_id: null,
			to_account_id: null,
			notes: null,
			investment_type: null,
			date: todayNoon(),
			...r,
		})),
	);
}

/**
 * Un viaggio inventato con una cena: 10.200 yen, € 60,00, pagata da me per tre. La mia
 * parte è € 20,00, quindi il gruppo mi deve € 40,00 (#305).
 *
 * Passa dalle stesse funzioni del database che usa l'app, col token dell'utente.
 *
 * `date`: di oggi a mezzogiorno. Chi poi scrive dall'app e conta su quale sia l'ultima voce la
 * mette a ieri, o di mattina la cena risulterebbe più recente di ciò che si è appena scritto.
 */
export async function seedTrip(a: TestAccount, payAccount: string, category: string, date = todayNoon()) {
	const trip = randomUUID();
	await a.rest("POST", "rpc/save_trip", {
		p_trip_id: trip,
		p_name: "Giappone",
		p_start_date: todayNoon(3).slice(0, 10),
		p_end_date: null,
		p_currency: "JPY",
		p_people: [
			{ id: randomUUID(), name: "Anna" },
			{ id: randomUUID(), name: "Marco" },
		],
		p_pay_account_id: payAccount,
	});
	const people = await a.rest<{ id: string }[]>("GET", `trip_people?trip_id=eq.${trip}&select=id&order=position`);
	const expense = randomUUID();
	await a.rest("POST", "rpc/save_trip_expense", {
		p_expense_id: expense,
		p_trip_id: trip,
		p_kind: "spesa",
		p_date: date,
		p_payer_id: people[0].id,
		p_original_amount: 10200,
		p_currency: "JPY",
		p_amount: 60,
		p_split: "uguali",
		p_shares: people.map((p) => ({ person_id: p.id })),
		p_account_id: payAccount,
		p_category_id: category,
		p_notes: "Cena di gruppo",
	});
	const [account] = await a.rest<{ id: string }[]>("GET", `accounts?trip_id=eq.${trip}&select=id`);
	return { trip, expense, people: people.map((p) => p.id), account: account.id };
}
