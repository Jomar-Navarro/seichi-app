"use server";

import { revalidatePath } from "next/cache";
import { requireUser } from "@/lib/auth";
import {
	ATTACHMENT_MAX_BYTES,
	ATTACHMENT_MIME,
	RECEIPT_BUCKET,
	SIGNED_URL_TTL,
	receiptPath,
} from "@/lib/attachments";
import { fill } from "@/lib/i18n/format";
import { genericError, logServerError } from "@/lib/errors";
import { consumeRateLimit, rateLimitMessage } from "@/lib/rate-limit";
import { isUuid } from "@/lib/accounts";
import type { Attachment } from "@/types";

/**
 * Gli allegati di un movimento, già firmati.
 *
 * ⚠️ L'URL si firma QUI e non si memorizza: una firma scade, quindi una colonna
 * che la contenesse diventerebbe falsa da sola dopo qualche minuto, senza che
 * nulla la aggiorni. In colonna sta il `storage_path`, che non cambia mai.
 */
export async function getAttachments(
	transactionId: string,
): Promise<{ data: Attachment[] } | { error: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const { data, error } = await supabase
		.from("attachments")
		.select("id, transaction_id, storage_path, mime_type, size_bytes, created_at")
		.eq("user_id", user.id)
		.eq("transaction_id", transactionId)
		.order("created_at", { ascending: true });

	// ⚠️ Una frase che dice COSA non è riuscito (#120): "si è verificato un
	// errore" sotto l'elenco delle ricevute non dice se a mancare sono le
	// ricevute o il movimento, e il rimedio è diverso.
	if (error) {
		logServerError("[attachments] getAttachments:", error.message);
		return { error: t.attachments.errors.loadFailed };
	}

	const rows = data ?? [];
	if (rows.length === 0) return { data: [] };

	const { data: signed, error: signError } = await supabase.storage
		.from(RECEIPT_BUCKET)
		.createSignedUrls(rows.map((r) => r.storage_path), SIGNED_URL_TTL);

	if (signError) {
		logServerError("[attachments] createSignedUrls:", signError.message);
		return { error: t.attachments.errors.loadFailed };
	}

	/*
	 * ⚠️ Le firme si riabbinano per PATH, non per posizione nell'array.
	 *
	 * `createSignedUrls` restituisce un elemento per input, ma ciascuno può
	 * portare un proprio `error` — un file rimosso a mano dal bucket, per dire.
	 * Fidandosi dell'indice, un solo elemento fallito sposterebbe tutti quelli
	 * dopo di lui: ogni ricevuta mostrerebbe l'immagine di un'altra. Un difetto
	 * che non produce errori e che si vede solo se conosci le tue ricevute.
	 */
	const urlByPath = new Map(
		(signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path ?? "", s.signedUrl]),
	);

	return {
		data: rows.map((r) => ({
			...r,
			// `null` = il file non è firmabile (sparito dal bucket). La UI lo mostra
			// come rotto invece di far finta che non esista: una riga senza file è
			// un fatto da vedere, non da nascondere.
			url: urlByPath.get(r.storage_path) ?? null,
		})),
	};
}

/**
 * Quanti id stanno in una sola `.in(...)`.
 *
 * ⚠️⚠️ Il limite NON è di PostgREST ma dell'**URL**: `.in()` finisce nella query
 * string di una GET, e un uuid con la virgola costa 37 caratteri. Il proxy
 * davanti al database rifiuta una riga di richiesta oltre gli ~8 KB, cioè
 * intorno ai **215 id** — e un solo estratto Trade Republic ne produce 216
 * (Fase 21). Non è una soglia teorica: è già superabile con i dati di oggi.
 *
 * Il guasto sarebbe stato invisibile e falso insieme: la query fallisce, la
 * funzione degrada a `{}` per scelta, e la lista dichiara "nessuna ricevuta" su
 * movimenti che ce l'hanno. Un'affermazione sbagliata che sembra giusta — la
 * regola della 17a applicata a un'icona invece che a un numero.
 *
 * 100 e non 215: il tetto nostro sta sotto quello esterno di proposito, come
 * `SEARCH_SCAN_LIMIT` sta sotto il tetto di PostgREST. Un margine che coincide
 * col limite non è un margine.
 */
const IN_CHUNK = 100;

