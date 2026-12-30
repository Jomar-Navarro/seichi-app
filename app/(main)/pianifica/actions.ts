"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/accounts";
import { isStorableAmount } from "@/lib/amount";
import { requireUser } from "@/lib/auth";
import type { ClientClock } from "@/lib/dates";
import { genericError } from "@/lib/errors";
import { freeKey, lastDayOf, planFromSources, planMonth, shiftMonth, type PlanBudget, type PlanType } from "@/lib/plan";
import { occurrencesInMonth } from "@/lib/recurring";
import type { Frequency } from "@/types";

/**
 * Le scritture del piano di un mese (#146), sotto RLS.
 *
 * ⚠️ Ogni lettura e scrittura passa da un piano trovato per `month`: un piano di viaggio non ha
 * mese, e da qui non si tocca. Gli id delle righe li sceglie il client: la stessa richiesta
 * mandata due volte riscrive la stessa riga.
 */

type Result = { error?: string };
/** Il motivo di un guasto, da registrare: `null` se la lettura non ha detto niente. */
type Cause = Parameters<typeof genericError>[1] | null;
type Context = Awaited<ReturnType<typeof requireUser>>;
type Supabase = Context["supabase"];

const LABEL_MAX = 50;
const TYPES: PlanType[] = ["entrata", "spesa", "abbonamento", "risparmio", "investimento"];

export interface PlanRowInput {
	month: string;
	id: string;
	categoryId: string | null;
	/** Il nome scritto a mano: conta solo per una riga libera. */
	name: string;
	type: PlanType;
	amount: number;
}

function done(): Result {
	revalidatePath("/pianifica");
	return {};
}

async function findPlan(supabase: Supabase, userId: string, month: string) {
	return supabase.from("budget_plans").select("id").eq("user_id", userId).eq("month", `${month}-01`).maybeSingle();
}

/** Il piano del mese, che nasce con la prima riga o con la copia. */
async function ensurePlan(supabase: Supabase, userId: string, month: string) {
	const insert = await supabase
		.from("budget_plans")
		.upsert({ user_id: userId, month: `${month}-01` }, { onConflict: "user_id,month", ignoreDuplicates: true });
	if (insert.error) return { id: null, error: insert.error };
	const { data, error } = await findPlan(supabase, userId, month);
	return { id: data?.id ?? null, error };
}

export async function savePlanRow(input: PlanRowInput): Promise<Result> {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const fail = (error: Cause) => ({ error: genericError("pianifica: salvataggio", error ?? "nessun dato", t) });

	const month = planMonth(input.month);
	const categoryId = input.categoryId;
	if (!month || !isUuid(input.id) || !TYPES.includes(input.type) || (categoryId !== null && !isUuid(categoryId))) {
		return fail("richiesta non valida");
	}
	if (!isStorableAmount(input.amount, currency, { allowZero: true })) return { error: t.errors.amountInvalid };

	const found = await supabase
		.from("budget_plan_rows")
		.select("plan_id, category_id")
		.eq("user_id", user.id)
		.eq("id", input.id)
		.maybeSingle();
	if (found.error) return fail(found.error);

	const plan = await ensurePlan(supabase, user.id, month);
	if (!plan.id) return fail(plan.error);

	const side = input.type === "entrata" ? "soldi" : "voci";
	const typed = [...input.name.trim()].slice(0, LABEL_MAX).join("");

	if (found.data) {
		if (found.data.plan_id !== plan.id) return fail("riga di un altro piano");
		// Di una riga collegata cambia solo l'importo: nome e tipo sono della categoria.
		const free = found.data.category_id === null;
		if (free && !typed) return fail("nome mancante");
		const { error } = await supabase
			.from("budget_plan_rows")
			.update(free ? { amount: input.amount, label: typed, type: input.type, side } : { amount: input.amount })
			.eq("user_id", user.id)
			.eq("plan_id", plan.id)
			.eq("id", input.id);
		return error ? fail(error) : done();
	}

	let label = typed;
	if (categoryId) {
		const category = await supabase.from("categories").select("name, type").eq("user_id", user.id).eq("id", categoryId).maybeSingle();
		if (category.error || !category.data || category.data.type !== input.type) return fail(category.error ?? "categoria non valida");
		label = [...category.data.name.trim()].slice(0, LABEL_MAX).join("");
	}
	if (!label) return fail("nome mancante");

	const last = await supabase
		.from("budget_plan_rows")
		.select("position")
		.eq("user_id", user.id)
		.eq("plan_id", plan.id)
		.order("position", { ascending: false })
		.limit(1);
	if (last.error) return fail(last.error);

	const { error } = await supabase.from("budget_plan_rows").upsert({
		id: input.id,
		user_id: user.id,
		plan_id: plan.id,
		trip_id: null,
		side,
		type: input.type,
		category_id: categoryId,
		label,
		amount: input.amount,
		per_day: false,
		position: (last.data?.[0]?.position ?? -1) + 1,
	});
	if (error?.code === "23505") return { error: t.plan.duplicate };
	return error ? fail(error) : done();
}

