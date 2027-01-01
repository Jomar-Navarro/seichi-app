"use server";
import { revalidatePath } from "next/cache";
import { getI18n } from "@/lib/i18n/server";
import { fill } from "@/lib/i18n/format";
import { isStorableNotes, NOTES_MAX } from "@/lib/notes";
import { requireUser } from "@/lib/auth";
import { isAccountId, isUuid } from "@/lib/accounts";
import {
	canRepeat,
	firstRunForNewRule,
	firstRunFrom,
	generationMissed,
	isDueNow,
	rollForwardPastToday,
} from "@/lib/recurring";
import {
	analyticsReadWindow,
	categorieAConfronto,
	comparisonStart,
	FLOW_TYPES,
	flowSummary,
	isAnalyticsPeriod,
	spesePerGiorno,
	TRANSACTION_PERIOD_OF,
	trendLabels,
} from "@/lib/analytics";
import { toLocalISODate } from "@/lib/dates";
import { flussoDaTotali } from "@/lib/totals";
import { isStorableAmount } from "@/lib/amount";
import { periodWindow } from "@/lib/transaction-utils";
import { RECEIPT_BUCKET } from "@/lib/attachments";
import { removeStorageFiles } from "@/lib/storage-files";
import { readAll } from "@/lib/read-all";
import { receiptPathsOf } from "@/lib/attachment-paths";
import { genericError, logServerError } from "@/lib/errors";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import type { SupabaseServerClient } from "@/lib/supabase/server";
import type { Frequency, NewRow, Transaction } from "@/types";

/**
 * ⚠️ `assertOwnAccount()` NON esiste più, e vale sapere cosa l'ha sostituita.
 *
 * Fino alla 20a una query precedeva ogni salvataggio per verificare che il conto
 * appartenesse a chi scrive: le policy RLS non lo coprono — filtrano su
 * `user_id`, che lo scrive il server, e nessuna guarda `account_id` — quindi una
 * POST costruita a mano poteva attaccare un movimento al conto di un altro
 * utente.
 *
 * Il difetto di quella difesa non era il costo: era che **ogni futuro scrittore
 * di `transactions` doveva ricordarsi di chiamarla**, e `updateRecurringRule`
 * già non lo faceva. Dalla `20260815` la proprietà è una FK COMPOSITA
 * `(account_id, user_id) → accounts (id, user_id)`, più la gemella su
 * `to_account_id`: lo stato illegale non è più vietato per attenzione, è
 * irrappresentabile — e la query in meno è un effetto collaterale, non lo scopo.
 *
 * Resta da tradurre il rifiuto del database in una frase leggibile, ed è ciò che
 * fa `contoError()`.
 */

/** Codici Postgres che qui significano "il conto non va bene". */
const FK_VIOLATION = "23503";
const CHECK_VIOLATION = "23514";
/** L'id c'è già: è la stessa richiesta, arrivata una seconda volta (#366). */
const UNIQUE_VIOLATION = "23505";
/** Il trigger `guard_trip_account()`: un movimento estraneo sul conto di un viaggio (#305). */
const TRIP_ACCOUNT_LOCKED = "SR412";

/**
 * Il messaggio da mostrare quando un salvataggio viene rifiutato.
 *
 * ⚠️ Il testo grezzo di Postgres NON si mostra: `insert or update on table
 * "transactions" violates foreign key constraint
 * "transactions_to_account_owner_fkey"` non è una frase per un utente, ed è
 * anche in inglese in un'app tradotta. Ma non si scarta nemmeno — finisce nei
 * log, perché è l'unica cosa che dice quale vincolo ha parlato.
 */
function contoError(
	error: { code?: string; message: string },
	t: Awaited<ReturnType<typeof requireUser>>["t"],
) {
	/*
	 * ⚠️ Solo la FK parla di CONTI. Un `check_violation` dice che la FORMA del
	 * movimento è illegale — trasferimento verso se stessi, con categoria, o
	 * destinazione su una spesa — e rispondere "Conto non trovato" sarebbe una
	 * frase **falsa**: manderebbe a controllare i conti, che sono a posto.
	 *
	 * Il primo tentativo li mappava insieme, ed è la stessa classe di difetto
	 * corretta in `assertOwnAccount` durante la review della 20a: un guasto di
	 * rete che diceva "Conto non trovato". Due cause diverse non possono avere lo
	 * stesso messaggio solo perché arrivano dalla stessa `catch`.
	 *
	 * Sulla forma non si dice altro perché i CHECK li garantisce il form: se uno
	 * scatta è un difetto nostro, e il posto dove leggerlo sono i log.
	 */
	if (error.code === FK_VIOLATION) {
		logServerError("[transactions] conto non appartenente:", error.message);
		return t.accounts.errors.notFound;
	}
	if (error.code === TRIP_ACCOUNT_LOCKED) return t.trips.errors.accountLocked;
	if (error.code === CHECK_VIOLATION) {
		logServerError("[transactions] forma illegale del movimento:", error.message);
		return t.common.genericError;
	}
	logServerError("[transactions]", error.message);
	return t.common.genericError;
}

/**
 * Perché un update o un delete non ha toccato righe: il movimento è di un viaggio, oppure
 * non c'è più. Si chiede DOPO, solo quando serve, così ogni salvataggio normale non paga
 * una lettura in più. `null` = non c'è più.
 *
 * ⚠️ Un movimento di viaggio cambia solo insieme alla sua spesa (#305): modificarne uno
 * lascerebbe la metà di una spesa, e la posizione verso il gruppo non tornerebbe.
 */
