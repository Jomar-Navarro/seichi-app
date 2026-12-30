"use server";

import { requireUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { plural } from "@/lib/i18n/format";
import { isAccountId, isOwnAccount } from "@/lib/accounts";
import { countActiveAccounts } from "@/lib/account";
import { isStorableAmount } from "@/lib/amount";
import { genericError, logServerError } from "@/lib/errors";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { ACCOUNT_TYPES, type Account, type AccountTypeId, type AccountWithBalance, type NewRow } from "@/types";
import type { RowUpdate } from "@/types/database-app";
import type { SupabaseServerClient } from "@/lib/supabase/server";

/** Il limite è quello della colonna (`varchar(50)`): tagliarlo qui dà un messaggio. */
const NAME_MAX = 50;

/**
 * I soli colori scrivibili in `accounts.color`.
 *
 * ⚠️ Un ELENCO CHIUSO e non una regex: il valore viene interpolato in una
 * `color-mix()` inline, quindi "sembra un colore" non basta — deve essere uno
 * dei token del design system, o il tema chiaro/scuro smette di spostarlo.
 * Duplica `COLOR_CHOICES` di `AccountSheet` perché il client non può essere la
 * fonte di verità di un controllo che esiste per difendersi dal client.
 */
const COLOR_CHOICES = [
	"var(--color-ao)",
	"var(--color-midori)",
	"var(--color-kin)",
	"var(--color-murasaki)",
	"var(--color-aka)",
];

type AccountInput = {
	name: string;
	type: string | null;
	icon?: string | null;
	color?: string | null;
	initialBalance: number;
};

/**
 * Validazione condivisa da create e update.
 *
 * ⚠️ `type` accetta anche NULL: la colonna è nullable e un conto senza tipo è
 * legittimo — l'app ripiega su icona ed etichetta generiche. Un valore FUORI
 * dall'elenco invece no, e va fermato qui perché il `CHECK` del database darebbe
 * un errore di vincolo, corretto ma illeggibile.
 */
function validate(input: AccountInput, t: Awaited<ReturnType<typeof requireUser>>["t"], currency: string) {
	const name = input.name.trim();
	if (!name) return { error: t.accounts.errors.nameRequired };
	if (name.length > NAME_MAX) return { error: t.accounts.errors.nameTooLong };
	if (input.type !== null && !isAccountType(input.type)) {
		return { error: t.errors.invalidType };
	}
	/*
	 * ⚠️ Anche `color` va validato, e non era. È dato dell'utente — una POST
	 * diretta può scriverci qualsiasi cosa — e finisce interpolato GREZZO dentro
	 * `color-mix(in srgb, ${color} 16%, transparent)` in tre componenti. Un
	 * valore arbitrario rende la dichiarazione CSS invalida: la pastiglia perde
	 * lo sfondo su ogni schermata che mostra quel conto, senza un errore e senza
	 * modo di accorgersene dall'interfaccia. `type` era già protetto così;
	 * `color` era rimasto aperto.
	 */
	if (input.color != null && !COLOR_CHOICES.includes(input.color)) {
		return { error: t.accounts.errors.invalidColor };
	}
	// Il saldo iniziale può essere zero o negativo (una carta di credito), ma
	// deve stare in `DECIMAL(10,2)`: prima l'overflow arrivava da Postgres come
	// `saveFailed`, che non dice cosa correggere (issue #119).
	if (!isStorableAmount(input.initialBalance, currency, { allowNegative: true, allowZero: true })) {
		return { error: t.errors.amountInvalid };
	}
	// Il tipo esce RISTRETTO: chi scrive usa questo, non il valore grezzo arrivato
	// dal client, e il compilatore lo verifica contro `accounts_type_check` (#157).
	return { name, type: input.type };
}

function isAccountType(value: string): value is AccountTypeId {
	return (ACCOUNT_TYPES as readonly string[]).includes(value);
}

/**
 * I conti con il saldo, dalla vista `account_balances`.
 *
 * ⚠️ Si legge la VISTA, non la tabella: il saldo lo calcola Postgres. Sommarlo
 * qui vorrebbe dire scaricare ogni transazione di ogni conto a ogni vista della
 * pagina, cioè rifare l'errore che la `20260808` ha corretto per la home.
 *
 * ⚠️ Gli archiviati NON sono filtrati: la pagina li mostra in una sezione a
 * parte e il chiamante decide. Filtrare qui costringerebbe a una seconda query
 * per l'altra metà della stessa schermata.
 *
 * L'ordinamento è `created_at`, cioè l'ordine in cui l'utente li ha creati: il
 * primo conto — quello dell'onboarding o del backfill — resta in cima.
 */
export async function getAccounts(): Promise<
	{ data: AccountWithBalance[] } | { error: string }
> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const { data, error } = await supabase
		.from("account_balances")
		.select("*")
		.eq("user_id", user.id)
		.order("created_at", { ascending: true });

	if (error) return { error: genericError("conti: lettura", error, t) };

	// `numeric` arriva come stringa da PostgREST a seconda della scala: si
	// converte al confine, una volta, invece di sperare che sia già un numero.
	// È lo stesso accorgimento di `dashboard_totals` in action.ts.
	const accounts: AccountWithBalance[] = (data ?? []).map((a) => ({
		...a,
		initial_balance: Number(a.initial_balance),
		balance: Number(a.balance),
	}));

	return { data: accounts };
}

