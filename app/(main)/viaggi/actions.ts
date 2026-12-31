"use server";

import { revalidatePath } from "next/cache";
import { isStorableAmount } from "@/lib/amount";
import { requireUser } from "@/lib/auth";
import { parseTime } from "@/lib/clock-input";
import { isISODate } from "@/lib/dates";
import { genericError } from "@/lib/errors";
import { fill } from "@/lib/i18n/format";
import { isStorableNotes, NOTES_MAX, notesLength } from "@/lib/notes";
import { isTimeZone, placeZone } from "@/lib/place-zone";
import type { StopMove } from "@/lib/stops-order";
import { alertsFor, type Due, type TripGiftAlert } from "@/lib/trip-alerts";
import { cleanFlightNumber, FLIGHT_NUMBER_MAX, isStorableFlight, type TripFlight } from "@/lib/trip-flights";
import { isTripCurrency } from "@/lib/trip-money";
import { SIGHT_NAME_MAX, SIGHT_NOTES_MAX, type SightMove, type SightPoint, type TripSight } from "@/lib/trip-sights";
import { isStorablePoint, STOP_MODES, STOP_NOTES_MAX, STOP_PLACE_MAX, STOP_TEXT_MAX, type TripStop } from "@/lib/trip-stops";
import { type GiftPerson, TASK_PERSON_MAX, TASK_TITLE_MAX, type TripLeg, type TripTask } from "@/lib/trips";

/**
 * Le scritture dei viaggi (#305). Ogni regola sui soldi sta nelle funzioni del database
 * (`20261125_trips`), che scrivono tutto o niente; qui si traducono i loro rifiuti.
 *
 * ⚠️ Gli id li manda il client, e un secondo tocco rimanda gli stessi: riscrive la stessa
 * riga invece di crearne un'altra.
 */

type Result = { error?: string };
type T = Awaited<ReturnType<typeof requireUser>>["t"];
type Supabase = Awaited<ReturnType<typeof requireUser>>["supabase"];

/** Il rifiuto di una delle funzioni dei viaggi, in una frase. */
function tripError(scope: string, error: { code?: string; message: string }, t: T): string {
	if (error.code === "SR409") return t.trips.errors.stopsChanged;
	if (error.code === "SR410") return t.trips.errors.closed;
	if (error.code === "SR411") return t.trips.errors.notEven;
	if (error.code === "SR412") return t.trips.errors.accountLocked;
	if (error.code === "SR413") return t.trips.errors.otherCurrency;
	if (error.code === "SR414") return t.trips.errors.stopDaysChanged;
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
	/** Quanto voglio spendere (#312); `null` = non lo dico. `id` è della riga, se nasce adesso. */
	budget: { id: string; amount: number } | null;
}

export async function saveTrip(input: TripInput): Promise<Result> {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const named = (name: string) => name.trim() !== "" && name.trim().length <= 50;
	if (!named(input.name) || !input.people.every((p) => named(p.name))) return { error: t.trips.errors.nameRequired };
	if (!isTripCurrency(input.currency)) return { error: t.trips.errors.saveFailed };
	if (input.endDate && input.endDate < input.startDate) return { error: t.trips.errors.datesOrder };

	if (input.budget && (!isStorableAmount(input.budget.amount, currency) || !(input.budget.amount > 0))) {
		return { error: t.errors.amountInvalid };
	}

	const { error } = await supabase.rpc("save_trip", {
		p_trip_id: input.id,
		p_name: input.name,
		p_start_date: input.startDate,
		p_end_date: input.endDate,
		p_currency: input.currency,
		p_people: input.people.map(({ id, name }) => ({ id, name })),
	});
	if (error) return { error: tripError("viaggi: salvataggio", error, t) };

	/*
	 * Il budget va dopo: la sua riga vuole il viaggio. Se fallisce solo lui il viaggio c'è, e va
	 * detto e mostrato: chi chiudesse il pannello credendolo perso ne farebbe un altro.
	 */
	const budget = input.budget
		? await supabase.rpc("save_trip_plan_row", {
				p_trip_id: input.id,
				p_id: input.budget.id,
				p_side: "soldi",
				p_amount: input.budget.amount,
				p_per_day: false,
				p_category_id: null,
				p_label: null,
			})
		: await supabase.from("budget_plan_rows").delete().eq("user_id", user.id).eq("trip_id", input.id).eq("side", "soldi");
	const saved = done();
	if (!budget.error) return saved;
	genericError("viaggi: budget", budget.error, t);
	return { error: t.trips.errors.budgetFailed };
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
	/**
	 * L'id di un conto «Contanti» che ancora non c'è (#312): nasce qui, la prima volta che si
	 * pagano o si ricevono contanti. Nessuno deve crearlo prima.
	 */
	newCashId: string | null;
	/** Conferma una spesa annotata senza rete. */
	noted?: boolean;
}