async function untouchedReason(
	{ supabase, user, t }: { supabase: SupabaseServerClient; user: { id: string }; t: Dictionary },
	id: string,
) {
	const { data, error } = await supabase
		.from("transactions")
		.select("trip_expense_id")
		.eq("id", id)
		.eq("user_id", user.id)
		.maybeSingle();
	if (error) return genericError("movimenti: non toccato", error, t);
	if (!data) return null;
	return data.trip_expense_id ? t.trips.errors.movementLocked : t.common.genericError;
}

export async function saveTransaction(
	importo: number,
	tipo: string,
	categoria_id: string | null,
	nota: string | null,
	data: string,
	conto_id: string,
	a_conto_id: string | null,
	/**
	 * L'id con cui nasce, scelto dal client una volta per pannello (#366), o quello della spesa
	 * annotata senza rete (#351): se la risposta si è persa il movimento c'è già, e uno nuovo
	 * sarebbe un doppione. L'id di un altro utente lo rifiuta la RLS.
	 */
	{ id, again }: NewRow,
	/** L'id è quello di un'annotazione: solo allora può essere già in un viaggio. */
	noted: boolean,
) {
	const { supabase, user, t, currency } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };
	if (!isUuid(id)) return { error: t.common.genericError };
	// Un importo che `DECIMAL(10,2)` non scrive così com'è: i campi lo fermano
	// prima (issue #119), questa è la stessa regola per una POST diretta.
	if (!isStorableAmount(importo, currency)) return { error: t.errors.amountInvalid };
	// La descrizione entro il limite della colonna, contata come la conta
	// Postgres (#220): i campi si fermano prima, questa è la regola per una POST.
	if (!isStorableNotes(nota)) return { error: fill(t.errors.notesTooLong, { max: NOTES_MAX }) };

	if (noted) {
		// ⚠️ Già salvata in un viaggio, che intanto si è chiuso: il movimento di là ha un id suo, e questo sarebbe un doppione.
		const inTrip = await supabase.from("trip_expenses").select("id").eq("id", id).maybeSingle();
		if (inTrip.error) return { error: genericError("movimenti: annotazione", inTrip.error, t) };
		if (inTrip.data) return { error: t.trips.errors.savedInTrip };
	}

	const { error } = await supabase.from("transactions").upsert(
		{
			id,
			user_id: user.id,
			amount: importo,
			type: tipo,
			category_id: categoria_id,
			notes: nota,
			date: data,
			account_id: conto_id,
			to_account_id: a_conto_id,
		},
		// ⚠️ Si riscrive solo per chi ha toccato di nuovo «Salva», o conferma ancora un'annotazione.
		// La ripetizione di Next può arrivare dopo ore, e annullerebbe una correzione fatta altrove.
		{ onConflict: "id", ignoreDuplicates: !again && !noted },
	);

	if (error) return { error: contoError(error, t) };
	revalidatePath("/", "layout");
	// L'id torna al chiamante: alla ricevuta scelta prima di salvare serve un movimento che esiste (Fase 22).
	return { success: true, id };
}

/**
 * La lista movimenti, una pagina per volta.
 *
 * ⚠️ Opzioni nominate e non parametri posizionali: erano quattro, con questa
 * fase diventerebbero sei, e due di quelli — `limit` e `offset` — sono numeri
 * adiacenti che si scambiano senza che nulla se ne accorga. Un errore del genere
 * non produce un guasto, produce una pagina di risultati sbagliata.
 */