/**
 * Il conteggio, con l'esito della LETTURA accanto al risultato.
 *
 * ⚠️ Dalla #148 il chiamante è uno solo, l'export: le liste contano dentro la
 * query dei movimenti. La distinzione qui sotto resta il motivo per cui l'export
 * non usa quella strada. I due bisogni erano OPPOSTI davanti allo stesso
 * guasto, e per questo la funzione dice anche se ha finito:
 *
 *   · la LISTA vuole degradare — una graffetta in meno è meglio di una lista
 *     che non si apre, e lo schermo resta lì a essere ricaricato;
 *   · l'EXPORT no. Là un conteggio mancante diventa uno **zero scritto dentro
 *     un file salvato**, cioè una lettura fallita travestita da fatto sui
 *     propri dati — la stessa classe che il code-review della Fase 22 ha già
 *     corretto su `getAttachments`, che a una query fallita rispondeva con un
 *     elenco vuoto ("nessuna ricevuta").
 *
 * Restituire l'esito invece di scegliere per tutti è ciò che permette a
 * ciascuno di decidere: nessuno dei due comportamenti è giusto in assoluto.
 */
async function countAttachments(
	transactionIds: string[],
): Promise<{ counts: Record<string, number>; complete: boolean }> {
	if (transactionIds.length === 0) return { counts: {}, complete: true };
	const { supabase, user } = await requireUser();
	if (!user) return { counts: {}, complete: false };

	const counts: Record<string, number> = {};

	for (let i = 0; i < transactionIds.length; i += IN_CHUNK) {
		const { data, error } = await supabase
			.from("attachments")
			.select("transaction_id")
			.eq("user_id", user.id)
			.in("transaction_id", transactionIds.slice(i, i + IN_CHUNK));

		if (error) {
			logServerError("[attachments] countAttachments:", error.message);
			return { counts, complete: false };
		}

		for (const row of data ?? []) {
			counts[row.transaction_id] = (counts[row.transaction_id] ?? 0) + 1;
		}
	}

	return { counts, complete: true };
}

/*
 * ⚠️ Qui c'era `getAttachmentCounts`, il conteggio per le LISTE, che degradava
 * a `{}`. Dalla #148 le liste contano le ricevute dentro la query dei movimenti
 * (`getTransactions({ withAttachmentCounts })`), e una seconda server action in
 * coda dietro alla prima non serve più. Resta solo il conteggio dell'export.
 */

/**
 * Il conteggio per l'EXPORT (Fase 23a) — dice anche se la lettura è riuscita.
 *
 * ⚠️ Chi scrive un file deve poter distinguere "zero ricevute" da "non sono
 * riuscito a contarle": la prima è un fatto, la seconda diventa una bugia nel
 * momento in cui finisce in una colonna e l'utente salva il file.
 */
export async function getAttachmentCountsChecked(
	transactionIds: string[],
): Promise<{ counts: Record<string, number>; complete: boolean }> {
	return countAttachments(transactionIds);
}

