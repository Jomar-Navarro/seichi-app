"use client";

import { useState, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { announce } from "@/components/UI/Announcer";
import BottomSheetShell from "@/components/UI/BottomSheetShell";
import Button from "@/components/UI/Button";
import Chip, { ChipRow } from "@/components/UI/Chip";
import Field from "@/components/UI/Field";
import SegmentedControl from "@/components/UI/SegmentedControl";
import { isIconId, SUGGESTED_ICONS } from "@/lib/icon-library";
import { TRANSACTION_TYPES } from "@/types";
import {
	createCategory,
	updateCategory,
} from "@/app/(main)/impostazioni/actions";
import { getBudgetForCategory, setBudget } from "@/app/(main)/budget-actions";
import { BUDGET_PERIODS } from "@/lib/budget";
import { clientClock } from "@/lib/dates";
import { amountErrorMessage, formatAmountInput, parseAmountInput, amountInputMode } from "@/lib/amount";
import IconPicker from "./IconPicker";
import { useI18n } from "./I18nProvider";
import { currencySymbol } from "@/lib/i18n/format";
import type { BudgetPeriod, Category } from "@/types";
import { logClientError } from "@/lib/client-errors";

/** I cinque tipi di una categoria, nell'ordine dei chip: i nomi stanno in `t.typesSingular`. */
const TYPE_ORDER = ["entrata", "spesa", "investimento", "risparmio", "abbonamento"] as const;

type CategoryType = (typeof TYPE_ORDER)[number];

function asCategoryType(value: string | null | undefined): CategoryType {
	return TYPE_ORDER.find((type) => type === value) ?? "spesa";
}

function typeIcon(type: string) {
	return TRANSACTION_TYPES.find((t) => t.id === type)?.icon;
}

/**
 * ⚠️ Niente prop `isOpen`: il pannello lo monta e lo smonta il chiamante.
 *
 * Prima restava montato e si nascondeva da sé, quindi lo stato del form
 * sopravviveva alla chiusura e andava riazzerato a mano — nove `setState` dentro
 * un `useLayoutEffect`, cioè un render a cascata a ogni apertura. Montare È
 * l'azzeramento: gli inizializzatori di `useState` girano da capo e leggono
 * `category`/`presetType`, quindi l'effetto non serve più.
 */
interface CategorySheetProps {
	category: Category | null;
	presetType?: string | null;
	onClose: () => void;
}

export default function CategorySheet({
	category,
	presetType,
	onClose,
}: CategorySheetProps) {
	const router = useRouter();
	const { locale, t, currency } = useI18n();
	const titleId = useId();
	const typeLabelId = useId();

	const [name, setName] = useState(category?.name ?? "");
	const [type, setType] = useState<CategoryType>(() => asCategoryType(category?.type ?? presetType));
	/*
	 * L'icona SCELTA, o `null` finché nessuno ne ha scelta una (#147). Una scelta
	 * resta anche cambiando tipo: le icone non sono più legate a lui. Finché non
	 * c'è, vale la prima proposta del tipo, e segue lui: una categoria nuova di
	 * risparmio non deve nascere col carrello della spesa.
	 *
	 * Un id che la libreria non conosce si mostrava come un punto, e il server
	 * ora lo rifiuta: vale come nessuna scelta.
	 */
	const [chosenIcon, setChosenIcon] = useState<string | null>(() =>
		category && isIconId(category.icon) ? category.icon : null,
	);
	const icon = chosenIcon ?? SUGGESTED_ICONS[type][0];
	const [submitted, setSubmitted] = useState(false);
	const [loading, setLoading] = useState(false);
	const [serverError, setServerError] = useState<string | null>(null);
	/**
	 * La categoria nata da questo pannello, se poi il suo limite non si è salvato:
	 * riprovare la aggiorna. Senza, «Crea categoria» ne creava una seconda.
	 */
	const [createdId, setCreatedId] = useState<string | null>(null);
	/**
	 * Il periodo di un limite spedito senza sapere se è arrivato: la risposta si è
	 * persa, o era un errore. Finché c'è, «non è cambiato niente» non vale più, e
	 * il salvataggio successivo riscrive il limite comunque. Senza, svuotarlo e
	 * riprovare diceva «salvato» e lasciava in vigore quello di prima.
	 */
	const unsureBudget = useRef<BudgetPeriod | null>(null);
	const [budgetPeriod, setBudgetPeriod] = useState<BudgetPeriod>("mensile");
	const [budgetAmount, setBudgetAmount] = useState("");
	/** budget già presente all'apertura: serve a capire se l'utente l'ha cambiato */
	const [initialBudget, setInitialBudget] = useState<{
		period: BudgetPeriod;
		amount: number;
	} | null>(null);

	/*
	 * ⚠️ Lo stato della LETTURA del budget, distinto dal suo valore (#122).
	 *
	 * Prima una lettura fallita lasciava il campo vuoto, cioè "nessun limite":
	 * una lettura fallita travestita da fatto. E costava: cambiando il tipo
	 * della categoria la lapide non veniva scritta, perché il budget sembrava
	 * non esserci, e la card restava a "€0 / €X" per sempre. In più una risposta
	 * tardiva sovrascriveva ciò che si stava già digitando.
	 *
	 * Ora i campi del budget restano spenti finché la lettura non è finita, e se
	 * fallisce lo dicono; il salvataggio aspetta, e rifiuta solo ciò che senza
	 * il budget non saprebbe fare (vedi `handleSubmit`).
	 */
	const [budgetLoad, setBudgetLoad] = useState<"loading" | "ready" | "failed">(
		category ? "loading" : "ready",
	);

	// Il budget vive in una tabella a parte (storico versionato), non è una
	// colonna di `categories`: va caricato separatamente quando si apre il form
	// su una categoria esistente.
	useEffect(() => {
		if (!category) return;
		let cancelled = false;
		getBudgetForCategory(category.id, clientClock())
			.then((res) => {
				if (cancelled) return;
				if (!("data" in res)) {
					logClientError("[categorie] lettura budget:", res.error);
					setBudgetLoad("failed");
					return;
				}
				if (res.data) {
					setInitialBudget(res.data);
					setBudgetPeriod(res.data.period);
					setBudgetAmount(formatAmountInput(res.data.amount, locale));
				}
				setBudgetLoad("ready");
			})
			// Anche quando l'azione RIFIUTA: senza, i campi resterebbero spenti
			// per sempre, senza un messaggio.
			.catch((e) => {
				if (cancelled) return;
				logClientError("[categorie] lettura budget:", e);
				setBudgetLoad("failed");
			});
		return () => {
			cancelled = true;
		};
	}, [category, locale]);
	const budgetReady = budgetLoad === "ready";

	const nameError = submitted && !name.trim();
	/**
	 * Solo le categorie di spesa hanno un budget. Gli abbonamenti no: sono
	 * transazioni ricorrenti di cui l'importo è già noto in anticipo da
	 * `recurring_rules`, e un limite su una cifra che conosci non aggiunge nulla.
	 */
	const showBudget = type === "spesa";

	/*
	 * ⚠️ Il budget si legge PRIMA di salvare la categoria, non dopo.
	 *
	 * Il parser di prima leggeva il punto come decimale — "1.200" diventava un
	 * limite di 1,2 € — e il controllo stava dentro `saveBudget`, cioè dopo che
	 * la categoria era già stata scritta: un importo sbagliato salvava comunque
	 * metà del form (issue #119). Ora un testo illeggibile ferma tutto, e il
	 * messaggio sta sotto il campo invece che in fondo al foglio.
	 */
	const parsedBudget = parseAmountInput(budgetAmount, locale, currency);
	const budgetInvalid =
		showBudget &&
		parsedBudget.status !== "empty" &&
		(parsedBudget.status !== "ok" || parsedBudget.value <= 0);
	const budgetError = submitted && budgetInvalid;
	const budgetErrorText =
		amountErrorMessage(parsedBudget, t, locale, currency) ?? t.categories.budgetMustBePositive;

	async function handleSubmit() {
		setSubmitted(true);
		if (!name.trim() || budgetInvalid) return;
		/*
		 * Uscendo dalle spese, un budget esistente va chiuso con la lapide — e se
		 * la lettura è fallita non si sa se c'è. Si rifiuta PRIMA di scrivere la
		 * categoria, o il tipo cambierebbe e il budget resterebbe orfano. Gli
		 * altri salvataggi passano: con i campi spenti il budget non è stato
		 * toccato, e `saveBudget` non lo riscrive.
		 */
		if (budgetLoad === "failed" && category?.type === "spesa" && type !== "spesa") {
			setServerError(t.categories.budgetReadFailed);
			return;
		}

		setLoading(true);
		setServerError(null);
		const payload = { name: name.trim(), icon, type };
		try {
			const existingId = category?.id ?? createdId;
			const result = existingId ? await updateCategory(existingId, payload) : await createCategory(payload);
			if (result.error) {
				setServerError(result.error);
				return;
			}

			// La categoria è salvata: il budget è un secondo passo su una tabella
			// diversa. Se fallisce, la categoria resta (giustamente) e l'utente
			// legge perché il budget non è stato applicato.
			// Su creazione l'id arriva dalla server action; su modifica ce l'abbiamo
			// già. Il controllo sul tipo restringe l'unione di ritorno, che include
			// anche il ramo d'errore.
			const newId = "id" in result && typeof result.id === "string" ? result.id : null;
			if (newId) setCreatedId(newId);
			const categoryId = existingId ?? newId;
			if (categoryId) {
				const budgetError = await saveBudget(categoryId);
				if (budgetError) {
					setServerError(budgetError);
					return;
				}
			}

			announce(t.announce.categorySaved);
			router.refresh();
			onClose();
		} catch (e) {
			// Senza, una rete caduta a metà salvataggio non diceva niente (react.md).
			logClientError("[categorie] salva:", e);
			setServerError(t.common.genericError);
		} finally {
			setLoading(false);
		}
	}

	/**
	 * Scrive il budget solo se è cambiato davvero. Senza questo confronto, ogni
	 * salvataggio della categoria — anche solo per rinominarla — creerebbe una
	 * riga nello storico dei budget con lo stesso importo di prima.
	 */
	async function saveBudget(categoryId: string): Promise<string | null> {
		// ⚠️ La categoria non è più di tipo spesa, ma un budget ce l'aveva: va
		// rimosso, non semplicemente ignorato. Lasciandolo lì, la riga resta valida
		// nel DB e la card continua a comparire a "€0 / €X" per sempre — e siccome
		// il campo budget ora è nascosto, l'utente non ha più alcun modo di
		// toglierla. Un vicolo cieco creato da un cambio di tipo.
		if (!showBudget) {
			const period = unsureBudget.current ?? initialBudget?.period;
			return period ? writeBudget(categoryId, period, null) : null;
		}

		// `handleSubmit` ha già fermato un testo illeggibile: qui resta solo
		// "un importo" o "nessun budget".
		const parsed = parsedBudget.status === "ok" ? parsedBudget.value : null;

		const unchanged =
			(parsed === null && initialBudget === null) ||
			(parsed !== null &&
				initialBudget !== null &&
				parsed === initialBudget.amount &&
				budgetPeriod === initialBudget.period);
		if (unchanged && !unsureBudget.current) return null;

		return writeBudget(categoryId, budgetPeriod, parsed);
	}

	async function writeBudget(categoryId: string, period: BudgetPeriod, amount: number | null) {
		unsureBudget.current = period;
		const res = await setBudget({ categoryId, period, amount, clock: clientClock() });
		if ("error" in res) return res.error;
		unsureBudget.current = null;
		return null;
	}

	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			<div className="flex items-center gap-1 shrink-0">
				<h2 id={titleId} className="flex-1 min-w-0 text-section">
					{category ? t.categories.editTitle : t.categories.newTitle}
				</h2>
				<button
					type="button"
					onClick={onClose}
					aria-label={t.common.close}
					className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={20} strokeWidth={1.75} />
				</button>
			</div>

			<div className="mt-3 flex flex-col gap-6">
				<Field
					label={t.categories.nameLabel}
					placeholder={t.categories.namePlaceholder}
					value={name}
					// La colonna è `varchar(50)`, come per un obiettivo.
					maxLength={50}
					onChange={(e) => setName(e.target.value)}
					error={nameError ? t.categories.nameRequired : undefined}
				/>

				{/* Il tipo: una scelta esclusiva fra cinque, il pattern dei radio di
				    `ChipRow`, come il tipo di un conto (30e). Prima erano cinque
				    caselle con le etichette da 10 e i nomi abbreviati. */}
				<div className="flex flex-col gap-2">
					<p id={typeLabelId} className="text-note font-medium text-foreground">
						{t.categories.typeLabel}
					</p>
					<ChipRow role="radiogroup" aria-labelledby={typeLabelId}>
						{TYPE_ORDER.map((id) => {
							const TypeIcon = typeIcon(id);
							return (
								<Chip
									key={id}
									role="radio"
									aria-checked={type === id}
									selected={type === id}
									onClick={() => setType(id)}
								>
									{TypeIcon && <TypeIcon size={16} strokeWidth={1.5} />}
									{t.typesSingular[id]}
								</Chip>
							);
						})}
					</ChipRow>
				</div>

				<IconPicker label={t.categories.iconLabel} context={type} value={icon} onChange={setChosenIcon} />

				{/* Il limite, solo per le categorie di spesa. */}
				{showBudget && (
					<div className="flex flex-col gap-3">
						<Field
							label={t.categories.budgetLabel}
							inputMode={amountInputMode(currency)}
							placeholder={budgetLoad === "loading" ? t.common.loading : t.categories.budgetPlaceholder}
							value={budgetAmount}
							disabled={!budgetReady}
							onChange={(e) => setBudgetAmount(e.target.value)}
							error={
								budgetLoad === "failed"
									? t.categories.budgetReadFailed
									: budgetError
										? budgetErrorText
										: undefined
							}
							// Con la lettura fallita il suggerimento mentirebbe: «lascia vuoto
							// per non impostare nessun limite» sopra un limite che forse c'è.
							hint={
								budgetLoad === "failed"
									? undefined
									: initialBudget
										? t.categories.budgetHintExisting
										: t.categories.budgetHintNew
							}
							leading={currencySymbol(currency, locale)}
							trailing={
								<span className="shrink-0 text-note text-muted">{t.budgetPeriods[budgetPeriod].suffix}</span>
							}
						/>
						<SegmentedControl
							label={t.categories.budgetPeriod}
							options={BUDGET_PERIODS.map((period) => ({ value: period, label: t.budgetPeriods[period].label }))}
							value={budgetPeriod}
							onChange={setBudgetPeriod}
							disabled={!budgetReady}
						/>
					</div>
				)}
			</div>

			<div className="mt-6 flex flex-col gap-3">
				{serverError && (
					<p role="alert" className="text-note text-aka-ink">
						{serverError}
					</p>
				)}
				{/* Finché il budget non è letto non si sa cosa riscrivere: un istante, di
				    norma, e meglio di una scelta fatta alla cieca. */}
				<Button onClick={handleSubmit} disabled={loading || budgetLoad === "loading"} className="w-full">
					{loading ? t.common.saving : category ? t.categories.saveChanges : t.categories.create}
				</Button>
			</div>
		</BottomSheetShell>
	);
}