export async function saveTripExpense(input: TripExpenseInput): Promise<Result> {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (!isStorableAmount(input.amount, currency) || !(input.amount > 0) || !(input.originalAmount > 0)) {
		return { error: t.errors.amountInvalid };
	}
	if (!isTripCurrency(input.currency)) return { error: t.trips.errors.saveFailed };
	if (!isStorableNotes(input.notes)) return { error: fill(t.errors.notesTooLong, { max: NOTES_MAX }) };

	if (input.noted) {
		// ⚠️ Già salvata come movimento, quando il viaggio era chiuso (#351): qui sarebbe un doppione.
		const movement = await supabase.from("transactions").select("id").eq("id", input.id).maybeSingle();
		if (movement.error) return { error: tripError("viaggio: annotazione", movement.error, t) };
		if (movement.data) return { error: t.trips.errors.savedAsMovement };
	}

	if (input.newCashId && (input.accountId === input.newCashId || input.toAccountId === input.newCashId)) {
		// Un secondo tocco rimanda lo stesso id, e lo trova: ne nasce uno solo.
		const created = await supabase
			.from("accounts")
			.upsert(
				{ id: input.newCashId, user_id: user.id, name: t.accounts.types.contanti, type: "contanti", initial_balance: 0 },
				{ onConflict: "id", ignoreDuplicates: true },
			);
		if (created.error) return { error: tripError("viaggio: conto dei contanti", created.error, t) };
	}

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
	if (!error) return done();
	// Un'annotazione senza rete la propone ogni viaggio aperto (#309): se è già salva in un altro, il
	// rifiuto è giusto ma va detto perché.
	if (error.code === "22023") {
		const elsewhere = await supabase
			.from("trip_expenses")
			.select("id")
			.eq("id", input.id)
			.neq("trip_id", input.tripId)
			.maybeSingle();
		if (elsewhere.data) return { error: t.trips.errors.savedElsewhere };
	}
	return { error: tripError("viaggio: spesa", error, t) };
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

export interface TripLimitInput {
	id: string;
	tripId: string;
	categoryId: string;
	amount: number;
	perDay: boolean;
}

/** Il limite di una categoria nel viaggio (#312). */
export async function saveTripLimit(input: TripLimitInput): Promise<Result> {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (!isStorableAmount(input.amount, currency) || !(input.amount > 0)) return { error: t.errors.amountInvalid };

	const { error } = await supabase.rpc("save_trip_plan_row", {
		p_trip_id: input.tripId,
		p_id: input.id,
		p_side: "voci",
		p_amount: input.amount,
		p_per_day: input.perDay,
		p_category_id: input.categoryId,
		p_label: null,
	});
	// Un altro dispositivo ne ha appena messo uno sulla stessa categoria.
	if (error?.code === "23505") return { error: t.trips.limit.exists };
	return error ? { error: tripError("viaggio: limite", error, t) } : done();
}

export async function deleteTripLimit(id: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.from("budget_plan_rows").delete().eq("user_id", user.id).eq("id", id).eq("side", "voci");
	return error ? { error: tripError("viaggio: limite, eliminazione", error, t) } : done();
}

/** `timeZone`: il fuso del dispositivo, serve quando c'è un avviso (#394). */
export type TripTaskInput = Omit<TripTask, "done"> & { tripId: string; timeZone?: string };

const isDue = ({ due_date, due_time }: Due) => isISODate(due_date) && (due_time === null || parseTime(due_time) !== null);

/**
 * Il fuso di tappe e aeroporti che hanno un punto e non ancora un fuso, scritti prima della #394: da
 * lì il database sa a che ora avvisare. Chi li scrive da adesso lo mette da sé.
 */
async function fillZones(supabase: Supabase, userId: string, tripId: string) {
	const [stops, flights] = await Promise.all([
		supabase.from("trip_stops").select("id, latitude, longitude").eq("user_id", userId).eq("trip_id", tripId).is("time_zone", null).not("latitude", "is", null),
		supabase
			.from("trip_flights")
			.select("id, from_latitude, from_longitude, from_time_zone, to_latitude, to_longitude, to_time_zone")
			.eq("user_id", userId)
			.eq("trip_id", tripId)
			.or("from_time_zone.is.null,to_time_zone.is.null"),
	]);
	if (stops.error) return stops.error;
	if (flights.error) return flights.error;
	const written = await Promise.all([
		...stops.data.map((s) => supabase.from("trip_stops").update({ time_zone: placeZone(s) }).eq("user_id", userId).eq("id", s.id)),
		...flights.data.flatMap((f) => {
			const from_time_zone = placeZone({ latitude: f.from_latitude, longitude: f.from_longitude });
			const to_time_zone = placeZone({ latitude: f.to_latitude, longitude: f.to_longitude });
			// Un aeroporto senza punto resta senza fuso: riscriverlo ogni volta non serve.
			if (from_time_zone === f.from_time_zone && to_time_zone === f.to_time_zone) return [];
			return [supabase.from("trip_flights").update({ from_time_zone, to_time_zone }).eq("user_id", userId).eq("id", f.id)];
		}),
	]);
	return written.find((result) => result.error)?.error ?? null;
}

/**
 * Un promemoria nuovo, o corretto (#312). La spunta non passa di qui: `upsert` la lascia com'è.
 *
 * `after`: i regali della sezione in cui questo arriva, se la cambia (#372). Ci va in fondo: la sua
 * `position` è di quella che lascia, e lo infilerebbe in mezzo. Prima l'ordine e poi il verso, così
 * un errore non dice «non salvato» di un regalo che si è già spostato.
 */
export async function saveTripTask(input: TripTaskInput, after?: string[]): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const title = input.title.trim();
	const person = input.person?.trim() || null;
	if (!title || notesLength(title) > TASK_TITLE_MAX) return { error: fill(t.trips.tasks.titleInvalid, { max: TASK_TITLE_MAX }) };
	if (person && notesLength(person) > TASK_PERSON_MAX) return { error: fill(t.trips.tasks.titleInvalid, { max: TASK_PERSON_MAX }) };
	const { due_date, due_time, alert } = input;
	const datesOk = due_date === null ? due_time === null && alert === null : isDue({ due_date, due_time });
	if (!datesOk || (alert !== null && !alertsFor(due_time).includes(alert))) return { error: t.trips.errors.saveFailed };
	const timeZone = alert === null ? null : (input.timeZone ?? null);
	if (alert !== null) {
		if (!isTimeZone(timeZone)) return { error: t.trips.errors.saveFailed };
		const error = await fillZones(supabase, user.id, input.tripId);
		if (error) return { error: tripError("viaggio: fusi", error, t) };
	}

	if (after) {
		const { error } = await supabase.rpc("order_trip_tasks", { p_ids: [...after, input.id] });
		if (error) return { error: tripError("viaggio: regalo, ordine", error, t) };
	}
	const { error } = await supabase
		.from("trip_tasks")
		.upsert({ id: input.id, user_id: user.id, trip_id: input.tripId, kind: input.kind, title, leg: input.leg, person, due_date, due_time, alert, time_zone: timeZone });
	return error ? { error: tripError("viaggio: promemoria", error, t) } : done();
}