export async function uploadAttachment(
	formData: FormData,
): Promise<{ data: Attachment } | { error: string }> {
	const { supabase, user, t, locale } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	// Scelto dal client, uno per foto: la stessa richiesta mandata due volte non fa due ricevute (#366).
	const id = String(formData.get("id") ?? "");
	const transactionId = String(formData.get("transactionId") ?? "");
	const file = formData.get("file");

	if (!isUuid(id) || !transactionId) return { error: t.common.genericError };
	if (!(file instanceof File) || file.size === 0) {
		return { error: t.errors.noFileSelected };
	}

	/*
	 * ⚠️ Il controllo di dimensione è QUI oltre che nel bucket, e i due non sono
	 * ridondanti: questo produce una frase leggibile con il limite scritto
	 * dentro, quello regge anche contro una richiesta costruita a mano.
	 *
	 * Se `ATTACHMENT_MAX_BYTES` superasse `bodySizeLimit` di next.config.ts, il
	 * rifiuto arriverebbe dal FRAMEWORK prima di entrare qui, con un errore che
	 * non dice niente all'utente. È il motivo per cui quella catena di quattro
	 * numeri va tenuta allineata a mano (vedi `lib/attachments.ts`).
	 */
	if (file.size > ATTACHMENT_MAX_BYTES) {
		return {
			// Il numero viene dalla COSTANTE, non dalla traduzione: così la frase non
			// può dichiarare un limite diverso da quello che il codice applica.
			error: fill(t.attachments.errors.tooLarge, {
				max: ATTACHMENT_MAX_BYTES / 1024 / 1024,
			}),
		};
	}

	const ext = ATTACHMENT_MIME[file.type];
	if (!ext) return { error: t.errors.unsupportedFormat };

	/*
	 * Un movimento di viaggio non ha ricevute (#305): nasce e sparisce con la sua spesa, e
	 * il file resterebbe nel bucket. Lo vieta anche il database, ma a file già caricato.
	 */
	const { data: movement, error: movementError } = await supabase
		.from("transactions")
		.select("trip_expense_id")
		.eq("id", transactionId)
		.eq("user_id", user.id)
		.maybeSingle();
	if (movementError) return { error: genericError("ricevute: movimento", movementError, t) };
	if (!movement) return { error: t.common.genericError };
	if (movement.trip_expense_id) return { error: t.trips.errors.noReceipts };

	// #161 · il tetto, dopo i controlli gratuiti e prima del caricamento: un file
	// rifiutato per la dimensione o il formato non consuma un posto.
	const limit = await consumeRateLimit(supabase, "receipt");
	if ("error" in limit) return { error: genericError("ricevute: limite", limit.error, t) };
	if (limit.wait > 0) return { error: rateLimitMessage(t, locale, "receipt", limit.wait) };

	const path = receiptPath(user.id, ext);

	const { error: uploadError } = await supabase.storage
		.from(RECEIPT_BUCKET)
		.upload(path, file, { contentType: file.type, upsert: false });

	if (uploadError) {
		logServerError("[attachments] upload:", uploadError.message);
		return { error: t.common.genericError };
	}

	const columns = "id, transaction_id, storage_path, mime_type, size_bytes, created_at";
	const inserted = await supabase
		.from("attachments")
		.insert({
			id,
			user_id: user.id,
			transaction_id: transactionId,
			storage_path: path,
			mime_type: file.type,
			size_bytes: file.size,
		})
		.select(columns)
		.single();
	let row = inserted.data;

	if (inserted.error) {
		/*
		 * ⚠️ Compensazione: il file è già nel bucket, ma la riga che lo indica non
		 * esiste. Lasciarlo significherebbe un file che nessuna schermata può più
		 * mostrare e nessuna cancellazione può più raggiungere — un orfano creato
		 * dal percorso d'errore, che è il modo più silenzioso di accumularli.
		 *
		 * Stesso gesto che `uploadAvatar` fa nel proprio ramo di errore.
		 */
		await supabase.storage.from(RECEIPT_BUCKET).remove([path]);

		// L'id c'è già: la prima volta era arrivata, e si è persa la risposta (#366).
		// Il file di troppo è quello appena tolto, e si restituisce la ricevuta di allora.
		if (inserted.error.code === "23505") {
			const first = await supabase
				.from("attachments")
				.select(columns)
				.eq("id", id)
				.eq("user_id", user.id)
				.eq("transaction_id", transactionId)
				.maybeSingle();
			row = first.data;
		}
	}
	if (!row) {
		logServerError("[attachments] insert:", inserted.error?.message);
		// Il caso tipico è una transazione che non è (più) dell'utente: la FK
		// composita della 20260818 la rifiuta, ed è esattamente ciò che deve fare.
		return { error: t.attachments.errors.notSaved };
	}

	const { data: signed } = await supabase.storage
		.from(RECEIPT_BUCKET)
		.createSignedUrl(row.storage_path, SIGNED_URL_TTL);

	revalidatePath("/", "layout");
	return { data: { ...row, url: signed?.signedUrl ?? null } };
}

export async function deleteAttachment(id: string): Promise<{ error?: string }> {
	const { supabase, user, t } = await requireUser();
	if (!user) return { error: t.errors.notAuthenticated };

	const { data: row, error: readError } = await supabase
		.from("attachments")
		.select("storage_path")
		.eq("id", id)
		.eq("user_id", user.id)
		.maybeSingle();

	if (readError) return { error: t.attachments.errors.removeFailed };
	/*
	 * ⚠️ Una riga che non c'è più è già lo stato che l'utente chiede, non un
	 * guasto (review della #120): tolta da un'altra scheda, o caduta con il suo
	 * movimento mentre il modale era aperto. Rispondere "Riprova" la lasciava a
	 * schermo per sempre, perché nessun tentativo poteva riuscire — due cause
	 * diverse con lo stesso messaggio. Così il picker la toglie dall'elenco.
	 */
	if (!row) return {};

	/*
	 * ⚠️ Prima il FILE, poi la riga — e l'ordine è ciò che rende ogni fallimento
	 * recuperabile.
	 *
	 * Al contrario, la riga sparirebbe e il file resterebbe **irraggiungibile per
	 * sempre**: nessuna schermata lo mostra, nessuna cancellazione lo trova. Un
	 * orfano silenzioso.
	 *
	 * Così invece: se la rimozione del file fallisce ci fermiamo e non è cambiato
	 * niente (l'allegato è ancora lì, si riprova); se fallisce la riga, resta una
	 * riga che punta a un file assente — visibile come rotta, e il secondo tentativo
	 * la toglie, perché `remove()` su un file già assente non è un errore.
	 */
	const { error: removeError } = await supabase.storage
		.from(RECEIPT_BUCKET)
		.remove([row.storage_path]);

	if (removeError) {
		logServerError("[attachments] remove:", removeError.message);
		return { error: t.attachments.errors.removeFailed };
	}

	const { error } = await supabase
		.from("attachments")
		.delete()
		.eq("id", id)
		.eq("user_id", user.id);

	if (error) {
		logServerError("[attachments] delete row:", error.message);
		return { error: t.attachments.errors.removeFailed };
	}

	revalidatePath("/", "layout");
	return {};
}

