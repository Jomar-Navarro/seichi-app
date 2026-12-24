"use client";

import { ArrowLeftRight, Check, ChevronDown } from "lucide-react";
import { useEffect, useEffectEvent, useId, useState } from "react";
import { deleteTripExpense, saveTripExpense } from "@/app/(main)/viaggi/actions";
import { AmountKeypad, AmountSummary, AmountTyped, QuickAmounts } from "@/components/UI/AmountPad";
import Button from "@/components/UI/Button";
import { CheckMark } from "@/components/UI/Checkbox";
import Chip, { ChipRow } from "@/components/UI/Chip";
import ChoiceMenu from "@/components/UI/ChoiceMenu";
import DatePicker from "@/components/UI/DatePicker";
import Field from "@/components/UI/Field";
import NotesCounter from "@/components/UI/NotesCounter";
import SegmentedControl from "@/components/UI/SegmentedControl";
import SelectField from "@/components/UI/SelectField";
import StepSheet, { StepBody, useSteps, WizardFooter } from "@/components/UI/StepSheet";
import { StoneGroup } from "@/components/UI/Surface";
import { optionsLoad, rowsOf, useCategoryRows } from "@/components/UI/useClientRows";
import { amountErrorMessage, amountInputMode, applyAmountKey, carryAmount, formatAmountInput, parseAmountInput } from "@/lib/amount";
import { buildCategoryOptions } from "@/lib/category-options";
import { dbInstant, sameDayInstant, todayLocalISO } from "@/lib/dates";
import { currencyDecimals, currencySymbol, fill, formatMoney, formatNumber } from "@/lib/i18n/format";
import { limitNotesInput } from "@/lib/notes";
import { currencyPlural, formatOriginal, tripCurrencyOptions } from "@/lib/trip-money";
import {
	cashFor,
	cashLeft,
	currenciesInPlay,
	divideExpense,
	lastEntry,
	lastRated,
	pickCurrency,
	proposeAmount,
	unassigned,
	type Trip,
	type TripExpense,
} from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import { TripPayField, useTripPay } from "./TripPay";
import { EntryFooter, usePersonName } from "./TripPieces";
import { useTodayRate } from "./useTodayRate";

interface TripExpenseSheetProps {
	trip: Trip;
	/** `null` = una spesa nuova. */
	expense: TripExpense | null;
	/** Per una spesa nuova, cosa si sa già: l'alloggio di una tappa (#319). Non salva da solo. */
	draft?: ExpenseDraft;
	onClose: () => void;
}

export interface ExpenseDraft {
	notes: string;
	/** `YYYY-MM-DD`. */
	date: string;
}

/** Tagli tondi: nelle valute senza decimali (lo yen) cinque non è niente. */
const QUICK_BIG = [1000, 2000, 5000, 10000];
const QUICK_SMALL = [5, 10, 20, 50, 100];

/**
 * «Nuova spesa» di un viaggio (#305, scheda `viaggi.md` § 3, variante A): il tastierino, poi
 * i dettagli già compilati come l'ultima volta, perché di solito basti «Salva».
 *
 * ⚠️ Chi lo usa lo monta e lo smonta: montare è l'azzeramento (`react.md`).
 */
