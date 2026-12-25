"use client";

import { useState, useCallback, useRef } from "react";
import { useUIStore } from "@/store/useUIStore";
import { TRANSACTION_TYPES } from "@/types";
import { TIPO_INK, TYPE_GROUPS } from "@/lib/transaction-utils";
import TransactionForm from "./TransactionForm";
import Button from "./Button";
import { StoneGroup } from "./Surface";
import { AmountKeypad, AmountTyped, QuickAmounts } from "./AmountPad";
import { useI18n } from "@/components/features/I18nProvider";
import StepSheet, { useSteps, WizardFooter } from "./StepSheet";
import type { StepId } from "./step-motion";
import { currencySymbol, fill, formatMoney } from "@/lib/i18n/format";
import { todayLocalISO } from "@/lib/dates";
import { noteWhen } from "@/lib/offline-notes";
import { formatOriginal } from "@/lib/trip-money";
import {
	amountErrorMessage,
	applyAmountKey,
	formatAmountInput,
	parseAmountInput,
} from "@/lib/amount";

/*
 * issue #86 — importi rapidi a valori fissi: non dipendono dal tipo di
 * movimento, altrimenti servirebbe una tabella di taglie per sette tipi senza
 * un criterio ovvio. Toccarne uno SOSTITUISCE l'importo, non lo somma: è una
 * scorciatoia per l'importo intero, non un secondo modo di scrivere le cifre.
 * (La scheda della 30d dice «somma», senza segnarlo come un cambio: resta la
 * scelta della #86, vedi `fase-30d-pannello`.)
 */
const QUICK_AMOUNTS = [5, 10, 20, 50, 100];

/**
 * ⚠️ Diviso in due, e il guscio esiste solo per decidere il MONTAGGIO.
 *
 * Questo componente lo rende il layout di `(main)`, quindi non c'è un genitore
 * che possa montarlo e smontarlo come fanno gli altri pannelli. Il guscio legge
 * lo store e monta il contenuto solo da aperto; la `key` distingue «modifica
 * questo movimento» da «nuovo» e da «annotato» (#351), così passando dall'uno
 * all'altro React rimonta invece di riusare lo stato.
 */
export default function TransactionModal() {
	const { isTransactionModalOpen, editingTransaction, notedMovement } = useUIStore();

	if (!isTransactionModalOpen) return null;

	return <TransactionModalContent key={editingTransaction?.id ?? notedMovement?.note.id ?? "new"} />;
}

