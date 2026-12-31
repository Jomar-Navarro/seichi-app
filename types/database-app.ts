/**
 * Il database come lo usa l'app: i tipi GENERATI (`types/database.ts`), più ciò
 * che il generatore non può sapere (#157). È il tipo che ricevono i client
 * Supabase (`createClient<AppDatabase>()`).
 *
 * Qui sta solo ciò che il catalogo di Postgres non dichiara, e ogni voce dice
 * da quale fatto del database viene:
 *
 *   - un CHECK che restringe un testo a pochi valori: il generatore traduce gli
 *     enum, non i CHECK;
 *   - gli argomenti di una funzione che possono essere NULL: Postgres non
 *     dichiara la nullabilità degli argomenti, e il generatore li vuole tutti
 *     non nulli;
 *   - le colonne di un `RETURNS TABLE` che possono essere NULL: stessa ragione.
 *
 * ⚠️ Mai una colonna che il database lascia NULL dichiarata qui non nulla:
 * sarebbe l'affermazione falsa che la #157 è nata per togliere. Se l'app conta
 * su un fatto che il database non garantisce, il posto giusto è una migration
 * (vedi `20261116_categories_not_null`), non questo file.
 *
 * ⚠️ Una migration che cambia uno di questi CHECK o di queste funzioni va
 * riletta qui: il generatore aggiorna `database.ts`, questo file no.
 */
import type { Database } from "./database";
import type { TripAlert } from "@/lib/trip-alerts";
import type { StopMode } from "@/lib/trip-stops";
import type { AccountTypeId } from "./index";

/** `T` con i campi di `U` sostituiti; un campo che `T` non ha è un errore. */
type Override<T, U extends { [K in keyof U]: K extends keyof T ? unknown : never }> = Omit<T, keyof U> & U;

type Public = Database["public"];
type Tables = Public["Tables"];
type Views = Public["Views"];
type Functions = Public["Functions"];

/** `accounts_type_check`: `corrente`, `contanti`, `risparmio`, `investimento` o NULL. */
type AccountsTable = Override<
	Tables["accounts"],
	{
		Row: Override<Tables["accounts"]["Row"], { type: AccountTypeId | null }>;
		Insert: Override<Tables["accounts"]["Insert"], { type?: AccountTypeId | null }>;
		Update: Override<Tables["accounts"]["Update"], { type?: AccountTypeId | null }>;
	}
>;

/**
 * La vista porta le colonne di `accounts`, con lo stesso CHECK sul tipo. Il
 * generatore dà ogni colonna calcolata di una vista come nullable; `balance` è
 * `initial_balance` (NOT NULL) + `coalesce(sum(…), 0)`, quindi non lo è mai.
 */
type AccountBalancesView = Override<
	Views["account_balances"],
	{ Row: Override<Views["account_balances"]["Row"], { type: AccountTypeId | null; balance: number }> }
>;

/** `trip_expenses_kind_check` e `trip_expenses_split_check`. */
type TripExpensesTable = Override<
	Tables["trip_expenses"],
	{
		Row: Override<
			Tables["trip_expenses"]["Row"],
			{ kind: "spesa" | "rimborso" | "cambio"; split: "uguali" | "diverse" | null }
		>;
	}
>;

/**
 * Le colonne vengono da `trip_people` (NOT NULL) e da `coalesce(…, 0)`. Resta nullable il
 * nome: sulla riga «io» non c'è (`trip_people_name_check`).
 */
type TripPositionsView = Override<
	Views["trip_positions"],
	{
		Row: { [K in keyof Views["trip_positions"]["Row"]]: K extends "name" ? string | null : NonNullable<Views["trip_positions"]["Row"][K]> };
	}
>;

/** `budget_plan_rows_side_check`: il lato, e il tipo che quel lato ammette (`soldi` di un viaggio: NULL). */
type BudgetPlanRowsTable = Override<
	Tables["budget_plan_rows"],
	{
		Row: Override<
			Tables["budget_plan_rows"]["Row"],
			{ side: "soldi" | "voci"; type: "entrata" | "spesa" | "abbonamento" | "risparmio" | "investimento" | null }
		>;
	}
>;

/** `trip_tasks_kind_check`, `trip_tasks_leg_check`, con NULL: un regalo da smistare (#372), e `trip_tasks_alert_check` (#394). */
type TripTasksTable = Override<
	Tables["trip_tasks"],
	{ Row: Override<Tables["trip_tasks"]["Row"], { kind: "ricordare" | "regalo"; leg: "andata" | "ritorno" | null; alert: TripAlert | null }> }