/** L'avviso di un elenco di regali (#394): uno per verso, e il secondo prende il posto del primo. */
export async function saveGiftAlert(tripId: string, { leg, due_date, due_time, alert }: TripGiftAlert, timeZone: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (!isDue({ due_date, due_time }) || !alertsFor(due_time).includes(alert) || !isTimeZone(timeZone)) return { error: t.trips.errors.saveFailed };
	const zones = await fillZones(supabase, user.id, tripId);
	if (zones) return { error: tripError("viaggio: fusi", zones, t) };
	const { error } = await supabase
		.from("trip_gift_alerts")
		.upsert({ trip_id: tripId, user_id: user.id, leg, due_date, due_time, alert, time_zone: timeZone }, { onConflict: "trip_id,leg" });
	return error ? { error: tripError("viaggio: avviso dei regali", error, t) } : done();
}

export async function removeGiftAlert(tripId: string, leg: TripLeg): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.from("trip_gift_alerts").delete().eq("user_id", user.id).eq("trip_id", tripId).eq("leg", leg);
	return error ? { error: tripError("viaggio: avviso dei regali, eliminazione", error, t) } : done();
}

/**
 * Un regalo scritto prima delle due sezioni va nella sua (#372). Solo il verso, e non l'`upsert` di
 * `saveTripTask()`: tolto o corretto da un altro dispositivo, tornerebbe com'era a schermo qui.
 */
