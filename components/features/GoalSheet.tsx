"use client";

import { useId, useState } from "react";
import { Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { createGoal, deleteGoal, getGoalDeletionImpact, updateGoal } from "@/app/(main)/risparmi/actions";
import { announce } from "@/components/UI/Announcer";
import BottomSheetShell from "@/components/UI/BottomSheetShell";
import Button from "@/components/UI/Button";
import CommandRow from "@/components/UI/CommandRow";
import DatePicker from "@/components/UI/DatePicker";
import Field from "@/components/UI/Field";
import { StoneGroup } from "@/components/UI/Surface";
import { whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { amountErrorMessage, amountInputMode, formatAmountInput, parseAmountInput } from "@/lib/amount";
import { logClientError } from "@/lib/client-errors";
import { GOAL_ICONS } from "@/lib/goal-icons";
import { currencySymbol, fill, formatMoney, plural } from "@/lib/i18n/format";
import { useUIStore } from "@/store/useUIStore";
import type { GoalWithProgress } from "@/types";
import { useI18n } from "./I18nProvider";

/**
 * Il pannello dell'obiettivo (30h): nuovo, o modifica di uno esistente.
 *
 * ⚠️ Non c'è una prop `isOpen`: lo monta e lo smonta il chiamante
 * (`{aperto && <GoalSheet …/>}`), e montare È l'azzeramento. Finché restava
 * montato e si nascondeva da sé, lo stato del form sopravviveva alla chiusura e
 * un effetto lo riscriveva a ogni apertura: un render a cascata.
 */
interface GoalSheetProps {
	goal: GoalWithProgress | null;
	onClose: () => void;
}

/** L'icona di un obiettivo nuovo, o di uno la cui icona non è fra le otto. */
const DEFAULT_ICON = "plane";

export default function GoalSheet({ goal, onClose }: GoalSheetProps) {
	const { locale, t, currency } = useI18n();
	const titleId = useId();
	const dateLabelId = useId();
	const iconLabelId = useId();
	const router = useRouter();
	const notifyTransactionSaved = useUIStore((s) => s.notifyTransactionSaved);

	const [name, setName] = useState(() => goal?.name ?? "");
	const [targetAmount, setTargetAmount] = useState(() =>
		goal?.target_amount != null ? formatAmountInput(goal.target_amount, locale) : "",
	);
	const [targetDate, setTargetDate] = useState(() => goal?.target_date ?? "");
	const [icon, setIcon] = useState(() =>
		goal && GOAL_ICONS.some((i) => i.id === goal.icon) ? goal.icon : DEFAULT_ICON,
	);
	const [submitted, setSubmitted] = useState(false);
	const [loading, setLoading] = useState(false);
	/** Il rifiuto del server, accanto al comando che l'ha avuto. */
	const [serverError, setServerError] = useState<{ at: "save" | "delete"; text: string } | null>(null);
	/**
	 * La conferma dell'eliminazione, che prende il posto di «Salva modifiche»
	 * come nei pannelli del movimento e del conto (30d, 30e).
	 */
	const [confirming, setConfirming] = useState(false);
	// Che cosa sparisce con l'obiettivo, letto quando la conferma si apre (#117).
	// `null` finché non si sa; "unknown" se la lettura è fallita, e allora la
	// frase resta quella senza numeri, che è vera comunque.
	const [impact, setImpact] = useState<{ deposits: number; rules: number } | "unknown" | null>(null);

	const nameError = submitted && !name.trim();
	/*
	 * ⚠️ Vuoto e illeggibile sono due cose, e prima erano la stessa. Con
	 * `type="number"` il browser consegnava "" per un testo che non sapeva
	 * leggere ("2.400,50", "1 200"), e il traguardo veniva RIMOSSO in silenzio
	 * (issue #119). Ora il vuoto resta "nessun traguardo" — il campo è
	 * facoltativo — e un testo illeggibile è un errore che ferma il salvataggio.
	 */
	const parsedTarget = parseAmountInput(targetAmount, locale, currency);
	const targetInvalid =
		parsedTarget.status !== "empty" && (parsedTarget.status !== "ok" || parsedTarget.value <= 0);
	const targetError =
		submitted && targetInvalid
			? (amountErrorMessage(parsedTarget, t, locale, currency) ?? t.goals.amountInvalid)
			: undefined;

	async function handleSubmit() {
		setSubmitted(true);
		if (!name.trim() || targetInvalid) return;

		setLoading(true);
		setServerError(null);
		const payload = {
			name: name.trim(),
			target_amount: parsedTarget.status === "ok" ? parsedTarget.value : null,
			target_date: targetDate || null,
			icon,
		};

		try {
			const result = goal ? await updateGoal(goal.id, payload) : await createGoal(payload);
			if (result.error) {
				setServerError({ at: "save", text: result.error });
				return;
			}
			announce(t.announce.goalSaved);
			router.refresh();
			onClose();
		} catch (e) {
			logClientError("[obiettivo] salva:", e);
			setServerError({ at: "save", text: t.goals.saveFailed });
		} finally {
			setLoading(false);
		}
	}

	async function askDelete() {
		if (!goal) return;
		setServerError(null);
		setImpact(null);
		setConfirming(true);
		try {
			const result = await getGoalDeletionImpact(goal.id);
			setImpact("data" in result ? result.data : "unknown");
		} catch (e) {
			logClientError("[obiettivo] cosa si elimina:", e);
			setImpact("unknown");
		}
	}

	/**
	 * ⚠️ Dopo l'eliminazione si va a `/risparmi`, e solo quando la voce del
	 * pannello ha lasciato la cronologia (#122, `whenModalEntryGone`): un
	 * `router.push` in volo verrebbe annullato dal ritorno. `replace`, perché la
	 * pagina che si sostituisce è quella dell'obiettivo appena eliminato.
	 */
	async function handleDelete() {
		if (!goal) return;
		setLoading(true);
		setServerError(null);
		try {
			const result = await deleteGoal(goal.id);
			if (result.error) {
				setServerError({ at: "delete", text: result.error });
				setConfirming(false);
				return;
			}
			// #148 — l'obiettivo porta con sé i suoi versamenti (cascata): la lista
			// ricordata di Movimenti va buttata, o li mostrerebbe ancora rientrando.
			notifyTransactionSaved();
			announce(t.announce.goalDeleted);
			onClose();
			await whenModalEntryGone();
			router.replace("/risparmi");
		} catch (e) {
			logClientError("[obiettivo] elimina:", e);
			setServerError({ at: "delete", text: t.goals.deleteFailed });
			setConfirming(false);
		} finally {
			setLoading(false);
		}
	}

	const errorAt = (at: "save" | "delete") =>
		serverError?.at === at ? (
			<p role="alert" className="text-note text-aka-ink">
				{serverError.text}
			</p>
		) : null;

	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			<div className="flex items-center gap-1 shrink-0">
				<h2 id={titleId} className="flex-1 min-w-0 text-section">
					{goal ? t.goals.editTitle : t.goals.newTitle}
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
					label={t.goals.nameLabel}
					placeholder={t.goals.namePlaceholder}
					value={name}
					// La colonna è `varchar(50)`: oltre, il server rifiutava con una
					// frase generica che non diceva perché.
					maxLength={50}
					onChange={(e) => setName(e.target.value)}
					error={nameError ? t.goals.nameRequired : undefined}
				/>

				<Field
					label={t.goals.targetLabel}
					inputMode={amountInputMode(currency)}
					placeholder="0"
					value={targetAmount}
					onChange={(e) => setTargetAmount(e.target.value)}
					error={targetError}
					leading={currencySymbol(currency, locale)}
				/>

				<div className="flex flex-col gap-2">
					<p id={dateLabelId} className="text-note font-medium text-foreground">
						{t.goals.dateLabel}
					</p>
					{/* Picker nostro e non `<input type="date">`: quello segue la
					    lingua del BROWSER, non quella dell'app. Vedi DatePicker. */}
					<DatePicker
						variant="field"
						labelledBy={dateLabelId}
						value={targetDate}
						onChange={setTargetDate}
						placeholder={t.goals.noDeadline}
						clearLabel={t.goals.clearDate}
					/>
				</div>

				{/* L'icona: la scelta la dicono il fondo e l'anello (`surface-selected`),
				    come un chip, non il colore del tipo. */}
				<div className="flex flex-col gap-2">
					<p id={iconLabelId} className="text-note font-medium text-foreground">
						{t.goals.iconLabel}
					</p>
					<div role="group" aria-labelledby={iconLabelId} className="grid grid-cols-4 gap-2">
						{GOAL_ICONS.map(({ id, icon: Icon }) => {
							const chosen = icon === id;
							return (
								<button
									key={id}
									type="button"
									onClick={() => setIcon(id)}
									// #126 — nessun testo proprio: il nome lo dice il dizionario.
									aria-label={t.goals.goalIcons[id as keyof typeof t.goals.goalIcons] ?? id}
									aria-pressed={chosen}
									className={`h-13 rounded-inner flex items-center justify-center cursor-pointer focus-visible:outline-2 focus-visible:outline-foreground ${
										chosen ? "surface-selected text-foreground" : "field-ring bg-field text-muted"
									}`}
								>
									<Icon size={22} strokeWidth={1.5} />
								</button>
							);
						})}
					</div>
				</div>
			</div>

			{/* Il fondo: «Salva modifiche», o la conferma che ne prende il posto. Il
			    bottone pieno resta uno. */}
			{confirming && goal ? (
				<div className="mt-6 flex flex-col gap-4">
					<div className="flex flex-col gap-1">
						<p className="text-body font-medium">{fill(t.goals.deleteQuestion, { name: goal.name })}</p>
						{/* Cosa se ne va, detto prima della conferma (#117). Il posto c'è già
						    mentre si conta: il bottone non si sposta sotto il dito. */}
						<div aria-live="polite" className="text-note text-muted min-h-10">
							{impact === null ? (
								<p>{t.common.loading}</p>
							) : impact === "unknown" ? (
								<p>{t.goals.deleteImpactUnknown}</p>
							) : (
								<>
									<p>
										{fill(plural(t.goals.deleteImpact, impact.deposits, locale), {
											amount: formatMoney(goal.saved_amount, { locale, currency, decimals: 2 }),
										})}
									</p>
									{impact.rules > 0 && (
										<p className="mt-1">{plural(t.goals.deleteImpactRules, impact.rules, locale)}</p>
									)}
								</>
							)}
						</div>
					</div>
					<div className="flex gap-3">
						<Button variant="secondary" onClick={() => setConfirming(false)} disabled={loading} className="flex-1">
							{t.common.cancel}
						</Button>
						{/* Spento finché la frase non dice cosa cancella: confermare prima di
						    leggerla è ciò che la conferma esiste per impedire. */}
						<Button
							variant="danger"
							onClick={handleDelete}
							disabled={loading || impact === null}
							className="flex-1 whitespace-nowrap"
						>
							{t.goals.delete}
						</Button>
					</div>
				</div>
			) : (
				<div className="mt-6 flex flex-col gap-3">
					{errorAt("save")}
					<Button onClick={handleSubmit} disabled={loading} className="w-full">
						{loading ? t.common.saving : goal ? t.goals.saveChanges : t.goals.create}
					</Button>
				</div>
			)}

			{goal && !confirming && (
				<div className="mt-6 flex flex-col gap-3">
					<StoneGroup>
						<CommandRow
							icon={<Trash2 size={22} strokeWidth={1.5} />}
							label={t.goals.delete}
							subtitle={t.goals.deleteHint}
							trailing="none"
							tone="danger"
							disabled={loading}
							onClick={askDelete}
						/>
					</StoneGroup>
					{errorAt("delete")}
				</div>
			)}
		</BottomSheetShell>
	);
}