function TransactionModalContent() {
	const {
		selectedTransactionType,
		editingTransaction,
		notedMovement,
		closeTransactionModal,
		setTransactionType,
		notifyTransactionSaved,
	} = useUIStore();
	const { t, locale, currency } = useI18n();

	/*
	 * Tre passi (#86): il tipo, l'importo col tastierino (che occupa il pannello
	 * da solo, così la cifra resta visibile mentre la si scrive), i dettagli.
	 *
	 * **[cambia cosa fa] della 30d**: un movimento esistente si apre sui
	 * DETTAGLI, non sul tastierino. Correggere è quasi sempre la categoria, la
	 * data o la nota, e prima per arrivarci si attraversava l'importo
	 * (ricognizione B6). L'importo resta a un tocco, sul riepilogo in cima.
	 */
	/*
	 * Tranne quando l'importo del movimento non si può salvare così com'è (i
	 * centesimi riaperti in yen, #171): allora si apre sull'importo, che dice
	 * perché e come correggerlo. Sui dettagli «Salva» sarebbe spento senza una
	 * ragione a schermo.
	 */
	const { step, goTo, carrierRef } = useSteps(() => {
		// Una spesa annotata senza rete (#351) è già scritta: si parte dai dettagli.
		if (notedMovement) return "form";
		if (!editingTransaction) return "type";
		const initial = parseAmountInput(formatAmountInput(editingTransaction.amount, locale), locale, currency);
		return initial.status === "ok" ? "form" : "amount";
	});
	/*
	 * ⚠️ Il form, una volta raggiunto, RESTA MONTATO (#122) e si nasconde negli
	 * altri passi. Smontarlo a ogni «indietro» perdeva categoria, conto, nota,
	 * data, «Ripeti», le foto in coda, e l'id del movimento appena creato
	 * (indietro → Continua → Salva dopo una ricevuta fallita ne scriveva un
	 * secondo). Il modale intero continua a montarsi e smontarsi: i passi sono
	 * pagine dello stesso modulo.
	 */
	const [formReached, setFormReached] = useState(!!editingTransaction || !!notedMovement);
	/**
	 * L'id del movimento creato da QUESTO modale, ancora aperto perché una
	 * ricevuta non è passata. Un secondo «Salva» deve aggiornare quella riga,
	 * non crearne un'altra — e il tipo, da qui, è fissato come in modifica.
	 */
	const [createdId, setCreatedId] = useState<string | null>(null);
	/*
	 * Qualcosa è stato scritto (movimento o ricevuta) senza che il gesto sia
	 * finito. Un ref e non uno stato: lo legge solo la chiusura, non il render.
	 */
	const wroteRef = useRef(false);
	function handleWrite(id?: string | null) {
		wroteRef.current = true;
		if (id) setCreatedId(id);
	}

	/** Il tipo è fissato: il movimento esiste, aperto in modifica o già creato qui. */
	const typeFixed = !!editingTransaction || createdId !== null;

	/** L'annotazione ancora da salvare: creato il movimento, è un movimento come gli altri. */
	const noted = createdId === null ? notedMovement : null;
	/*
	 * ⚠️ Un'annotazione in un'altra valuta (di un viaggio nel frattempo chiuso) non dà il suo
	 * importo: Seichi non converte, e «1200» yen sarebbero 1200 euro. Si dice cos'era, e lo scrive
	 * chi sa quanto gli è costata.
	 */
	const foreign =
		noted && noted.note.currency !== currency ? formatOriginal(noted.note.amount, noted.note.currency, locale) : null;
	// Il pannello si monta solo nel browser: l'oggi è quello di chi scrive.
	const [today] = useState(todayLocalISO);

	// Vive qui e non in TransactionForm: il passo dell'importo lo legge e lo
	// scrive prima che il form esista.
	const [amount, setAmount] = useState(() => {
		const written = editingTransaction?.amount ?? (foreign === null ? notedMovement?.note.amount : undefined);
		return written === undefined ? "" : formatAmountInput(written, locale);
	});
	/*
	 * Riferimento stabile: lo richiama anche la tastiera fisica, da un effetto.
	 * ⚠️ Le regole stanno in `applyAmountKey` (#119): il tastierino è un campo
	 * VINCOLATO, e la terza cifra decimale o la nona intera non entrano.
	 */
	const handleAmountKey = useCallback(
		(key: string) => setAmount((prev) => applyAmountKey(prev, key, locale, currency)),
		[locale, currency],
	);
	const parsedAmount = parseAmountInput(amount, locale, currency);
	const amountValid = parsedAmount.status === "ok" && parsedAmount.value > 0;
	/*
	 * Un importo che il tastierino non può produrre ma che può ARRIVARE (#171): un
	 * movimento con i centesimi aperto dopo il passaggio allo yen. «Continua»
	 * resta spento, e la frase dice perché e cosa fare.
	 */
	const amountProblem = amountErrorMessage(parsedAmount, t, locale, currency);

	const selectedType = editingTransaction
		? TRANSACTION_TYPES.find((type) => type.id === editingTransaction.type) ?? TRANSACTION_TYPES[0]
		: TRANSACTION_TYPES.find((type) => type.id === selectedTransactionType);
	const typeInk = selectedType ? (TIPO_INK[selectedType.id] ?? "var(--ink-kiri)") : undefined;

	function handleTypeSelect(id: string) {
		setTransactionType(id);
		goTo("amount");
	}

	function continueToForm() {
		setFormReached(true);
		goTo("form");
	}

	/*
	 * Indietro: dall'importo al tipo, se il tipo si può ancora cambiare,
	 * altrimenti ai dettagli (un movimento esistente arriva all'importo dal
	 * riepilogo, e ci torna); dai dettagli all'importo, solo per un movimento
	 * nuovo. In modifica i dettagli sono il primo passo, e non hanno «indietro».
	 */
	const backTo: StepId | null =
		step === "amount" ? (typeFixed ? "form" : "type") : step === "form" && !editingTransaction ? "amount" : null;
	// Arrivati dall'elenco delle annotazioni, dai dettagli si torna là (#351); l'importo resta sul riepilogo.
	const back = (step === "form" && noted?.toList) || (backTo ? () => goTo(backTo) : undefined);

	// ⚠️ Se qualcosa è stato scritto, chiudere lo DICE alle liste (#122): dopo un
	// salvataggio riuscito con una ricevuta fallita il movimento esiste, e
	// chiudere con la X lo lasciava fuori dalle liste fino al ricaricamento.
	function handleClose() {
		if (wroteRef.current) notifyTransactionSaved();
		closeTransactionModal();
	}

	return (
		<StepSheet
			onClose={handleClose}
			onBack={back}
			title={editingTransaction ? t.transactions.modalEdit : t.transactions.modalNew}
			// Sopra il titolo, al passo dell'importo, il tipo scelto nell'inchiostro
			// del tipo: l'unico punto di colore del passo.
			caption={
				step === "amount" && selectedType ? (
					<span className="text-caption" style={{ color: typeInk }}>
						{t.transactionTypes[selectedType.id].label}
					</span>
				) : undefined
			}
			subtitle={
				step === "type"
					? t.transactions.modalTypeQuestion
					: step === "form" && noted
						? fill(t.trips.offline.movementNotedAt, noteWhen(noted.note.at, today, locale))
						: undefined
			}
			carrierRef={carrierRef}
		>
			{(titleId) => (
				<>
				{/*
					Passo 1, il tipo (scheda §3): sette righe in tre gruppi di pietra,
					con i nomi della home. Prima erano sette card alte 180 in una
					griglia, ognuna con una freccia anche se tutta la card era il
					bottone. Nessuna freccia: la riga si usa sul posto (D17).
				*/}
				{step === "type" && (
					<div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-5 pt-2 pb-8 lg:px-7">
						<div className="flex flex-col gap-6">
							{TYPE_GROUPS.map((group) => (
								<section key={group.key} aria-labelledby={`${titleId}-${group.key}`}>
									<h3 id={`${titleId}-${group.key}`} className="mb-2 text-note font-medium text-muted">
										{t.transactions.typeGroups[group.key]}
									</h3>
									<StoneGroup>
										{group.types.map((id) => {
											const type = TRANSACTION_TYPES.find((x) => x.id === id);
											if (!type) return null;
											const Icon = type.icon;
											return (
												<button
													key={id}
													type="button"
													onClick={() => handleTypeSelect(id)}
													className="w-full min-h-16 px-5 py-3 flex items-center gap-3.5 text-left cursor-pointer active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
												>
													{/* L'icona al tratto, nel colore del tipo, senza pastiglia (D13). */}
													<Icon size={22} strokeWidth={1.5} aria-hidden className="shrink-0" style={{ color: type.color }} />
													<span className="flex-1 min-w-0 flex flex-col">
														<span className="text-body font-medium text-foreground">
															{t.transactionTypes[id].label}
														</span>
														<span className="text-note text-muted">{t.transactionTypes[id].description}</span>
													</span>
												</button>
											);
										})}
									</StoneGroup>
								</section>
							))}
						</div>
					</div>
				)}

				{/* Passo 2, l'importo (scheda §4). */}
				{step === "amount" && selectedType && (
					<>
						<div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none flex flex-col px-5 lg:px-7">
							<div className="flex-1 min-h-35 flex flex-col items-center justify-center gap-1">
								<span className="text-note text-muted">
									{foreign ? fill(t.trips.offline.foreign, { amount: foreign }) : t.transactions.form.amount}
								</span>
								<AmountTyped amount={amount} symbol={currencySymbol(currency, locale)} />
								{amountProblem && (
									<p role="alert" className="px-4 text-center text-note text-aka-ink">
										{amountProblem}
									</p>
								)}
							</div>

							<QuickAmounts
								values={QUICK_AMOUNTS}
								label={(v) => formatMoney(v, { locale, currency })}
								onPick={(v) => setAmount(String(v))}
							/>

							<AmountKeypad currency={currency} onKey={handleAmountKey} />
						</div>

						<WizardFooter>
							<Button onClick={continueToForm} disabled={!amountValid} className="w-full">
								<span>{t.common.continue}</span>
							</Button>
						</WizardFooter>
					</>
				)}

				{/*
					Passo 3, i dettagli: montato dal primo arrivo in poi, nascosto negli
					altri passi (vedi `formReached`). `contents`: il form porta il suo
					contenuto che scorre e il suo fondo, figli diretti del pannello.
				*/}
				{formReached && selectedType && (
					<div className={step === "form" ? "contents" : "hidden"}>
						<TransactionForm
							selectedType={selectedType}
							transaction={editingTransaction ?? undefined}
							noted={notedMovement ?? undefined}
							foreign={foreign}
							amount={amount}
							createdId={createdId}
							onWrite={handleWrite}
							onEditAmount={() => goTo("amount")}
						/>
					</div>
				)}
				</>
			)}
		</StepSheet>
	);
}