export async function sortTripGift(id: string, leg: TripLeg, after: string[]): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error: orderError } = await supabase.rpc("order_trip_tasks", { p_ids: [...after, id] });
	if (orderError) return { error: tripError("viaggio: regalo, ordine", orderError, t) };
	const { data, error } = await supabase.from("trip_tasks").update({ leg }).eq("user_id", user.id).eq("id", id).select("id");
	if (error) return { error: tripError("viaggio: regalo, verso", error, t) };
	return data.length === 0 ? { error: t.trips.errors.saveFailed } : done();
}

export async function setTripTaskDone(id: string, value: boolean): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { data, error } = await supabase.from("trip_tasks").update({ done: value }).eq("user_id", user.id).eq("id", id).select("id");
	if (error) return { error: tripError("viaggio: spunta", error, t) };
	// Zero righe non è un errore per il database: è stato tolto da un altro dispositivo.
	return data.length === 0 ? { error: t.trips.errors.saveFailed } : done();
}

export async function deleteTripTask(id: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.from("trip_tasks").delete().eq("user_id", user.id).eq("id", id);
	return error ? { error: tripError("viaggio: promemoria, eliminazione", error, t) } : done();
}

/** L'ordine di un elenco di promemoria, trascinandone uno (#345): gli id, dal primo all'ultimo. */
export async function orderTripTasks(ids: string[]): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.rpc("order_trip_tasks", { p_ids: ids });
	return error ? { error: tripError("viaggio: promemoria, ordine", error, t) } : done();
}

/** Una persona a cui si fanno i regali (#372), da scegliere poi con un tocco. */
export async function addGiftPerson({ id, name }: GiftPerson): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const clean = name.trim();
	if (!clean || notesLength(clean) > TASK_PERSON_MAX) return { error: fill(t.trips.tasks.titleInvalid, { max: TASK_PERSON_MAX }) };
	const { error } = await supabase.from("gift_people").insert({ id, user_id: user.id, name: clean });
	// C'è già, aggiunta altrove o al primo tentativo: è ciò che si voleva.
	if (error && error.code !== "23505") return { error: tripError("regali: persona", error, t) };
	return done();
}

/** Tolta dall'elenco, non dai regali: quelli hanno il nome scritto. */
export async function removeGiftPerson(id: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.from("gift_people").delete().eq("user_id", user.id).eq("id", id);
	return error ? { error: tripError("regali: persona, eliminazione", error, t) } : done();
}

export type TripStopInput = TripStop & { tripId: string };

/**
 * Una tappa nuova, o corretta (#319). Una data fuori dal viaggio si accetta: la pagina la
 * segnala. Non scrive niente che riguardi i soldi.
 */