>;

/** `trip_gift_alerts_leg_check` e `trip_gift_alerts_alert_check` (#394). */
type TripGiftAlertsTable = Override<
	Tables["trip_gift_alerts"],
	{ Row: Override<Tables["trip_gift_alerts"]["Row"], { leg: "andata" | "ritorno"; alert: TripAlert }> }
>;

/** `trip_stops_arrival_mode_check`, con NULL: il mezzo non detto (#326). */
type TripStopsTable = Override<
	Tables["trip_stops"],
	{ Row: Override<Tables["trip_stops"]["Row"], { arrival_mode: StopMode | null }> }
>;

type SaveTripArgs = Functions["save_trip"]["Args"];
type SaveTripExpenseArgs = Functions["save_trip_expense"]["Args"];

type AppFunctions = Override<
	Functions,
	{
		/** `p_account_id` NULL = tutti i conti. Obbligatorio anche così: vedi `getDashboardData`. */
		dashboard_totals: Override<
			Functions["dashboard_totals"],
			{ Args: Override<Functions["dashboard_totals"]["Args"], { p_account_id: string | null }> }
		>;
		/** `p_category_id` NULL = il budget globale; `p_amount` NULL = la lapide. */
		set_budget: Override<
			Functions["set_budget"],
			{ Args: Override<Functions["set_budget"]["Args"], { p_category_id: string | null; p_amount: number | null }> }
		>;
		/** `p_end_date` NULL = un viaggio senza data di ritorno. */
		save_trip: Override<
			Functions["save_trip"],
			{ Args: Override<SaveTripArgs, { p_end_date: string | null }> }
		>;
		/** Ciò che una spesa non ha: chi riceve, i conti se non pago io, la categoria, la nota. */
		save_trip_expense: Override<
			Functions["save_trip_expense"],
			{
				Args: Override<
					SaveTripExpenseArgs,
					{
						p_split?: string | null;
						p_payee_id?: string | null;
						p_account_id?: string | null;
						p_to_account_id?: string | null;
						p_category_id?: string | null;
						p_notes?: string | null;
					}
				>;
			}
		>;
		/** Una voce libera non ha categoria, una con la categoria non ha un nome suo. */
		save_trip_plan_row: Override<
			Functions["save_trip_plan_row"],
			{ Args: Override<Functions["save_trip_plan_row"]["Args"], { p_category_id: string | null; p_label: string | null }> }
		>;
		/** `p_day` NULL = il posto torna da decidere (#378). */
		arrange_trip_sights: Override<
			Functions["arrange_trip_sights"],
			{ Args: Override<Functions["arrange_trip_sights"]["Args"], { p_day: string | null }> }
		>;
		/** Le righe di `budgets`: `category_id` NULL = il globale, `amount` NULL = la lapide. */
		budgets_at: Override<
			Functions["budgets_at"],
			{
				Returns: Override<
					Functions["budgets_at"]["Returns"][number],
					{ category_id: string | null; amount: number | null }
				>[];
			}
		>;
		/** `max`/`min` su `job_runs`: NULL finché il job non ha mai girato. */
		daily_job_health: Override<
			Functions["daily_job_health"],
			{
				Returns: Override<
					Functions["daily_job_health"]["Returns"][number],
					{ last_run_at: string | null; last_ok_at: string | null; watching_since: string | null }
				>[];
			}
		>;
	}
>;

export type AppDatabase = Override<
	Database,
	{
		public: Override<
			Public,
			{
				Tables: Override<
					Tables,
					{ accounts: AccountsTable; trip_expenses: TripExpensesTable; budget_plan_rows: BudgetPlanRowsTable; trip_tasks: TripTasksTable; trip_gift_alerts: TripGiftAlertsTable; trip_stops: TripStopsTable }
				>;
				Views: Override<Views, { account_balances: AccountBalancesView; trip_positions: TripPositionsView }>;
				Functions: AppFunctions;
			}
		>;
	}
>;

type AppPublic = AppDatabase["public"];

/** Una riga di una tabella o di una vista, come la vede l'app. */
export type Row<T extends keyof AppPublic["Tables"] | keyof AppPublic["Views"]> =
	T extends keyof AppPublic["Tables"]
		? AppPublic["Tables"][T]["Row"]
		: T extends keyof AppPublic["Views"]
			? AppPublic["Views"][T]["Row"]
			: never;

/** Ciò che si può scrivere in un `update` di una tabella. */
export type RowUpdate<T extends keyof AppPublic["Tables"]> = AppPublic["Tables"][T]["Update"];