/**
 * Solo i campi che servono a NOMINARE un conto.
 *
 * ⚠️ Esiste perché `getAccounts()` legge la vista `account_balances`, il cui
 * `balance` è un `left join` su tutta `transactions` con `group by`: chiamarla
 * per riempire una tendina significa pagare l'aggregazione dell'intero archivio
 * per mostrare qualche nome, buttando via saldo, colore, icona e date. È
 * esattamente il costo che la `20260808` aveva tolto dalla home.
 */
export async function getAccountOptions(): Promise<
	{ data: Pick<Account, "id" | "name" | "archived" | "trip_id">[] } | { error: string }
> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const { data, error } = await supabase
		.from("accounts")
		.select("id, name, archived, trip_id")
		.eq("user_id", user.id)
		.order("created_at", { ascending: true });

	return error ? { error: genericError("conti: opzioni", error, t) } : { data: data ?? [] };
}

/**
 * L'id lo sceglie il client (#366, `useNewRow()`): se la risposta si perde, la seconda richiesta
 * trova il conto già nato invece di farne un altro. Chi ha toccato di nuovo «Salva» lo corregge,
 * coi controlli di `updateAccount()`; la ripetizione di Next lo lascia com'è.
 */
export async function createAccount({ id, again }: NewRow, input: AccountInput) {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const checked = validate(input, t, currency);
	if ("error" in checked) return checked;

	const { error } = await supabase.from("accounts").insert({
		id,
		user_id: user.id,
		name: checked.name,
		type: checked.type,
		icon: input.icon ?? null,
		color: input.color ?? null,
		initial_balance: input.initialBalance,
	});

	if (error?.code === "23505") return again ? updateAccount(id, input) : { success: true as const };
	if (error) {
		// ⚠️ Il messaggio di Postgres si LOGGA e non si mostra: un overflow su
		// `numeric(10,2)` direbbe all'utente "A field with precision 10, scale 2…",
		// che non lo aiuta e racconta la forma dello schema. È la convenzione già
		// stabilita in `page.tsx` per i loader della home.
		logServerError("[conti] createAccount:", error.message);
		return { error: t.accounts.errors.saveFailed };
	}
	revalidatePath("/", "layout");
	return { success: true as const };
}

/**
 * ⚠️ `initial_balance` è modificabile anche DOPO la creazione, e il mockup lo
 * nascondeva in modifica.
 *
 * Senza, un refuso diventa irreparabile: il conto non si cancella (per
 * decisione), il saldo deriva da lì, e l'unico rimedio sarebbe una transazione
 * fittizia — cioè sporcare i movimenti reali per riparare un campo di
 * configurazione. Vale il precedente della 17a: *correzione e cambio sono la
 * stessa operazione*, e l'intenzione non va chiesta all'utente.
 */
