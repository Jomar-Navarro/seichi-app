"use client";

import { useState } from "react";
import { deleteTripExpense, saveTripExpense } from "@/app/(main)/viaggi/actions";
import { AmountKeypad, AmountSummary, AmountTyped } from "@/components/UI/AmountPad";
import Button from "@/components/UI/Button";
import StepSheet, { StepBody, useSteps, WizardFooter } from "@/components/UI/StepSheet";
import { amountErrorMessage, applyAmountKey, formatAmountInput, parseAmountInput } from "@/lib/amount";
import { dbInstant, sameDayInstant } from "@/lib/dates";
import { currencySymbol, formatMoney } from "@/lib/i18n/format";
import { DIRECTION_ARROW } from "@/lib/transaction-utils";
import type { Payment, Trip, TripExpense } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import { TripDateField, TripNoteField } from "./TripExpenseSheet";
import { TripPayField, useTripPay } from "./TripPay";
import { EntryFooter, usePersonName } from "./TripPieces";

interface TripRefundSheetProps {
	trip: Trip;
	/** Un rimborso già scritto, o il pagamento toccato in «Per pareggiare». */
	refund: TripExpense | Payment;
	onClose: () => void;
}

/**
 * Un rimborso (#305, scheda `viaggi.md` § 2): chi a chi, e quanto. Nasce già compilato da
 * «Per pareggiare», quindi si apre sui dettagli; l'importo si cambia toccandolo, per chi
 * rende solo una parte.
 */
export default function TripRefundSheet({ trip, refund, onClose }: TripRefundSheetProps) {
	const { t, locale, currency } = useI18n();
	const name = usePersonName(trip.people);
	const saved = "id" in refund ? refund : null;
	const from = "id" in refund ? refund.payer_id : refund.from;
	const to = "id" in refund ? (refund.payee_id ?? "") : refund.to;
	const me = trip.people.find((p) => p.is_me)?.person_id;

	const { step, goTo, carrierRef } = useSteps("form");
	const [id] = useState(() => saved?.id ?? newUuid());
	const [amount, setAmount] = useState(() => formatAmountInput(refund.amount, locale));
	const [notes, setNotes] = useState(saved?.notes ?? "");
	const [date, setDate] = useState(() => (saved ? new Date(dbInstant(saved.date)) : new Date()));
	const pay = useTripPay(trip, saved?.account_id ?? saved?.to_account_id ?? null, "card");
	const mine = from === me || to === me;

	const parsed = parseAmountInput(amount, locale, currency);
	const value = parsed.status === "ok" && parsed.value > 0 ? parsed.value : null;
	const problem = amountErrorMessage(parsed, t, locale, currency);
	const symbol = currencySymbol(currency, locale);
	const onKey = (key: string) => setAmount((prev) => applyAmountKey(prev, key, locale, currency));

	const save = () =>
		saveTripExpense({
			id,
			tripId: trip.id,
			kind: "rimborso",
			date: sameDayInstant(date),
			payerId: from,
			payeeId: to,
			originalAmount: value ?? 0,
			currency,
			amount: value ?? 0,
			split: null,
			shares: [],
			accountId: from === me ? pay.accountId : null,
			toAccountId: to === me ? pay.accountId : null,
			categoryId: null,
			notes: notes.trim() || null,
			newCashId: mine ? pay.newCashId : null,
		});

	return (
		<StepSheet
			onClose={onClose}
			onBack={step === "amount" ? () => goTo("form") : undefined}
			title={saved ? t.trips.refundForm.editTitle : t.trips.refundForm.newTitle}
			subtitle={trip.name}
			carrierRef={carrierRef}
		>
			{() => (
				<>
					{step === "amount" && (
						<>
							<div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none flex flex-col px-5 lg:px-7">
								<div className="flex-1 min-h-35 flex flex-col items-center justify-center gap-1">
									<span className="text-note text-muted">{t.trips.refundForm.amount}</span>
									<AmountTyped amount={amount} symbol={symbol} />
									{problem && (
										<p role="alert" className="px-4 text-center text-note text-aka-ink">
											{problem}
										</p>
									)}
								</div>
								<AmountKeypad currency={currency} onKey={onKey} />
							</div>
							<WizardFooter>
								<Button onClick={() => goTo("form")} disabled={value === null} className="w-full">
									<span>{t.common.continue}</span>
								</Button>
							</WizardFooter>
						</>
					)}
					<div className={step === "form" ? "contents" : "hidden"}>
						<StepBody>
							<div className="flex flex-col gap-4">
								<button
									type="button"
									onClick={() => goTo("amount")}
									aria-label={`${t.trips.expense.changeAmount}: ${value === null ? amount : formatMoney(value, { locale, currency, decimals: 2 })}`}
									className="self-center mb-1 px-3 py-1 rounded-inner flex flex-col items-center gap-0.5 cursor-pointer active:bg-selected focus-visible:outline-2 focus-visible:outline-foreground"
								>
									<span className="text-caption text-muted">{`${name(from)} ${DIRECTION_ARROW} ${name(to)}`}</span>
									<AmountSummary amount={amount} currency={currency} symbol={symbol} />
								</button>
								{mine && (
									<TripPayField
										label={from === me ? t.trips.pay.howGiven : t.trips.pay.howReceived}
										cardLabel={t.trips.pay.transfer}
										pay={pay}
									/>
								)}
								<TripDateField label={t.trips.expense.date} value={date} onChange={setDate} />
								<TripNoteField
									label={t.trips.expense.note}
									placeholder={t.trips.refundForm.notePlaceholder}
									value={notes}
									onChange={setNotes}
								/>
								<p className="text-note text-muted">{t.trips.refundForm.hint}</p>
							</div>
						</StepBody>
						<EntryFooter
							editing={saved !== null}
							valid={value !== null && (!mine || pay.confirmed)}
							save={save}
							remove={() => deleteTripExpense(id)}
							labels={{
								save: saved ? t.trips.expense.saveChanges : t.trips.refundForm.save,
								delete: t.trips.refundForm.delete,
								saved: t.trips.announce.refundSaved,
								deleted: t.trips.announce.refundDeleted,
							}}
							onClose={onClose}
						/>
					</div>
				</>
			)}
		</StepSheet>
	);
}
