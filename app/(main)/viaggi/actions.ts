"use server";

import { revalidatePath } from "next/cache";
import { isStorableAmount } from "@/lib/amount";
import { requireUser } from "@/lib/auth";
import { genericError } from "@/lib/errors";
import { fill } from "@/lib/i18n/format";
import { isStorableNotes, NOTES_MAX } from "@/lib/notes";
import { isTripCurrency } from "@/lib/trip-money";

/**
 * Le scritture dei viaggi (#305). Ogni regola sui soldi sta nelle funzioni del database
 * (`20261125_trips`), che scrivono tutto o niente; qui si traducono i loro rifiuti.
 *
 * ⚠️ Gli id li manda il client, e un secondo tocco rimanda gli stessi: riscrive la stessa
 * riga invece di crearne un'altra.
 */

type Result = { error?: string };
type T = Awaited<ReturnType<typeof requireUser>>["t"];

/** Il rifiuto di una delle funzioni dei viaggi, in una frase. */
function tripError(scope: string, error: { code?: string; message: string }, t: T): string {
	if (error.code === "SR410") return t.trips.errors.closed;
	if (error.code === "SR411") return t.trips.errors.notEven;
	if (error.code === "SR412") return t.trips.errors.accountLocked;
	if (error.code === "SR413") return t.trips.errors.otherCurrency;
	// Una persona tolta che ha già pagato o partecipato: la chiave esterna la trattiene.
	if (scope === "viaggi: salvataggio" && error.code === "23503") return t.trips.errors.personHasExpenses;
	return genericError(scope, error, t);
}

/** Conti, movimenti, home e Analisi leggono tutti ciò che un viaggio scrive. */
function done(): Result {
	revalidatePath("/", "layout");
	return {};
}

export interface TripInput {
	id: string;
	name: string;
	startDate: string;
	endDate: string | null;
	currency: string;
	/** Gli altri, nell'ordine in cui si leggono: io ci sono già. */
	people: { id: string; name: string }[];
	payAccountId: string | null;
	/** Solo creando il viaggio: il conto nuovo da cui si paga. */
	newAccount: { id: string; name: string } | null;
}

export async function saveTrip(input: TripInput): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const named = (name: string) => name.trim() !== "" && name.trim().length <= 50;
	if (!named(input.name) || !input.people.every((p) => named(p.name)) || (input.newAccount && !named(input.newAccount.name))) {
		return { error: t.trips.errors.nameRequired };
	}
	if (!isTripCurrency(input.currency)) return { error: t.trips.errors.saveFailed };
	if (input.endDate && input.endDate < input.startDate) return { error: t.trips.errors.datesOrder };

	const { error } = await supabase.rpc("save_trip", {
		p_trip_id: input.id,
		p_name: input.name,
		p_start_date: input.startDate,
		p_end_date: input.endDate,
		p_currency: input.currency,
		p_people: input.people.map(({ id, name }) => ({ id, name })),
		p_pay_account_id: input.payAccountId ?? undefined,
		p_new_account: input.newAccount ? { ...input.newAccount, type: "corrente" } : undefined,
	});
	return error ? { error: tripError("viaggi: salvataggio", error, t) } : done();
}

export interface TripExpenseInput {
	id: string;
	tripId: string;
	kind: "spesa" | "rimborso" | "cambio";
	/** Un istante, come per i movimenti. */
	date: string;
	payerId: string;
	payeeId: string | null;
	originalAmount: number;
	currency: string;
	/** Nella valuta del profilo. */
	amount: number;
	split: "uguali" | "diverse" | null;
	shares: { person_id: string; original_amount?: number }[];
	accountId: string | null;
	toAccountId: string | null;
	categoryId: string | null;
	notes: string | null;
}

export async function saveTripExpense(input: TripExpenseInput): Promise<Result> {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (!isStorableAmount(input.amount, currency) || !(input.amount > 0) || !(input.originalAmount > 0)) {
		return { error: t.errors.amountInvalid };
	}
	if (!isTripCurrency(input.currency)) return { error: t.trips.errors.saveFailed };
	if (!isStorableNotes(input.notes)) return { error: fill(t.errors.notesTooLong, { max: NOTES_MAX }) };

	const { error } = await supabase.rpc("save_trip_expense", {
		p_expense_id: input.id,
		p_trip_id: input.tripId,
		p_kind: input.kind,
		p_date: input.date,
		p_payer_id: input.payerId,
		p_payee_id: input.payeeId,
		p_original_amount: input.originalAmount,
		p_currency: input.currency,
		p_amount: input.amount,
		p_split: input.split,
		p_shares: input.shares.map((s) => ({ person_id: s.person_id, original_amount: s.original_amount ?? null })),
		p_account_id: input.accountId,
		p_to_account_id: input.toAccountId,
		p_category_id: input.categoryId,
		p_notes: input.notes,
	});
	return error ? { error: tripError("viaggio: spesa", error, t) } : done();
}

export async function deleteTripExpense(id: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.rpc("delete_trip_expense", { p_expense_id: id });
	return error ? { error: tripError("viaggio: spesa, eliminazione", error, t) } : done();
}

export async function setTripClosed(id: string, closed: boolean): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.rpc("close_trip", { p_trip_id: id, p_closed: closed });
	return error ? { error: tripError("viaggio: chiusura", error, t) } : done();
}

export async function deleteTrip(id: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.rpc("delete_trip", { p_trip_id: id });
	return error ? { error: tripError("viaggio: eliminazione", error, t) } : done();
}
