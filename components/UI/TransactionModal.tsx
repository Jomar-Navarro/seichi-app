"use client";

import { ChevronLeft, X, Delete } from "lucide-react";
import { useState, useEffect, useCallback, useRef, useLayoutEffect } from "react";
import { useUIStore } from "@/store/useUIStore";
import { TRANSACTION_TYPES } from "@/types";
import { TIPO_INK, TYPE_GROUPS } from "@/lib/transaction-utils";
import TransactionForm, { WizardFooter } from "./TransactionForm";
import Button from "./Button";
import { StoneGroup } from "./Surface";
import { useI18n } from "@/components/features/I18nProvider";
import { useDialog } from "./useDialog";
import { useSheetMotion } from "./useSheetMotion";
import { InSheetLayer } from "./SheetLayer";
import { enterStep, leaveStep, type StepChange } from "./step-motion";
import { playAmountMotion, type AmountLayout } from "./amount-motion";
import { currencyDecimals, currencySymbol, formatMoney } from "@/lib/i18n/format";
import {
	amountErrorMessage,
	applyAmountKey,
	decimalSeparator,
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
 * Oltre queste cifre intere la cifra del tastierino passa alla misura del
 * riepilogo: con il tetto di `DECIMAL(10,2)` «99999999,99» è un importo valido,
 * e a 76 px uscirebbe dai due bordi di un telefono da 414 (era il difetto del
 * `text-8xl` della #119). Due misure della scala, non una quinta inventata.
 */
const BIG_AMOUNT_MAX_DIGITS = 5;

/**
 * ⚠️ Diviso in due, e il guscio esiste solo per decidere il MONTAGGIO.
 *
 * Questo componente lo rende il layout di `(main)`, quindi non c'è un genitore
 * che possa montarlo e smontarlo come fanno gli altri pannelli. Il guscio legge
 * lo store e monta il contenuto solo da aperto; la `key` distingue «modifica
 * questo movimento» da «nuovo», così passando dall'uno all'altro React rimonta
 * invece di riusare lo stato.
 */
export default function TransactionModal() {
	const { isTransactionModalOpen, editingTransaction } = useUIStore();

	if (!isTransactionModalOpen) return null;

	return <TransactionModalContent key={editingTransaction?.id ?? "new"} />;
}

type Step = "type" | "amount" | "form";

function TransactionModalContent() {
	const {
		selectedTransactionType,
		editingTransaction,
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
	const [step, setStep] = useState<Step>(() => {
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
	const [formReached, setFormReached] = useState(!!editingTransaction);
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

	// Vive qui e non in TransactionForm: il passo dell'importo lo legge e lo
	// scrive prima che il form esista.
	const [amount, setAmount] = useState(() =>
		editingTransaction ? formatAmountInput(editingTransaction.amount, locale) : "",
	);
	/*
	 * ⚠️ `"sep"` e non `","`: il tasto mostra il separatore decimale della lingua
	 * dell'app, la virgola in italiano e il punto in inglese.
	 */
	const AMOUNT_KEYS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "sep", "0", "⌫"];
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

	/*
	 * La tastiera FISICA scrive l'importo quanto il tastierino (28d), ma solo al
	 * passo dell'importo: nei dettagli ci sono campi di testo veri, e un
	 * ascoltatore sempre acceso ruberebbe le cifre scritte lì. Su `window`: il
	 * passo non ha un `<input>` con cui entrare in conflitto.
	 */
	useEffect(() => {
		if (step !== "amount") return;
		function handlePhysicalKey(e: KeyboardEvent) {
			// Le scorciatoie del browser (Ctrl/Cmd/Alt+cifra) passano.
			if (e.ctrlKey || e.metaKey || e.altKey) return;
			if (e.key >= "0" && e.key <= "9") {
				e.preventDefault();
				handleAmountKey(e.key);
			} else if (e.key === "," || e.key === ".") {
				// Entrambi, in entrambe le lingue: il tasto decimale del tastierino
				// numerico scrive l'uno o l'altro secondo il layout. Le migliaia qui
				// non esistono.
				e.preventDefault();
				handleAmountKey("sep");
			} else if (e.key === "Backspace") {
				// Senza, Backspace senza un campo a fuoco naviga indietro (Firefox).
				e.preventDefault();
				handleAmountKey("⌫");
			}
		}
		window.addEventListener("keydown", handlePhysicalKey);
		return () => window.removeEventListener("keydown", handlePhysicalKey);
	}, [step, handleAmountKey]);

	// La pagina dietro non scorre. Montaggio e smontaggio sono apertura e
	// chiusura, quindi il ripristino è un normale cleanup.
	useEffect(() => {
		const prev = document.body.style.overflow;
		document.body.style.overflow = "hidden";
		return () => {
			document.body.style.overflow = prev;
		};
	}, []);

	const selectedType = editingTransaction
		? TRANSACTION_TYPES.find((type) => type.id === editingTransaction.type) ?? TRANSACTION_TYPES[0]
		: TRANSACTION_TYPES.find((type) => type.id === selectedTransactionType);
	const typeInk = selectedType ? (TIPO_INK[selectedType.id] ?? "var(--ink-kiri)") : undefined;

	/*
	 * Il cambio di passo (29c, #281, scheda §4.5). `leaveStep` va PRIMA di
	 * `setStep`, quando il passo che se ne va è ancora nella pagina: ne fa la copia
	 * che esce e misura l'importo. `enterStep` gira dopo, nel layout effect.
	 * Nessuna animazione ritarda lo stato.
	 */
	const stepChange = useRef<StepChange | null>(null);
	function goTo(next: Step) {
		if (next === step) return;
		const dialog = carrierRef.current?.firstElementChild;
		if (dialog instanceof HTMLElement) stepChange.current = leaveStep(dialog, step, next);
		setStep(next);
	}
	useLayoutEffect(() => {
		const change = stepChange.current;
		stepChange.current = null;
		const dialog = carrierRef.current?.firstElementChild;
		// All'apertura non c'è un cambio: il foglio sta già salendo.
		if (change && dialog instanceof HTMLElement) enterStep(dialog, change);
	}, [step]);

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
	const backTo: Step | null =
		step === "amount" ? (typeFixed ? "form" : "type") : step === "form" && !editingTransaction ? "amount" : null;

	// ⚠️ Se qualcosa è stato scritto, chiudere lo DICE alle liste (#122): dopo un
	// salvataggio riuscito con una ricevuta fallita il movimento esiste, e
	// chiudere con la X lo lasciava fuori dalle liste fino al ricaricamento.
	function handleClose() {
		if (wroteRef.current) notifyTransactionSaved();
		closeTransactionModal();
	}

	// #165 — ruolo, nome dal titolo, fuoco, sfondo inerte, Esc, e la voce nella
	// cronologia (#86, #214). Vedi useDialog. La tastiera fisica del passo
	// dell'importo non tocca Esc, che arriva qui.
	const { rootRef, dialogProps, titleId } = useDialog(handleClose);

	// #280 — sale, si prende col dito, e una sua copia esce. Vedi useSheetMotion.
	const carrierRef = useRef<HTMLDivElement>(null);
	const scrimRef = useRef<HTMLDivElement>(null);
	const { grab } = useSheetMotion({ kind: "sheet", rootRef, carrierRef, scrimRef, onClose: handleClose });

	return (
		<InSheetLayer>
			<div ref={rootRef} className="fixed inset-0 z-50 flex items-end lg:items-center lg:justify-center lg:p-6">
				{/* La pagina sotto, velata (v2 §8, pannelli). #280: sul telefono il velo
				    sfuma mentre il foglio sale e la pagina arretra, senza sfocatura, che si
				    ricalcolerebbe a ogni fotogramma. */}
				<div ref={scrimRef} className="absolute inset-0 bg-black/30 lg:backdrop-blur-[2px]" onClick={handleClose} />

				{/*
					#280 — ciò che si muove: il pannello e, sotto il suo bordo, la sua
					continuazione, che si vede solo tirandolo oltre la cima.
				*/}
				<div ref={carrierRef} className="relative w-full lg:max-w-[560px]">
					{/*
						Il pannello della 30d (scheda §2): dal basso sul telefono, alto quasi
						quanto lo schermo, raggio 28 in alto; sul computer un dialogo di 560,
						raggio 28 tutto intorno. Fra la sua cima e quella dello schermo resta
						almeno la safe area: il pannello non finisce più sotto la notch, e il
						raggio torna a dire «questo galleggia sopra la pagina».

						`surface-sheet` è opaco: niente sfocatura, quindi niente tre livelli
						(`stili.md`), e `overflow-hidden` ritaglia gli angoli da solo.
						`outline-none`: il fuoco arriva sul pannello all'apertura (#165).
					*/}
					<div
						{...dialogProps}
						className="relative w-full flex flex-col overflow-hidden rounded-t-glass surface-sheet outline-none h-[calc(100dvh-max(2.25rem,env(safe-area-inset-top)))] lg:h-[min(780px,calc(90dvh/var(--app-zoom,1)))] lg:rounded-glass"
					>
						{/*
							#280 — la maniglia e l'intestazione sono il punto da cui il foglio si
							prende (scheda §4.1); il contenuto no, perché scorre. `touch-none`: un
							dito che le trascina muove il foglio. Indietro e la X restano tocchi.
							⚠️ `select-none`: il primo trascinamento selezionava il titolo, e il
							secondo trascinava la selezione al posto del foglio.
						*/}
						<div data-sheet-grab="" {...grab} className="shrink-0 touch-none select-none">
							{/* La maniglia: nessuno swipe da mouse su un dialogo centrato. */}
							<div aria-hidden className="w-9 h-1 rounded-full mx-auto mt-2 shrink-0 bg-modal-handle lg:hidden" />

							{/* L'intestazione: indietro, titolo, chiusura (scheda §2). */}
							<div className="flex items-start gap-1 shrink-0 px-5 pt-3 pb-3 lg:px-7 lg:pt-6">
								{backTo && (
									<button
										type="button"
										onClick={() => goTo(backTo)}
										aria-label={t.common.back}
										className="w-11 h-11 -ml-3 -mt-1.5 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
									>
										<ChevronLeft size={20} strokeWidth={1.75} />
									</button>
								)}
								<div className="flex-1 min-w-0 flex flex-col gap-0.5">
									{/* Sopra il titolo, al passo dell'importo, il tipo scelto
									    nell'inchiostro del tipo: l'unico punto di colore del passo. */}
									{step === "amount" && selectedType && (
										<span className="text-caption" style={{ color: typeInk }}>
											{t.transactionTypes[selectedType.id].label}
										</span>
									)}
									<h2 id={titleId} className="text-section text-foreground">
										{editingTransaction ? t.transactions.modalEdit : t.transactions.modalNew}
									</h2>
									{step === "type" && <p className="text-note text-muted">{t.transactions.modalTypeQuestion}</p>}
								</div>
								<button
									type="button"
									onClick={handleClose}
									aria-label={t.common.close}
									className="w-11 h-11 -mr-3 -mt-1.5 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
								>
									<X size={20} strokeWidth={1.75} />
								</button>
							</div>
						</div>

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
										<span className="text-note text-muted">{t.transactions.form.amount}</span>
										<AmountTyped amount={amount} />
										{amountProblem && (
											<p role="alert" className="px-4 text-center text-note text-aka-ink">
												{amountProblem}
											</p>
										)}
									</div>

									{/* Importi rapidi: chip da 36, 44 di bersaglio (v2 §8). */}
									<div className="flex gap-2 pb-2 shrink-0">
										{QUICK_AMOUNTS.map((v) => (
											<button
												key={v}
												type="button"
												onClick={() => setAmount(String(v))}
												className="flex-1 min-w-0 h-11 flex items-center cursor-pointer group focus-visible:outline-none"
											>
												<span className="w-full h-9 flex items-center justify-center rounded-full surface-stone text-note text-foreground tabular-nums whitespace-nowrap group-active:bg-selected group-focus-visible:outline-2 group-focus-visible:outline-foreground">
													{formatMoney(v, { locale, currency })}
												</span>
											</button>
										))}
									</div>

									{/*
										Il tastierino: dodici tasti SENZA fondo (scheda §4, [cambia]).
										Prima ogni tasto era una card col suo anello, dodici superfici;
										la griglia si legge da sola, e il tocco lo dice un fondo di
										pietra che compare e sparisce.

										`onClick` e non `onPointerDown`: un tasto funziona anche da
										tastiera (`react.md`), e `touch-manipulation` toglie l'attesa
										del doppio tocco, che era il motivo per scrivere al primo
										contatto.
									*/}
									<div className="grid grid-cols-3 gap-1 pb-2 shrink-0">
										{AMOUNT_KEYS.map((key, i) =>
											// Una valuta senza decimali (lo yen) non ha un separatore
											// (#171): una casella vuota, così lo zero resta sotto l'8.
											key === "sep" && currencyDecimals(currency) === 0 ? (
												<span key={i} aria-hidden="true" />
											) : (
												<button
													key={i}
													type="button"
													onClick={() => handleAmountKey(key)}
													aria-label={key === "⌫" ? t.transactions.form.deleteDigit : undefined}
													className="h-16 flex items-center justify-center rounded-inner text-title font-normal text-foreground tabular-nums touch-manipulation cursor-pointer select-none active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
												>
													{key === "⌫" ? (
														<Delete size={26} strokeWidth={1.5} aria-hidden />
													) : key === "sep" ? (
														decimalSeparator(locale)
													) : (
														key
													)}
												</button>
											),
										)}
									</div>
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
									amount={amount}
									createdId={createdId}
									onWrite={handleWrite}
									onEditAmount={() => goTo("amount")}
								/>
							</div>
						)}
					</div>
				<div aria-hidden className="absolute inset-x-0 top-[calc(100%-1px)] h-[50dvh] bg-sheet lg:hidden" />
				</div>
			</div>
		</InSheetLayer>
	);
}

/**
 * La cifra che si sta scrivendo, così com'è scritta: «42,» resta «42,» finché
 * non arriva il centesimo. Il simbolo e i centesimi più piccoli (scheda §4);
 * oltre `BIG_AMOUNT_MAX_DIGITS` cifre intere, la misura del riepilogo.
 */
function AmountTyped({ amount }: { amount: string }) {
	const { locale, currency } = useI18n();
	const sep = decimalSeparator(locale);
	const [integer, decimals] = amount.split(sep);
	const big = (integer ?? "").length <= BIG_AMOUNT_MAX_DIGITS;

	// Ogni carattere ha la sua chiave (29c, #281, scheda §4.5): il simbolo `cu`, lo
	// «0» segnaposto `z`, le cifre intere `i0, i1…` contate da SINISTRA, il
	// separatore `sep`, i decimali `f0, f1…` (la chiave è anche `data-key`, da cui
	// l'effetto li ritrova). Scrivendo «1», «12», «125» la «1»
	// resta la stessa e le altre entrano. Il testo del <p> non cambia.
	const root = useRef<HTMLParagraphElement>(null);
	const layout = useRef<AmountLayout | null>(null);
	const wasBig = useRef(big);

	// Nessuna animazione ritarda lo stato: l'effetto gira dopo il commit, e
	// `playAmountMotion` ne spiega l'interruzione e il movimento ridotto. Al primo
	// render `layout` è null: all'apertura del passo non entra niente.
	useLayoutEffect(() => {
		if (!root.current) return;
		layout.current = playAmountMotion(root.current, layout.current, wasBig.current === big);
		wasBig.current = big;
	}, [amount, big]);

	const char = "inline-block";
	const digits = integer ? Array.from(integer) : [];

	return (
		<p
			ref={root}
			data-amount="typed"
			className={`flex items-baseline whitespace-nowrap tabular-nums text-foreground ${
				big ? "text-amount" : "text-amount-summary"
			}`}
		>
			<span
				key="cu"
				data-key="cu"
				className={`mr-2.5 text-muted ${big ? "text-amount-symbol" : "text-amount-summary-symbol"}`}
			>
				{currencySymbol(currency, locale)}
			</span>
			{digits.length === 0 ? (
				<span key="z" data-key="z" className={char}>
					0
				</span>
			) : (
				digits.map((c, i) => (
					<span key={`i${i}`} data-key={`i${i}`} className={char}>
						{c}
					</span>
				))
			)}
			{decimals !== undefined && (
				<span className={big ? "text-amount-cents" : "text-amount-summary-cents"}>
					<span key="sep" data-key="sep" className={char}>
						{sep}
					</span>
					{Array.from(decimals).map((c, i) => (
						<span key={`f${i}`} data-key={`f${i}`} className={char}>
							{c}
						</span>
					))}
				</span>
			)}
		</p>
	);
}