export default function TripExpenseSheet({ trip, expense, draft, onClose }: TripExpenseSheetProps) {
	const { t, locale, currency: home } = useI18n();
	const ids = useId();
	const name = usePersonName(trip.people);
	const me = trip.people.find((p) => p.is_me)?.person_id ?? "";
	/** In viaggio senza compagnia non c'è niente da dividere: né chi ha pagato, né per chi. */
	const alone = trip.people.length === 1;
	const spese = trip.expenses.filter((e) => e.kind === "spesa");
	// Il pannello si monta solo nel browser: l'oggi è quello di chi scrive.
	const [today] = useState(todayLocalISO);
	/** Da dove vengono i valori proposti: la voce stessa, o l'ultima (`lastEntry()`). */
	const last = lastEntry(spese, today);

	const { step, goTo, carrierRef } = useSteps(expense ? "form" : "amount");
	const [formReached, setFormReached] = useState(expense !== null);
	const [id] = useState(() => expense?.id ?? newUuid());

	/** Le valute fra cui si passa con un tocco: davanti c'è quella in cui si scrive. */
	const [currencies, setCurrencies] = useState(() => {
		const inPlay = currenciesInPlay(trip.expenses, trip.currency, home, today);
		return expense ? pickCurrency(inPlay, expense.currency) : inPlay;
	});
	const currency = currencies[0];
	/** Il chip che ha aperto l'elenco di tutte le valute, o `null` da chiuso. */
	const [currencyMenu, setCurrencyMenu] = useState<HTMLElement | null>(null);
	const [amount, setAmount] = useState(() => (expense ? formatAmountInput(expense.original_amount, locale) : ""));
	const [payerId, setPayerId] = useState(expense?.payer_id ?? me);
	const pay = useTripPay(trip, expense?.account_id ?? null, "last");
	const [forWhom, setForWhom] = useState<ReadonlySet<string>>(
		() => new Set((expense ?? last)?.trip_shares.map((s) => s.person_id) ?? trip.people.map((p) => p.person_id)),
	);
	const [chosenSplit, setSplit] = useState<"uguali" | "diverse">(expense?.split ?? "uguali");
	// Rimasto solo io, i campi delle parti non si vedono: una parte scritta prima bloccherebbe «Salva».
	const split = alone ? "uguali" : chosenSplit;
	const [parts, setParts] = useState<Record<string, string>>(() =>
		Object.fromEntries(
			(expense?.trip_shares ?? [])
				.filter((s) => s.original_amount !== null)
				.map((s) => [s.person_id, formatAmountInput(s.original_amount ?? 0, locale)]),
		),
	);
	const [categoryId, setCategoryId] = useState((expense ?? last)?.category_id ?? "");
	const [notes, setNotes] = useState(expense?.notes ?? draft?.notes ?? "");
	const [date, setDate] = useState(() => (expense ? new Date(dbInstant(expense.date)) : draft ? new Date(`${draft.date}T12:00:00`) : new Date()));
	/** L'importo nella mia valuta, scritto a mano o già salvato; `null` finché vale quello proposto. */
	const [written, setWritten] = useState<{ text: string; saved: boolean } | null>(() =>
		expense ? { text: formatAmountInput(expense.amount, locale), saved: true } : null,
	);

	const categories = useCategoryRows("spesa");
	const money = (value: number) => formatMoney(value, { locale, currency: home, decimals: 2 });
	const symbol = (code: string) => (code === home ? currencySymbol(code, locale) : code);
	const shown = (value: number) => (currency === home ? money(value) : formatOriginal(value, currency, locale));

	const typed = parseAmountInput(amount, locale, currency);
	const original = typed.status === "ok" && typed.value > 0 ? typed.value : null;
	const amountProblem = amountErrorMessage(typed, t, locale, currency);

	const mine = payerId === me;
	const payingAccount = mine ? pay.accountId : null;
	/*
	 * Correggendo una spesa il suo cambio viene prima di ogni altro: è quello vero di quel
	 * giorno, e un cambio di contanti registrato dopo non lo tocca.
	 */
	const ownRate = expense !== null && expense.currency === currency && expense.account_id === payingAccount;
	/** I contanti senza questa spesa: correggendola si rimettono in tasca e si rispendono. */
	const cash = cashLeft(trip.expenses.filter((e) => e.id !== expense?.id));
	const pool = cash.find((c) => c.accountId === payingAccount && c.currency === currency);
	const short = pool !== undefined && original !== null && original > pool.original;
	const rated = [...(expense ? [expense] : []), ...trip.expenses.filter((e) => e.kind !== "rimborso")].map((e) => ({
		kind: e.kind,
		currency: e.currency,
		original: e.original_amount,
		amount: e.amount,
		// Un cambio dà il prezzo ai contanti che ha riempito.
		accountId: e.kind === "cambio" ? e.to_account_id : e.account_id,
	}));
	const fromCash = !ownRate && original !== null && cashFor(cash, original, currency, payingAccount) !== null;
	/*
	 * ⚠️ Spostata sui contanti, una spesa già salvata prende il loro prezzo: gli euro di prima
	 * erano quelli dell'altro conto, e i contanti finirebbero sotto zero. Ciò che si scrive a
	 * mano adesso invece resta.
	 */
	const charged = written === null || (written.saved && fromCash) ? null : written.text;
	const lastRate = lastRated(rated, currency, payingAccount);
	const fromExchange = lastRate?.kind === "cambio";
	/*
	 * Il cambio di oggi (#308) si chiede solo se non c'è altro da cui ricavare gli euro, e quando
	 * il conto è sicuro: prima che i conti arrivino può essercene uno che un cambio ce l'ha.
	 */
	const unrated = currency !== home && charged === null && lastRate === undefined;
	const accountKnown = !mine || pay.confirmed;
	const todayRate = useTodayRate(currency, home, unrated && accountKnown);
	/** Non si sa ancora se un cambio c'è: dire che gli euro si scrivono dopo sarebbe già una risposta. */
	const awaitingRate = unrated && (accountKnown ? todayRate === undefined : pay.load.status === "loading");
	const proposed =
		original === null ? null : proposeAmount(original, currency, payingAccount, rated, home, ownRate ? [] : cash, todayRate ?? null);
	const rateSource = ownRate
		? t.trips.expense.likeThis
		: fromCash
			? t.trips.expense.likeCash
			: short
				? t.trips.expense.cashShort
				: fromExchange
					? t.trips.expense.likeExchange
					: lastRate
						? t.trips.expense.likeLast
						: t.trips.expense.likeToday;
	const cashHint = pool
		? fill(short ? t.trips.expense.cashShortHint : original === null ? t.trips.expense.cashLeft : t.trips.expense.cashAfter, {
				amount: formatOriginal(Math.max(0, short ? pool.original : pool.original - (original ?? 0)), currency, locale),
			})
		: undefined;
	const chargedText = charged ?? (proposed === null ? "" : formatAmountInput(proposed, locale));
	const chargedParsed = parseAmountInput(chargedText, locale, home);
	const total =
		currency === home ? original : chargedParsed.status === "ok" && chargedParsed.value > 0 ? chargedParsed.value : null;

	const people = alone ? trip.people : trip.people.filter((p) => forWhom.has(p.person_id));
	const partValue = (personId: string) => {
		const parsed = parseAmountInput(parts[personId] ?? "", locale, currency);
		return parsed.status === "ok" ? parsed.value : 0;
	};
	/** Chi ha la spunta ma non ancora una parte che si legga: finché c'è non si salva, e lo si dice. */
	const withoutPart = people.find((p) => partValue(p.person_id) <= 0);
	const missing = original === null ? 0 : unassigned(original, people.map((p) => partValue(p.person_id)));
	const shares =
		total === null || (split === "diverse" && (missing !== 0 || withoutPart))
			? null
			: divideExpense(
					total,
					people.map((p) => ({ id: p.person_id, original: split === "diverse" ? partValue(p.person_id) : undefined })),
					payerId,
					home,
				);
	const valid = original !== null && shares !== null && people.length > 0 && (!mine || pay.confirmed);

	const homeField = `${ids}-home`;
	/*
	 * ⚠️ Chi è già nel campo vuoto sta per scrivere: la proposta che arriva in quel momento si
	 * seleziona, e la prima cifra la sostituisce. Se no «30» e «31,50» farebbero 3031,50.
	 */
	const makeWay = useEffectEvent(() => {
		const field = document.activeElement;
		if (charged === null && field instanceof HTMLInputElement && field.id === homeField) field.select();
	});
	useEffect(() => {
		if (todayRate) makeWay();
	}, [todayRate]);

	const onKey = (key: string) => {
		// Con l'elenco delle valute aperto la tastiera fisica non scrive nell'importo dietro.
		if (currencyMenu) return;
		setAmount((prev) => applyAmountKey(prev, key, locale, currency));
		// Un altro importo non ha più l'addebito di prima.
		setWritten(null);
	};

	function switchCurrency(next: string) {
		setAmount((prev) => carryAmount(prev, locale, next));
		setCurrencies((prev) => pickCurrency(prev, next));
		setWritten(null);
		setParts({});
	}

	function toggle(personId: string) {
		setForWhom((prev) => {
			const next = new Set(prev);
			if (!next.delete(personId)) next.add(personId);
			return next;
		});
	}

	const save = () =>
		saveTripExpense({
			id,
			tripId: trip.id,
			kind: "spesa",
			date: sameDayInstant(date),
			payerId,
			payeeId: null,
			originalAmount: original ?? 0,
			currency,
			amount: total ?? 0,
			split,
			shares: people.map((p) => ({
				person_id: p.person_id,
				...(split === "diverse" ? { original_amount: partValue(p.person_id) } : {}),
			})),
			accountId: mine ? pay.accountId : null,
			toAccountId: null,
			categoryId: categoryId || null,
			notes: notes.trim() || null,
			newCashId: mine ? pay.newCashId : null,
		});

	/** Sotto l'importo nella mia valuta: da dove viene, o cosa scriverci. */
	const homeHint =
		charged === null && proposed !== null
			? ownRate
				? t.trips.expense.homeHintThis
				: fromCash
					? t.trips.expense.homeHintCash
					: fromExchange
						? t.trips.expense.homeHintExchange
						: lastRate
							? t.trips.expense.homeHintLast
							: mine && pay.method === "card"
								? t.trips.expense.homeHintTodayCard
								: t.trips.expense.homeHintToday
			: [
					mine ? t.trips.expense.homeCharged : t.trips.expense.homeWorth,
					// Una spesa già salvata non ha una prossima volta da promettere, e una proposta può stare per arrivare.
					expense || awaitingRate ? "" : t.trips.expense.homeNext,
				]
					.join(" ")
					.trim();

	const each =
		split === "uguali" && people.length > 1 && original !== null
			? fill(t.trips.expense.each, {
					amount: total !== null ? money(total / people.length) : shown(original / people.length),
				})
			: null;

	return (
		<StepSheet
			onClose={onClose}
			onBack={step === "amount" ? (expense ? () => goTo("form") : undefined) : expense ? undefined : () => goTo("amount")}
			title={expense ? t.trips.expense.editTitle : t.trips.expense.newTitle}
			subtitle={trip.name}
			carrierRef={carrierRef}
		>
			{() => (
				<>
					{step === "amount" && (
						<>
							<div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none flex flex-col px-5 lg:px-7">
								{/* Senza un `min-h` scritto a mano: il minimo è il contenuto (176 con la riga di chip), e ciò che cresce non esce (#307). */}
								<div className="flex-1 flex flex-col items-center justify-center gap-1">
									<AmountTyped amount={amount} symbol={symbol(currency)} />
									{amountProblem && (
										<p role="alert" className="px-4 text-center text-note text-aka-ink">
											{amountProblem}
										</p>
									)}
									{/* Alta quanto le due righe anche vuota: scrivendo la prima cifra niente si sposta. */}
									<div className="min-h-11 flex flex-col items-center text-center">
										{currency !== home &&
											original !== null &&
											(proposed !== null ? (
												<>
													<p className="text-body font-medium tabular-nums">{money(proposed)}</p>
													<p className="text-note text-muted">{rateSource}</p>
												</>
											) : (
												!awaitingRate && <p className="text-note text-muted">{t.trips.expense.noRate}</p>
											))}
									</div>
									{/* Una riga che scorre (v2 §8): una in più spingerebbe il tastierino sotto «Continua». Dal computer
									    va a capo: lì il posto c'è, e col mouse la riga non si scorre. */}
									<ChipRow className="max-w-full lg:flex-wrap lg:justify-center">
										{/* La chiave è il posto e non la valuta: il fuoco resta sul chip toccato. */}
										{currencies.slice(1).map((code, place) => (
											<Chip key={place} onClick={() => switchCurrency(code)}>
												<ArrowLeftRight size={14} strokeWidth={1.75} aria-hidden />
												{fill(t.trips.expense.writeIn, { currency: currencyPlural(code, locale) })}
											</Chip>
										))}
										<Chip
											aria-haspopup="listbox"
											aria-expanded={currencyMenu !== null}
											onClick={(e) => {
												const chip = e.currentTarget;
												setCurrencyMenu((open) => (open ? null : chip));
											}}
											trailing={<ChevronDown size={16} strokeWidth={1.75} aria-hidden />}
										>
											{t.trips.expense.otherCurrency}
										</Chip>
									</ChipRow>
									{currencyMenu && (
										<ChoiceMenu
											anchor={currencyMenu}
											label={t.trips.expense.otherCurrency}
											options={tripCurrencyOptions(locale)}
											selected={currency}
											onSelect={switchCurrency}
											onClose={(refocus) => {
												setCurrencyMenu(null);
												if (refocus) currencyMenu.focus();
											}}
										/>
									)}
								</div>
								<QuickAmounts
									values={currencyDecimals(currency) === 0 ? QUICK_BIG : QUICK_SMALL}
									label={(v) => formatNumber(v, locale, { useGrouping: false })}
									onPick={(v) => {
										setAmount(String(v));
										setWritten(null);
									}}
								/>
								<AmountKeypad currency={currency} onKey={onKey} />
							</div>
							<WizardFooter>
								<Button
									onClick={() => {
										setFormReached(true);
										goTo("form");
									}}
									disabled={original === null}
									className="w-full"
								>
									<span>{t.common.continue}</span>
								</Button>
							</WizardFooter>
						</>
					)}

					{/* Una volta raggiunti, i dettagli restano montati fra un passo e l'altro (#122). */}
					{formReached && (
						<div className={step === "form" ? "contents" : "hidden"}>
							<StepBody>
								<div className="flex flex-col gap-4">
									<button
										type="button"
										onClick={() => goTo("amount")}
										aria-label={`${t.trips.expense.changeAmount}: ${original === null ? amount : shown(original)}`}
										className="self-center px-3 py-1 rounded-inner flex flex-col items-center gap-0.5 cursor-pointer active:bg-selected focus-visible:outline-2 focus-visible:outline-foreground"
									>
										<AmountSummary amount={amount} currency={currency} symbol={symbol(currency)} />
										{/* Alta una riga anche vuota: quando gli euro arrivano i dettagli non scendono. */}
										{currency !== home && (
											<span className="min-h-5 text-note text-muted tabular-nums">
												{total !== null && `${money(total)}${charged === null ? ` · ${rateSource}` : ""}`}
											</span>
										)}
									</button>

									{!alone && (
										<div className="flex flex-col gap-1">
											<p id={`${ids}-payer`} className="text-note font-medium text-foreground">
												{t.trips.expense.whoPaid}
											</p>
											<ChipRow role="radiogroup" aria-labelledby={`${ids}-payer`}>
												{trip.people.map((p) => (
													<Chip
														key={p.person_id}
														role="radio"
														aria-checked={payerId === p.person_id}
														selected={payerId === p.person_id}
														onClick={() => setPayerId(p.person_id)}
													>
														{name(p.person_id)}
													</Chip>
												))}
											</ChipRow>
										</div>
									)}

									{/* Solo quando sono i miei soldi a muoversi. */}
									{mine && <TripPayField label={t.trips.pay.how} pay={pay} hint={cashHint} />}

									{!alone && (
										<div role="group" aria-labelledby={`${ids}-for`} className="flex flex-col gap-1">
											<div className="flex items-baseline justify-between gap-3">
												<p id={`${ids}-for`} className="text-note font-medium text-foreground">
													{t.trips.expense.forWhom}
												</p>
												{each && <p className="text-note font-medium tabular-nums">{each}</p>}
											</div>
											{split === "uguali" ? (
												<div className="flex flex-wrap gap-x-2">
													{trip.people.map((p) => {
														const inside = forWhom.has(p.person_id);
														return (
															<Chip
																key={p.person_id}
																role="checkbox"
																aria-checked={inside}
																selected={inside}
																onClick={() => toggle(p.person_id)}
															>
																{inside && <Check size={14} strokeWidth={2} aria-hidden />}
																{name(p.person_id)}
															</Chip>
														);
													})}
												</div>
											) : (
												<StoneGroup divider="text" className="my-1">
													{trip.people.map((p) => (
														<PartRow
															key={p.person_id}
															name={name(p.person_id)}
															partLabel={p.is_me ? t.trips.myShare : fill(t.trips.expense.partOf, { name: name(p.person_id) })}
															included={forWhom.has(p.person_id)}
															onToggle={() => toggle(p.person_id)}
															value={parts[p.person_id] ?? ""}
															onChange={(value) => setParts((prev) => ({ ...prev, [p.person_id]: value }))}
															currency={currency}
															symbol={symbol(currency)}
															share={currency !== home && shares ? money(shares.get(p.person_id) ?? 0) : null}
														/>
													))}
												</StoneGroup>
											)}
											{people.length === 0 && <p className="text-note text-aka-ink">{t.trips.expense.nobody}</p>}
											<SegmentedControl
												label={t.trips.expense.forWhom}
												options={[
													{ value: "uguali", label: t.trips.expense.equal },
													{ value: "diverse", label: t.trips.expense.different },
												]}
												value={split}
												onChange={setSplit}
											/>
											{split === "diverse" && original !== null && people.length > 0 && (
												<p aria-live="polite" className="mt-1 text-note text-muted tabular-nums">
													{missing !== 0
														? fill(missing > 0 ? t.trips.expense.missing : t.trips.expense.exceeding, {
																amount: shown(Math.abs(missing)),
															})
														: !withoutPart
															? fill(t.trips.expense.allAssigned, { amount: shown(original) })
															: withoutPart.is_me
																? t.trips.expense.myPartEmpty
																: fill(t.trips.expense.partEmpty, { name: name(withoutPart.person_id) })}
												</p>
											)}
										</div>
									)}

									<SelectField
										label={t.trips.expense.category}
										options={buildCategoryOptions(rowsOf(categories.load), undefined, 18)}
										selected={categoryId}
										onChange={setCategoryId}
										load={optionsLoad(categories, t.categories.loadError)}
									/>

									<TripNoteField label={t.trips.expense.note} placeholder={t.trips.expense.notePlaceholder} value={notes} onChange={setNotes} />
									<TripDateField label={t.trips.expense.date} value={date} onChange={setDate} />

									{currency !== home && (
										<Field
											id={homeField}
											label={fill(t.trips.expense.homeAmount, { currency: currencyPlural(home, locale) })}
											inputMode={amountInputMode(home)}
											placeholder="0"
											value={chargedText}
											onChange={(e) => setWritten({ text: e.target.value, saved: false })}
											leading={currencySymbol(home, locale)}
											hint={homeHint}
											error={amountErrorMessage(chargedParsed, t, locale, home) ?? undefined}
										/>
									)}
								</div>
							</StepBody>
							<EntryFooter
								editing={expense !== null}
								valid={valid}
								save={save}
								remove={() => deleteTripExpense(id)}
								labels={{
									save: expense ? t.trips.expense.saveChanges : t.trips.expense.save,
									delete: t.trips.expense.delete,
									saved: t.trips.announce.expenseSaved,
									deleted: t.trips.announce.expenseDeleted,
								}}
								onClose={onClose}
							/>
						</div>
					)}
				</>
			)}
		</StepSheet>
	);
}