export async function getTransactions(opts: {
	/** Un tipo, o più d'uno: «Acquisti e vendite» ne vuole due (30i). */
	tipo?: string | readonly string[];
	periodo?: string;
	conto?: string;
	/**
	 * Con `conto`: solo i movimenti che PARTONO da quel conto, non anche quelli
	 * che vi arrivano (30i).
	 *
	 * Serve a una lista accanto a un numero che guarda la sola origine, come il
	 * capitale versato: con le destinazioni dentro, un acquisto arrivato sul
	 * conto titoli starebbe nell'elenco e non nel capitale scritto sopra.
	 */
	soloOrigine?: boolean;
	categoria?: string;
	limit?: number;
	offset?: number;
	/**
	 * #148 — conta anche le ricevute di ogni riga, nella STESSA query.
	 *
	 * Prima le liste facevano una seconda server action (`getAttachmentCounts`)
	 * con gli id appena arrivati, e Next le spedisce una alla volta: la graffetta
	 * aspettava in coda dietro a tutto il resto. PostgREST sa contare dentro
	 * l'embed (`attachments(count)`, risolto dalla FK composita `(transaction_id,
	 * user_id)` senza nominarla: un nome di vincolo nella query si romperebbe in
	 * silenzio alla prima rinomina, lezione della 20b). La RLS di `attachments`
	 * vale anche lì dentro.
	 *
	 * ⚠️ Una query sola fallisce INTERA: un guasto delle ricevute ora fa fallire
	 * la lettura dei movimenti invece di togliere solo la graffetta. È onesto —
	 * la lista dice "non è stato possibile caricare" e ha il suo "Riprova" (#124)
	 * — e un guasto che colpisca solo l'embed è molto meno probabile di uno di
	 * rete, che avrebbe colpito comunque entrambe le richieste.
	 *
	 * Facoltativo perché l'export (23a) ha bisogno di distinguere "zero ricevute"
	 * da "non sono riuscito a contarle", e usa `getAttachmentCountsChecked`.
	 */
	withAttachmentCounts?: boolean;
	/**
	 * Nasconde il trasferimento di una spesa di viaggio che ha già accanto la mia parte
	 * (#305, deciso il 2026-12-22): su tutti i conti la cena pagata per tre comparirebbe
	 * due volte. Con un conto davanti non vale, perché quei soldi da lì sono usciti e il
	 * saldo non si spiegherebbe; né con un tipo scelto, dove la mia parte può non esserci.
	 *
	 * ⚠️ Facoltativo, e l'export non lo chiede: un file che tace delle righe è falso.
	 */
	hideTripTwins?: boolean;
} = {}) {
	const { tipo, periodo, conto, soloOrigine, categoria, limit, offset, withAttachmentCounts, hideTripTwins } = opts;
	const { supabase, user, t } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };

	// ⚠️ La riga si DICHIARA: postgrest-js analizza il testo della select a
	// livello di tipi, e una select scelta a runtime (un'unione di due letterali,
	// o `string`) produce un `ParserError` al posto delle righe.
	const columns = withAttachmentCounts
		? "*, categories(name, icon, color), attachments(count)"
		: "*, categories(name, icon, color)";

	let query = supabase
		.from("transactions")
		.select<string, Transaction & { attachments?: { count: number }[] }>(columns)
		.eq("user_id", user.id)
		.order("date", { ascending: false })
		/*
		 * ⚠️ Il secondo ordinamento NON è cosmetico: senza, la paginazione può
		 * duplicare o PERDERE righe.
		 *
		 * `date` non è univoca — l'import della Fase 21 scrive decine di movimenti
		 * con la stessa data (162 righe su 242 sui dati veri, fino a 8 nello stesso
		 * giorno) — e con un solo criterio di ordinamento Postgres è libero di
		 * restituire le righe a pari merito in un ordine diverso a ogni query. Le
		 * pagine sono query DISTINTE: basta che due giri ordinino diversamente le
		 * righe a cavallo di un confine perché una compaia due volte e un'altra non
		 * compaia affatto.
		 *
		 * Il guasto è silenzioso in entrambi i consumatori — la lista mostrerebbe un
		 * doppione, l'export (23a) scriverebbe un file incompleto senza dirlo — e non
		 * si vede sui dati di prova, dove una pagina sola basta a coprire tutto.
		 * `id` è la chiave primaria, quindi basta lui a rendere l'ordine totale.
		 */
		.order("id", { ascending: false });

	// `Array.isArray` e non `typeof "object"`: questa è una server action, e con
	// un `{}` al posto della lista `in()` lancerebbe, un 500 invece di un esito.
	if (Array.isArray(tipo)) query = query.in("type", tipo);
	else if (typeof tipo === "string" && tipo) query = query.eq("type", tipo);

	/*
	 * ⚠️ Il filtro prende ORIGINE **o** DESTINAZIONE, e nella 20a prendeva solo
	 * l'origine. La domanda era stata lasciata aperta qui apposta: con
	 * `to_account_id` un movimento appartiene a due conti, e la risposta non
	 * doveva essere ereditata per inerzia.
	 *
	 * Con un conto selezionato questa lista è il suo **estratto conto**, e deve
	 * riconciliare col saldo che `/conti` mostra tre tap più in là. Fermarsi
	 * all'origine significherebbe che i 200 € arrivati sul Libretto non compaiono
	 * in nessuna riga del Libretto pur essendo dentro al suo saldo: una lista che
	 * non sa spiegare il numero scritto sopra di essa.
	 *
	 * ⚠️ La HOME resta all'origine soltanto, ed è coerente invece che
	 * contraddittorio: là si guarda il FLUSSO — quanto è entrato e quanto è
	 * uscito — e i trasferimenti non ci entrano affatto, perché spostare denaro
	 * non è né guadagnarlo né spenderlo. Due domande diverse, due insiemi
	 * diversi. Il segno delle righe segue la stessa distinzione: vedi
	 * `amountSign()` in `lib/transaction-utils.ts`.
	 */
	/*
	 * ⚠️ `isAccountId()` non è cerimonia: qui il conto finisce dentro una STRINGA
	 * di filtro, dove `.eq()` non fa da parametro come altrove. Un valore con una
	 * virgola aggiungerebbe condizioni al gruppo OR. Un id malformato viene
	 * ignorato invece di fare errore — questa è una lista, e "nessun filtro" è una
	 * degradazione onesta; è la home a non potersi permettere lo stesso, perché lì
	 * il valore arriva a Postgres come uuid e la pagina intera morirebbe.
	 */
	if (isAccountId(conto)) {
		query = soloOrigine
			? query.eq("account_id", conto)
			: query.or(`account_id.eq.${conto},to_account_id.eq.${conto}`);
	} else if (hideTripTwins && !tipo?.length) {
		// Nella query e non sulle righe arrivate, o la pagina avrebbe meno righe di quelle
		// chieste e `hasMore` conterebbe righe che non si vedono.
		query = query.is("trip_transfer_has_twin", false);
	}

	/*
	 * I confini vengono da `periodWindow()`, la stessa di Analisi: le parti del
	 * flusso, in home e in Analisi, aprono questa lista (D14), e con un confine
	 * diverso le righe non sommerebbero il numero toccato.
	 */
	const { from, to } = periodWindow(periodo, new Date());
	if (from) query = query.gte("date", from.toISOString());
	if (to) query = query.lt("date", to.toISOString());

	/*
	 * ⚠️ Il filtro CATEGORIA usa `isUuid()` per la stessa ragione del conto, ma
	 * per un guasto diverso: qui `.eq()` fa da parametro davvero — nessuna
	 * sintassi da iniettare — e il rischio è solo un `22P02` su un id malformato,
	 * che in questa pagina si presenterebbe come una lista vuota con "Errore".
	 * Ignorarlo degrada a "nessun filtro", che è onesto: la barra mostra comunque
	 * quale categoria è selezionata.
	 */
	if (isUuid(categoria)) query = query.eq("category_id", categoria);

	/*
	 * La paginazione, e il modo in cui si sa che c'è dell'altro.
	 *
	 * ⚠️ Si chiede UNA RIGA IN PIÙ di quelle che servono invece di fare una
	 * seconda query con `count: "exact"`. Il conteggio esatto costerebbe una
	 * scansione completa a ogni pagina — sulla stessa tabella che questa fase
	 * esiste per smettere di scandire — e servirebbe a rispondere a una domanda
	 * che nessuno pone: la UI non mostra "pagina 3 di 12", mostra un pulsante
	 * "carica altri". Per quello basta sapere SE esiste una riga successiva.
	 *
	 * La riga in eccesso viene tolta prima di uscire: chi chiama riceve
	 * esattamente `limit` righe, e `hasMore` separatamente. Restituirla e lasciare
	 * al chiamante il compito di scartarla sarebbe un'invariante affidata
	 * all'attenzione di chi scrive la prossima pagina.
	 */
	if (limit !== undefined) {
		const start = offset ?? 0;
		query = query.range(start, start + limit); // `range` è inclusivo: limit + 1 righe
	}

	const { data, error } = await query;
	if (error) {
		/*
		 * ⚠️ Con le ricevute dentro la query, un guasto del SOLO conteggio — la
		 * relazione resa ambigua da una FK nuova (`PGRST201`), un permesso su
		 * `attachments` — farebbe fallire l'intera lista. La Fase 22 aveva
		 * promesso il contrario: la lista resta leggibile, al più manca la
		 * graffetta. Si riprova quindi senza il conteggio, e una volta sola.
		 * Trovato dalla review della #148. Un guasto di rete fallisce anche il
		 * secondo giro, e allora l'errore è quello vero.
		 */
		if (withAttachmentCounts) {
			logServerError("[movimenti] lettura con le ricevute, riprovo senza:", error.code, error.message);
			return getTransactions({ ...opts, withAttachmentCounts: false });
		}
		return { error: genericError("movimenti: lettura", error, t) };
	}

	const hasMore = limit !== undefined && (data?.length ?? 0) > limit;
	const rows = hasMore ? data!.slice(0, limit) : (data ?? []);

	if (!withAttachmentCounts) return { data: rows, hasMore };

	// Il conteggio esce dalle righe e diventa la mappa che le liste usavano già:
	// lasciato dentro ogni movimento, `attachments` viaggerebbe in ogni oggetto
	// `Transaction` senza che il tipo lo dichiari.
	const attachmentCounts: Record<string, number> = {};
	const plain: Transaction[] = rows.map(({ attachments, ...rest }) => {
		const n = attachments?.[0]?.count ?? 0;
		if (n > 0) attachmentCounts[rest.id] = n;
		return rest;
	});
	return { data: plain, hasMore, attachmentCounts };
}

