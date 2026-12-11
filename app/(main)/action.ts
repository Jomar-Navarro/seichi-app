"use server";
import { revalidatePath } from "next/cache";
import { getI18n } from "@/lib/i18n/server";
import { fill, formatDate, shortMonth } from "@/lib/i18n/format";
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
import { flussoDaTotali } from "@/lib/totals";
import { isStorableAmount } from "@/lib/amount";
import { RECEIPT_BUCKET } from "@/lib/attachments";
import { removeStorageFiles } from "@/lib/storage-files";
import { readAll } from "@/lib/read-all";
import { endOfDayInMonth } from "@/lib/dates";
import { receiptPathsOf } from "@/lib/attachment-paths";
import { genericError, logServerError } from "@/lib/errors";
import type { Frequency, Transaction } from "@/types";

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
	if (error.code === CHECK_VIOLATION) {
		logServerError("[transactions] forma illegale del movimento:", error.message);
		return t.common.genericError;
	}
	logServerError("[transactions]", error.message);
	return t.common.genericError;
}

export async function saveTransaction(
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
	// Un importo che `DECIMAL(10,2)` non scrive così com'è: i campi lo fermano
	// prima (issue #119), questa è la stessa regola per una POST diretta.
	if (!isStorableAmount(importo, currency)) return { error: t.errors.amountInvalid };
	// La descrizione entro il limite della colonna, contata come la conta
	// Postgres (#220): i campi si fermano prima, questa è la regola per una POST.
	if (!isStorableNotes(nota)) return { error: fill(t.errors.notesTooLong, { max: NOTES_MAX }) };

	/*
	 * ⚠️ L'`id` torna al chiamante, e serve alla Fase 22: la ricevuta scelta
	 * PRIMA di salvare si carica subito dopo, e un allegato ha bisogno di un
	 * `transaction_id` che fino a questo momento non esiste.
	 *
	 * È lo stesso motivo per cui `createCategory()` restituisce l'id dalla 17a —
	 * là serviva a impostare il budget sulla categoria appena creata. Senza,
	 * l'unica strada sarebbe una seconda query per ritrovare la riga appena
	 * scritta, cercandola per campi che non la identificano: due movimenti
	 * identici lo stesso giorno sono indistinguibili.
	 */
	const { data: row, error } = await supabase
		.from("transactions")
		.insert({
			user_id: user.id,
			amount: importo,
			type: tipo,
			category_id: categoria_id,
			notes: nota,
			date: data,
			account_id: conto_id,
			to_account_id: a_conto_id,
		})
		.select("id")
		.single();

	if (error) return { error: contoError(error, t) };
	revalidatePath("/", "layout");
	return { success: true, id: row.id as string };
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
} = {}) {
	const { tipo, periodo, conto, soloOrigine, categoria, limit, offset, withAttachmentCounts } = opts;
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
	}

	if (periodo === "mese") {
		/*
		 * Il mese di calendario in corso, chiuso da entrambi i lati: gli stessi
		 * due confini del bucket del mese di `getDashboardTotals` (stessa
		 * costruzione, stesso orologio del processo). La home ne mostra le somme
		 * e le sue parti aprono questa lista (Fase 30b, D14): con un confine
		 * diverso la lista che si apre non sommerebbe il numero toccato. Il
		 * limite superiore serve per la stessa ragione: un movimento datato il
		 * mese prossimo non sta nel bucket della home.
		 */
		const now = new Date();
		const from = new Date(now.getFullYear(), now.getMonth(), 1);
		const to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
		query = query.gte("date", from.toISOString()).lt("date", to.toISOString());
	} else if (periodo && periodo !== "tutto") {
		const from = new Date();
		if (periodo === "7d") from.setDate(from.getDate() - 7);
		else if (periodo === "30d") from.setDate(from.getDate() - 30);
		else if (periodo === "3m") from.setMonth(from.getMonth() - 3);
		from.setHours(0, 0, 0, 0);
		query = query.gte("date", from.toISOString());
	}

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
		const from = offset ?? 0;
		query = query.range(from, from + limit); // `range` è inclusivo: limit + 1 righe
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

	const { error } = await supabase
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
		.eq("user_id", user.id);

	if (error) return { error: contoError(error, t) };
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

	const { error } = await supabase
		.from("transactions")
		.delete()
		.eq("id", id)
		.eq("user_id", user.id);

	if (error) return { error: genericError("movimenti: eliminazione", error, t) };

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
) {
	const { supabase, user, t, currency } = await requireUser();

	if (!user) return { error: t.errors.notAuthenticated };
	if (!isStorableAmount(importo, currency)) return { error: t.errors.amountInvalid };
	// La stessa regola del CHECK, con una frase invece della violazione (#122).
	if (!canRepeat(tipo)) return { error: t.errors.invalidType };
	// La descrizione entro il limite della colonna, contata come la conta
	// Postgres (#220): i campi si fermano prima, questa è la regola per una POST.
	if (!isStorableNotes(nota)) return { error: fill(t.errors.notesTooLong, { max: NOTES_MAX }) };

	const nextRun = firstRunForNewRule(start_date, frequency as Frequency);
	const { data: rule, error } = await supabase.from("recurring_rules").insert({
		user_id: user.id,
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
		// Con una partenza passata: l'occorrenza più recente già dovuta, alla sua
		// data vera — mai "oggi", che spostava la cadenza (#117), e mai la
		// raffica di arretrati. Vedi `firstRunForNewRule`.
		next_run: nextRun,
	}).select("id").single();

	if (error) return { error: contoError(error, t) };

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
		ruleId: rule.id,
		dueNow: isDueNow(nextRun),
		rpcFailed: !!rpcError,
		skipped,
	});
	if (notGenerated && !rpcError) {
		logServerError("[ricorrenti: generazione alla creazione] regola saltata:", rule.id);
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

/**
 * Che cosa conta come USCITA, in un posto solo.
 *
 * ⚠️ `spesa` e `abbonamento`, non "tutto ciò che non è entrata".
 *
 * Prima `/analisi` sommava come uscita ogni tipo diverso da `entrata`, quindi
 * anche `risparmio` e `investimento`. Con i conti quel denaro è ancora tuo —
 * solo altrove — e contarlo come uscita lo fa sembrare speso: è la premessa
 * dell'intera Fase 20a, quella per cui `saldoTotale` è stato cancellato.
 *
 * ⚠️ Il difetto era invisibile finché la home non ha cambiato formula: da quel
 * momento la home diceva "Flusso · agosto € 1.540" e `/analisi` — raggiungibile
 * col collegamento due righe più sotto, e con l'etichetta **"Flusso netto"**,
 * la stessa parola — ne diceva un altro per lo stesso mese. Due schermate, due
 * risposte: esattamente ciò che la fase esisteva per chiudere, ricreato togliendo
 * il numero da una schermata sola.
 *
 * Sta qui, come funzione condivisa, perché la definizione di "uscita" non può
 * vivere in tre `filter` scritti a mano: il KPI, la variazione e il grafico
 * mensile devono muoversi insieme o la pagina si contraddice da sé.
 */
function sommaUscite(rows: { type: string; amount: number }[]) {
	return rows
		.filter((t) => t.type === "spesa" || t.type === "abbonamento")
		.reduce((acc, t) => acc + t.amount, 0);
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

/*
 * ⚠️ `MESI` e `GIORNI` erano due array italiani cablati — le etichette dell'asse
 * X dei grafici. Sono l'unico testo di questo file, che per il resto fa solo
 * query e aritmetica sulle date, ed erano invisibili al controllo sulle stringhe
 * perché una sigla come "Ago" non ha spazi e non somiglia a una frase.
 *
 * Ora le produce `Intl` nella lingua dell'utente: il grafico è un server
 * component e la lingua sta nel cookie, quindi la si legge qui e le etichette
 * arrivano già giuste, senza cambiare la forma dei dati.
 */

/**
 * ⚠️ `accountId` NON è un'aggiunta di comodo: senza, questa pagina contraddice
 * la home.
 *
 * `sommaUscite()` è stata introdotta perché home e `/analisi` mostravano due
 * numeri diversi sotto la stessa parola. Ma la 20a ha reso la home filtrabile
 * per conto **nello stesso commit**: selezionando "Contanti" la home dice
 * "Flusso · € 120" e il collegamento "Analisi" — due card più sotto — apriva un
 * "Flusso netto · € 1.540" calcolato su tutti i conti, senza alcun segno che i
 * due fossero su insiemi diversi. La correzione e la sua riapertura erano nella
 * stessa PR.
 *
 * Il filtro agisce su `account_id` come ovunque: l'ORIGINE del movimento.
 */
export async function getAnalyticsData(periodo: string = "mese", accountId?: string | null) {
	const { supabase, user } = await requireUser();

	const { locale, t } = await getI18n();
	const month = (d: Date) => shortMonth(d, locale);
	const weekday = (d: Date) =>
		formatDate(d, locale, { weekday: "short" });

	if (!user) return { error: t.errors.notAuthenticated };

	const now = new Date();
	const oggi = new Date(now.getFullYear(), now.getMonth(), now.getDate());

	// Calcola range corrente, precedente e punti del trend in base al periodo
	let rangeStart: Date;
	let rangeEnd: Date;
	let prevStart: Date;
	let prevEnd: Date;
	let trendPoints: { label: string; start: Date; end: Date }[];
	let fetchStart: Date;
	/*
	 * ⚠️ Mese e anno sono IN CORSO, e si confrontano a parità di giorni (#121):
	 * vedi `previousCompareEnd` più sotto. Settimana e «tutto» no — la prima
	 * sono due finestre intere, il secondo non ha un periodo precedente.
	 */
	let sameSpan: "mese" | "anno" | null = null;

	if (periodo === "settimana") {
		rangeStart = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - 6);
		rangeEnd = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() + 1);
		prevStart = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - 13);
		prevEnd = rangeStart;
		fetchStart = prevStart;
		trendPoints = Array.from({ length: 7 }, (_, i) => {
			const d = new Date(oggi.getFullYear(), oggi.getMonth(), oggi.getDate() - 6 + i);
			return {
				label: weekday(d),
				start: d,
				end: new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1),
			};
		});
	} else if (periodo === "anno") {
		rangeStart = new Date(now.getFullYear(), 0, 1);
		rangeEnd = new Date(now.getFullYear() + 1, 0, 1);
		prevStart = new Date(now.getFullYear() - 1, 0, 1);
		prevEnd = rangeStart;
		fetchStart = prevStart;
		sameSpan = "anno";
		trendPoints = Array.from({ length: 12 }, (_, i) => ({
			label: month(new Date(now.getFullYear(), i, 1)),
			start: new Date(now.getFullYear(), i, 1),
			end: new Date(now.getFullYear(), i + 1, 1),
		}));
	} else if (periodo === "tutto") {
		/*
		 * ⚠️ Serve la data del PRIMO movimento, e si chiede al database invece di
		 * inventare un inizio: partire da una data fissa riempirebbe il grafico di
		 * anni vuoti prima che l'utente esistesse.
		 *
		 * La query è minuscola (una riga) e vive solo su questo periodo. Il filtro
		 * conto si applica anche qui, o la prima colonna del grafico potrebbe
		 * essere l'anno di un conto che non si sta guardando.
		 */
		let primaQuery = supabase
			.from("transactions")
			.select("date")
			.eq("user_id", user.id)
			/*
			 * ⚠️ Gli STESSI tipi del trend, o l'ancora non descrive il grafico:
			 * un trasferimento più vecchio di ogni altro movimento aggiungerebbe
			 * colonne d'anno strutturalmente vuote — proprio ciò che partire dal
			 * primo movimento serve a evitare.
			 */
			.in("type", ["entrata", "spesa", "risparmio", "investimento", "abbonamento"])
			.order("date", { ascending: true })
			.limit(1);
		if (accountId) primaQuery = primaQuery.eq("account_id", accountId);

		/*
		 * ⚠️ L'errore si GUARDA. Scartandolo, una lettura fallita faceva ripiegare
		 * su `now.getFullYear()`: «tutto» diventava in silenzio «quest'anno» per il
		 * KPI, il trend e la torta, senza che nulla lo dicesse. È la classe già
		 * corretta due volte in questa fase — una lettura fallita travestita da
		 * fatto — e ogni altra query di questa funzione l'errore lo restituisce.
		 */
		const { data: prima, error: primaError } = await primaQuery;
		if (primaError) return { error: genericError("analisi: primo movimento", primaError, t) };

		/*
		 * ⚠️ `Math.min` con l'anno corrente: una data FUTURA (si inserisce a mano,
		 * e il form la accetta) darebbe `anni = 0`, cioè trend vuoto e finestra
		 * `rangeStart > rangeEnd` — una pagina di zeri su un archivio pieno.
		 */
		const primoAnno = Math.min(
			prima?.[0]?.date ? new Date(prima[0].date).getFullYear() : now.getFullYear(),
			now.getFullYear(),
		);

		rangeStart = new Date(primoAnno, 0, 1);
		rangeEnd = new Date(now.getFullYear() + 1, 0, 1);
		/*
		 * ⚠️ Nessun periodo PRECEDENTE, e non è una svista: prima di "tutto" non
		 * c'è niente con cui confrontarsi. Con l'intervallo vuoto `prevData` resta
		 * vuoto, `saldoPrecedente` è 0 e `variazionePct` esce **null** — che è
		 * esattamente ciò che la UI già sa mostrare (nessuna freccia).
		 */
		prevStart = rangeStart;
		prevEnd = rangeStart;
		fetchStart = rangeStart;

		// Un punto per ANNO: su una storia lunga i mesi sarebbero illeggibili.
		const anni = now.getFullYear() - primoAnno + 1;
		trendPoints = Array.from({ length: anni }, (_, i) => ({
			label: String(primoAnno + i),
			start: new Date(primoAnno + i, 0, 1),
			end: new Date(primoAnno + i + 1, 0, 1),
		}));
	} else {
		// mese (default)
		rangeStart = new Date(now.getFullYear(), now.getMonth(), 1);
		rangeEnd = new Date(now.getFullYear(), now.getMonth() + 1, 1);
		prevStart = new Date(now.getFullYear(), now.getMonth() - 1, 1);
		prevEnd = rangeStart;
		fetchStart = new Date(now.getFullYear(), now.getMonth() - 5, 1);
		sameSpan = "mese";
		trendPoints = Array.from({ length: 6 }, (_, i) => {
			const m = new Date(now.getFullYear(), now.getMonth() - 5 + i, 1);
			return {
				label: month(m),
				start: m,
				end: new Date(now.getFullYear(), now.getMonth() - 5 + i + 1, 1),
			};
		});
	}

	/*
	 * Il filtro conto si applica a ENTRAMBE le query: il KPI e la torta devono
	 * parlare dello stesso insieme, o la pagina si contraddice al proprio interno.
	 *
	 * ⚠️ Solo `account_id`, cioè l'ORIGINE — e la differenza con
	 * `getTransactions()`, che dalla 20b prende origine **o** destinazione, è
	 * deliberata. Non allinearle per simmetria: rispondono a domande diverse.
	 * Qui si guarda il FLUSSO di un conto (quanto è entrato, quanto è uscito) e i
	 * trasferimenti non ci entrano affatto, perché spostare denaro non è né
	 * guadagnarlo né spenderlo; là si guarda il suo ESTRATTO CONTO, che deve
	 * riconciliare col saldo e quindi include ciò che è arrivato.
	 */
	const byAccount = <T>(q: T): T =>
		accountId ? ((q as { eq: (c: string, v: string) => T }).eq("account_id", accountId)) : q;

	const [trendRes, speseRes] = await Promise.all([
		readAll((from, to) =>
			byAccount(
				supabase
					.from("transactions")
					.select("amount, type, date")
					.eq("user_id", user.id)
					.in("type", ["entrata", "spesa", "risparmio", "investimento", "abbonamento"])
					/*
					 * ⚠️⚠️ Ordinamento TOTALE, o la paginazione perde righe.
					 *
					 * Senza `order by`, ogni pagina è una query a sé e Postgres può
					 * restituire le righe in un ordine diverso a ogni giro: con gli offset
					 * una riga finisce in due blocchi e un'altra in nessuno.
					 *
					 * Non è teoria: misurato abbassando il blocco (`ANALYTICS_CHUNK`, oggi `READ_ALL_CHUNK`) a 5, il Flusso di
					 * «tutto» usciva **€ 2.766,12** invece di € 6.068,95. È la stessa
					 * correzione che il code-review della 23a aveva imposto a
					 * `getTransactions` — riapplicata qui perché il difetto sta nella
					 * PAGINAZIONE, non in quella funzione, e chi ne scrive una nuova se lo
					 * ritrova identico. `id` è la chiave primaria: basta lei.
					 */
					.order("id", { ascending: true })
					.gte("date", fetchStart.toISOString())
					.lt("date", rangeEnd.toISOString()),
			).range(from, to),
			"analytics",
		),
		readAll((from, to) =>
			byAccount(
				supabase
					.from("transactions")
					.select("amount, category_id, categories(name, color)")
					.eq("user_id", user.id)
					.eq("type", "spesa")
					// ⚠️ Stesso motivo della query qui sopra: senza ordinamento totale la
					// paginazione perde righe, e qui il sintomo sarebbe una torta con le
					// fette sbagliate invece di un numero sbagliato.
					.order("id", { ascending: true })
					.gte("date", rangeStart.toISOString())
					.lt("date", rangeEnd.toISOString()),
			).range(from, to),
			"analytics",
		),
	]);

	if (trendRes.error || speseRes.error) {
		return { error: genericError("analisi: letture", trendRes.error ?? speseRes.error!, t) };
	}
	const trendData = trendRes.rows;
	const speseData = speseRes.rows;

	// Trend
	const trend = trendPoints.map(({ label, start, end }) => {
		const pts = trendData?.filter((t) => {
			const d = new Date(t.date);
			return d >= start && d < end;
		}) ?? [];
		return {
			mese: label,
			entrate: pts.filter((t) => t.type === "entrata").reduce((acc, t) => acc + t.amount, 0),
			uscite: sommaUscite(pts),
		};
	});

	/*
	 * Entrate, uscite e righe di una finestra. UNA definizione, usata sia per il
	 * KPI sia per il periodo con cui lo si confronta (review della #121): scritte
	 * due volte, una modifica a cosa conta come entrata avrebbe toccato l'una e
	 * non l'altra — la divergenza per cui esiste `sommaUscite()`.
	 */
	const finestra = (da: Date, a: Date) => {
		const rows = trendData.filter((t) => {
			const d = new Date(t.date);
			return d >= da && d < a;
		});
		const entrate = rows.filter((t) => t.type === "entrata").reduce((acc, t) => acc + t.amount, 0);
		const uscite = sommaUscite(rows);
		return { rows, entrate, uscite, flusso: entrate - uscite };
	};

	// KPI periodo corrente
	const corrente = finestra(rangeStart, rangeEnd);
	const entrateCorrente = corrente.entrate;
	const usciteCorrente = corrente.uscite;
	const saldoMese = corrente.flusso;

	/*
	 * ⚠️ Il periodo precedente si taglia allo stesso tratto che il KPI copre
	 * (#121, deciso con Jomar il 2026-10-01). Il 2 del mese, con l'affitto già
	 * uscito e lo stipendio non ancora arrivato, `/analisi` mostrava "↓ 139%" in
	 * rosso: un mese appena iniziato accanto a uno intero.
	 *
	 * ⚠️ "Fin dove arriva il KPI" è l'ULTIMO giorno con un movimento, se è oltre
	 * oggi, e non oggi e basta (review della #121). Il form accetta date future:
	 * con lo stipendio già registrato al 27, il Flusso lo comprende, e un
	 * confronto fermato a oggi metteva accanto a quel numero una percentuale
	 * calcolata senza di lui — una cifra che descrive un altro numero. Così il
	 * confronto è sempre fatto sul numero che gli sta accanto.
	 *
	 * Attenua anche l'orologio del SERVER (UTC su Vercel, indietro di 1-2 ore
	 * sull'Italia): un movimento registrato "oggi" porta con sé il proprio
	 * giorno. Resta il caso di zero movimenti oggi fra mezzanotte e le 2, dove il
	 * periodo precedente si ferma un giorno prima — lo stesso debito già
	 * dichiarato per i confini dei mesi di questa funzione.
	 */
	let previousCompareEnd = prevEnd;
	if (sameSpan) {
		const ultimo = corrente.rows.reduce((max, t) => {
			const d = new Date(t.date);
			return d > max ? d : max;
		}, oggi);
		previousCompareEnd =
			sameSpan === "mese"
				? endOfDayInMonth(prevStart.getFullYear(), prevStart.getMonth(), ultimo.getDate())
				: endOfDayInMonth(prevStart.getFullYear(), ultimo.getMonth(), ultimo.getDate());
	}
	const saldoPrecedente = finestra(prevStart, previousCompareEnd).flusso;
	const variazionePct = saldoPrecedente !== 0
		? Math.round(((saldoMese - saldoPrecedente) / Math.abs(saldoPrecedente)) * 100)
		: null;

	/*
	 * ⚠️ «— primo mese» solo se è VERO (#121). Prima compariva ogni volta che la
	 * variazione era nulla — cioè con un flusso precedente pari a zero — anche
	 * sui tab Anno e Settimana: nel 2026 ogni utente leggeva "primo mese" sul
	 * tab Anno. Ora è un fatto chiesto al database: nessun movimento prima di
	 * questo mese, con lo stesso filtro conto del resto della pagina.
	 */
	let primoMese = false;
	if (
		variazionePct === null &&
		sameSpan === "mese" &&
		// I dati letti coprono già i cinque mesi prima: se lì c'è una riga, la
		// risposta è no senza chiedere niente (review della #121).
		!trendData.some((t) => new Date(t.date) < rangeStart)
	) {
		let primaQuery = supabase
			.from("transactions")
			.select("id")
			.eq("user_id", user.id)
			.in("type", ["entrata", "spesa", "risparmio", "investimento", "abbonamento"])
			.lt("date", rangeStart.toISOString())
			.limit(1);
		if (accountId) primaQuery = primaQuery.eq("account_id", accountId);
		const { data: prima, error: primaError } = await primaQuery;
		/*
		 * ⚠️ Su un errore si DEGRADA a `false`, non si fa cadere la pagina: è una
		 * didascalia, e "non dirla" resta vero. Restituire l'errore spegneva
		 * l'intera `/analisi` — e il report, che la didascalia non la mostra
		 * nemmeno — per una query di contorno (review della #121).
		 */
		if (primaError) logServerError("[analisi] primo mese:", primaError.message);
		else primoMese = (prima ?? []).length === 0;
	}

	// Spese per categoria (donut)
	// Fuori dal `reduce`, dove `t` è la riga e non il dizionario.
	const senzaCategoria = t.common.uncategorized;
	const spesePerCategoria = speseData?.reduce(
		(acc, t) => {
			const cat = t.categories as unknown as { name: string; color: string } | null;
			/*
			 * ⚠️ Una spesa SENZA categoria non si scarta (#121): la categoria è
			 * facoltativa, e la card Uscite e il Flusso qui accanto la contano.
			 * Scartata, la torta sommava meno della cifra sopra di lei.
			 */
			const nome = cat?.name ?? senzaCategoria;
			const color = cat?.color ?? "";
			/*
			 * Per CATEGORIA, non per nome (review della #121): con una categoria
			 * chiamata davvero "Senza categoria" le due fette si fondevano, e una
			 * categoria non si distingueva più dai movimenti che non ne hanno.
			 */
			const id = t.category_id ?? "senza-categoria";
			if (!acc[id]) {
				acc[id] = { id, name: nome, color, total: t.amount };
			} else {
				acc[id].total += t.amount;
			}
			return acc;
		},
		{} as Record<string, { id: string; name: string; color: string; total: number }>,
	);

	return {
		spese: Object.values(spesePerCategoria ?? {}),
		/*
		 * ⚠️ Entrate e uscite del periodo escono di qui, e NON è un dato nuovo:
		 * sono i due addendi di `saldoMese`, già calcolati sopra con
		 * `sommaUscite()`. Li usa il report stampabile (23b), che per regola non
		 * introduce un solo numero proprio — ricalcolarli là avrebbe creato la
		 * quarta definizione di "uscita" dopo le tre che la review della 20a ha
		 * dovuto unificare, e le tre divergevano già fra loro.
		 */
		entrate: entrateCorrente,
		uscite: usciteCorrente,
		saldoMese,
		variazionePct,
		primoMese,
		trend,
	};
}