/** Una persona negli «Importi diversi»: partecipa o no, e quanto le tocca nella valuta della spesa. */
function PartRow({
	name,
	partLabel,
	included,
	onToggle,
	value,
	onChange,
	currency,
	symbol,
	share,
}: {
	name: string;
	/** Il nome del campo: «La parte di Anna», e per me «La tua parte». */
	partLabel: string;
	included: boolean;
	onToggle: () => void;
	value: string;
	onChange: (value: string) => void;
	currency: string;
	symbol: string;
	share: string | null;
}) {
	const { t, locale } = useI18n();
	const errorId = useId();
	const error = included ? amountErrorMessage(parseAmountInput(value, locale, currency), t, locale, currency) : null;
	return (
		<div className="flex flex-wrap items-center gap-x-3 min-h-16 pl-4 pr-3 py-2">
			<button
				type="button"
				role="checkbox"
				aria-checked={included}
				onClick={onToggle}
				className="flex items-center gap-3 flex-1 min-w-0 min-h-11 text-left cursor-pointer rounded-inner focus-visible:outline-2 focus-visible:outline-foreground"
			>
				<CheckMark checked={included} />
				<span className="truncate text-body font-medium">{name}</span>
			</button>
			{included && (
				<>
					{share && <span className="shrink-0 text-note text-muted tabular-nums">{share}</span>}
					<span className="field-ring shrink-0 w-32 flex items-center gap-2 h-11 px-3 rounded-inner bg-field">
						<span className="shrink-0 text-note text-muted">{symbol}</span>
						<input
							aria-label={partLabel}
							aria-invalid={error ? true : undefined}
							aria-describedby={error ? errorId : undefined}
							inputMode={amountInputMode(currency)}
							placeholder="0"
							value={value}
							onChange={(e) => onChange(e.target.value)}
							className="flex-1 min-w-0 h-full bg-transparent text-body text-right text-foreground tabular-nums placeholder:text-muted outline-none"
						/>
					</span>
					{error && (
						<p id={errorId} role="alert" className="basis-full mt-1 text-note text-right text-aka-ink">
							{error}
						</p>
					)}
				</>
			)}
		</div>
	);
}

export function TripNoteField({
	label,
	placeholder,
	value,
	onChange,
}: {
	label: string;
	placeholder: string;
	value: string;
	onChange: (value: string) => void;
}) {
	return (
		<div>
			{/* Il limite conta come Postgres, non come `maxLength` (#220). */}
			<Field label={label} placeholder={placeholder} value={value} onChange={(e) => onChange(limitNotesInput(value, e.target.value))} />
			<NotesCounter value={value} />
		</div>
	);
}

export function TripDateField({ label, value, onChange }: { label: string; value: Date; onChange: (value: Date) => void }) {
	const id = useId();
	return (
		<div className="flex flex-col gap-2">
			<span id={id} className="text-note font-medium text-foreground">
				{label}
			</span>
			<DatePicker
				variant="field"
				labelledBy={id}
				value={value.toLocaleDateString("sv-SE")}
				// Mezzogiorno: attorno al cambio dell'ora la mezzanotte può ricadere nel giorno prima.
				onChange={(iso) => onChange(new Date(`${iso}T12:00:00`))}
			/>
		</div>
	);
}
