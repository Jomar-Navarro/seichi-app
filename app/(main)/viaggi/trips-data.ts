import { cache } from "react";
import { isUuid } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { genericError } from "@/lib/errors";
import { readAll } from "@/lib/read-all";
import type { Trip, TripExpense, TripSummary } from "@/lib/trips";

/**
 * Le letture dei viaggi (#305), una volta per render: le vogliono il layout (l'elenco
 * accanto), le due pagine, la home e Conti.
 *
 * ⚠️ Nessun numero calcolato qui: la mia posizione è il saldo del conto collegato
 * (`account_balances`), quella degli altri viene da `trip_positions`.
 */
export const loadTrips = cache(async (): Promise<{ data: TripSummary[] } | { error: string }> => {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const [trips, accounts] = await Promise.all([
		supabase
			.from("trips")
			.select("id, name, start_date, end_date")
			.eq("user_id", user.id)
			.order("start_date", { ascending: false })
			.order("id"),
		supabase
			.from("account_balances")
			.select("trip_id, balance, archived")
			.eq("user_id", user.id)
			.not("trip_id", "is", null),
	]);
	const failed = trips.error ?? accounts.error;
	if (failed) return { error: genericError("viaggi: elenco", failed, t) };

	const byTrip = new Map(accounts.data?.map((a) => [a.trip_id, a]));
	return {
		data: (trips.data ?? []).map((trip) => {
			const account = byTrip.get(trip.id);
			return { ...trip, balance: account?.balance ?? 0, closed: account?.archived ?? false };
		}),
	};
});

const EXPENSE_COLUMNS =
	"id, kind, date, notes, category_id, payer_id, payee_id, account_id, to_account_id, split, original_amount, currency, amount, categories(name, icon, color), trip_shares(person_id, amount, original_amount)";

/** Un viaggio con tutto ciò che la sua pagina mostra. `data: null` = non c'è, o non è tuo. */
export const loadTrip = cache(async (id: string): Promise<{ data: Trip | null } | { error: string }> => {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	// Un id scritto male nell'indirizzo è un viaggio che non c'è, non un guasto del database.
	if (!isUuid(id)) return { data: null };

	const [trip, account, people, expenses] = await Promise.all([
		supabase
			.from("trips")
			.select("id, name, start_date, end_date, currency, pay_account_id")
			.eq("user_id", user.id)
			.eq("id", id)
			.maybeSingle(),
		supabase
			.from("account_balances")
			.select("id, balance, archived")
			.eq("user_id", user.id)
			.eq("trip_id", id)
			.maybeSingle(),
		supabase
			.from("trip_positions")
			.select("person_id, name, is_me, paid, owed, balance")
			.eq("user_id", user.id)
			.eq("trip_id", id)
			.order("position"),
		readAll<TripExpense>(
			(from, to) =>
				supabase
					.from("trip_expenses")
					.select(EXPENSE_COLUMNS)
					.eq("user_id", user.id)
					.eq("trip_id", id)
					.order("date", { ascending: false })
					.order("created_at", { ascending: false })
					.order("id")
					.range(from, to),
			"viaggio: spese",
		),
	]);
	const failed = trip.error ?? account.error ?? people.error ?? (expenses.error ? { message: expenses.error } : null);
	if (failed) return { error: genericError("viaggio", failed, t) };
	if (!trip.data || !account.data) return { data: null };

	return {
		data: {
			...trip.data,
			balance: account.data.balance,
			closed: account.data.archived ?? false,
			people: people.data ?? [],
			expenses: expenses.rows,
		},
	};
});

/** Di quale viaggio è una voce, o `null` se non c'è (o non è tua, o la lettura è fallita). */
export async function tripOfExpense(expenseId: string): Promise<string | null> {
	const { supabase, user, t } = await requireUser();
	if (!user || !isUuid(expenseId)) return null;
	const { data, error } = await supabase
		.from("trip_expenses")
		.select("trip_id")
		.eq("user_id", user.id)
		.eq("id", expenseId)
		.maybeSingle();
	if (error) genericError("viaggi: spesa da aprire", error, t);
	return data?.trip_id ?? null;
}