export async function updateAccount(id: string, input: AccountInput) {
	const { supabase, user, t, currency } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const checked = validate(input, t, currency);
	if ("error" in checked) return checked;

	/*
	 * ⚠️ `icon` entra nella patch SOLO se il chiamante l'ha mandata.
	 *
	 * Con `icon: input.icon ?? null` un campo OPZIONALE e omesso diventava una
	 * cancellazione: `AccountSheet` non manda l'icona (non c'è ancora un picker),
	 * quindi ogni salvataggio azzerava la colonna. Oggi è latente perché nessuno
	 * la popola — ma il giorno in cui un picker o un import la scrivessero,
	 * rinominare un conto la cancellerebbe. Omesso significa "non toccare", non
	 * "metti a NULL".
	 */
	const patch: RowUpdate<"accounts"> = {
		name: checked.name,
		type: checked.type,
		color: input.color ?? null,
		initial_balance: input.initialBalance,
	};
	if (input.icon !== undefined) patch.icon = input.icon;

	const { data, error } = await supabase
		.from("accounts")
		.update(patch)
		.eq("id", id)
		.eq("user_id", user.id)
		.is("trip_id", null)
		.select("id")
		.maybeSingle();

	if (error) {
		logServerError("[conti] updateAccount:", error.message);
		return { error: t.accounts.errors.saveFailed };
	}
	// ⚠️ Un UPDATE su zero righe NON è un errore: senza questo controllo l'app
	// direbbe "salvato" a vuoto. È lo stesso motivo per cui `profiles` usa
	// sempre `upsert` e mai `update`.
	if (!data) return { error: await untouchedAccountReason(supabase, user.id, id, t) };

	revalidatePath("/", "layout");
	return { success: true as const };
}

/**
 * Archiviare NON è eliminare, ed è tutta la differenza.
 *
 * ⚠️ Un conto non si cancella: `transactions.account_id` è `on delete no action`
 * proprio perché cancellarlo porterebbe via anni di movimenti reali. Un conto
 * chiuso in banca non fa sparire ciò che ci hai speso. Quindi `archived` è un
 * flag e i movimenti restano leggibili.
 *
 * ⚠️ Si rifiuta di archiviare l'ULTIMO conto attivo: ogni transazione deve
 * appartenere a un conto (`account_id` NOT NULL) e il form movimento non
 * avrebbe nulla da proporre. Il controllo sta qui e non nel database perché
 * "almeno una riga con archived = false" non è esprimibile come vincolo di
 * tabella senza un trigger.
 */
export async function setAccountArchived(id: string, archived: boolean) {
	const { supabase, user, t, locale } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	if (archived) {
		const activeCount = await countActiveAccounts(supabase, user.id);
		if ("error" in activeCount) {
			return { error: genericError("conti: archiviazione, conteggio", activeCount.error, t) };
		}
		if (activeCount.data <= 1) return { error: t.accounts.errors.lastAccount };

		/*
		 * ⚠️ Le regole ricorrenti ATTIVE su questo conto impediscono
		 * l'archiviazione — debito lasciato aperto dalla 20a e chiuso qui.
		 *
		 * Lo scenario: regola "Netflix € 12" mensile sul conto *Contanti*.
		 * L'utente archivia Contanti. Ogni notte `generate_recurring_transactions()`
		 * copia `r.account_id` e scrive la transazione **su quel conto archiviato**.
		 * Il suo saldo scende ogni mese, ma gli archiviati sono esclusi dal "Saldo ·
		 * N conti attivi" della home e di `/conti`: **quel denaro sparisce da ogni
		 * numero che l'app mostra**, senza errori e senza segnali.
		 *
		 * È la stessa famiglia del difetto della #47 — un guasto isolato ma non
		 * registrato è invisibile — con l'aggravante che qui non c'è nemmeno un
		 * guasto: le transazioni si scrivono benissimo, solo in un posto che
		 * nessuna schermata somma.
		 *
		 * ⚠️ **Rifiutare, non avvisare**, e solo perché ora esiste una via
		 * d'uscita: `RecurringSheet` espone il conto, quindi la regola si può
		 * spostare. Fino a un momento fa non si poteva, e allora questo divieto
		 * sarebbe stato un vicolo cieco — per questo i due pezzi vanno insieme.
		 * Un avviso ignorabile lascerebbe accadere esattamente ciò che il
		 * controllo esiste per impedire.
		 *
		 * Solo le regole ATTIVE: una in pausa non genera nulla, quindi non c'è
		 * niente da impedire — e obbligare a cancellarla farebbe perdere una
		 * configurazione che l'utente potrebbe voler riprendere altrove.
		 */
		const { count: rules, error: rulesError } = await supabase
			.from("recurring_rules")
			.select("id", { count: "exact", head: true })
			.eq("user_id", user.id)
			.eq("account_id", id)
			.eq("active", true);

		if (rulesError) return { error: genericError("conti: archiviazione, regole", rulesError, t) };
		if ((rules ?? 0) > 0) {
			return { error: plural(t.accounts.errors.hasRecurring, rules ?? 0, locale) };
		}
	}

	const { data, error } = await supabase
		.from("accounts")
		.update({ archived })
		.eq("id", id)
		.eq("user_id", user.id)
		.is("trip_id", null)
		.select("id")
		.maybeSingle();

	if (error) return { error: genericError("conti: archiviazione", error, t) };
	if (!data) return { error: await untouchedAccountReason(supabase, user.id, id, t) };

	revalidatePath("/", "layout");
	return { success: true as const };
}