export async function updateTransaction(
	id: string,
	importo: number,
	tipo: string,
	categoria_id: string | null,
	nota: string | null,
	data: string,
	conto_id: string,
	a_conto_id: string | null = null,
) {
	const { supabase, user, t, currency } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };
	if (!isStorableAmount(importo, currency)) return { error: t.errors.amountInvalid };
	// La descrizione entro il limite della colonna, contata come la conta
	// Postgres (#220): i campi si fermano prima, questa è la regola per una POST.
	if (!isStorableNotes(nota)) return { error: fill(t.errors.notesTooLong, { max: NOTES_MAX }) };

	const { data: updated, error } = await supabase
		.from("transactions")
		.update({
			amount: importo,
			type: tipo,
			category_id: categoria_id,
			notes: nota,
			date: data,
			account_id: conto_id,
			// ⚠️ Sempre scritta, anche quando è `null`. Omettere il campo su un
			// update PostgREST significa "non toccarlo": cambiando il tipo di un
			// movimento da `risparmio` a `spesa` la vecchia destinazione
			// resterebbe attaccata, e `transactions_dest_type_check` rifiuterebbe
			// l'intero salvataggio con un messaggio che parla di vincoli.
			to_account_id: a_conto_id,
		})
		.eq("id", id)
		.eq("user_id", user.id)
		.is("trip_expense_id", null)
		.select("id");

	if (error) return { error: contoError(error, t) };
	if (updated.length === 0) return { error: (await untouchedReason({ supabase, user, t }, id)) ?? t.common.genericError };
	revalidatePath("/", "layout");
	return { success: true };
}

export async function deleteTransaction(id: string) {
	const { supabase, user, t } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };

	/*
	 * ⚠️ I file delle ricevute si raccolgono PRIMA (#120). La FK di `attachments`
	 * è in cascata e toglie le righe, ma i file restano nel bucket — e dopo il
	 * delete quali fossero non è più scritto da nessuna parte. Fino alla #120
	 * nessuno li toglieva: documenti con IBAN, nomi e importi restavano nello
	 * Storage, invisibili all'app e non più cancellabili da nessuno.
	 *
	 * ⚠️ Se la lettura fallisce ci si FERMA: niente è ancora stato toccato, e un
	 * guasto passeggero si riprova gratis. Cancellando lo stesso, quella lettura
	 * fallita diventava un orfano per sempre (review della #120).
	 */
	const receipts = await receiptPathsOf(supabase, user.id, { transaction: id });
	if ("error" in receipts) return { error: t.errors.receiptsReadFailed };
	const { paths } = receipts;

	const { data: deleted, error } = await supabase
		.from("transactions")
		.delete()
		.eq("id", id)
		.eq("user_id", user.id)
		.is("trip_expense_id", null)
		.select("id");

	if (error) return { error: genericError("movimenti: eliminazione", error, t) };
	// Zero righe perché è già sparito (secondo tocco) è l'esito voluto, non un errore.
	// ⚠️ Se c'è ancora, o se non si sa, ci si ferma: le ricevute qui sotto sono le sue.
	if (deleted.length === 0) {
		const reason = await untouchedReason({ supabase, user, t }, id);
		if (reason) return { error: reason };
	}

	/*
	 * I file si rimuovono DOPO, e un fallimento qui non annulla niente: il
	 * movimento è già sparito e non torna, quindi "errore" sarebbe un messaggio
	 * falso su un gesto riuscito. Restano al più dei file orfani — un costo di
	 * spazio, non una bugia — e i loro path finiscono nei log, dove si cercano.
	 */
	if (paths.length > 0) {
		const removed = await removeStorageFiles(supabase, RECEIPT_BUCKET, paths);
		if (removed.error) {
			logServerError("[transazioni] ricevute orfane dopo l'eliminazione:", removed.error, paths);
		}
	}

	revalidatePath("/", "layout");
	return { success: true };
}