export async function removePlanRow(month: string, id: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const fail = (error: Cause) => ({ error: genericError("pianifica: rimozione", error ?? "nessun dato", t) });
	if (!planMonth(month) || !isUuid(id)) return fail("richiesta non valida");

	const plan = await findPlan(supabase, user.id, month);
	if (plan.error) return fail(plan.error);
	if (!plan.data) return done();
	const { error } = await supabase.from("budget_plan_rows").delete().eq("user_id", user.id).eq("plan_id", plan.data.id).eq("id", id);
	return error ? fail(error) : done();
}

/**
 * «Svuota il piano»: toglie le righe che chi ha confermato aveva davanti, non «tutte quelle del
 * mese». ⚠️ Caduta la rete, Next ripete la richiesta anche ore dopo: se intanto il piano è stato
 * rifatto altrove, quelle righe non le ha viste nessuno di qua, e restano (#373).
 *
 * Con le righe se ne va il piano, che le porta via in una richiesta sola. Quello rifatto ha un
 * altro id, e quindi altri id per le righe copiate (`copyId`): la ripetizione non le trova.
 */
export async function clearPlan(monthValue: string, ids: string[]): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const fail = (error: Cause) => ({ error: genericError("pianifica: svuotamento", error ?? "nessun dato", t) });
	const month = planMonth(monthValue);
	if (!month || !Array.isArray(ids) || !ids.every(isUuid)) return fail("richiesta non valida");

	const plan = await findPlan(supabase, user.id, month);
	if (plan.error) return fail(plan.error);
	if (!plan.data) return done();
	const present = await supabase.from("budget_plan_rows").select("id").eq("user_id", user.id).eq("plan_id", plan.data.id);
	if (present.error) return fail(present.error);

	const seen = new Set(ids);
	const gone = present.data.filter((r) => seen.has(r.id)).map((r) => r.id);
	if (gone.length === present.data.length) {
		const { error } = await supabase.from("budget_plans").delete().eq("user_id", user.id).eq("id", plan.data.id);
		return error ? fail(error) : done();
	}
	if (!gone.length) return done();
	const { error } = await supabase.from("budget_plan_rows").delete().eq("user_id", user.id).eq("plan_id", plan.data.id).in("id", gone);
	return error ? fail(error) : done();
}

/** L'id di una riga copiata dipende da dove va e da dove viene: copiare due volte non raddoppia. */
function copyId(planId: string, rowId: string): string {
	const h = createHash("sha256").update(`${planId}:${rowId}`).digest("hex");
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
}

export type FillResult = Result & { added?: number; skipped?: string[]; sources?: number };

/** «Compila da ricorrenti e budget»: aggiunge ciò che manca, non cancella e non riscrive. */
export async function fillPlan(monthValue: string): Promise<FillResult> {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const fail = (error: Cause) => ({ error: genericError("pianifica: compilazione", error ?? "nessun dato", t) });
	const month = planMonth(monthValue);
	if (!month) return fail("mese non valido");

	const [rules, budgets, categories, plan] = await Promise.all([
		supabase
			.from("recurring_rules")
			.select("id, category_id, type, amount, notes, frequency, start_date, end_date")
			.eq("user_id", user.id)
			.eq("active", true)
			.in("type", TYPES)
			.order("start_date")
			.order("id"),
		supabase.rpc("budgets_at", { ref_date: lastDayOf(month) }),
		supabase.from("categories").select("id, name").eq("user_id", user.id),
		findPlan(supabase, user.id, month),
	]);
	const failed = rules.error ?? budgets.error ?? categories.error ?? plan.error;
	if (failed) return fail(failed);

	const existing = plan.data
		? await supabase.from("budget_plan_rows").select("id, category_id, type, label, position").eq("user_id", user.id).eq("plan_id", plan.data.id)
		: { data: [], error: null };
	if (existing.error) return fail(existing.error);

	const { additions, skipped, sources } = planFromSources({
		rules: (rules.data ?? []).map((r) => ({
			id: r.id,
			category_id: r.category_id,
			type: r.type as PlanType,
			amount: r.amount,
			notes: r.notes,
			// Da `start_date`: anche le occorrenze già generate fanno parte del mese.
			times: occurrencesInMonth(r.start_date, r.frequency as Frequency, month, r.end_date),
		})),
		budgets: (budgets.data ?? []).flatMap((b) =>
			b.category_id === null || b.amount === null
				? []
				: [{ category_id: b.category_id, period: b.period as PlanBudget["period"], amount: b.amount }],
		),
		present: new Set(existing.data?.flatMap((r) => r.category_id ?? [])),
		presentFree: new Set(existing.data?.flatMap((r) => (r.category_id === null ? freeKey(r.type as PlanType, r.label) : []))),
		categories: new Map(categories.data?.map((c) => [c.id, c.name])),
		typeNames: t.plan.kinds,
	});

	const storable = additions.filter((a) => isStorableAmount(a.amount, currency));
	if (!storable.length) return { added: 0, skipped, sources };

	const ensured = await ensurePlan(supabase, user.id, month);
	const planId = ensured.id;
	if (!planId) return fail(ensured.error);

	const ids = new Set(existing.data?.map((r) => r.id));
	const last = Math.max(-1, ...(existing.data?.map((r) => r.position) ?? []));
	const rows = storable
		.map((a) => ({ ...a, id: copyId(planId, a.origin) }))
		.filter((a) => !ids.has(a.id))
		.map((a, i) => ({
			id: a.id,
			user_id: user.id,
			plan_id: planId,
			trip_id: null,
			side: a.side,
			type: a.type,
			category_id: a.category_id,
			label: a.label,
			amount: a.amount,
			per_day: false,
			position: last + 1 + i,
		}));
	if (!rows.length) return { added: 0, skipped, sources };

	const { error } = await supabase.from("budget_plan_rows").upsert(rows, { onConflict: "id", ignoreDuplicates: true });
	if (error?.code === "23505") return { error: t.plan.duplicate };
	if (error) return fail(error);
	done();
	return { added: rows.length, skipped, sources };
}