/**
 * UN conto, con il saldo — per la pagina di dettaglio `/conti/[id]` (issue #62).
 *
 * ⚠️ Stessa vista di `getAccounts()`, filtrata su un id: nessun numero nuovo,
 * nessuna somma rifatta qui. È il vincolo che la issue pone esplicitamente per
 * questa pagina — saldo, saldo iniziale e tipo vengono da `account_balances`,
 * i movimenti da `getTransactions({ conto })`, il segno da `amountSign()`, che
 * con un conto selezionato è già relativo a QUEL conto (20b).
 */
export async function getAccount(
	id: string,
): Promise<{ data: AccountWithBalance } | { error: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	// ⚠️ L'id arriva da un SEGMENTO DI URL: è input dell'utente quanto
	// `?conto=` lo è per `getTransactions`. Un valore non-UUID farebbe fallire
	// la query con un 22P02 invece di un "non trovato" pulito — si scarta
	// prima, come fa `isAccountId()` altrove.
	if (!isAccountId(id)) return { error: t.accounts.errors.notFound };

	const { data, error } = await supabase
		.from("account_balances")
		.select("*")
		.eq("id", id)
		.eq("user_id", user.id)
		.maybeSingle();

	// ⚠️ Le due cause restano SEPARATE, e non per pignoleria: la 20a aveva già
	// pagato il difetto di `assertOwnAccount()`, che rispondeva "Conto non
	// trovato" anche a un guasto di rete. Un errore di lettura vero e un id
	// che non esiste sono fatti diversi e non possono avere lo stesso testo
	// solo perché arrivano dallo stesso `if`.
	if (error) return { error: genericError("conti: dettaglio", error, t) };
	if (!data) return { error: t.accounts.errors.notFound };

	const account: AccountWithBalance = {
		...data,
		initial_balance: Number(data.initial_balance),
		balance: Number(data.balance),
	};

	return { data: account };
}

/**
 * Perché un conto non si è lasciato modificare: è quello di un viaggio, che cambia nome e
 * si chiude insieme al viaggio (#305), oppure non c'è più. Due cause, due frasi.
 */
async function untouchedAccountReason(supabase: SupabaseServerClient, userId: string, id: string, t: Dictionary) {
	const { data, error } = await supabase
		.from("accounts")
		.select("trip_id")
		.eq("id", id)
		.eq("user_id", userId)
		.maybeSingle();
	if (error) return genericError("conti: non toccato", error, t);
	return data && !isOwnAccount(data) ? t.trips.errors.accountManaged : t.accounts.errors.notFound;
}