// ─── Transazioni ricorrenti (Fase 14) ──────────────────────────────────────────

export async function createRecurringRule(
	importo: number,
	tipo: string,
	categoria_id: string | null,
	nota: string | null,
	start_date: string, // YYYY-MM-DD
	frequency: string,
	conto_id: string,
	/** Scelto dal client, una volta per pannello (#366). */
	id: string,
) {
	const { supabase, user, t, currency } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };
	if (!isUuid(id)) return { error: t.common.genericError };
	if (!isStorableAmount(importo, currency)) return { error: t.errors.amountInvalid };
	// La stessa regola del CHECK, con una frase invece della violazione (#122).
	if (!canRepeat(tipo)) return { error: t.errors.invalidType };
	// La descrizione entro il limite della colonna, contata come la conta
	// Postgres (#220): i campi si fermano prima, questa è la regola per una POST.
	if (!isStorableNotes(nota)) return { error: fill(t.errors.notesTooLong, { max: NOTES_MAX }) };

	let nextRun = firstRunForNewRule(start_date, frequency as Frequency);
	const values = {
		amount: importo,
		type: tipo,
		category_id: categoria_id,
		notes: nota,
		frequency,
		start_date,
		// ⚠️ Il conto viaggia sulla REGOLA, e `generate_recurring_transactions()`
		// lo copia sulla transazione generata. Senza, il job notturno
		// violerebbe il NOT NULL e la regola verrebbe saltata in silenzio —
		// per-utente, grazie all'isolamento della #47, ma comunque senza
		// che nessuno se ne accorga finché non guarda `job_runs`.
		account_id: conto_id,
	};
	// `next_run`, con una partenza passata: l'occorrenza più recente già dovuta,
	// alla sua data vera — mai "oggi", che spostava la cadenza (#117), e mai la
	// raffica di arretrati. Vedi `firstRunForNewRule`.
	const { error } = await supabase.from("recurring_rules").insert({ id, user_id: user.id, ...values, next_run: nextRun });

	if (error && error.code !== UNIQUE_VIOLATION) return { error: contoError(error, t) };
	if (error) {
		/*
		 * La regola c'è già: la prima risposta si è persa (#366).
		 *
		 * ⚠️ Mai un `upsert`, come per il movimento: riporterebbe indietro `next_run`,
		 * e la generazione qui sotto scriverebbe il movimento una seconda volta.
		 * Se nel frattempo i dati sono cambiati lo si dice: un «salvata» sarebbe
		 * falso, e correggerla qui lascerebbe com'era il movimento già generato.
		 */
		const { data: saved, error: readError } = await supabase
			.from("recurring_rules")
			.select("amount, type, category_id, notes, frequency, start_date, account_id, next_run")
			.eq("id", id)
			.eq("user_id", user.id)
			.maybeSingle();
		if (readError || !saved) return { error: genericError("ricorrenti: già salvata", readError ?? error, t) };
		const same = (Object.keys(values) as (keyof typeof values)[]).every((k) => saved[k] === values[k]);
		if (!same) {
			revalidatePath("/", "layout");
			return { error: t.recurring.alreadySaved };
		}
		nextRun = saved.next_run;
	}

	/*
	 * Materializza subito le occorrenze già dovute, e ne LEGGE l'esito (#173).
	 * Prima lo scartava: se la generazione falliva il form diceva «salvato», e
	 * con una regola che fallisce ogni volta (fino alla #220, una nota oltre i
	 * 255 caratteri) la notte dopo veniva saltata di nuovo senza che nessuno lo
	 * sapesse.
	 *
	 * ⚠️ Non è un `{ error }`. La regola ESISTE: un errore terrebbe il pannello
	 * aperto su «Crea ricorrenza», e il secondo tocco creerebbe una seconda
	 * regola. È un successo con una riserva, e il form la dice con una frase
	 * sua (`ruleSavedNotGenerated`): «Qualcosa è andato storto» manderebbe a
	 * riprovare proprio il gesto sbagliato (lezione 8). Il motivo vero va nei
	 * log, come fa `genericError()`.
	 */
	const { data: skipped, error: rpcError } = await supabase.rpc("generate_recurring_transactions");
	if (rpcError) genericError("ricorrenti: generazione alla creazione", rpcError, t);

	const notGenerated = generationMissed({
		ruleId: id,
		dueNow: isDueNow(nextRun),
		rpcFailed: !!rpcError,
		skipped,
	});
	if (notGenerated && !rpcError) {
		logServerError("[ricorrenti: generazione alla creazione] regola saltata:", id);
	}

	revalidatePath("/", "layout");
	return { success: true, notGenerated };
}

export async function getRecurringRules() {
	const { supabase, user, t } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };

	const { data, error } = await supabase
		.from("recurring_rules")
		.select("*, categories(name, icon, color)")
		.eq("user_id", user.id)
		.order("created_at", { ascending: false });

	return error ? { error: genericError("ricorrenti: lettura", error, t) } : { data };
}

export async function deleteRecurringRule(id: string) {
	const { supabase, user, t } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };

	// Elimina solo la regola: le transazioni già generate restano (recurring_rule_id -> null)
	const { error } = await supabase
		.from("recurring_rules")
		.delete()
		.eq("id", id)
		.eq("user_id", user.id);

	// Ora l'errore arriva allo schermo (#117): il testo grezzo di Postgres no.
	if (error) {
		logServerError("[recurring] eliminazione:", error.message);
		return { error: t.recurring.deleteFailed };
	}
	revalidatePath("/", "layout");
	return { success: true };
}