/**
 * «Usa come budget»: scrive i soli limiti confermati, uno per volta. Il mese in corso vale da
 * oggi, uno futuro dal suo primo giorno. ⚠️ Mai il budget globale: senza categoria si rifiuta.
 */
export async function applyPlanBudgets(
	monthValue: string,
	changes: { categoryId: string; amount: number }[],
	clock: ClientClock,
): Promise<Result> {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const fail = (error: Cause) => ({ error: genericError("pianifica: budget", error ?? "nessun dato", t) });

	const month = planMonth(monthValue);
	const current = planMonth(clock?.today?.slice(0, 7));
	if (!month || !current || month < current) return fail("mese non valido o passato");
	if (!changes.every((c) => isUuid(c.categoryId) && isStorableAmount(c.amount, currency))) return fail("richiesta non valida");

	const today = month === current ? clock.today : `${month}-01`;
	for (const change of changes) {
		const { error } = await supabase.rpc("set_budget", {
			p_category_id: change.categoryId,
			p_period: "mensile",
			p_amount: change.amount,
			p_today: today,
		});
		if (error) {
			genericError("pianifica: budget", error, t);
			revalidatePath("/", "layout");
			return { error: t.plan.budgetsPartial };
		}
	}
	revalidatePath("/", "layout");
	return {};
}

export async function copyPreviousPlan(monthValue: string): Promise<Result> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	const fail = (error: Cause) => ({ error: genericError("pianifica: copia", error ?? "nessun dato", t) });
	const month = planMonth(monthValue);
	if (!month) return fail("mese non valido");

	const previous = await findPlan(supabase, user.id, shiftMonth(month, -1));
	if (previous.error) return fail(previous.error);
	if (!previous.data) return done();

	const [source, categories] = await Promise.all([
		supabase
			.from("budget_plan_rows")
			.select("id, side, type, category_id, label, amount, position")
			.eq("user_id", user.id)
			.eq("plan_id", previous.data.id),
		supabase.from("categories").select("id, name").eq("user_id", user.id),
	]);
	const failed = source.error ?? categories.error;
	if (failed) return fail(failed);
	if (!source.data?.length) return done();

	const plan = await ensurePlan(supabase, user.id, month);
	const planId = plan.id;
	if (!planId) return fail(plan.error);

	// Solo su un mese senza righe: ricontrollato qui, non sulla parola del client.
	const existing = await supabase.from("budget_plan_rows").select("id").eq("user_id", user.id).eq("plan_id", planId).limit(1);
	if (existing.error) return fail(existing.error);
	if (existing.data?.length) return done();

	const names = new Map(categories.data?.map((c) => [c.id, c.name]));
	const { error } = await supabase.from("budget_plan_rows").upsert(
		source.data.map((row) => ({
			id: copyId(planId, row.id),
			user_id: user.id,
			plan_id: planId,
			trip_id: null,
			side: row.side,
			type: row.type,
			category_id: row.category_id,
			label: [...((row.category_id && names.get(row.category_id)) || row.label)].slice(0, LABEL_MAX).join(""),
			amount: row.amount,
			per_day: false,
			position: row.position,
		})),
		{ onConflict: "id", ignoreDuplicates: true },
	);
	if (error?.code === "23505") return { error: t.plan.duplicate };
	return error ? fail(error) : done();
}
