import { cache } from "react";
import { isUuid } from "@/lib/accounts";
import { requireUser } from "@/lib/auth";
import { genericError } from "@/lib/errors";
import { readAll } from "@/lib/read-all";
import type { OpenTrip } from "@/lib/offline-notes";
import { placeZone } from "@/lib/place-zone";
import { flightFromRow, orderFlights } from "@/lib/trip-flights";
import type { Trip, TripExpense, TripSummary } from "@/lib/trips";

/**
 * Le letture dei viaggi (#305), una volta per render: le vogliono le pagine di Viaggi e Conti.
 *
 * ⚠️ Nessun numero calcolato qui: la mia posizione è il saldo del conto collegato
 * (`account_balances`), quella degli altri viene da `trip_positions`.
 */
export const loadTrips = cache(async (): Promise<{ data: TripSummary[] } | { error: string }> => {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const [trips, accounts, mine, budgets] = await Promise.all([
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
		supabase.from("trip_positions").select("trip_id, owed").eq("user_id", user.id).eq("is_me", true),
		supabase
			.from("budget_plan_rows")
			.select("trip_id, amount")
			.eq("user_id", user.id)
			.eq("side", "soldi")
			.not("trip_id", "is", null),
	]);
	const failed = trips.error ?? accounts.error ?? mine.error ?? budgets.error;
	if (failed) return { error: genericError("viaggi: elenco", failed, t) };

	const byTrip = new Map(accounts.data?.map((a) => [a.trip_id, a]));
	const spent = new Map(mine.data?.map((p) => [p.trip_id, p.owed]));
	const budget = new Map(budgets.data?.map((b) => [b.trip_id, b.amount]));
	return {
		data: (trips.data ?? []).map((trip) => {
			const account = byTrip.get(trip.id);
			return {
				...trip,
				balance: account?.balance ?? 0,
				spent: spent.get(trip.id) ?? 0,
				budget: budget.get(trip.id) ?? null,
				closed: account?.archived ?? false,
			};
		}),
	};
});

const EXPENSE_COLUMNS =
	"id, kind, date, notes, category_id, payer_id, payee_id, account_id, to_account_id, split, original_amount, currency, amount, categories(name, icon, color), paid_from:accounts!trip_expenses_account_owner_fkey(type), trip_shares(person_id, amount, original_amount)";

/** L'ora come la si scrive, senza i secondi del database: «18:30». */
const withClock = <R extends { due_time: string | null }>(row: R): R => ({ ...row, due_time: row.due_time?.slice(0, 5) ?? null });

/** Un viaggio con tutto ciò che la sua pagina mostra. `data: null` = non c'è, o non è tuo. */
export const loadTrip = cache(async (id: string): Promise<{ data: Trip | null } | { error: string }> => {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	// Un id scritto male nell'indirizzo è un viaggio che non c'è, non un guasto del database.
	if (!isUuid(id)) return { data: null };

	const [trip, account, people, expenses, plan, tasks, giftAlerts, stops, sights, flights, giftPeople] = await Promise.all([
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
		supabase
			.from("budget_plan_rows")
			.select("id, side, category_id, amount, per_day, categories(name, icon)")
			.eq("user_id", user.id)
			.eq("trip_id", id)
			.order("position"),
		supabase
			.from("trip_tasks")
			.select("id, kind, title, leg, person, due_date, due_time, alert, done")
			.eq("user_id", user.id)
			.eq("trip_id", id)
			// Chi non è mai stato messo in ordine sta in fondo, da quello scritto prima (#345).
			.order("position", { nullsFirst: false })
			.order("created_at")
			.order("id"),
		supabase.from("trip_gift_alerts").select("leg, due_date, due_time, alert").eq("user_id", user.id).eq("trip_id", id),
		// L'ordine è il numero della tappa: con le stesse date conta chi è stata scritta prima.
		supabase
			.from("trip_stops")
			.select("id, place, start_date, end_date, lodging, arrival_mode, arrival, notes, latitude, longitude, country")
			.eq("user_id", user.id)
			.eq("trip_id", id)
			.order("start_date")
			.order("end_date")
			.order("created_at")
			.order("id"),
		supabase
			.from("trip_sights")
			.select("id, stop_id, name, day, visit_time, notes, seen, latitude, longitude")
			.eq("user_id", user.id)
			.eq("trip_id", id)
			// Come i promemoria: chi non è mai stato messo in ordine sta in fondo.
			.order("position", { nullsFirst: false })
			.order("created_at")
			.order("id"),
		// A parità di partenza conta chi è stato scritto prima: `orderFlights` la tiene.
		supabase
			.from("trip_flights")
			.select(
				"id, from_place, from_latitude, from_longitude, from_country, to_place, to_latitude, to_longitude, to_country, departs_at, arrives_at, flight_number, notes",
			)
			.eq("user_id", user.id)
			.eq("trip_id", id)
			.order("departs_at")
			.order("created_at")
			.order("id"),
		supabase.from("gift_people").select("id, name").eq("user_id", user.id).order("created_at").order("id"),
	]);
	const failed =
		trip.error ??
		account.error ??
		people.error ??
		(expenses.error ? { message: expenses.error } : null) ??
		plan.error ??
		tasks.error ??
		giftAlerts.error ??
		stops.error ??
		sights.error ??
		flights.error ??
		giftPeople.error;
	if (failed) return { error: genericError("viaggio", failed, t) };
	if (!trip.data || !account.data) return { data: null };

	return {
		data: {
			...trip.data,
			balance: account.data.balance,
			spent: people.data?.find((p) => p.is_me)?.owed ?? 0,
			budget: plan.data?.find((r) => r.side === "soldi")?.amount ?? null,
			closed: account.data.archived ?? false,
			people: people.data ?? [],
			expenses: expenses.rows,
			// Un limite rimasto senza la sua categoria (eliminata) non ha più spese da contare.
			limits: (plan.data ?? []).flatMap(({ side, category_id, ...row }) =>
				side === "voci" && category_id !== null ? [{ ...row, category_id }] : [],
			),
			tasks: (tasks.data ?? []).map(withClock),
			giftAlerts: (giftAlerts.data ?? []).map(withClock),
			giftPeople: giftPeople.data ?? [],
			// Il fuso si ricava dal punto e non si legge: la colonna può essere ancora vuota (`fillZones()`).
			stops: (stops.data ?? []).map((stop) => ({ ...stop, time_zone: placeZone(stop) })),
			sights: sights.data ?? [],
			flights: orderFlights((flights.data ?? []).map(flightFromRow)).map((flight) => ({
				...flight,
				from: { ...flight.from, time_zone: placeZone(flight.from) },
				to: { ...flight.to, time_zone: placeZone(flight.to) },
			})),
		},
	};
});

/**
 * I viaggi aperti, per le spese annotate senza rete: il segnalibro (#309) e dove si conferma ognuna (#351). `null` se
 * non si è potuto saperlo: non è «nessuno».
 */
export const loadOpenTrips = cache(async (): Promise<OpenTrip[] | null> => {
	const { supabase, user, t } = await requireUser();
	if (!user) return null;
	const { data, error } = await supabase
		.from("accounts")
		.select("trips!accounts_trip_owner_fkey(id, currency, start_date, end_date)")
		.eq("user_id", user.id)
		.eq("archived", false)
		.not("trip_id", "is", null);
	if (error) {
		genericError("viaggi: aperti", error, t);
		return null;
	}
	return data.flatMap((account) => account.trips ?? []);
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