export async function updateRecurringRule(
	id: string,
	importo: number,
	categoria_id: string | null,
	nota: string | null,
	frequency: string,
	next_run: string, // YYYY-MM-DD
	conto_id: string,
) {
	const { supabase, user, t, currency } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };
	if (!isStorableAmount(importo, currency)) return { error: t.errors.amountInvalid };
	// La descrizione entro il limite della colonna, contata come la conta
	// Postgres (#220): i campi si fermano prima, questa è la regola per una POST.
	if (!isStorableNotes(nota)) return { error: fill(t.errors.notesTooLong, { max: NOTES_MAX }) };

	const { error } = await supabase
		.from("recurring_rules")
		.update({
			amount: importo,
			category_id: categoria_id,
			notes: nota,
			frequency,
			// "Prossima data" mai nel passato: evita back-fill al prossimo cron.
			next_run: firstRunFrom(next_run),
			/*
			 * ⚠️ Il conto era a SCRITTURA UNICA fino alla 20b, e non per scelta:
			 * `createRecurringRule` lo prendeva, questa no, e `RecurringSheet` non
			 * mostrava il campo. Una regola nata sul conto sbagliato non si poteva
			 * più spostare — l'unico rimedio era cancellarla e rifarla.
			 *
			 * Serve anche a rendere praticabile il divieto di archiviare un conto
			 * con regole attive (`setAccountArchived`): senza una via per spostarle,
			 * quel divieto sarebbe un vicolo cieco.
			 *
			 * La proprietà del conto la garantisce la FK composita della
			 * `20260815`, non un controllo qui: questa action non ha MAI chiamato
			 * `assertOwnAccount`, ed è precisamente il buco che un vincolo chiude e
			 * una convenzione no.
			 */
			account_id: conto_id,
		})
		.eq("id", id)
		.eq("user_id", user.id);

	if (error) return { error: contoError(error, t) };
	revalidatePath("/", "layout");
	return { success: true };
}

export async function setRecurringActive(id: string, active: boolean) {
	const { supabase, user, t } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };

	// Al "riprendi": porta next_run al primo periodo futuro, così non genera
	// una raffica di movimenti retroattivi per i periodi trascorsi in pausa.
	let patch: { active: boolean; next_run?: string } = { active };
	if (active) {
		/*
		 * ⚠️ Una lettura fallita NON riattiva (#117). Prima l'errore si ignorava
		 * e la regola ripartiva con il `next_run` vecchio: alla notte successiva
		 * il job generava in un colpo tutte le occorrenze dei mesi passati in
		 * pausa — proprio la raffica che questo ramo esiste per evitare.
		 */
		const { data: rule, error: ruleError } = await supabase
			.from("recurring_rules")
			.select("frequency, next_run, account_id")
			.eq("id", id)
			.eq("user_id", user.id)
			.maybeSingle();
		if (ruleError || !rule) {
			if (ruleError) logServerError("[recurring] riprendi, lettura regola:", ruleError.message);
			return { error: t.recurring.toggleFailed };
		}

		/*
		 * ⚠️ Il gemello del rifiuto in `setAccountArchived` (#117). Là si impedisce
		 * di archiviare un conto con regole ATTIVE; ma una regola in pausa non
		 * conta, quindi pausa → archivia → riprendi lo aggirava, e pg_cron tornava
		 * a scrivere su un conto escluso da ogni totale che l'app mostra.
		 * L'invariante "regola attiva ⇒ conto non archiviato" va difesa da
		 * ENTRAMBI i lati da cui si può rompere.
		 */
		const { data: account, error: accountError } = await supabase
			.from("accounts")
			.select("archived")
			.eq("id", rule.account_id)
			.eq("user_id", user.id)
			.maybeSingle();
		if (accountError || !account) {
			if (accountError) logServerError("[recurring] riprendi, lettura conto:", accountError.message);
			return { error: t.recurring.toggleFailed };
		}
		if (account.archived) return { error: t.recurring.resumeArchivedAccount };

		patch = {
			active,
			next_run: rollForwardPastToday(rule.next_run, rule.frequency as Frequency),
		};
	}

	const { error } = await supabase
		.from("recurring_rules")
		.update(patch)
		.eq("id", id)
		.eq("user_id", user.id);

	if (error) {
		logServerError("[recurring] pausa/riprendi:", error.message);
		return { error: t.recurring.toggleFailed };
	}
	revalidatePath("/", "layout");
	return { success: true };
}

/*
 * Il lettore a blocchi delle serie storiche è `readAll()` in `lib/read-all.ts`:
 * nato qui come `leggiTutte` (23b), spostato dalla review della #120 perché le
 * cancellazioni con ricevute ne avevano bisogno uguale.
 */