/**
 * Se un conto ha almeno un movimento agganciato — in uno qualunque dei
 * QUATTRO modi in cui questo schema può riferirlo.
 *
 * ⚠️ Non basta guardare `transactions.account_id`: `to_account_id`
 * (destinazione di un trasferimento), `recurring_rules.account_id` e
 * `imports.account_id` hanno TUTTI una FK `on delete no action` verso
 * `accounts` — vedi le Fasi 20b, 20a e 21 nello schema. Un conto referenziato
 * SOLO da una di queste resterebbe comunque bloccato al DELETE: guardarne una
 * sola direbbe "sì, puoi eliminarlo" e poi fallirebbe in silenzio sul vincolo.
 *
 * ⚠️ `imports` è il caso facile da dimenticare, perché non è un "movimento"
 * nel senso ovvio: è il LOTTO da cui un import proviene, non le transazioni
 * stesse. `deleteTransaction()` non tocca quella riga — solo `undoImport()`
 * lo fa, cancellandola e facendo cascare le sue transazioni — quindi un conto
 * può restare a zero transazioni pur avendo ancora un `imports.account_id`
 * che lo referenzia, se le righe sono state tolte una per una invece che con
 * "annulla import".
 *
 * ⚠️ Quattro query `count: "exact", head: true`, non `select("*")`: si chiede
 * solo l'header con il conteggio, senza trasferire una riga — il costo non
 * dipende da QUANTI movimenti ci siano, solo dal fatto che ce ne sia almeno
 * uno. Stesso accorgimento già usato in `setAccountArchived()`.
 */
async function hasAnyMovement(
	supabase: SupabaseServerClient,
	userId: string,
	accountId: string,
	t: Dictionary,
): Promise<{ data: boolean } | { error: string }> {
	const [asOrigin, asDestination, asRule, asImport, asTripEntry] = await Promise.all([
		supabase
			.from("transactions")
			.select("id", { count: "exact", head: true })
			.eq("user_id", userId)
			.eq("account_id", accountId),
		supabase
			.from("transactions")
			.select("id", { count: "exact", head: true })
			.eq("user_id", userId)
			.eq("to_account_id", accountId),
		supabase
			.from("recurring_rules")
			.select("id", { count: "exact", head: true })
			.eq("user_id", userId)
			.eq("account_id", accountId),
		supabase
			.from("imports")
			.select("id", { count: "exact", head: true })
			.eq("user_id", userId)
			.eq("account_id", accountId),
		// Una voce di viaggio può nominare un conto senza muoverlo: contanti cambiati e
		// rimessi nello stesso conto (#305). `accountId` è già passato da `isAccountId()`.
		supabase
			.from("trip_expenses")
			.select("id", { count: "exact", head: true })
			.eq("user_id", userId)
			.or(`account_id.eq.${accountId},to_account_id.eq.${accountId}`),
	]);

	const failed = asOrigin.error ?? asDestination.error ?? asRule.error ?? asImport.error ?? asTripEntry.error;
	if (failed) return { error: genericError("conti: movimenti del conto", failed, t) };

	return {
		data:
			(asOrigin.count ?? 0) > 0 ||
			(asDestination.count ?? 0) > 0 ||
			(asRule.count ?? 0) > 0 ||
			(asImport.count ?? 0) > 0 ||
			(asTripEntry.count ?? 0) > 0,
	};
}


/**
 * Se QUESTO conto è eliminabile — cioè se `deleteAccount()` ha qualche
 * speranza di riuscire. Serve solo a decidere se MOSTRARE il comando: la
 * riverifica vera sta in `deleteAccount()`, che non si fida di questa lettura.
 *
 * ⚠️ Controlla ENTRAMBE le ragioni per cui `deleteAccount()` può rifiutare —
 * i movimenti E l'essere l'ultimo conto attivo — non solo la prima. Senza il
 * secondo controllo, un utente con un conto solo e zero movimenti (il caso
 * normale appena finito l'onboarding) vedrebbe comparire "Elimina", lo
 * toccherebbe, confermerebbe, e riceverebbe un rifiuto per un motivo diverso
 * da quello per cui il comando era comparso: un "Elimina" che il foglio ha
 * appena promesso di mostrare solo quando è vero.
 *
 * ⚠️ Chiamata UNA VOLTA, quando si apre il foglio "Modifica" — non a ogni
 * riga della lista `/conti`. Farlo per ogni riga costerebbe 4×N query a ogni
 * apertura della pagina (N conti attivi), sulla stessa pagina per cui questo
 * progetto ha già dimezzato le richieste della home (vedi "Costo delle
 * richieste a Supabase"). Il foglio si apre da «Modifica» nel dettaglio del
 * conto (30e): "Archivia" c'è sempre, "Elimina" solo se la risposta è sì.
 */
