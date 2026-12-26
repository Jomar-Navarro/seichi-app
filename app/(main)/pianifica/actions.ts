"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { isUuid } from "@/lib/accounts";
import { isStorableAmount } from "@/lib/amount";
import { requireUser } from "@/lib/auth";
import { genericError } from "@/lib/errors";
import { planMonth, shiftMonth, type PlanType } from "@/lib/plan";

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

/** L'id di una riga copiata dipende da dove va e da dove viene: copiare due volte non raddoppia. */
function copyId(planId: string, rowId: string): string {
	const h = createHash("sha256").update(`${planId}:${rowId}`).digest("hex");
	return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}`;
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