export async function getDashboardTotals(accountId?: string | null) {
	const { supabase, user, t } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };

	/*
	 * Le somme le fa Postgres (`dashboard_totals`, migration 20260808).
	 *
	 * Prima questa funzione scaricava OGNI transazione dell'account — tutta la
	 * storia, a ogni vista della home e dopo ogni salvataggio — per sommarle
	 * qui. Ora torna al massimo una riga per (bucket, tipo): una trentina di
	 * numeri, indipendentemente da quanto è lungo lo storico.
	 *
	 * ⚠️ I confini li calcola l'APP e li passa alla funzione: il fuso resta
	 * quello del processo che rende la pagina, esattamente come prima. Farli
	 * calcolare al database con `date_trunc` li avrebbe spostati in UTC,
	 * cambiando in silenzio i totali in sviluppo locale nelle prime ore del mese.
	 *
	 * I 7 confini danno 6 bucket, e l'ULTIMO è il mese corrente — `m-5+i` con
	 * i=5 è proprio `inizioMese`. Per questo il trend e il mese sono una domanda
	 * sola: chiederli separatamente avrebbe sommato due volte le stesse righe.
	 */
	const now = new Date();
	const TREND_MONTHS = 6;
	const MESE_CORRENTE = TREND_MONTHS - 1;

	const bounds = Array.from({ length: TREND_MONTHS + 1 }, (_, i) =>
		new Date(now.getFullYear(), now.getMonth() - (TREND_MONTHS - 1) + i, 1).toISOString(),
	);

	/*
	 * ⚠️ `p_account_id` è OBBLIGATORIO nella firma SQL, anche quando è null.
	 * La funzione non ha un valore di default apposta (migration 20260814): con
	 * uno, un chiamante non aggiornato avrebbe continuato a girare leggendo un
	 * risultato dal significato cambiato invece di fallire. Qui `?? null` rende
	 * esplicito che "nessun filtro" è un valore, non un'omissione.
	 */
	const { data, error } = await supabase.rpc("dashboard_totals", {
		p_bounds: bounds,
		p_account_id: accountId ?? null,
	});

	if (error) return { error: genericError("home: dashboard_totals", error, t) };

	type TotalRow = { bucket_index: number | null; type: string; total: number | string };
	const totals = (data ?? []) as TotalRow[];

	// `numeric` può arrivare come stringa a seconda di come PostgREST serializza:
	// `Number()` al confine, una volta, invece di sperare che sia già un numero.
	const somma = (bucket: number, tipo: string) =>
		Number(totals.find((r) => r.bucket_index === bucket && r.type === tipo)?.total ?? 0);

	const entrateMese = somma(MESE_CORRENTE, "entrata");
	const speseMese = somma(MESE_CORRENTE, "spesa");
	const investimentiMese = somma(MESE_CORRENTE, "investimento");
	const risparmiMese = somma(MESE_CORRENTE, "risparmio");
	const abbonaMese = somma(MESE_CORRENTE, "abbonamento");

	/*
	 * FLUSSO del mese = entrate − uscite reali. Non è la vecchia `saldoMese`, e
	 * le due sottrazioni che sono cambiate hanno ragioni opposte (Fase 20a):
	 *
	 *   · risparmi e investimenti NON si sottraggono più. Con i conti quel
	 *     denaro è ancora tuo, solo altrove: investire e risparmiare non è
	 *     consumare, è SPOSTARE. Sottrarlo lo farebbe sembrare speso, cioè
	 *     negherebbe la premessa dell'intera fase.
	 *   · ⚠️ gli abbonamenti SÌ, ed è la correzione al mockup. `abbonaMese` non
	 *     ha una card in home: senza questa sottrazione l'affitto sarebbe
	 *     invisibile E non conteggiato, e il numero direbbe "ti resta X" mentre
	 *     deve ancora uscire. È la trappola della 17a — "spese variabili", mai
	 *     "spese totali". Per lo stesso motivo il sottotitolo dice "uscite" e
	 *     non "spese": gli abbonamenti sono un tipo a sé nella tassonomia.
	 *
	 * ⚠️ `saldoTotale` è SPARITO, non rinominato. Era entrate meno tutto il resto
	 * su tutta la storia, e con i conti entrava in contraddizione con la pagina
	 * conti, che alla stessa domanda ("quanto ho") risponde con la somma dei
	 * saldi — diversa, perché sottraeva i risparmi e ignorava `initial_balance`.
	 * Due schermate con due risposte sono la configurazione peggiore, quindi la
	 * 20a ne toglie una. Con lui è sparito il bucket `null` della RPC, di cui era
	 * l'unico consumatore.
	 */
	/*
	 * ⚠️ La formula sta in `lib/totals.ts`, non più qui. Il coach (24b) parte
	 * dagli stessi bucket e deve dire lo STESSO numero: scritta due volte,
	 * sarebbe la quinta definizione di «uscita» dopo le tre che la review della
	 * 20a ha dovuto unificare e la quarta che la 23b ha evitato di proposito.
	 */
	const flussoMese = flussoDaTotali(entrateMese, speseMese, abbonaMese);

	// Trend ultimi 6 mesi per sparkline
	function monthlyTrend(tipo: string): number[] {
		return Array.from({ length: TREND_MONTHS }, (_, i) => somma(i, tipo));
	}

	const entrateTrend = monthlyTrend("entrata");
	const speseTrend = monthlyTrend("spesa");
	const abbonamentiTrend = monthlyTrend("abbonamento");

	return {
		entrateMese,
		speseMese,
		investimentiMese,
		risparmiMese,
		abbonaMese,
		flussoMese,
		entrateTrend,
		speseTrend,
		investimentiTrend: monthlyTrend("investimento"),
		risparmiTrend: monthlyTrend("risparmio"),
		/*
		 * Il flusso di ciascun mese del trend, per la sparkline della card Flusso
		 * da `lg:` (issue #108). Stessa `flussoDaTotali()` della cifra grande,
		 * composta dalle STESSE serie delle card qui sopra: l'ultimo punto È
		 * `flussoMese`, e non costa una query.
		 * ⚠️ Non `entrateTrend − speseTrend`: sarebbe un flusso senza gli
		 * abbonamenti, cioè una quinta definizione di «uscita» sotto la parola
		 * "Flusso" che la 20a ha fissato.
		 */
		flussoTrend: entrateTrend.map((entrate, i) =>
			flussoDaTotali(entrate, speseTrend[i], abbonamentiTrend[i]),
		),
	};
}

