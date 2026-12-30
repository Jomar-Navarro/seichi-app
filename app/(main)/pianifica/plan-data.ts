import { cache } from "react";
import { requireUser } from "@/lib/auth";
import { genericError } from "@/lib/errors";
import { lastDayOf, shiftMonth, type PlanBudget, type PlanRow, type PlanType } from "@/lib/plan";
import { PLAN_MOVEMENT_TYPES, planActuals, type PlanActual } from "@/lib/plan-actuals";
import { readAll } from "@/lib/read-all";
import { periodWindow } from "@/lib/transaction-utils";

/** Le letture del piano di un mese (#146). Mai i piani dei viaggi: si filtra `month`. */

export interface PlanCategory {
	id: string;
	name: string;
	icon: string | null;
	type: PlanType;
}

export interface MonthPlan {
	rows: PlanRow[];
	/** Quante righe ha il mese prima, se ne ha: serve a «Copia il piano di …». */
	previous: { incomes: number; items: number } | null;
	categories: PlanCategory[];
	/** I budget di categoria in vigore a fine mese; `null` se la lettura è fallita. */
	limits: PlanBudget[] | null;
	/** Ciò che si è mosso nel mese, su tutti i conti; `null` se la lettura è fallita. */
	actuals: PlanActual[] | null;
	/** Il mese di oggi per il server, `YYYY-MM`: vale solo finché il browser non dice il suo. */
	serverMonth: string;
}

const PLAN_TYPES: PlanType[] = ["entrata", "spesa", "abbonamento", "risparmio", "investimento"];

/** Una lettura per richiesta: la chiedono la pagina e la frase sotto il titolo. */
export const loadMonthPlan = cache(async (month: string): Promise<{ data: MonthPlan } | { error: string }> => {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const current = `${month}-01`;
	const [year, m] = month.split("-").map(Number);
	// La finestra di Analisi, con il suo orologio: lo stesso mese deve dare gli stessi numeri.
	const shown = periodWindow("mese", new Date(year, m - 1, 1));
	const [plans, categories, budgets, movements] = await Promise.all([
		supabase
			.from("budget_plans")
			.select("id, month")
			.eq("user_id", user.id)
			.in("month", [current, `${shiftMonth(month, -1)}-01`]),
		supabase.from("categories").select("id, name, icon, type").eq("user_id", user.id).in("type", PLAN_TYPES).order("name").order("id"),
		supabase.rpc("budgets_at", { ref_date: lastDayOf(month) }),
		readAll(
			(from, to) =>
				supabase
					.from("transactions")
					.select("type, amount, category_id, trip_expense_id")
					.eq("user_id", user.id)
					.in("type", [...PLAN_MOVEMENT_TYPES])
					.gte("date", shown.from!.toISOString())
					.lt("date", shown.to!.toISOString())
					.order("id", { ascending: true })
					.range(from, to),
			"pianifica",
		),
	]);
	const failed = plans.error ?? categories.error;
	if (failed) return { error: genericError("pianifica: lettura", failed, t) };

	const ids = (plans.data ?? []).map((p) => p.id);
	const lines = ids.length
		? await supabase
				.from("budget_plan_rows")
				.select("id, plan_id, side, type, category_id, label, amount, position")
				.eq("user_id", user.id)
				.in("plan_id", ids)
				.order("position")
				.order("id")
		: { data: [], error: null };
	if (lines.error) return { error: genericError("pianifica: righe", lines.error, t) };

	const list = (categories.data ?? []) as PlanCategory[];
	const byId = new Map(list.map((c) => [c.id, c]));
	const currentId = plans.data?.find((p) => p.month === current)?.id;

	const rows: PlanRow[] = [];
	let incomes = 0;
	let items = 0;
	for (const line of lines.data ?? []) {
		if (line.plan_id !== currentId) {
			if (line.side === "soldi") incomes += 1;
			else items += 1;
			continue;
		}
		const category = line.category_id ? byId.get(line.category_id) : undefined;
		const side = line.side === "soldi" ? "soldi" : "voci";
		rows.push({
			id: line.id,
			side,
			// Anche il tipo è quello di oggi, o i suoi movimenti finirebbero fuori dal piano. Se ha
			// cambiato lato resta la fotografia: un'entrata non sta fra le voci.
			type: category && (category.type === "entrata") === (side === "soldi") ? category.type : ((line.type as PlanType | null) ?? "entrata"),
			category_id: category ? line.category_id : null,
			// Il nome di oggi della categoria; la fotografia solo se non c'è più.
			label: category?.name ?? line.label,
			icon: category?.icon ?? null,
			amount: line.amount,
			position: line.position,
		});
	}

	// I limiti sono un di più: senza, il piano si legge lo stesso.
	if (budgets.error) genericError("pianifica: limiti", budgets.error, t);
	const limits = budgets.error
		? null
		: (budgets.data ?? []).flatMap((b) =>
				b.category_id === null || b.amount === null
					? []
					: [{ category_id: b.category_id, period: b.period as PlanBudget["period"], amount: b.amount }],
			);

	// Anche l'effettivo: se manca, la pagina lo dice e il piano resta.
	if (movements.error) genericError("pianifica: effettivo", movements.error, t);
	const now = new Date();

	return {
		data: {
			rows,
			previous: incomes + items > 0 ? { incomes, items } : null,
			categories: list,
			limits,
			actuals: movements.error ? null : planActuals(movements.rows),
			serverMonth: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`,
		},
	};
});
