"use client";
import { useEffect, useId, useRef, useState } from "react";
import { TransactionType, Transaction, Frequency, Account } from "@/types";
import {
	optionsLoad,
	rowsOf,
	useAccountRows,
	useCategoryRows,
	useNoCategoriesAtAll,
} from "@/components/UI/useClientRows";
import { useRouter } from "next/navigation";
import { Repeat } from "lucide-react";
import type { Option } from "@/components/UI/Select";
import SelectField from "@/components/UI/SelectField";
import Field from "@/components/UI/Field";
import { AmountSummary } from "@/components/UI/AmountPad";
import { WizardFooter } from "@/components/UI/StepSheet";
import Button from "@/components/UI/Button";
import ConfirmActions from "@/components/UI/ConfirmActions";
import SaveButton, { SAVE_CHECK_MS, type SaveStage } from "@/components/UI/SaveButton";
import TextAction from "@/components/UI/TextAction";
import { ACCOUNT_ICON_FALLBACK, ACCOUNT_TYPE_ICON, accountColor } from "@/lib/accounts";
import FrequencySelector from "@/components/UI/FrequencySelector";
import { SwitchVisual } from "@/components/UI/Switch";
import { categoryTypeFor, TIPO_INK } from "@/lib/transaction-utils";
import { currencySymbol, fill, formatMoney } from "@/lib/i18n/format";
import { currencyPlural } from "@/lib/trip-money";
import AttachmentPicker, {
	type AttachmentPickerHandle,
} from "@/components/features/AttachmentPicker";
import { buildCategoryOptions, type CategoryOptionSource } from "@/lib/category-options";
import {
	saveTransaction,
	updateTransaction,
	deleteTransaction,
	createRecurringRule,
} from "@/app/(main)/action";
import { useUIStore, type NotedMovement } from "@/store/useUIStore";
import DatePicker from "@/components/UI/DatePicker";
import { announce } from "@/components/UI/Announcer";
import { useI18n } from "@/components/features/I18nProvider";
import NotesCounter from "@/components/UI/NotesCounter";
import { limitNotesInput } from "@/lib/notes";
import { useScrollFocusedIntoView } from "@/components/UI/useScrollFocusedIntoView";
import { parseAmountInput } from "@/lib/amount";
import { canRepeat, recurringRuleHref } from "@/lib/recurring";
import { ONBOARDING_CATEGORIES } from "@/lib/onboarding";
import { whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { scrollBehavior } from "@/lib/motion";
import { logClientError } from "@/lib/client-errors";
import { newUuid } from "@/lib/uuid";

/**
 * ⚠️ Il calendario NON sta più qui.
 *
 * Questo file conteneva un picker inline completo — griglia dei giorni,
 * navigazione dei mesi, intestazione della settimana — che nella Fase 19 è stato
 * spostato in `components/UI/DatePicker.tsx` per darlo anche a `GoalSheet` e
 * `RecurringSheet`, che usavano ancora `<input type="date">`. Per un po' le due
 * copie sono coesistite: sbagliato, e già stavano divergendo (`min` e il comando
 * "svuota" esistevano solo nella nuova). Ora il picker è uno solo.
 */
interface TransactionFormProps {
	selectedType: TransactionType;
	transaction?: Transaction;
	/*
	 * issue #86 — l'importo non è più stato locale di questo form: vive in
	 * `TransactionModal`, che lo mostra nel passo "importo" — montato PRIMA
	 * che questo componente esista, che monta solo al passo "dettagli". Un
	 * unico stato, sollevato al genitore comune, invece di due copie che il
	 * passaggio fra i due passi potrebbe far divergere. Sola lettura qui:
	 * modificarlo si fa tornando al passo precedente (bottone "indietro"
	 * nell'header di `TransactionModal`), non da questo form.
	 */
	amount: string;
	/**
	 * L'id del movimento che QUESTO modale ha già creato (vedi `onWrite`).
	 *
	 * ⚠️ Vive nel modale e non qui (#122). Stava in questo form, e il wizard lo
	 * smontava a ogni "indietro": un salvataggio riuscito con una ricevuta
	 * fallita, poi indietro → Continua → Salva, creava un secondo movimento.
	 * Ora il form resta montato, ma l'id sta comunque dove si decide la
	 * chiusura: è il modale a dover sapere che qualcosa è stato scritto.
	 */
	createdId: string | null;
	/**
	 * Qualcosa è stato scritto: il movimento (con l'id, se appena creato) o una
	 * ricevuta. Da quel momento chiudere deve aggiornare le liste anche se il
	 * gesto non è finito — vedi `handleClose` in `TransactionModal`.
	 */
	onWrite: (createdId?: string | null) => void;
	/** Il riepilogo in cima riporta al tastierino (30d). */
	onEditAmount: () => void;
	/** La spesa annotata senza rete da cui il movimento nasce (#351): non si salva da sola. */
	noted?: NotedMovement;
	/** Quanto era, se era in un'altra valuta: l'importo in cima è da scrivere. */
	foreign?: string | null;
}

export default function TransactionForm({
	selectedType,
	transaction,
	amount,
	createdId,
	onWrite,
	onEditAmount,
	noted,
	foreign = null,
}: TransactionFormProps) {
	const { t, locale, currency } = useI18n();
	const isEditing = !!transaction;
	/*
	 * Il movimento ESISTE: aperto in modifica, oppure creato da questo modale e
	 * rimasto aperto per una ricevuta non passata. Da qui in poi il form si
	 * comporta come in modifica — niente "Ripeti", che trasformerebbe un
	 * aggiornamento in una regola nuova.
	 */
	const exists = isEditing || createdId !== null;
	/** L'annotazione c'è ancora: salvata, resta il movimento. */
	const jotted = createdId === null ? noted : undefined;
	/*
	 * L'id con cui nascerà ciò che si salva, movimento o ricorrenza: uno per apertura del pannello
	 * (#366). La risposta può perdersi dopo la scrittura, e la seconda richiesta, di Next o di chi
	 * riprova, deve trovare la stessa riga. ⚠️ Mai dentro `handleSave`, o ogni tocco ne fa una nuova.
	 */
	const [newId] = useState(() => noted?.note.id ?? newUuid());
	/*
	 * ⚠️ La categoria si ricorda PER TIPO di categoria (#122). Il form ora
	 * sopravvive al ritorno alla griglia dei tipi, e una sola `categoryId`
	 * avrebbe portato "Alimentari" dentro un'entrata: il selettore non l'avrebbe
	 * mostrata, ma il salvataggio l'avrebbe spedita. Con una voce per tipo la
	 * scelta di un tipo non può finire sull'altro, e tornando indietro ritrova
	 * la propria. La chiave è `categoryTypeFor`: vendita e acquisto pescano
	 * dalle stesse categorie (#52), quindi condividono la scelta.
	 */
	const categoryKey = categoryTypeFor(selectedType.id);
	const [categoryByType, setCategoryByType] = useState<Record<string, string | null>>(() =>
		transaction ? { [categoryTypeFor(transaction.type)]: transaction.category_id ?? null } : {},
	);
	const categoryId = categoryByType[categoryKey] ?? null;
	const setCategoryId = (id: string | null) =>
		setCategoryByType((prev) => ({ ...prev, [categoryKey]: id }));
	const [description, setDescription] = useState<string | null>(
		transaction?.notes ?? (noted?.note.notes || null),
	);
	const [date, setDate] = useState(() =>
		transaction ? new Date(transaction.date) : noted ? new Date(noted.note.at) : new Date(),
	);
	/*
	 * ⚠️ `accountId` parte da `null` anche in creazione, e viene riempito quando
	 * i conti arrivano — non con un valore inventato. `account_id` è NOT NULL nel
	 * database: un default sbagliato scriverebbe il movimento sul conto
	 * sbagliato, in silenzio, che è peggio di un salvataggio bloccato per un
	 * istante. Il bottone resta disabilitato finché un conto non c'è davvero.
	 */
	const [accountId, setAccountId] = useState<string | null>(
		transaction?.account_id ?? null,
	);
	/*
	 * I conti non dipendono dal tipo di movimento, quindi si leggono una volta
	 * sola (e di nuovo solo con «Riprova»).
	 *
	 * ⚠️ Si leggono TUTTI, archiviati compresi: la scelta di cosa è proponibile
	 * avviene più in basso (`effectiveAccountList`). Filtrare nella query
	 * lascerebbe senza opzione il conto di un movimento esistente poi archiviato.
	 *
	 * ⚠️ Tre stati (#150): finché la lettura non è arrivata il form NON dice
	 * «Serve un conto», e una lettura fallita lo dice come tale. Vedi
	 * `useClientRows`.
	 */
	const accountRows = useAccountRows((rows) => {
		/*
		 * Il default per un movimento NUOVO: il conto che la pagina sotto sta
		 * guardando (#112), altrimenti il primo ATTIVO. In modifica `current`
		 * è già il conto del movimento, e il `??` lo lascia dov'è.
		 *
		 * ⚠️ Il conto guardato passa dallo stesso filtro `!archived` del
		 * ripiego: una pagina può guardare un conto archiviato (la sua storia
		 * resta consultabile), ma proporlo significherebbe suggerire di
		 * scriverci sopra. E deve essere fra i conti appena caricati, così un
		 * id che non è (più) dell'utente ricade sul primo attivo invece di
		 * lasciare il form senza conto. ⚠️ Per la home è l'UNICO controllo: la
		 * dichiara prima del suo `redirect`, per non farla arrivare dopo lo
		 * scheletro (#217).
		 *
		 * Letto con `getState()` e non sottoscritto: serve il valore al
		 * momento dell'arrivo, non un form che cambia conto da solo se la
		 * pagina sotto cambiasse mentre è aperto. Per questo la pagina deve
		 * dichiararlo PRIMA che il + diventi toccabile (#217).
		 */
		const viewed = useUIStore.getState().viewedAccountId;
		const proposed =
			rows.find((a) => a.id === viewed && !a.archived) ?? rows.find((a) => !a.archived);
		setAccountId((current) => current ?? proposed?.id ?? null);
	});
	const accountList = rowsOf(accountRows.load);
	/*
	 * ⚠️ La destinazione si ricorda PER TIPO, come la categoria (#122). Il form
	 * sopravvive al ritorno alla griglia dei tipi, e la destinazione OBBLIGATORIA
	 * di un trasferimento sarebbe passata intatta a un risparmio, dove è
	 * facoltativa: il denaro si sarebbe spostato su un conto che per quel
	 * risparmio nessuno aveva scelto.
	 */
	const [destinationByType, setDestinationByType] = useState<Record<string, string | null>>(
		() => (transaction ? { [transaction.type]: transaction.to_account_id ?? null } : {}),
	);
	/*
	 * Una destinazione uguale all'origine non è una destinazione
	 * (`transactions_dest_distinct_check`): si deriva qui invece di cancellarla
	 * quando l'origine cambia, perché con una voce per tipo la collisione può
	 * nascere anche su un tipo che non è quello a schermo.
	 */
	const storedDestination = destinationByType[selectedType.id] ?? null;
	const toAccountId = storedDestination === accountId ? null : storedDestination;
	const setToAccountId = (id: string | null) =>
		setDestinationByType((prev) => ({ ...prev, [selectedType.id]: id }));
	const [isDeleteConfirm, setIsDeleteConfirm] = useState(false);
	const [isSaving, setIsSaving] = useState(false);
	/*
	 * 29c, #281 (scheda §4.2) — la spunta del bottone: vera solo dopo una
	 * scrittura completamente riuscita. Resta accesa anche dopo il `finally`:
	 * il pannello si sta chiudendo, e tornare a «Salva» mostrerebbe la scritta
	 * per un attimo mentre il foglio scende.
	 */
	const [isDone, setIsDone] = useState(false);
	const saveStage: SaveStage = isDone ? "done" : isSaving ? "saving" : "idle";
	/*
	 * Durante l'attesa della spunta il pannello può chiudersi (X, velo, Esc,
	 * Indietro) e questo componente smontarsi. Un ref e non un AbortController:
	 * non c'è niente da interrompere, il timer dura 240 ms e basta; serve solo
	 * sapere, quando scade, se qualcuno c'è ancora. Si riaccende nell'effetto,
	 * perché in sviluppo React smonta e rimonta di prova.
	 */
	const mountedRef = useRef(true);
	useEffect(() => {
		mountedRef.current = true;
		return () => {
			mountedRef.current = false;
		};
	}, []);
	/*
	 * Il salvataggio o l'eliminazione rifiutati. Prima `if (result?.error)
	 * return` riaccendeva il bottone e basta: il testo di `contoError()` non
	 * arrivava mai all'utente, e una server action che SOLLEVA (#122) usciva dal
	 * `try/finally` senza dire niente.
	 */
	const [saveErrorState, setSaveErrorState] = useState<{ type: string; text: string } | null>(
		null,
	);
	/*
	 * L'errore vale per il TIPO con cui è nato: il form sopravvive al ritorno ai
	 * tipi, e "Conto non trovato" sotto un movimento ormai diverso descriverebbe
	 * un tentativo che non è quello a schermo.
	 */
	const saveError = saveErrorState?.type === selectedType.id ? saveErrorState.text : null;
	const setSaveError = (text: string | null) =>
		setSaveErrorState(text === null ? null : { type: selectedType.id, text });
	/*
	 * Le ricevute scelte prima che il movimento esista (Fase 22) vivono nel
	 * BROWSER finché non c'è un id a cui appenderle — e vivono dentro il picker,
	 * che è il loro unico proprietario.
	 *
	 * ⚠️ Qui c'era una copia derivata (`File[]` aggiornata da `onPendingChange`),
	 * e due proprietari per la stessa coda hanno prodotto un difetto vero:
	 * svuotando la copia dopo un caricamento fallito, il picker non lo sapeva e
	 * continuava a mostrare le miniature di file che nessuno avrebbe più
	 * caricato. Il form ora non tiene la coda: la CHIEDE.
	 */
	const pickerRef = useRef<AttachmentPickerHandle | null>(null);
	const [attachmentError, setAttachmentError] = useState<string | null>(null);
	/*
	 * #173 — la regola è salvata, ma il movimento già dovuto non è stato
	 * generato. Il pannello resta aperto per DIRLO (chiuso, l'annuncio arriva
	 * solo allo screen reader), e il bottone diventa «Chiudi»: «Crea
	 * ricorrenza» una seconda volta creerebbe una seconda regola.
	 */
	const [ruleSavedNotGenerated, setRuleSavedNotGenerated] = useState(false);
	/*
	 * issue #69 — questo form vive dentro il foglio `fixed` di
	 * `TransactionModal` (non `BottomSheetShell`: ha markup suo, vedi
	 * quel file), e il suo scroll è quindi lo stesso caso — un campo a
	 * fuoco (la descrizione) non finisce da solo sopra la tastiera.
	 * Vedi useScrollFocusedIntoView.
	 */
	const scrollRef = useRef<HTMLDivElement>(null);
	useScrollFocusedIntoView(scrollRef);
	/*
	 * La frase della ricevuta non allegata sta sotto la casella, dentro il form
	 * che scorre, e il bottone che l'ha provocata è nel fondo: su un form lungo
	 * resterebbe sotto la piega, e il tocco sembrerebbe non aver fatto niente.
	 * Le altre frasi stanno nel fondo, accanto al bottone, e non ne hanno bisogno.
	 */
	const attachmentErrorRef = useRef<HTMLParagraphElement>(null);
	useEffect(() => {
		if (attachmentError) {
			attachmentErrorRef.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
		}
	}, [attachmentError]);
	const { closeTransactionModal, notifyTransactionSaved, recurringDefault } =
		useUIStore();
	const router = useRouter();
	const ruleHintId = useId();
	const resumeHintId = useId();
	const [isRecurring, setIsRecurring] = useState(recurringDefault);
	const [frequency, setFrequency] = useState<Frequency>("mensile");

	/**
	 * Un trasferimento non ha categoria, un `risparmio` può avere una
	 * destinazione (Fase 20b).
	 *
	 * ⚠️ `isTransfer` è il punto in cui si rompe l'accoppiamento 1:1 fra tipo di
	 * transazione e tipo di categoria su cui questo form si è retto fino alla
	 * 20a. Non è una svista da sanare: è un CHECK del database
	 * (`transactions_transfer_category_check`), quindi mandare una categoria su
	 * un trasferimento non produce un dato strano, produce un errore.
	 */
	const isTransfer = selectedType.id === "trasferimento";
	/*
	 * ⚠️ La destinazione FACOLTATIVA su risparmio e investimento è ciò che rende
	 * il doppio conteggio impossibile invece che sconsigliato. Senza, mettere
	 * 200 € da parte sarebbe esprimibile due volte — un `risparmio` verso un
	 * obiettivo oppure un trasferimento verso il "Libretto" — e chi facesse
	 * entrambi vedrebbe uscire 400 € dal conto corrente.
	 */
	const canHaveDestination =
		isTransfer || selectedType.id === "risparmio" || selectedType.id === "investimento";

	/*
	 * Le categorie del tipo a schermo.
	 *
	 * Un trasferimento non ha categoria: la lettura non si fa proprio (`null`).
	 * `categories_type_check` non ammette `trasferimento`, quindi tornerebbe
	 * comunque vuota.
	 *
	 * ⚠️ La lettura porta la chiave per cui è stata chiesta: dopo un cambio di
	 * tipo il selettore torna a «Caricamento…» finché arriva l'elenco nuovo,
	 * invece di offrire per un istante le categorie dell'altro tipo. Due cambi
	 * ravvicinati (#122) non si scavalcano: la risposta di una chiave superata
	 * viene scartata. Vedi `useClientRows`.
	 */
	const categoryRows = useCategoryRows(isTransfer ? null : categoryKey);
	const categoryList = rowsOf(categoryRows.load);
	// Non solo di questo tipo: l'onboarding è rimasto a metà, e il campo vuoto da
	// solo non lo direbbe (#294).
	const noCategories = useNoCategoriesAtAll(categoryRows.load.status === "ready" && categoryList.length === 0);

	/*
	 * ⚠️ Le regole ricorrenti NON possono essere trasferimenti, e non basta
	 * ometterne il comando: `isRecurring` è uno stato che sopravvive al cambio di
	 * tipo — il form resta montato mentre si torna alla griglia dei tipi (#122;
	 * prima questo commento lo affermava e non era vero) — quindi chi accende
	 * "Ripeti" su una spesa e poi passa a trasferimento salverebbe una regola che
	 * `recurring_rules_type_check` rifiuta. La riga sotto rende quella
	 * combinazione inesprimibile invece che vietata — per il trasferimento e per
	 * il disinvestimento, i due tipi che il CHECK esclude (`canRepeat`). Lo
	 * stesso vale per un movimento che esiste già: "Salva" lo aggiorna, non crea
	 * una regola.
	 *
	 * E per una spesa annotata senza rete (#351): una regola non prende l'id
	 * dell'annotazione, e una conferma ripetuta ne creerebbe due.
	 */
	const repeatable = canRepeat(selectedType.id) && !noted;
	const recurring = isRecurring && repeatable && !exists;
	/*
	 * Le ricevute appartengono a un MOVIMENTO. Un trasferimento non ha scontrino;
	 * una regola ricorrente non è un movimento, e `createRecurringRule` non
	 * restituisce un id a cui appenderle: prima la foto scelta con "Ripeti"
	 * acceso spariva al salvataggio senza dirlo (#122). In entrambi i casi il
	 * picker resta montato ma nascosto (`hidden`), così tornando indietro le foto
	 * scelte ci sono ancora; e su un trasferimento, se ce ne sono in coda, lo
	 * dice (`hiddenNote`) — su una regola lo dice già la frase sotto.
	 */
	const receiptsOffered = !isTransfer && !recurring;

	/*
	 * Ciò che finisce davvero nel database, indipendentemente da cosa è rimasto
	 * negli stati dopo un cambio di tipo. I quattro CHECK della `20260815` non
	 * ammettono una categoria su un trasferimento né una destinazione su una
	 * spesa: derivare qui invece di sperare che gli stati siano coerenti è la
	 * differenza fra un form che non può sbagliare e uno che di solito non
	 * sbaglia.
	 */
	const effectiveCategoryId = isTransfer ? null : categoryId;
	const effectiveToAccountId = canHaveDestination ? toAccountId : null;

	// ⚠️ Il conto entra nella validità: `account_id` è NOT NULL, quindi senza un
	// conto il salvataggio fallirebbe comunque, ma dal database e con un
	// messaggio che parla di vincoli. Meglio un bottone spento.
	//
	// Per un trasferimento serve anche la destinazione, e diversa dall'origine:
	// sono i due CHECK `transactions_transfer_dest_check` e
	// `transactions_dest_distinct_check`.
	// L'importo arriva dal tastierino, già vincolato a due decimali e a
	// `DECIMAL(10,2)`: lo si legge con lo stesso parser dei fogli (issue #119).
	const parsedAmount = parseAmountInput(amount, locale, currency);
	const isValid =
		parsedAmount.status === "ok" &&
		parsedAmount.value > 0 &&
		accountId !== null &&
		(!isTransfer || (toAccountId !== null && toAccountId !== accountId));

	async function handleSave() {
		if (!isValid || isSaving || !accountId || parsedAmount.status !== "ok") return;
		setIsSaving(true);
		setIsDone(false);
		setSaveError(null);
		setAttachmentError(null);
		/*
		 * ⚠️ Che cosa è stato scritto, registrato nel `finally` (#122).
		 *
		 * Prima `setCreatedId` stava DOPO l'await dei caricamenti: se uno di
		 * questi sollevava un'eccezione invece di restituire `{ error }` — un corpo
		 * oltre `bodySizeLimit`, un guasto di `getClaims()` sul server — si usciva
		 * prima di registrare l'id, e il secondo "Salva" creava un altro
		 * movimento, ricaricando la ricevuta già passata. Il `finally` gira su
		 * ogni uscita: un movimento scritto non può più essere dimenticato.
		 *
		 * Perché non subito dopo il salvataggio: dare l'id al picker fa partire la
		 * sua rilettura degli allegati, che correrebbe contro i caricamenti appena
		 * cominciati e potrebbe sovrascriverli con un elenco vuoto. Finché i
		 * caricamenti girano il bottone è spento (`isSaving`), quindi nel frattempo
		 * un secondo "Salva" non può partire.
		 */
		let saved = false;
		let writtenId: string | null = null;
		try {
			const importo = parsedAmount.value;
			/*
			 * ⚠️ `effectiveId` e non `isEditing`: dopo una creazione riuscita il
			 * movimento ESISTE anche se il modale è ancora aperto (una ricevuta non
			 * caricata lo tiene lì). Continuare a guardare `isEditing` — che dipende
			 * dalla prop e non cambia mai — manderebbe il secondo tentativo di nuovo
			 * su `saveTransaction`, cioè un movimento duplicato a ogni riprova.
			 */
			const effectiveId = transaction?.id ?? createdId;
			const result = effectiveId
				? await updateTransaction(
						effectiveId,
						importo,
						selectedType.id,
						effectiveCategoryId,
						description,
						date.toISOString(),
						accountId,
						effectiveToAccountId,
					)
				: recurring
					? await createRecurringRule(
							importo,
							selectedType.id,
							effectiveCategoryId,
							description,
							date.toLocaleDateString("sv-SE"), // YYYY-MM-DD in locale, no shift UTC
							frequency,
							accountId,
							newId,
						)
					: await saveTransaction(
							importo,
							selectedType.id,
							effectiveCategoryId,
							description,
							date.toISOString(),
							accountId,
							effectiveToAccountId,
							newId,
							!!jotted,
						);

			if (result?.error) {
				setSaveError(result.error);
				return;
			}
			saved = true;
			// ⚠️ Dal telefono si toglie solo dopo il sì del server, e subito: a pannello chiuso l'app può non esserci più.
			jotted?.forget();

			// #173 — regola salvata, movimento già dovuto non scritto: il
			// pannello resta aperto con la frase e «Chiudi». Niente ricevute da
			// caricare (una regola non ne ha, `receiptsOffered`).
			if (!effectiveId && recurring && result && "notGenerated" in result && result.notGenerated) {
				setRuleSavedNotGenerated(true);
				notifyTransactionSaved();
				return;
			}

			/*
			 * Le ricevute scelte PRIMA del salvataggio si caricano adesso: solo ora
			 * esiste l'id a cui appenderle (Fase 22).
			 *
			 * ⚠️ Da questo momento il movimento ESISTE. Se un upload fallisce il
			 * modale resta aperto, e un secondo tocco su "Salva" deve AGGIORNARE
			 * quella riga, non crearne una seconda: è ciò che `createdId` ricorda,
			 * scritto nel `finally` qui sotto.
			 */
			writtenId = result && "id" in result ? (result as { id: string }).id : null;
			const targetId = transaction?.id ?? writtenId ?? createdId;

			const attachmentFailure =
				targetId && receiptsOffered
					? await pickerRef.current?.uploadPending(targetId)
					: null;

			if (attachmentFailure) {
				/*
				 * ⚠️ NON si chiude. Il movimento è salvato ma la ricevuta no, e
				 * chiudere lascerebbe l'utente convinto di avere una prova che non ha.
				 * Le ricevute non passate sono ancora in coda dentro il picker, che nel
				 * frattempo ha un id vero: il secondo "Salva" le riprende da lì, senza
				 * ricaricare quelle già andate a buon fine.
				 */
				setAttachmentError(attachmentFailure);
				return;
			}

			/*
			 * 29c, #281 — tutto è andato a buon fine: la spunta compare ora, non
			 * prima, e resta SAVE_CHECK_MS prima che il foglio si chiuda. I 240 ms
			 * valgono anche col movimento ridotto: sono un'attesa perché la spunta
			 * si veda, non un movimento. `isSaving` resta vero: nessun secondo
			 * salvataggio. `notifyTransactionSaved` sta DOPO l'attesa: aggiorna le
			 * liste e fa partire la goccia sulla riga nuova, che deve vedersi dopo
			 * che il foglio è sceso, non dietro di lui.
			 */
			/*
			 * ⚠️ Il modale deve sapere SUBITO che qualcosa è stato scritto, non nel
			 * `finally`: chiuso durante l'attesa della spunta, `handleClose` di
			 * `TransactionModal` non aggiornerebbe le liste, e il movimento salvato
			 * mancherebbe fino al ricaricamento (#122). Qui i caricamenti delle
			 * ricevute sono già finiti: la corsa col picker che il `finally` evita
			 * non c'è più. Il `finally` lo ripete, ed è innocuo.
			 */
			onWrite(writtenId);
			setIsDone(true);
			// #165 — il modale si chiude: l'esito lo dice l'annuncio. Con «Ripeti»
			// acceso su un movimento nuovo si è scritta una regola, non un movimento.
			// Prima dell'attesa: chiuso il pannello durante la spunta, la scrittura è
			// avvenuta lo stesso, e chi usa uno screen reader deve saperlo.
			announce(
				!effectiveId && recurring ? t.announce.recurringCreated : t.announce.transactionSaved,
			);
			await new Promise<void>((resolve) => setTimeout(resolve, SAVE_CHECK_MS));
			// Chiuso nel frattempo: non c'è più un modale da chiudere (se qualcosa era
			// scritto, `handleClose` di `TransactionModal` ha già aggiornato le liste).
			if (!mountedRef.current) return;
			// 29c — la riga scritta, nuova o corretta, riceverà la goccia. Una regola
			// non ha una riga da indicare: `targetId` è nullo.
			notifyTransactionSaved(targetId ?? undefined);
			closeTransactionModal();
		} catch (e) {
			/*
			 * Una server action che SOLLEVA invece di restituire `{ error }`: un 500,
			 * un deploy che ha cambiato l'id dell'azione. Una rete caduta no — con
			 * `useOffline` (Fase 25) resta in sospeso e riparte da sola.
			 *
			 * Se il movimento era già scritto, a fallire è stata una ricevuta: la
			 * frase lo dice, e le ricevute non passate restano in coda nel picker.
			 */
			logClientError("[movimento] salvataggio:", e);
			// Una spunta accesa resterebbe lì per sempre, col bottone senza comando.
			setIsDone(false);
			if (saved) setAttachmentError(t.attachments.errors.notSaved);
			else setSaveError(t.common.genericError);
		} finally {
			if (saved) onWrite(writtenId);
			setIsSaving(false);
		}
	}

	/*
	 * #222 — da un movimento generato alla SUA regola. Chiude il pannello e porta
	 * a `/impostazioni/ricorrenti`, dove il pannello della regola si apre da sé
	 * (`?regola=`): lì vivono già pausa, eliminazione e il controllo del conto
	 * archiviato, e non si impila una finestra sull'altra.
	 *
	 * ⚠️ `whenModalEntryGone()` prima di navigare: il pannello chiuso toglie la
	 * propria voce dalla cronologia con un `history.back()`, e il ritorno alla
	 * pagina sotto scarterebbe una navigazione già partita (#122).
	 */
	async function openRule(ruleId: string) {
		closeTransactionModal();
		await whenModalEntryGone();
		router.push(recurringRuleHref(ruleId));
	}

	// Come `openRule`: prima si chiude il pannello, poi si naviga.
	async function resumeOnboarding() {
		closeTransactionModal();
		await whenModalEntryGone();
		router.push(ONBOARDING_CATEGORIES);
	}

	async function handleDelete() {
		if (!transaction || isSaving) return;
		setIsSaving(true);
		setSaveError(null);
		try {
			const result = await deleteTransaction(transaction.id);
			if (result?.error) {
				setSaveError(result.error);
				return;
			}
			announce(t.announce.transactionDeleted);
			notifyTransactionSaved();
			closeTransactionModal();
		} catch (e) {
			logClientError("[movimento] eliminazione:", e);
			setSaveError(t.common.genericError);
		} finally {
			setIsSaving(false);
		}
	}

	/** Butta l'annotazione: niente è ancora un movimento, e il server non c'entra. */
	function handleForget() {
		if (!jotted || isSaving) return;
		if (!jotted.forget()) {
			setSaveError(t.trips.errors.deleteFailed);
			setIsDeleteConfirm(false);
			return;
		}
		announce(t.trips.offline.deleted);
		if (jotted.toList) jotted.toList();
		else closeTransactionModal();
	}

	// Solo ciò che il `Select` mostra: la categoria del movimento non si spaccia
	// per una riga intera di `categories`, con un `user_id` inventato (#157).
	const effectiveCategoryList: CategoryOptionSource[] =
		categoryList.length > 0
			? categoryList
			: isEditing && transaction.categories && transaction.category_id
				? [
						{
							id: transaction.category_id,
							name: transaction.categories.name,
							icon: transaction.categories.icon,
							color: transaction.categories.color,
						},
					]
				: [];

	const categoryOptions = buildCategoryOptions(effectiveCategoryList, undefined, 18);

	/*
	 * ⚠️ L'icona usa `accountColor`, che prende il colore CUSTOM del conto se c'è
	 * e ripiega su quello del tipo. Non si passa da `var(--color-${…})` come per
	 * le categorie: `accounts.color` contiene già una var() completa, mentre
	 * `categories.color` contiene il solo nome del token. Due colonne che si
	 * chiamano uguale e contengono cose diverse — vale la pena saperlo prima di
	 * unificarle.
	 */
	/*
	 * ⚠️ Un conto ARCHIVIATO collegato a una transazione esistente va aggiunto
	 * alle opzioni, o il campo appare vuoto.
	 *
	 * `loadAccounts` carica TUTTI i conti apposta e la selezione avviene qui:
	 * filtrando `archived = false` nella query, aprendo un vecchio movimento su
	 * un conto poi archiviato il `Select` non trovava l'opzione corrispondente e
	 * mostrava il segnaposto — un record CON un conto sembrava non averne, e
	 * l'utente veniva spinto a sceglierne un altro, spostando in silenzio un
	 * movimento storico. È lo stesso ripiego che `effectiveCategoryList` fa
	 * dodici righe più su per la categoria.
	 */
	const effectiveAccountList: Account[] = accountList.filter(
		(a) => !a.archived || a.id === accountId,
	);

	const toOption = (a: Account): Option => {
		const Icon = (a.type && ACCOUNT_TYPE_ICON[a.type]) || ACCOUNT_ICON_FALLBACK;
		const color = accountColor(a.type, a.color);
		return {
			value: a.id,
			label: a.name,
			// D16: l'icona di un conto ha il colore del conto.
			icon: <Icon size={18} strokeWidth={1.5} style={{ color }} />,
		};
	};

	const accountOptions: Option[] = effectiveAccountList.map(toOption);

	/*
	 * Le destinazioni proponibili.
	 *
	 * ⚠️ L'origine è esclusa, e non è cortesia: `transactions_dest_distinct_check`
	 * rifiuta un movimento verso se stesso. Toglierla dall'elenco è la forma
	 * corretta di quel vincolo per un umano — un'opzione che, scelta, produce un
	 * errore è un'opzione che non doveva esserci.
	 *
	 * ⚠️ Gli ARCHIVIATI restano fuori anche quando sono il valore corrente, al
	 * contrario dell'origine. La ragione è che le due colonne rispondono a domande
	 * diverse nel tempo: `account_id` racconta dove il movimento è AVVENUTO — un
	 * fatto storico che resta vero anche se il conto è stato chiuso — mentre
	 * scegliere una destinazione archiviata significa spedirci denaro adesso, in un
	 * conto che l'utente ha dichiarato di non usare più e che è escluso da "Saldo ·
	 * N conti attivi". Sarebbe denaro che sparisce da ogni numero mostrato.
	 */
	const destinationOptions: Option[] = accountList
		.filter((a) => a.id !== accountId && (!a.archived || a.id === toAccountId))
		.map(toOption);

	/*
	 * La voce "nessuna destinazione", solo dove la destinazione è facoltativa.
	 *
	 * ⚠️ Senza, la scelta sarebbe IRREVERSIBILE: `Select` non ha un comando per
	 * svuotarsi, quindi un risparmio a cui si assegna per sbaglio un conto non
	 * potrebbe più tornare senza. È lo stesso difetto già pagato nella Fase 19,
	 * quando il `DatePicker` custom aveva tolto lo svuotamento che
	 * `<input type="date">` aveva di serie.
	 */
	const destinationOptionsWithNone: Option[] = [
		{ value: "", label: t.transactions.form.noDestination, icon: null },
		...destinationOptions,
	];

	const ink = TIPO_INK[selectedType.id] ?? "var(--ink-kiri)";
	const typeLabel = t.transactionTypes[selectedType.id].label;
	const dateLabelId = useId();
	const noAccounts = accountRows.load.status === "ready" && effectiveAccountList.length === 0;

	return (
		<>
			<div
				ref={scrollRef}
				className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-5 pb-6 lg:px-7"
			>
				<div className="flex flex-col gap-4">
					{/*
						Il riepilogo (scheda §5): il tipo e la stessa cifra del tastierino,
						più piccola. Toccarlo riporta all'importo: in modifica il pannello
						si apre qui, e l'importo resta a un tocco (scheda §6).
					*/}
					<button
						type="button"
						onClick={onEditAmount}
						// Come la cifra a schermo: un importo non valido si dice com'è
						// scritto, mai come uno zero (vedi `AmountSummary`).
						aria-label={`${t.transactions.form.changeAmount}: ${typeLabel}, ${
							parsedAmount.status === "ok"
								? formatMoney(parsedAmount.value, { locale, currency, decimals: 2 })
								: `${currencySymbol(currency, locale)} ${amount || "0"}`
						}`}
						className="self-center mb-1 px-3 py-1 rounded-inner flex flex-col items-center gap-0.5 cursor-pointer active:bg-selected focus-visible:outline-2 focus-visible:outline-foreground"
					>
						<span className="text-caption" style={{ color: ink }}>
							{typeLabel}
						</span>
						<AmountSummary amount={amount} currency={currency} symbol={currencySymbol(currency, locale)} />
					</button>
					{foreign && (
						<p className="-mt-2 mb-1 text-note text-center text-muted text-balance">
							{fill(t.trips.offline.foreignHint, { amount: foreign, currency: currencyPlural(currency, locale) })}
						</p>
					)}

					{/*
						Categoria — assente sui trasferimenti, dove il posto lo prendono i
						due conti: «che cosa» e «da dove» sono due domande vicine, e un
						trasferimento la prima non se la pone.
						`load` (#150): la categoria è facoltativa, quindi una lettura
						fallita non spegne il salvataggio, ma va detta.
					*/}
					{!isTransfer && (
						<SelectField
							label={t.transactions.form.category}
							options={categoryOptions}
							selected={categoryId ?? ""}
							onChange={(val) => setCategoryId(val)}
							load={optionsLoad(categoryRows, t.categories.loadError)}
						/>
					)}
					{!isTransfer && noCategories && (
						<div className="flex flex-col">
							<p id={resumeHintId} className="text-note text-muted">
								{t.onboarding.category.resumeText}
							</p>
							<TextAction
								onClick={resumeOnboarding}
								disabled={isSaving}
								describedBy={resumeHintId}
								className="self-start"
							>
								{t.onboarding.category.resumeAction}
							</TextAction>
						</div>
					)}

					{/*
						⚠️ `fieldLabel` («Conto»), NON il titolo della pagina («Conti»): il
						campo compone «Seleziona {etichetta}», e «Seleziona conti» su una
						scelta singola è la trappola della Fase 19. Su un trasferimento
						«Conto di partenza»: accanto a «Conto di arrivo», «Conto» da solo
						non direbbe quale dei due.
					*/}
					<SelectField
						label={isTransfer ? t.transactions.form.fromAccount : t.accounts.fieldLabel}
						options={accountOptions}
						selected={accountId ?? ""}
						// Una destinazione ora identica all'origine sparisce da sé: vedi
						// `toAccountId`, che la deriva.
						onChange={(val) => setAccountId(val)}
						load={optionsLoad(accountRows, t.accounts.loadError)}
					/>

					{/*
						La destinazione: obbligatoria sui trasferimenti, facoltativa su
						risparmi e investimenti («Sposta su un conto»), assente altrove.

						⚠️ La frase sotto c'è solo dove è FACOLTATIVA, ed è lì che serve:
						senza, l'utente registrerebbe il risparmio E il trasferimento, il
						doppio conteggio che la 20b esiste per rendere impossibile.
					*/}
					{canHaveDestination && (
						<SelectField
							label={isTransfer ? t.transactions.form.toAccount : t.transactions.form.moveTo}
							options={isTransfer ? destinationOptions : destinationOptionsWithNone}
							selected={toAccountId ?? ""}
							onChange={(val) => setToAccountId(val || null)}
							// Le stesse righe dell'origine: la frase d'errore la dice già
							// quel campo, qui basta «Non disponibile».
							load={optionsLoad(accountRows, null)}
							hint={isTransfer ? undefined : t.transactions.form.destinationHint}
						/>
					)}

					<div>
						<Field
							label={t.transactions.form.description}
							placeholder={t.transactions.form.descriptionPlaceholder}
							value={description ?? ""}
							// #220 — si ferma a 255 caratteri contati come li conta
							// Postgres, non con `maxLength` (unità UTF-16): vedi lib/notes.
							onChange={(e) => {
								const typed = e.target.value;
								setDescription((prev) => limitNotesInput(prev ?? "", typed));
							}}
						/>
						{/* Compare solo vicino al limite. */}
						<NotesCounter value={description ?? ""} />
					</div>

					{/* La data: il selettore dell'app, non il calendario del browser
					    (Fase 19), nella forma dei campi. */}
					<div className="flex flex-col gap-2">
						<span id={dateLabelId} className="text-note font-medium text-foreground">
							{t.transactions.form.date}
						</span>
						<DatePicker
							variant="field"
							labelledBy={dateLabelId}
							value={date.toLocaleDateString("sv-SE")}
							// Mezzogiorno, non mezzanotte: attorno al cambio dell'ora legale
							// una data costruita a mezzanotte può ricadere nel giorno prima.
							onChange={(iso) => setDate(new Date(`${iso}T12:00:00`))}
						/>
					</div>

					{/*
						Ripeti — solo per un movimento nuovo, e solo per i tipi che una
						regola può avere (`canRepeat()`, lo specchio di
						`recurring_rules_type_check`: né trasferimento né disinvestimento).
						Offrirlo e poi far fallire il salvataggio sarebbe peggio che non
						offrirlo.

						**[cambia]** della 30d: niente più l'etichetta «Ricorrenti» sopra
						un solo interruttore; la riga si spiega da sé. Tutta la riga è
						l'interruttore (`role="switch"`), e dentro c'è il solo disegno:
						un interruttore dentro un bottone sarebbe un comando nel comando.
						Acceso, il binario è l'accento del tipo e il pomello `--on-accent`.
					*/}
					{!exists && repeatable && (
						<>
							<button
								type="button"
								role="switch"
								aria-checked={isRecurring}
								onClick={() => setIsRecurring((v) => !v)}
								className="field-ring h-13 pl-4 pr-3 rounded-inner bg-field flex items-center gap-3 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
							>
								<Repeat size={18} strokeWidth={1.5} aria-hidden className="text-muted shrink-0" />
								<span className="flex-1 text-body text-foreground">{t.transactions.form.repeat}</span>
								<SwitchVisual checked={isRecurring} on={{ track: selectedType.color, knob: "var(--on-accent)" }} />
							</button>
							{isRecurring && <FrequencySelector variant="segmented" value={frequency} onChange={setFrequency} color={selectedType.color} />}
						</>
					)}

					{/*
						Le ricevute (Fase 22), anche in CREAZIONE: la foto scelta prima di
						salvare resta nel browser e si carica subito dopo, nello stesso
						gesto. Il caso vero è fotografare lo scontrino mentre si registra
						la spesa.

						Né su un trasferimento (non c'è uno scontrino per aver spostato
						denaro fra due conti propri) né con Ripeti acceso (una regola non
						è un movimento): vedi `receiptsOffered`. Montato ma nascosto su un
						trasferimento IN CREAZIONE, così chi ci passa per sbaglio e torna a
						una spesa ritrova le foto scelte (#122); su uno esistente no.
					*/}
					{(!isTransfer || !isEditing) && (
						<>
							<AttachmentPicker
								transactionId={transaction?.id ?? createdId}
								ref={pickerRef}
								onWrite={() => onWrite()}
								hidden={!receiptsOffered}
								hiddenNote={isTransfer ? t.transactions.form.receiptsNotOnTransfer : null}
							/>
							{recurring && <p className="text-note text-muted">{t.transactions.form.receiptsNotOnRule}</p>}
							{attachmentError && (
								<p ref={attachmentErrorRef} role="alert" className="text-note text-aka-ink">
									{attachmentError}
								</p>
							)}
						</>
					)}

					{/*
						#222 — un movimento generato da una regola porta alla regola, in
						fondo ai dettagli (scheda §5). Senza regola (eliminata: la FK
						annulla `recurring_rule_id`) non c'è. Il nome del tipo non dice che
						il movimento viene da una regola: lo dice questa azione, e la frase
						sotto dice che la regola scrive solo i movimenti futuri.
					*/}
					{transaction?.recurring_rule_id && (
						<div className="flex flex-col">
							<TextAction
								onClick={() => openRule(transaction.recurring_rule_id!)}
								disabled={isSaving}
								// La frase sotto è parte del gesto: lo screen reader la legge col bottone.
								describedBy={ruleHintId}
								className="self-start"
							>
								{t.transactions.form.editRule}
							</TextAction>
							<p id={ruleHintId} className="text-note text-muted">
								{t.transactions.form.editRuleHint}
							</p>
						</div>
					)}
				</div>
			</div>

			<WizardFooter>
				{/*
					⚠️ Senza conti il bottone resta spento PER SEMPRE, e senza questa
					frase non lo dice nessuno (chi non ha una riga in `accounts`). Solo a
					lettura ARRIVATA (#150): mentre i conti arrivano la lista è vuota
					anche per chi li ha. E solo se non resta un conto su cui scrivere: in
					modifica un movimento su un conto archiviato il suo conto ce l'ha.
				*/}
				{noAccounts && <p className="text-note text-center text-aka-ink">{t.accounts.errors.none}</p>}

				{saveError && (
					<p role="alert" className="text-note text-center text-aka-ink">
						{saveError}
					</p>
				)}

				{/*
					#173 — kin, non aka: non è un errore, la regola è salvata. Il rosso
					direbbe «non è successo niente», che è falso. `role="status"`: il
					pannello resta aperto, e la frase la legge anche lo screen reader.
				*/}
				{ruleSavedNotGenerated && (
					<p role="status" className="text-note text-center text-kin-ink">
						{t.transactions.form.ruleSavedNotGenerated}
					</p>
				)}

				{ruleSavedNotGenerated ? (
					// #173 — la regola esiste: l'unico gesto rimasto è chiudere.
					<Button onClick={closeTransactionModal} className="w-full">
						{t.common.close}
					</Button>
				) : (isEditing || jotted) && isDeleteConfirm ? (
					/*
						La conferma, nello stesso posto (scheda §5): «Annulla» secondario e
						«Elimina movimento» pieno aka, l'unico bottone pieno rosso dell'app.
					*/
					<ConfirmActions>
						<Button variant="secondary" onClick={() => setIsDeleteConfirm(false)} className="flex-1 whitespace-nowrap">
							{t.common.cancel}
						</Button>
						<Button variant="danger" onClick={jotted ? handleForget : handleDelete} disabled={isSaving} className="flex-1 whitespace-nowrap">
							{isSaving ? t.common.deleting : jotted ? t.trips.offline.delete : t.transactions.form.delete}
						</Button>
					</ConfirmActions>
				) : isEditing ? (
					/*
						«Elimina» è un'azione di testo nell'inchiostro aka, a sinistra
						(scheda §5): un secondo bottone pieno accanto a «Salva modifiche»
						farebbe due principali. Il primo tocco chiede conferma.
					*/
					<div className="flex items-center gap-3">
						<button
							type="button"
							onClick={() => setIsDeleteConfirm(true)}
							disabled={isSaving}
							className="h-13 lg:h-11 px-3 -ml-3 rounded-full text-body font-medium text-aka-ink cursor-pointer disabled:opacity-50 active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
						>
							{t.common.delete}
						</button>
						<SaveButton
							stage={saveStage}
							label={t.transactions.form.saveChanges}
							savingLabel={t.common.saving}
							onClick={handleSave}
							disabled={!isValid}
							className="flex-1"
						/>
					</div>
				) : (
					<SaveButton
						stage={saveStage}
						/* `exists` e non `isEditing`: creato il movimento, «Salva» lo aggiorna. */
						label={
							exists
								? t.transactions.form.saveChanges
								: recurring
									? t.transactions.form.createRecurring
									: t.transactions.form.save
						}
						savingLabel={t.common.saving}
						onClick={handleSave}
						disabled={!isValid}
						className="w-full"
					/>
				)}
				{/* Sotto «Salva», con le parole intere: ciò che se ne va non è un movimento (com'è nel viaggio, `EntryFooter`). */}
				{jotted && !isDeleteConfirm && (
					<button
						type="button"
						onClick={() => setIsDeleteConfirm(true)}
						disabled={isSaving}
						className="self-center min-h-11 -mt-1 px-3 rounded-full text-body font-medium text-aka-ink cursor-pointer disabled:opacity-50 active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
					>
						{t.trips.offline.delete}
					</button>
				)}
			</WizardFooter>
		</>
	);
}