export async function saveTripStop(input: TripStopInput): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const place = input.place.trim();
	const lodging = input.lodging?.trim() || null;
	const arrival = input.arrival?.trim() || null;
	const notes = input.notes?.trim() || null;
	if (!place || notesLength(place) > STOP_PLACE_MAX) return { error: fill(t.trips.stops.placeInvalid, { max: STOP_PLACE_MAX }) };
	if ([lodging, arrival].some((text) => text !== null && notesLength(text) > STOP_TEXT_MAX)) {
		return { error: fill(t.trips.stops.tooLong, { max: STOP_TEXT_MAX }) };
	}
	if (notes !== null && notesLength(notes) > STOP_NOTES_MAX) return { error: fill(t.trips.stops.tooLong, { max: STOP_NOTES_MAX }) };
	if (!isISODate(input.start_date) || !isISODate(input.end_date)) return { error: t.trips.errors.saveFailed };
	if (input.end_date < input.start_date) return { error: t.trips.stops.datesOrder };
	if (input.arrival_mode !== null && !STOP_MODES.includes(input.arrival_mode)) return { error: t.trips.errors.saveFailed };
	if (!isStorablePoint(input)) return { error: t.trips.errors.saveFailed };

	const { error } = await supabase.from("trip_stops").upsert({
		id: input.id,
		user_id: user.id,
		trip_id: input.tripId,
		place,
		start_date: input.start_date,
		end_date: input.end_date,
		lodging,
		arrival_mode: input.arrival_mode,
		arrival,
		notes,
		latitude: input.latitude,
		longitude: input.longitude,
		country: input.country,
		time_zone: placeZone(input),
	});
	return error ? { error: tripError("viaggio: tappa", error, t) } : done();
}

/** I giorni nuovi delle tappe riordinate (#345), tutti insieme o nessuno: `moves` le ha tutte, anche le ferme. */
export async function moveTripStops(tripId: string, moves: StopMove[]): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.rpc("move_trip_stops", {
		p_trip_id: tripId,
		p_stops: moves.map(({ id, start_date, end_date, was_start, was_end }) => ({ id, start_date, end_date, was_start, was_end })),
	});
	if (!error) return done();
	// Cambiate intanto altrove: dietro il pannello la pagina mostra quelle vere, e riaprendolo si riparte da lì.
	if (error.code === "SR409") done();
	return { error: tripError("viaggio: tappe, ordine", error, t) };
}

export type TripFlightInput = TripFlight & { tripId: string };

/** Un volo del viaggio (#340), con le ore del biglietto. Come le tappe: lo protegge la RLS, e a viaggio chiuso un trigger. */
export async function saveTripFlight(input: TripFlightInput): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const from = input.from.place.trim();
	const to = input.to.place.trim();
	const flightNumber = cleanFlightNumber(input.flight_number ?? "");
	const notes = input.notes?.trim() || null;
	if ([from, to].some((place) => !place || notesLength(place) > STOP_PLACE_MAX)) {
		return { error: fill(t.trips.stops.placeInvalid, { max: STOP_PLACE_MAX }) };
	}
	if (flightNumber !== null && notesLength(flightNumber) > FLIGHT_NUMBER_MAX) return { error: fill(t.trips.stops.tooLong, { max: FLIGHT_NUMBER_MAX }) };
	if (notes !== null && notesLength(notes) > STOP_NOTES_MAX) return { error: fill(t.trips.stops.tooLong, { max: STOP_NOTES_MAX }) };
	if (!isStorableFlight(input)) return { error: t.trips.errors.saveFailed };

	const { error } = await supabase.from("trip_flights").upsert({
		id: input.id,
		user_id: user.id,
		trip_id: input.tripId,
		from_place: from,
		from_latitude: input.from.latitude,
		from_longitude: input.from.longitude,
		from_country: input.from.country,
		from_time_zone: placeZone(input.from),
		to_place: to,
		to_latitude: input.to.latitude,
		to_longitude: input.to.longitude,
		to_country: input.to.country,
		to_time_zone: placeZone(input.to),
		departs_at: input.departs_at,
		arrives_at: input.arrives_at,
		flight_number: flightNumber,
		notes,
	});
	return error ? { error: tripError("viaggio: volo", error, t) } : done();
}

export async function deleteTripFlight(id: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.from("trip_flights").delete().eq("user_id", user.id).eq("id", id);
	return error ? { error: tripError("viaggio: volo, eliminazione", error, t) } : done();
}

/**
 * Il rifiuto di un posto. Se altrove la tappa ha cambiato i suoi giorni, o uno dei due è stato tolto, la
 * pagina torna com'è davvero: se no si riproverebbe per sempre.
 */
function sightError(scope: string, error: { code?: string; message: string }, t: T): Result {
	// La chiave esterna è la tappa; `22023` viene solo da `arrange_trip_sights()`.
	const gone = error.code === "23503" ? t.trips.sights.stopGone : error.code === "22023" ? t.trips.sights.gone : null;
	if (gone || error.code === "SR414") done();
	return { error: gone ?? tripError(scope, error, t) };
}

