/**
 * ⚠️ GENERATO da `npm run db:types` — non modificare a mano (#157).
 *
 * Lo schema `public` del Supabase locale, ricostruito dalle migration. Dopo
 * una migration: `npx supabase migration up` e `npm run db:types`. (Uno
 * stack fermato col backup riparte dal backup, SENZA le migration nuove.)
 * La CI lo rigenera e fallisce se questo file non coincide.
 *
 * ⚠️ Il generatore non sa tutto: i CHECK che restringono un testo, gli
 * argomenti di una funzione che possono essere NULL, le colonne di un
 * `RETURNS TABLE` che possono esserlo. Quelle stanno in
 * `types/database-app.ts`, ed è `AppDatabase` il tipo dei client.
 */

export type Json = string | number | boolean | null | {
	[key: string]: Json | undefined;
} | Json[];
export type Database = {
	"public": {
		Tables: {
			"accounts": {
				Row: {
					"archived": boolean;
					"color": string | null;
					"created_at": string;
					"icon": string | null;
					"id": string;
					"initial_balance": number;
					"name": string;
					"trip_id": string | null;
					"type": string | null;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"archived"?: boolean;
					"color"?: string | null;
					"created_at"?: string;
					"icon"?: string | null;
					"id"?: string;
					"initial_balance"?: number;
					"name": string;
					"trip_id"?: string | null;
					"type"?: string | null;
					"user_id": string;
				};
				Update: {
					"archived"?: boolean;
					"color"?: string | null;
					"created_at"?: string;
					"icon"?: string | null;
					"id"?: string;
					"initial_balance"?: number;
					"name"?: string;
					"trip_id"?: string | null;
					"type"?: string | null;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "accounts_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"attachments": {
				Row: {
					"created_at": string;
					"id": string;
					"mime_type": string;
					"size_bytes": number;
					"storage_path": string;
					"transaction_id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"created_at"?: string;
					"id"?: string;
					"mime_type": string;
					"size_bytes": number;
					"storage_path": string;
					"transaction_id": string;
					"user_id": string;
				};
				Update: {
					"created_at"?: string;
					"id"?: string;
					"mime_type"?: string;
					"size_bytes"?: number;
					"storage_path"?: string;
					"transaction_id"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "attachments_transaction_owner_fkey";
						columns: [
							"transaction_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "transactions";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"budget_plan_rows": {
				Row: {
					"amount": number;
					"category_id": string | null;
					"created_at": string;
					"id": string;
					"label": string;
					"per_day": boolean;
					"plan_id": string;
					"position": number;
					"side": string;
					"trip_id": string | null;
					"type": string | null;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"amount": number;
					"category_id"?: string | null;
					"created_at"?: string;
					"id"?: string;
					"label": string;
					"per_day": boolean;
					"plan_id": string;
					"position": number;
					"side": string;
					"trip_id"?: string | null;
					"type"?: string | null;
					"user_id": string;
				};
				Update: {
					"amount"?: number;
					"category_id"?: string | null;
					"created_at"?: string;
					"id"?: string;
					"label"?: string;
					"per_day"?: boolean;
					"plan_id"?: string;
					"position"?: number;
					"side"?: string;
					"trip_id"?: string | null;
					"type"?: string | null;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "budget_plan_rows_category_owner_fkey";
						columns: [
							"category_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "categories";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "budget_plan_rows_plan_owner_fkey";
						columns: [
							"plan_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "budget_plans";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "budget_plan_rows_plan_trip_fkey";
						columns: [
							"plan_id",
							"trip_id"
						];
						isOneToOne: false;
						referencedRelation: "budget_plans";
						referencedColumns: [
							"id",
							"trip_id"
						];
					}
				];
			};
			"budget_plans": {
				Row: {
					"created_at": string;
					"id": string;
					"month": string | null;
					"trip_id": string | null;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"created_at"?: string;
					"id"?: string;
					"month"?: string | null;
					"trip_id"?: string | null;
					"user_id": string;
				};
				Update: {
					"created_at"?: string;
					"id"?: string;
					"month"?: string | null;
					"trip_id"?: string | null;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "budget_plans_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"budgets": {
				Row: {
					"amount": number | null;
					"category_id": string | null;
					"created_at": string;
					"id": string;
					"period": string;
					"user_id": string;
					"valid_from": string;
				};
				ComputedFields: never;
				Insert: {
					"amount"?: number | null;
					"category_id"?: string | null;
					"created_at"?: string;
					"id"?: string;
					"period": string;
					"user_id": string;
					"valid_from": string;
				};
				Update: {
					"amount"?: number | null;
					"category_id"?: string | null;
					"created_at"?: string;
					"id"?: string;
					"period"?: string;
					"user_id"?: string;
					"valid_from"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "budgets_category_owner_fkey";
						columns: [
							"category_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "categories";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"categories": {
				Row: {
					"color": string;
					"created_at": string;
					"icon": string;
					"id": string;
					"name": string;
					"target_amount": number | null;
					"target_date": string | null;
					"type": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"color": string;
					"created_at"?: string;
					"icon": string;
					"id"?: string;
					"name": string;
					"target_amount"?: number | null;
					"target_date"?: string | null;
					"type": string;
					"user_id": string;
				};
				Update: {
					"color"?: string;
					"created_at"?: string;
					"icon"?: string;
					"id"?: string;
					"name"?: string;
					"target_amount"?: number | null;
					"target_date"?: string | null;
					"type"?: string;
					"user_id"?: string;
				};
				Relationships: [
				];
			};
			"gift_people": {
				Row: {
					"created_at": string;
					"id": string;
					"name": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"created_at"?: string;
					"id"?: string;
					"name": string;
					"user_id": string;
				};
				Update: {
					"created_at"?: string;
					"id"?: string;
					"name"?: string;
					"user_id"?: string;
				};
				Relationships: [
				];
			};
			"imports": {
				Row: {
					"account_id": string;
					"created_at": string;
					"filename": string;
					"id": string;
					"source": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"account_id": string;
					"created_at"?: string;
					"filename": string;
					"id"?: string;
					"source": string;
					"user_id": string;
				};
				Update: {
					"account_id"?: string;
					"created_at"?: string;
					"filename"?: string;
					"id"?: string;
					"source"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "imports_account_owner_fkey";
						columns: [
							"account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "account_balances";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "imports_account_owner_fkey";
						columns: [
							"account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "accounts";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"job_runs": {
				Row: {
					"details": string | null;
					"id": number;
					"job_name": string;
					"logged_at": string;
					"run_at": string;
					"status": string;
					"step": string;
				};
				ComputedFields: never;
				Insert: {
					"details"?: string | null;
					"id"?: never;
					"job_name": string;
					"logged_at"?: string;
					"run_at": string;
					"status": string;
					"step": string;
				};
				Update: {
					"details"?: string | null;
					"id"?: never;
					"job_name"?: string;
					"logged_at"?: string;
					"run_at"?: string;
					"status"?: string;
					"step"?: string;
				};
				Relationships: [
				];
			};
			"notifications": {
				Row: {
					"created_at": string;
					"dedup_key": string;
					"destination": string;
					"id": string;
					"payload": NonNullable<Json>;
					"read": boolean;
					"type": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"created_at"?: string;
					"dedup_key": string;
					"destination": string;
					"id"?: string;
					"payload"?: NonNullable<Json>;
					"read"?: boolean;
					"type": string;
					"user_id": string;
				};
				Update: {
					"created_at"?: string;
					"dedup_key"?: string;
					"destination"?: string;
					"id"?: string;
					"payload"?: NonNullable<Json>;
					"read"?: boolean;
					"type"?: string;
					"user_id"?: string;
				};
				Relationships: [
				];
			};
			"profiles": {
				Row: {
					"avatar_url": string | null;
					"created_at": string | null;
					"currency": string | null;
					"first_steps_dismissed_at": string | null;
					"full_name": string | null;
					"id": string;
					"language": string | null;
					"theme": string | null;
				};
				ComputedFields: never;
				Insert: {
					"avatar_url"?: string | null;
					"created_at"?: string | null;
					"currency"?: string | null;
					"first_steps_dismissed_at"?: string | null;
					"full_name"?: string | null;
					"id": string;
					"language"?: string | null;
					"theme"?: string | null;
				};
				Update: {
					"avatar_url"?: string | null;
					"created_at"?: string | null;
					"currency"?: string | null;
					"first_steps_dismissed_at"?: string | null;
					"full_name"?: string | null;
					"id"?: string;
					"language"?: string | null;
					"theme"?: string | null;
				};
				Relationships: [
				];
			};
			"push_deliveries": {
				Row: {
					"attempted_at": string | null;
					"attempts": number;
					"created_at": string;
					"dedup_key": string;
					"endpoint": string;
					"expires_at": string;
					"id": string;
					"kind": string;
					"last_error": string | null;
					"payload": NonNullable<Json>;
					"request_id": number | null;
					"status": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"attempted_at"?: string | null;
					"attempts"?: number;
					"created_at": string;
					"dedup_key": string;
					"endpoint": string;
					"expires_at": string;
					"id"?: string;
					"kind": string;
					"last_error"?: string | null;
					"payload": NonNullable<Json>;
					"request_id"?: number | null;
					"status"?: string;
					"user_id": string;
				};
				Update: {
					"attempted_at"?: string | null;
					"attempts"?: number;
					"created_at"?: string;
					"dedup_key"?: string;
					"endpoint"?: string;
					"expires_at"?: string;
					"id"?: string;
					"kind"?: string;
					"last_error"?: string | null;
					"payload"?: NonNullable<Json>;
					"request_id"?: number | null;
					"status"?: string;
					"user_id"?: string;
				};
				Relationships: [
				];
			};
			"push_subscriptions": {
				Row: {
					"auth": string;
					"created_at": string;
					"endpoint": string;
					"gone_at": string | null;
					"id": string;
					"p256dh": string;
					"renewals": boolean;
					"session_id": string;
					"time_zone": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"auth": string;
					"created_at"?: string;
					"endpoint": string;
					"gone_at"?: string | null;
					"id"?: string;
					"p256dh": string;
					"renewals"?: boolean;
					"session_id": string;
					"time_zone": string;
					"user_id": string;
				};
				Update: {
					"auth"?: string;
					"created_at"?: string;
					"endpoint"?: string;
					"gone_at"?: string | null;
					"id"?: string;
					"p256dh"?: string;
					"renewals"?: boolean;
					"session_id"?: string;
					"time_zone"?: string;
					"user_id"?: string;
				};
				Relationships: [
				];
			};
			"rate_events": {
				Row: {
					"action": string;
					"created_at": string;
					"id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"action": string;
					"created_at"?: string;
					"id"?: string;
					"user_id": string;
				};
				Update: {
					"action"?: string;
					"created_at"?: string;
					"id"?: string;
					"user_id"?: string;
				};
				Relationships: [
				];
			};
			"recurring_rules": {
				Row: {
					"account_id": string;
					"active": boolean;
					"amount": number;
					"category_id": string | null;
					"created_at": string;
					"end_date": string | null;
					"frequency": string;
					"id": string;
					"next_run": string;
					"notes": string | null;
					"start_date": string;
					"type": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"account_id": string;
					"active"?: boolean;
					"amount": number;
					"category_id"?: string | null;
					"created_at"?: string;
					"end_date"?: string | null;
					"frequency": string;
					"id"?: string;
					"next_run": string;
					"notes"?: string | null;
					"start_date": string;
					"type": string;
					"user_id": string;
				};
				Update: {
					"account_id"?: string;
					"active"?: boolean;
					"amount"?: number;
					"category_id"?: string | null;
					"created_at"?: string;
					"end_date"?: string | null;
					"frequency"?: string;
					"id"?: string;
					"next_run"?: string;
					"notes"?: string | null;
					"start_date"?: string;
					"type"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "recurring_rules_account_owner_fkey";
						columns: [
							"account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "account_balances";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "recurring_rules_account_owner_fkey";
						columns: [
							"account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "accounts";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "recurring_rules_category_owner_fkey";
						columns: [
							"category_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "categories";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"transactions": {
				Row: {
					"account_id": string;
					"amount": number;
					"category_id": string | null;
					"created_at": string | null;
					"date": string;
					"id": string;
					"import_id": string | null;
					"import_key": string | null;
					"investment_type": string | null;
					"notes": string | null;
					"recurring_rule_id": string | null;
					"to_account_id": string | null;
					"trip_expense_id": string | null;
					"type": string;
					"user_id": string;
					"trip_transfer_has_twin": boolean | null;
				};
				ComputedFields: "trip_transfer_has_twin";
				Insert: {
					"account_id": string;
					"amount": number;
					"category_id"?: string | null;
					"created_at"?: string | null;
					"date"?: string;
					"id"?: string;
					"import_id"?: string | null;
					"import_key"?: string | null;
					"investment_type"?: string | null;
					"notes"?: string | null;
					"recurring_rule_id"?: string | null;
					"to_account_id"?: string | null;
					"trip_expense_id"?: string | null;
					"type": string;
					"user_id": string;
				};
				Update: {
					"account_id"?: string;
					"amount"?: number;
					"category_id"?: string | null;
					"created_at"?: string | null;
					"date"?: string;
					"id"?: string;
					"import_id"?: string | null;
					"import_key"?: string | null;
					"investment_type"?: string | null;
					"notes"?: string | null;
					"recurring_rule_id"?: string | null;
					"to_account_id"?: string | null;
					"trip_expense_id"?: string | null;
					"type"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "transactions_account_owner_fkey";
						columns: [
							"account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "account_balances";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "transactions_account_owner_fkey";
						columns: [
							"account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "accounts";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "transactions_category_owner_fkey";
						columns: [
							"category_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "categories";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "transactions_import_id_fkey";
						columns: [
							"import_id"
						];
						isOneToOne: false;
						referencedRelation: "imports";
						referencedColumns: [
							"id"
						];
					},
					{
						foreignKeyName: "transactions_recurring_rule_id_fkey";
						columns: [
							"recurring_rule_id"
						];
						isOneToOne: false;
						referencedRelation: "recurring_rules";
						referencedColumns: [
							"id"
						];
					},
					{
						foreignKeyName: "transactions_to_account_owner_fkey";
						columns: [
							"to_account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "account_balances";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "transactions_to_account_owner_fkey";
						columns: [
							"to_account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "accounts";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "transactions_trip_expense_owner_fkey";
						columns: [
							"trip_expense_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trip_expenses";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"trip_expenses": {
				Row: {
					"account_id": string | null;
					"amount": number;
					"category_id": string | null;
					"created_at": string;
					"currency": string;
					"date": string;
					"id": string;
					"kind": string;
					"notes": string | null;
					"original_amount": number;
					"payee_id": string | null;
					"payer_id": string;
					"split": string | null;
					"to_account_id": string | null;
					"trip_id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"account_id"?: string | null;
					"amount": number;
					"category_id"?: string | null;
					"created_at"?: string;
					"currency": string;
					"date": string;
					"id"?: string;
					"kind": string;
					"notes"?: string | null;
					"original_amount": number;
					"payee_id"?: string | null;
					"payer_id": string;
					"split"?: string | null;
					"to_account_id"?: string | null;
					"trip_id": string;
					"user_id": string;
				};
				Update: {
					"account_id"?: string | null;
					"amount"?: number;
					"category_id"?: string | null;
					"created_at"?: string;
					"currency"?: string;
					"date"?: string;
					"id"?: string;
					"kind"?: string;
					"notes"?: string | null;
					"original_amount"?: number;
					"payee_id"?: string | null;
					"payer_id"?: string;
					"split"?: string | null;
					"to_account_id"?: string | null;
					"trip_id"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "trip_expenses_account_owner_fkey";
						columns: [
							"account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "account_balances";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_expenses_account_owner_fkey";
						columns: [
							"account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "accounts";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_expenses_category_owner_fkey";
						columns: [
							"category_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "categories";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_expenses_payee_fkey";
						columns: [
							"payee_id",
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trip_people";
						referencedColumns: [
							"id",
							"trip_id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_expenses_payee_fkey";
						columns: [
							"payee_id",
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trip_positions";
						referencedColumns: [
							"person_id",
							"trip_id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_expenses_payer_fkey";
						columns: [
							"payer_id",
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trip_people";
						referencedColumns: [
							"id",
							"trip_id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_expenses_payer_fkey";
						columns: [
							"payer_id",
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trip_positions";
						referencedColumns: [
							"person_id",
							"trip_id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_expenses_to_account_owner_fkey";
						columns: [
							"to_account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "account_balances";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_expenses_to_account_owner_fkey";
						columns: [
							"to_account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "accounts";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_expenses_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"trip_flights": {
				Row: {
					"arrives_at": string;
					"created_at": string;
					"departs_at": string;
					"flight_number": string | null;
					"from_country": string | null;
					"from_latitude": number | null;
					"from_longitude": number | null;
					"from_place": string;
					"from_time_zone": string | null;
					"id": string;
					"notes": string | null;
					"to_country": string | null;
					"to_latitude": number | null;
					"to_longitude": number | null;
					"to_place": string;
					"to_time_zone": string | null;
					"trip_id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"arrives_at": string;
					"created_at"?: string;
					"departs_at": string;
					"flight_number"?: string | null;
					"from_country"?: string | null;
					"from_latitude"?: number | null;
					"from_longitude"?: number | null;
					"from_place": string;
					"from_time_zone"?: string | null;
					"id"?: string;
					"notes"?: string | null;
					"to_country"?: string | null;
					"to_latitude"?: number | null;
					"to_longitude"?: number | null;
					"to_place": string;
					"to_time_zone"?: string | null;
					"trip_id": string;
					"user_id": string;
				};
				Update: {
					"arrives_at"?: string;
					"created_at"?: string;
					"departs_at"?: string;
					"flight_number"?: string | null;
					"from_country"?: string | null;
					"from_latitude"?: number | null;
					"from_longitude"?: number | null;
					"from_place"?: string;
					"from_time_zone"?: string | null;
					"id"?: string;
					"notes"?: string | null;
					"to_country"?: string | null;
					"to_latitude"?: number | null;
					"to_longitude"?: number | null;
					"to_place"?: string;
					"to_time_zone"?: string | null;
					"trip_id"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "trip_flights_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"trip_gift_alerts": {
				Row: {
					"alert": string;
					"alert_set_at": string;
					"created_at": string;
					"due_date": string;
					"due_time": string | null;
					"leg": string;
					"time_zone": string;
					"trip_id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"alert"?: string;
					"alert_set_at"?: string;
					"created_at"?: string;
					"due_date": string;
					"due_time"?: string | null;
					"leg": string;
					"time_zone": string;
					"trip_id": string;
					"user_id": string;
				};
				Update: {
					"alert"?: string;
					"alert_set_at"?: string;
					"created_at"?: string;
					"due_date"?: string;
					"due_time"?: string | null;
					"leg"?: string;
					"time_zone"?: string;
					"trip_id"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "trip_gift_alerts_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"trip_people": {
				Row: {
					"created_at": string;
					"id": string;
					"is_me": boolean;
					"name": string | null;
					"position": number;
					"trip_id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"created_at"?: string;
					"id"?: string;
					"is_me": boolean;
					"name"?: string | null;
					"position": number;
					"trip_id": string;
					"user_id": string;
				};
				Update: {
					"created_at"?: string;
					"id"?: string;
					"is_me"?: boolean;
					"name"?: string | null;
					"position"?: number;
					"trip_id"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "trip_people_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"trip_shares": {
				Row: {
					"amount": number;
					"expense_id": string;
					"original_amount": number | null;
					"person_id": string;
					"trip_id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"amount": number;
					"expense_id": string;
					"original_amount"?: number | null;
					"person_id": string;
					"trip_id": string;
					"user_id": string;
				};
				Update: {
					"amount"?: number;
					"expense_id"?: string;
					"original_amount"?: number | null;
					"person_id"?: string;
					"trip_id"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "trip_shares_expense_fkey";
						columns: [
							"expense_id",
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trip_expenses";
						referencedColumns: [
							"id",
							"trip_id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_shares_person_fkey";
						columns: [
							"person_id",
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trip_people";
						referencedColumns: [
							"id",
							"trip_id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trip_shares_person_fkey";
						columns: [
							"person_id",
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trip_positions";
						referencedColumns: [
							"person_id",
							"trip_id",
							"user_id"
						];
					}
				];
			};
			"trip_sights": {
				Row: {
					"created_at": string;
					"day": string | null;
					"id": string;
					"latitude": number | null;
					"longitude": number | null;
					"name": string;
					"notes": string | null;
					"position": number | null;
					"seen": boolean;
					"stop_id": string;
					"trip_id": string;
					"user_id": string;
					"visit_time": string | null;
				};
				ComputedFields: never;
				Insert: {
					"created_at"?: string;
					"day"?: string | null;
					"id"?: string;
					"latitude"?: number | null;
					"longitude"?: number | null;
					"name": string;
					"notes"?: string | null;
					"position"?: number | null;
					"seen"?: boolean;
					"stop_id": string;
					"trip_id": string;
					"user_id": string;
					"visit_time"?: string | null;
				};
				Update: {
					"created_at"?: string;
					"day"?: string | null;
					"id"?: string;
					"latitude"?: number | null;
					"longitude"?: number | null;
					"name"?: string;
					"notes"?: string | null;
					"position"?: number | null;
					"seen"?: boolean;
					"stop_id"?: string;
					"trip_id"?: string;
					"user_id"?: string;
					"visit_time"?: string | null;
				};
				Relationships: [
					{
						foreignKeyName: "trip_sights_stop_owner_fkey";
						columns: [
							"stop_id",
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trip_stops";
						referencedColumns: [
							"id",
							"trip_id",
							"user_id"
						];
					}
				];
			};
			"trip_stops": {
				Row: {
					"arrival": string | null;
					"arrival_mode": string | null;
					"country": string | null;
					"created_at": string;
					"end_date": string;
					"id": string;
					"latitude": number | null;
					"lodging": string | null;
					"longitude": number | null;
					"notes": string | null;
					"place": string;
					"start_date": string;
					"time_zone": string | null;
					"trip_id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"arrival"?: string | null;
					"arrival_mode"?: string | null;
					"country"?: string | null;
					"created_at"?: string;
					"end_date": string;
					"id"?: string;
					"latitude"?: number | null;
					"lodging"?: string | null;
					"longitude"?: number | null;
					"notes"?: string | null;
					"place": string;
					"start_date": string;
					"time_zone"?: string | null;
					"trip_id": string;
					"user_id": string;
				};
				Update: {
					"arrival"?: string | null;
					"arrival_mode"?: string | null;
					"country"?: string | null;
					"created_at"?: string;
					"end_date"?: string;
					"id"?: string;
					"latitude"?: number | null;
					"lodging"?: string | null;
					"longitude"?: number | null;
					"notes"?: string | null;
					"place"?: string;
					"start_date"?: string;
					"time_zone"?: string | null;
					"trip_id"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "trip_stops_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"trip_tasks": {
				Row: {
					"alert": string | null;
					"alert_set_at": string;
					"created_at": string;
					"done": boolean;
					"due_date": string | null;
					"due_time": string | null;
					"id": string;
					"kind": string;
					"leg": string | null;
					"person": string | null;
					"position": number | null;
					"time_zone": string | null;
					"title": string;
					"trip_id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"alert"?: string | null;
					"alert_set_at"?: string;
					"created_at"?: string;
					"done"?: boolean;
					"due_date"?: string | null;
					"due_time"?: string | null;
					"id"?: string;
					"kind": string;
					"leg"?: string | null;
					"person"?: string | null;
					"position"?: number | null;
					"time_zone"?: string | null;
					"title": string;
					"trip_id": string;
					"user_id": string;
				};
				Update: {
					"alert"?: string | null;
					"alert_set_at"?: string;
					"created_at"?: string;
					"done"?: boolean;
					"due_date"?: string | null;
					"due_time"?: string | null;
					"id"?: string;
					"kind"?: string;
					"leg"?: string | null;
					"person"?: string | null;
					"position"?: number | null;
					"time_zone"?: string | null;
					"title"?: string;
					"trip_id"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "trip_tasks_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"trips": {
				Row: {
					"created_at": string;
					"currency": string;
					"end_date": string | null;
					"home_currency": string;
					"id": string;
					"name": string;
					"pay_account_id": string | null;
					"start_date": string;
					"user_id": string;
				};
				ComputedFields: never;
				Insert: {
					"created_at"?: string;
					"currency": string;
					"end_date"?: string | null;
					"home_currency": string;
					"id"?: string;
					"name": string;
					"pay_account_id"?: string | null;
					"start_date": string;
					"user_id": string;
				};
				Update: {
					"created_at"?: string;
					"currency"?: string;
					"end_date"?: string | null;
					"home_currency"?: string;
					"id"?: string;
					"name"?: string;
					"pay_account_id"?: string | null;
					"start_date"?: string;
					"user_id"?: string;
				};
				Relationships: [
					{
						foreignKeyName: "trips_pay_account_owner_fkey";
						columns: [
							"pay_account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "account_balances";
						referencedColumns: [
							"id",
							"user_id"
						];
					},
					{
						foreignKeyName: "trips_pay_account_owner_fkey";
						columns: [
							"pay_account_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "accounts";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
		};
		Views: {
			"account_balances": {
				Row: {
					"archived": boolean;
					"balance": number | null;
					"color": string | null;
					"created_at": string;
					"icon": string | null;
					"id": string;
					"initial_balance": number;
					"name": string;
					"trip_id": string | null;
					"type": string | null;
					"user_id": string;
				};
				ComputedFields: never;
				Relationships: [
					{
						foreignKeyName: "accounts_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
			"trip_positions": {
				Row: {
					"balance": number | null;
					"is_me": boolean;
					"name": string | null;
					"owed": number;
					"paid": number;
					"person_id": string;
					"position": number;
					"trip_id": string;
					"user_id": string;
				};
				ComputedFields: never;
				Relationships: [
					{
						foreignKeyName: "trip_people_trip_owner_fkey";
						columns: [
							"trip_id",
							"user_id"
						];
						isOneToOne: false;
						referencedRelation: "trips";
						referencedColumns: [
							"id",
							"user_id"
						];
					}
				];
			};
		};
		Functions: {
			"arrange_trip_sights": {
				Args: {
					"p_day": string;
					"p_ids": (string)[];
					"p_moved": string;
					"p_stop_id": string;
					"p_today": string;
				};
				Returns: undefined;
			};
			"budget_period_end": {
				Args: {
					"p_period": string;
					"ref_date": string;
				};
				Returns: string;
			};
			"budget_period_start": {
				Args: {
					"p_period": string;
					"ref_date": string;
				};
				Returns: string;
			};
			"budget_warning_threshold": {
				Args: Record<PropertyKey, never>;
				Returns: number;
			};
			"budgets_at": {
				Args: {
					"ref_date"?: string;
				};
				Returns: {
					"amount": number;
					"budget_id": string;
					"category_id": string;
					"period": string;
					"period_end": string;
					"period_start": string;
					"valid_from": string;
				}[];
			};
			"close_trip": {
				Args: {
					"p_closed": boolean;
					"p_trip_id": string;
				};
				Returns: undefined;
			};
			"consume_rate_limit": {
				Args: {
					"p_action": string;
				};
				Returns: number;
			};
			"daily_job_health": {
				Args: Record<PropertyKey, never>;
				Returns: {
					"failed_steps": (string)[];
					"had_error": boolean;
					"last_ok_at": string;
					"last_run_at": string;
					"watching_since": string;
				}[];
			};
			"dashboard_totals": {
				Args: {
					"p_account_id": string;
					"p_bounds": (string)[];
				};
				Returns: {
					"bucket_index": number;
					"total": number;
					"type": string;
				}[];
			};
			"delete_current_user": {
				Args: {
					"dry_run"?: boolean;
				};
				Returns: undefined;
			};
			"delete_trip": {
				Args: {
					"p_trip_id": string;
				};
				Returns: undefined;
			};
			"delete_trip_expense": {
				Args: {
					"p_expense_id": string;
				};
				Returns: undefined;
			};
			"due_trip_alerts": {
				Args: {
					"p_now": string;
				};
				Returns: {
					"at": string;
					"dedup_key": string;
					"destination": string;
					"kind": string;
					"own_zone": string;
					"payload": Json;
					"set_at": string;
					"user_id": string;
					"zone": string;
				}[];
			};
			"due_trip_pushes": {
				Args: {
					"p_now": string;
				};
				Returns: {
					"dedup_key": string;
					"endpoint": string;
					"expires_at": string;
					"kind": string;
					"payload": Json;
					"user_id": string;
				}[];
			};
			"first_steps": {
				Args: Record<PropertyKey, never>;
				Returns: {
					"has_balance": boolean;
					"has_budget": boolean;
					"has_goal": boolean;
					"has_import": boolean;
					"has_transaction": boolean;
				}[];
			};
			"generate_notifications": {
				Args: Record<PropertyKey, never>;
				Returns: undefined;
			};
			"generate_recurring_transactions": {
				Args: Record<PropertyKey, never>;
				Returns: (string)[];
			};
			"import_transactions": {
				Args: {
					"p_account_id": string;
					"p_filename": string;
					"p_rows": Json;
					"p_source": string;
				};
				Returns: {
					"import_id": string;
					"inserted": number;
					"submitted": number;
				}[];
			};
			"move_trip_stops": {
				Args: {
					"p_stops": Json;
					"p_trip_id": string;
				};
				Returns: undefined;
			};
			"order_trip_tasks": {
				Args: {
					"p_ids": (string)[];
				};
				Returns: undefined;
			};
			"push_problem": {
				Args: {
					"p_now"?: string;
				};
				Returns: string;
			};
			"run_daily_jobs": {
				Args: Record<PropertyKey, never>;
				Returns: undefined;
			};
			"save_trip": {
				Args: {
					"p_currency": string;
					"p_end_date": string;
					"p_name": string;
					"p_new_account"?: Json;
					"p_pay_account_id"?: string;
					"p_people": Json;
					"p_start_date": string;
					"p_trip_id": string;
				};
				Returns: undefined;
			};
			"save_trip_expense": {
				Args: {
					"p_account_id"?: string;
					"p_amount": number;
					"p_category_id"?: string;
					"p_currency": string;
					"p_date": string;
					"p_expense_id": string;
					"p_kind": string;
					"p_notes"?: string;
					"p_original_amount": number;
					"p_payee_id"?: string;
					"p_payer_id": string;
					"p_shares"?: Json;
					"p_split"?: string;
					"p_to_account_id"?: string;
					"p_trip_id": string;
				};
				Returns: undefined;
			};
			"save_trip_plan_row": {
				Args: {
					"p_amount": number;
					"p_category_id": string;
					"p_id": string;
					"p_label": string;
					"p_per_day": boolean;
					"p_side": string;
					"p_trip_id": string;
				};
				Returns: undefined;
			};
			"send_due_pushes": {
				Args: {
					"p_now"?: string;
				};
				Returns: undefined;
			};
			"set_budget": {
				Args: {
					"p_amount": number;
					"p_category_id": string;
					"p_period": string;
					"p_today"?: string;
				};
				Returns: undefined;
			};
			"trip_transfer_has_twin": {
				Args: {
					"t": Omit<Database["public"]["Tables"]["transactions"]["Row"], Database["public"]["Tables"]["transactions"]["ComputedFields"]>;
				};
				Returns: boolean;
			};
			"trip_zone_at": {
				Args: {
					"p_at": string;
					"p_trip_id": string;
				};
				Returns: string;
			};
		};
		Enums: {
			[_ in never]: never;
		};
		CompositeTypes: {
			[_ in never]: never;
		};
	};
};
type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;
type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];
export type Tables<DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) | {
	schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"]) : never = never> = DefaultSchemaTableNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] & DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
	Row: infer R;
} ? R : never : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"]) ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
	Row: infer R;
} ? R : never : never;
export type TablesInsert<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
	schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
	Insert: infer I;
} ? I : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
	Insert: infer I;
} ? I : never : never;
export type TablesUpdate<DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] | {
	schema: keyof DatabaseWithoutInternals;
}, TableName extends DefaultSchemaTableNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] : never = never> = DefaultSchemaTableNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
	Update: infer U;
} ? U : never : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"] ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
	Update: infer U;
} ? U : never : never;
export type Enums<DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] | {
	schema: keyof DatabaseWithoutInternals;
}, EnumName extends DefaultSchemaEnumNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"] : never = never> = DefaultSchemaEnumNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName] : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"] ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions] : never;
export type CompositeTypes<PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] | {
	schema: keyof DatabaseWithoutInternals;
}, CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"] : never = never> = PublicCompositeTypeNameOrOptions extends {
	schema: keyof DatabaseWithoutInternals;
} ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName] : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"] ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions] : never;
export const Constants = {
	"public": {
		Enums: {}
	}
} as const;