/**
 * I numeri di `/analisi` e del suo report: il flusso del periodo con le sue
 * parti, quanto è cambiato, le colonne del grafico e le spese per categoria.
 *
 * Qui si legge e si dà un nome alle cose; l'aritmetica è in `lib/analytics.ts`,
 * dove i test la vedono.
 *
 * ⚠️ `accountId` NON è un'aggiunta di comodo: senza, questa pagina contraddice
 * la home. La 20a ha reso la home filtrabile per conto: scegliendo «Contanti»
 * la home diceva «Flusso · € 120» e la card Analisi, sotto, apriva un flusso di
 * € 1.540 calcolato su tutti i conti.
 *
 * Il filtro guarda l'ORIGINE (`account_id`), e la differenza con
 * `getTransactions()`, che dalla 20b prende origine **o** destinazione, è
 * deliberata: qui si guarda il FLUSSO di un conto, e i trasferimenti non ci
 * entrano; là il suo ESTRATTO CONTO, che deve riconciliare col saldo. Entrate,
 * spese e abbonamenti una destinazione non l'hanno, quindi le parti del flusso
 * aprono una lista che somma lo stesso numero.
 */
export async function getAnalyticsData(requested: string = "mese", accountId?: string | null) {
	const { supabase, user } = await requireUser();

	const { locale, t } = await getI18n();

	if (!user) return { error: t.errors.notAuthenticated };

	// Un periodo che non è nell'elenco è il mese, come il chip che la pagina accende.
	const periodo = isAnalyticsPeriod(requested) ? requested : "mese";

	/*
	 * Un istante solo per i confini, il confronto e i nomi delle colonne. È
	 * l'orologio del SERVER, come i mesi della home: le due pagine mostrano lo
	 * stesso flusso, a un tocco di distanza.
	 */
	const now = new Date();
	const shown = periodWindow(TRANSACTION_PERIOD_OF[periodo], now);
	const read = analyticsReadWindow(periodo, now);
	const spendingFrom = comparisonStart(periodo, now);

	const [flowRes, spendingRes, earlierRes] = await Promise.all([
		readAll((from, to) => {
			let query = supabase
				.from("transactions")
				.select("amount, type, date")
				.eq("user_id", user.id)
				.in("type", FLOW_TYPES)
				/*
				 * ⚠️⚠️ Ordinamento TOTALE, o la paginazione perde righe. Senza
				 * `order by` ogni pagina è una query a sé e Postgres può restituire le
				 * righe in un ordine diverso a ogni giro: con gli offset una riga
				 * finisce in due blocchi e un'altra in nessuno. Misurato con blocchi da
				 * 5, il flusso di «tutto» usciva € 2.766,12 invece di € 6.068,95.
				 */
				.order("id", { ascending: true });
			if (accountId) query = query.eq("account_id", accountId);
			if (read.from) query = query.gte("date", read.from.toISOString());
			if (read.to) query = query.lt("date", read.to.toISOString());
			return query.range(from, to);
		}, "analytics"),
		readAll((from, to) => {
			let query = supabase
				.from("transactions")
				.select("amount, date, category_id, categories(name, icon)")
				.eq("user_id", user.id)
				.eq("type", "spesa")
				.order("id", { ascending: true });
			if (accountId) query = query.eq("account_id", accountId);
			// Anche il tratto prima, per il confronto per categoria (#168).
			if (spendingFrom) query = query.gte("date", spendingFrom.toISOString());
			if (shown.to) query = query.lt("date", shown.to.toISOString());
			return query.range(from, to);
		}, "analytics"),
		/*
		 * C'è qualcosa PRIMA di questo periodo? Se no, il confronto sarebbe con un
		 * tempo in cui non usavi ancora Seichi, e la pagina dice «Il tuo primo mese».
		 *
		 * ⚠️ Su tutti i conti, anche con un conto scelto: «il tuo» parla di te. Un
		 * conto aperto ieri non è il tuo primo mese, e il suo confronto con zero è
		 * vero (scheda §6, tavola 7). E di qualunque tipo: chi il mese scorso ha
		 * registrato solo un trasferimento non è al primo mese.
		 */
		shown.from
			? supabase.from("transactions").select("id").eq("user_id", user.id).lt("date", shown.from.toISOString()).limit(1)
			: null,
	]);

	if (flowRes.error || spendingRes.error) {
		return { error: genericError("analisi: letture", flowRes.error ?? spendingRes.error!, t) };
	}
	/*
	 * ⚠️ Su questo errore si DEGRADA, non si fa cadere la pagina: è una
	 * didascalia, e il confronto con zero resta vero (review della #121).
	 */
	if (earlierRes?.error) logServerError("[analisi] movimenti precedenti:", earlierRes.error.message);
	const isFirstPeriod = earlierRes?.data?.length === 0;

	const { totals, difference, compared, trend, currentPoint } = flowSummary(periodo, flowRes.rows, now);

	return {
		/** L'istante dei confini: il nome del periodo si scrive da questo, non da un altro orologio. */
		asOf: now,
		totals,
		difference,
		isFirstPeriod,
		// I nomi li scrive il server, dallo stesso istante dei confini.
		columns: trend.map(({ start, entrate, uscite }) => ({ ...trendLabels(periodo, start, locale), entrate, uscite })),
		currentPoint,
		// Al primo periodo non c'è un prima: «+ € 84,00» direbbe che prima spendevi meno.
		categories: categorieAConfronto(periodo, spendingRes.rows, isFirstPeriod ? null : compared, now),
		/*
		 * Il calendario c'è solo sul mese (#168), e dalle stesse righe del flusso: la
		 * somma dei giorni è la parte «Spese» del vetro. Sulla settimana i giorni li ha
		 * già il grafico; su anno e storico un mese solo non sarebbe il numero in cima.
		 */
		calendar: periodo === "mese" ? { days: spesePerGiorno(flowRes.rows, now), today: toLocalISODate(now) } : null,
	};
}