/** Un posto nuovo (#378): se ne scrive il nome. Riprovato con lo stesso id non se ne fa un altro, né torna com'era. */
export async function addTripSight({ id, stop_id, name, day }: Pick<TripSight, "id" | "stop_id" | "name" | "day">, tripId: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const written = name.trim();
	if (!written || notesLength(written) > SIGHT_NAME_MAX) return { error: fill(t.trips.sights.nameInvalid, { max: SIGHT_NAME_MAX }) };
	if (day !== null && !isISODate(day)) return { error: t.trips.errors.saveFailed };
	const { error } = await supabase
		.from("trip_sights")
		.upsert({ id, user_id: user.id, trip_id: tripId, stop_id, name: written, day }, { onConflict: "id", ignoreDuplicates: true });
	return error ? sightError("viaggio: posto", error, t) : done();
}

/** Ciò che si corregge di un posto. Il giorno no: passa da `arrangeTripSights()`, che lo mette anche in ordine. */
export async function saveTripSight({ id, name, visit_time, notes }: Pick<TripSight, "id" | "name" | "visit_time" | "notes">): Promise<Result> {
	const { user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const written = name.trim();
	const note = notes?.trim() || null;
	if (!written || notesLength(written) > SIGHT_NAME_MAX) return { error: fill(t.trips.sights.nameInvalid, { max: SIGHT_NAME_MAX }) };
	if (note !== null && notesLength(note) > SIGHT_NOTES_MAX) return { error: fill(t.trips.stops.tooLong, { max: SIGHT_NOTES_MAX }) };
	if (visit_time !== null && parseTime(visit_time) === null) return { error: t.trips.flights.timeInvalid };
	return updateSight("viaggio: posto, modifica", id, { name: written, visit_time, notes: note });
}

/** Si spunta fino a oggi, che è quello di chi scrive: mandato intanto a domani da un altro dispositivo, un posto non ha più la casella. */
export async function setTripSightSeen(id: string, seen: boolean, today: string): Promise<Result> {
	return updateSight("viaggio: posto visto", id, { seen }, seen ? today : undefined);
}

/** Dove sta un posto (#378), scelto fra quelli trovati. */
export async function placeTripSight(id: string, { latitude, longitude }: SightPoint): Promise<Result> {
	const { user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (!isStorablePoint({ latitude, longitude, country: null })) return { error: t.trips.errors.saveFailed };
	return updateSight("viaggio: posto sulla mappa", id, { latitude, longitude });
}

/** Zero righe non è un errore per il database: il posto è stato tolto altrove, o non è più entro `until`. */
async function updateSight(scope: string, id: string, change: Partial<Pick<TripSight, "name" | "visit_time" | "notes" | "seen" | "latitude" | "longitude">>, until?: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (until !== undefined && !isISODate(until)) return { error: t.trips.errors.saveFailed };
	const rows = supabase.from("trip_sights").update(change).eq("user_id", user.id).eq("id", id);
	const { data, error } = await (until === undefined ? rows : rows.lte("day", until)).select("id");
	if (error) return sightError(scope, error, t);
	const result = done();
	return data.length > 0 ? result : { error: until === undefined ? t.trips.sights.gone : t.trips.sights.changed };
}

/** Un posto in un altro giorno, o più su: l'ordine di tutta la tappa, e il giorno di quello solo. `today` è quello di chi scrive. */
export async function arrangeTripSights(stopId: string, { ids, moved, day }: SightMove, today: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if ((day !== null && !isISODate(day)) || !isISODate(today)) return { error: t.trips.errors.saveFailed };
	const { error } = await supabase.rpc("arrange_trip_sights", { p_stop_id: stopId, p_ids: ids, p_moved: moved, p_day: day, p_today: today });
	return error ? sightError("viaggio: posti, ordine", error, t) : done();
}

export async function deleteTripSight(id: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.from("trip_sights").delete().eq("user_id", user.id).eq("id", id);
	return error ? { error: tripError("viaggio: posto, eliminazione", error, t) } : done();
}

export async function deleteTripStop(id: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const { error } = await supabase.from("trip_stops").delete().eq("user_id", user.id).eq("id", id);
	return error ? { error: tripError("viaggio: tappa, eliminazione", error, t) } : done();
}
