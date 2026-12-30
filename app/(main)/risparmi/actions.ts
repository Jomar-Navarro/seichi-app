"use server";

import { requireUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import type { GoalWithProgress, NewRow } from "@/types";
import { isStorableAmount } from "@/lib/amount";
import { RECEIPT_BUCKET } from "@/lib/attachments";
import { removeStorageFiles } from "@/lib/storage-files";
import { readAll } from "@/lib/read-all";
import { receiptPathsOf } from "@/lib/attachment-paths";
import { genericError, logServerError } from "@/lib/errors";
import { isIconId } from "@/lib/icon-library";
import type { SupabaseServerClient } from "@/lib/supabase/server";

export async function getGoals(): Promise<{ data: GoalWithProgress[] } | { error: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const [{ data: cats, error: catsError }, { rows: txns, error: txnsError }] = await Promise.all([
		supabase
			.from("categories")
			.select("*")
			.eq("user_id", user.id)
			.eq("type", "risparmio")
			.order("created_at", { ascending: false }),
		// ⚠️ A blocchi, ordinati per id (#121): senza, oltre le 1000 righe
		// PostgREST tronca in silenzio e un obiettivo risulta meno avanti del vero.
		readAll<{ category_id: string | null; amount: number; date: string }>(
			(from, to) =>
				supabase
					.from("transactions")
					.select("category_id, amount, date")
					.eq("user_id", user.id)
					.eq("type", "risparmio")
					.order("id", { ascending: true })
					.range(from, to),
			"obiettivi",
		),
	]);

	if (catsError) return { error: genericError("obiettivi: categorie", catsError, t) };
	if (txnsError) return { error: genericError("obiettivi: versamenti", txnsError, t) };

	// I versamenti di ciascun obiettivo, in ordine di data.
	const byGoal = new Map<string, { amount: number; date: string }[]>();
	for (const t of txns) {
		if (!t.category_id) continue;
		const list = byGoal.get(t.category_id) ?? [];
		list.push({ amount: t.amount, date: t.date });
		byGoal.set(t.category_id, list);
	}

	// Al centesimo: senza, un residuo in virgola mobile poteva dire "completato"
	// alla card e "non ancora" al calcolo della data (review della #121).
	// `|| 0`: l'arrotondamento di un residuo negativo dà -0, che `Intl` scrive "-0,00".
	const cents = (x: number) => Math.round(x * 100) / 100 || 0;

	const goals: GoalWithProgress[] = (cats ?? []).map((c) => {
		const deposits = byGoal.get(c.id) ?? [];
		const saved = cents(deposits.reduce((acc, d) => acc + d.amount, 0));

		/*
		 * ⚠️ Il giorno in cui il traguardo è stato SUPERATO (#121): il versamento
		 * con cui la somma progressiva arriva al target. La card diceva
		 * «Raggiunto · <scadenza>», cioè una data che con il raggiungimento non
		 * ha niente a che fare — un obiettivo per dicembre chiuso a marzo
		 * risultava "raggiunto a dicembre".
		 *
		 * Solo se l'obiettivo è raggiunto ADESSO: se un versamento è stato poi
		 * cancellato (è così che si "preleva", vedi Key Decisions) la data di un
		 * superamento non più vero non va mostrata.
		 */
		/*
		 * L'ordinamento per data si fa SOLO per un obiettivo completato: home e
		 * coach chiamano questa funzione per `saved_amount` e basta (review della
		 * #121).
		 *
		 * ⚠️ `slice(0, 10)` legge il giorno come lo legge la lista dei movimenti
		 * (`new Date()` su un timestamp senza fuso): la data mostrata qui è quella
		 * che l'utente vede accanto allo stesso versamento. Il caso al confine
		 * della mezzanotte è il debito dichiarato di `transactions.date`.
		 */
		let reached_at: string | null = null;
		if (c.target_amount && saved >= c.target_amount) {
			let progressivo = 0;
			for (const d of [...deposits].sort((a, b) => a.date.localeCompare(b.date))) {
				progressivo += d.amount;
				if (cents(progressivo) >= c.target_amount) {
					reached_at = d.date.slice(0, 10);
					break;
				}
			}
		}

		return { ...c, saved_amount: saved, reached_at };
	});

	return { data: goals };
}

/** L'id lo sceglie il client, come in `createAccount()`: una risposta persa non fa due obiettivi (#366). */
export async function createGoal(
	{ id, again }: NewRow,
	payload: {
		name: string;
		target_amount: number | null;
		target_date: string | null;
		icon: string;
	},
): Promise<{ error?: string }> {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (payload.target_amount !== null && !isStorableAmount(payload.target_amount, currency)) {
		return { error: t.errors.amountInvalid };
	}
	if (!isIconId(payload.icon)) return { error: t.errors.invalidIcon };

	const { error } = await supabase.from("categories").insert({
		id,
		user_id: user.id,
		name: payload.name,
		icon: payload.icon,
		color: "kin",
		type: "risparmio",
		target_amount: payload.target_amount,
		target_date: payload.target_date,
	});

	if (error?.code === "23505") return again ? updateGoal(id, payload) : {};
	if (error) return { error: genericError("obiettivi: creazione", error, t) };
	revalidatePath("/", "layout");
	return {};
}

export async function updateGoal(
	id: string,
	payload: {
		name: string;
		target_amount: number | null;
		target_date: string | null;
		icon: string;
	},
): Promise<{ error?: string }> {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (payload.target_amount !== null && !isStorableAmount(payload.target_amount, currency)) {
		return { error: t.errors.amountInvalid };
	}
	if (!isIconId(payload.icon)) return { error: t.errors.invalidIcon };

	const { error } = await supabase
		.from("categories")
		.update({
			name: payload.name,
			icon: payload.icon,
			target_amount: payload.target_amount,
			target_date: payload.target_date,
		})
		.eq("id", id)
		.eq("user_id", user.id);

	if (error) return { error: genericError("obiettivi: modifica", error, t) };
	revalidatePath("/", "layout");
	return {};
}

/**
 * Che cosa porta via `deleteGoal`, da dire nella conferma (#117).
 *
 * Si chiede al gesto — quando l'utente arma l'eliminazione — non a ogni
 * apertura di `/risparmi`: due conteggi per una domanda che si pone di rado,
 * lo stesso schema di `canDeleteAccount()` (#62). L'importo NON si rilegge qui:
 * è `saved_amount`, che la card mostra già e che somma le stesse righe.
 */
export async function getGoalDeletionImpact(
	id: string,
): Promise<{ data: { deposits: number; rules: number } } | { error: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const [deposits, rules] = await Promise.all([
		supabase
			.from("transactions")
			.select("id", { count: "exact", head: true })
			.eq("user_id", user.id)
			.eq("category_id", id)
			.eq("type", "risparmio"),
		supabase
			.from("recurring_rules")
			.select("id", { count: "exact", head: true })
			.eq("user_id", user.id)
			.eq("category_id", id),
	]);

	const countError = deposits.error ?? rules.error;
	if (countError) return { error: genericError("obiettivi: impatto eliminazione", countError, t) };

	return { data: { deposits: deposits.count ?? 0, rules: rules.count ?? 0 } };
}

export async function deleteGoal(id: string): Promise<{ error?: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	/*
	 * ⚠️ Le ricevute si raccolgono PRIMA (#120): i delete qui sotto fanno cascata
	 * su `attachments` e lasciano i file nel bucket, e dopo quali fossero non è
	 * più scritto da nessuna parte.
	 *
	 * ⚠️ Di TUTTI i movimenti della categoria, non dei soli versamenti: il delete
	 * della categoria in fondo fa cascata su ogni movimento che la usa, e il tipo
	 * di una categoria si può cambiare quando ha già dei movimenti — una "spesa"
	 * diventata obiettivo porta con sé spese con ricevute (review della #120).
	 *
	 * Due insiemi, perché diventano orfani in due momenti diversi: i file dei
	 * versamenti appena il loro delete riesce, gli altri solo quando cade la
	 * categoria. Se la lettura fallisce ci si ferma: niente è ancora stato
	 * toccato.
	 */
	const [deposits, all] = await Promise.all([
		receiptPathsOf(supabase, user.id, { category: id, type: "risparmio" }),
		receiptPathsOf(supabase, user.id, { category: id }),
	]);
	if ("error" in deposits || "error" in all) return { error: t.errors.receiptsReadFailed };
	const depositPaths = new Set(deposits.paths);
	const otherPaths = all.paths.filter((p) => !depositPaths.has(p));

	// Delete associated transactions first — otherwise they remain as
	// orphaned outflows that permanently reduce the balance with no visible goal.
	const { error: txnError } = await supabase
		.from("transactions")
		.delete()
		.eq("category_id", id)
		.eq("user_id", user.id)
		.eq("type", "risparmio");

	if (txnError) return { error: genericError("obiettivi: eliminazione, versamenti", txnError, t) };

	/*
	 * I file dei versamenti si rimuovono SUBITO, non in fondo alla funzione: da
	 * qui in poi le righe che li indicavano non esistono più, e se il passo delle
	 * regole o quello della categoria fallisse e la funzione uscisse prima, il
	 * secondo tentativo non li troverebbe più — orfani per sempre.
	 *
	 * Un fallimento della rimozione si registra e non annulla niente, come in
	 * `undoImport()`.
	 */
	await removeOrphanedReceipts(supabase, [...depositPaths]);

	/*
	 * ⚠️ E le regole ricorrenti che lo alimentano (#117). La FK
	 * `recurring_rules_category_owner_fkey` è `on delete set null (category_id)`: cancellata la
	 * categoria, la regola restava ATTIVA con `category_id` NULL, e dal mese dopo
	 * il job inseriva ogni mese un `risparmio` senza obiettivo — abbassa il saldo
	 * del conto e non va da nessuna parte. È lo stesso "orphaned outflow" che le
	 * righe qui sopra esistono per evitare, rigenerato ogni mese.
	 *
	 * Eliminate e non messe in pausa: una regola di risparmio senza obiettivo non
	 * ha più niente da finanziare, e ripresa per sbaglio rifarebbe il difetto.
	 * La conferma lo dice (`getGoalDeletionImpact`).
	 *
	 * Dopo i versamenti e prima della categoria: se questo passo fallisce,
	 * l'obiettivo resta con la sua regola, che continua a finanziarlo — uno stato
	 * coerente, e il secondo tentativo finisce il lavoro.
	 */
	const { error: rulesError } = await supabase
		.from("recurring_rules")
		.delete()
		.eq("category_id", id)
		.eq("user_id", user.id);

	if (rulesError) return { error: genericError("obiettivi: eliminazione, regole ricorrenti", rulesError, t) };

	const { error } = await supabase
		.from("categories")
		.delete()
		.eq("id", id)
		.eq("user_id", user.id);

	if (error) return { error: genericError("obiettivi: eliminazione, categoria", error, t) };

	// Gli altri movimenti della categoria sono caduti con lei, in cascata.
	await removeOrphanedReceipts(supabase, otherPaths);

	revalidatePath("/", "layout");
	return {};
}

/** Rimuove i file di ricevute le cui righe sono già sparite; un guasto va nei log. */
async function removeOrphanedReceipts(supabase: SupabaseServerClient, paths: string[]) {
	if (paths.length === 0) return;
	const removed = await removeStorageFiles(supabase, RECEIPT_BUCKET, paths);
	if (removed.error) {
		logServerError("[obiettivi] ricevute orfane dopo l'eliminazione:", removed.error, paths);
	}
}