export async function canDeleteAccount(
	id: string,
): Promise<{ data: boolean } | { error: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (!isAccountId(id)) return { error: t.accounts.errors.notFound };

	const { data: account, error: accountError } = await supabase
		.from("accounts")
		.select("archived, trip_id")
		.eq("id", id)
		.eq("user_id", user.id)
		.maybeSingle();

	if (accountError) return { error: genericError("conti: eliminabile, lettura", accountError, t) };
	if (!account) return { error: t.accounts.errors.notFound };
	if (!isOwnAccount(account)) return { data: false };

	if (!account.archived) {
		const activeCount = await countActiveAccounts(supabase, user.id);
		if ("error" in activeCount) {
			return { error: genericError("conti: eliminabile, conti attivi", activeCount.error, t) };
		}
		if (activeCount.data <= 1) return { data: false };
	}

	const result = await hasAnyMovement(supabase, user.id, id, t);
	if ("error" in result) return result;
	return { data: !result.data };
}

/**
 * Elimina DAVVERO un conto — l'unico posto in questo file che lo fa.
 *
 * ⚠️ Possibile SOLO a zero movimenti, ed è per questo che è una funzione a sé
 * e non un terzo stato di `setAccountArchived()`: quella lascia sempre una
 * riga leggibile — "un conto chiuso in banca non fa sparire ciò che ci hai
 * speso" — questa la toglie. Le due convivono solo perché `on delete no
 * action` rende la prima impraticabile quando c'è qualcosa da proteggere, e
 * innocua — quindi permessa — quando non c'è niente da perdere.
 *
 * Il conteggio si VERIFICA PRIMA di tentare il DELETE, non ci si appoggia
 * all'errore della FK: un `23503` mostrato all'utente è un messaggio Postgres
 * grezzo, la stessa correzione già fatta una volta nella Fase 21.
 *
 * ⚠️ Rifiutato sull'ULTIMO conto ATTIVO, come `setAccountArchived()`: senza
 * conti attivi il form movimento non avrebbe nulla da proporre. Un conto già
 * archiviato non tocca quel conteggio — è già fuori dagli attivi — quindi
 * eliminarlo non ha bisogno dello stesso controllo.
 */
export async function deleteAccount(id: string): Promise<{ success: true } | { error: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };
	if (!isAccountId(id)) return { error: t.accounts.errors.notFound };

	const { data: account, error: accountError } = await supabase
		.from("accounts")
		.select("archived, trip_id")
		.eq("id", id)
		.eq("user_id", user.id)
		.maybeSingle();

	if (accountError) return { error: genericError("conti: eliminazione, lettura", accountError, t) };
	if (!account) return { error: t.accounts.errors.notFound };
	if (!isOwnAccount(account)) return { error: t.trips.errors.accountManaged };

	if (!account.archived) {
		const activeCount = await countActiveAccounts(supabase, user.id);
		if ("error" in activeCount) {
			return { error: genericError("conti: eliminazione, conti attivi", activeCount.error, t) };
		}
		if (activeCount.data <= 1) return { error: t.accounts.errors.lastAccount };
	}

	const movement = await hasAnyMovement(supabase, user.id, id, t);
	if ("error" in movement) return { error: movement.error };
	// ⚠️ Il messaggio è diverso da `lastAccount`: due cause diverse, due frasi
	// diverse, o l'utente cerca il rimedio sbagliato per l'una o per l'altra.
	if (movement.data) return { error: t.accounts.errors.hasMovements };

	const { error } = await supabase
		.from("accounts")
		.delete()
		.eq("id", id)
		.eq("user_id", user.id);

	if (error) {
		logServerError("[conti] deleteAccount:", error.message);
		return { error: t.accounts.errors.saveFailed };
	}

	revalidatePath("/", "layout");
	return { success: true as const };
}
