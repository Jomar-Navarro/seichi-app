"use client";

import { useState } from "react";
import { deleteTripExpense, saveTripExpense } from "@/app/(main)/viaggi/actions";
import Field from "@/components/UI/Field";
import SelectField from "@/components/UI/SelectField";
import StepSheet, { StepBody, useSteps } from "@/components/UI/StepSheet";
import { rowsOf } from "@/components/UI/useClientRows";
import { amountErrorMessage, amountInputMode, formatAmountInput, parseAmountInput } from "@/lib/amount";
import { dbInstant, sameDayInstant } from "@/lib/dates";
import { currencySymbol } from "@/lib/i18n/format";
import { formatRate, tripCurrencyOptions } from "@/lib/trip-money";
import type { Trip, TripExpense } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import { TripDateField } from "./TripExpenseSheet";
import { EntryFooter, TripAccountField, useTripAccount } from "./TripPieces";

interface TripCashSheetProps {
	trip: Trip;
	/** `null` = un cambio nuovo. */
	exchange: TripExpense | null;
	onClose: () => void;
}

/**
 * «Ho cambiato dei soldi» (#306, scheda `viaggi.md` § 3): i due importi della ricevuta, e il
 * cambio ne risulta. Non è un campo: chiederlo vorrebbe dire far scrivere quello ufficiale,
 * che non è ciò che si è pagato.
 */
export default function TripCashSheet({ trip, exchange, onClose }: TripCashSheetProps) {
	const { t, locale, currency: home } = useI18n();
	const { carrierRef } = useSteps("form");
	const last = trip.expenses.find((e) => e.kind === "cambio");
	const me = trip.people.find((p) => p.is_me)?.person_id ?? "";

	const [id] = useState(() => exchange?.id ?? newUuid());
	const [given, setGiven] = useState(() => (exchange ? formatAmountInput(exchange.amount, locale) : ""));
	const [received, setReceived] = useState(() => (exchange ? formatAmountInput(exchange.original_amount, locale) : ""));
	const [currency, setCurrency] = useState(() => {
		const proposed = (exchange ?? last)?.currency ?? trip.currency;
		return proposed === home ? "" : proposed;
	});
	const [date, setDate] = useState(() => (exchange ? new Date(dbInstant(exchange.date)) : new Date()));
	const from = useTripAccount(last?.account_id ?? trip.pay_account_id, exchange?.account_id ?? null);
	// Senza un conto per i contanti non se ne indovina uno: finirebbero su quello di prima.
	const to = useTripAccount(
		last?.to_account_id ?? null,
		exchange?.to_account_id ?? null,
		(rows) => rows.find((a) => !a.archived && a.type === "contanti")?.id ?? null,
	);
	const noCashAccount =
		to.accounts.load.status === "ready" && !rowsOf(to.accounts.load).some((a) => !a.archived && a.type === "contanti");

	const givenParsed = parseAmountInput(given, locale, home);
	const receivedParsed = parseAmountInput(received, locale, currency || home);
	const amount = givenParsed.status === "ok" && givenParsed.value > 0 ? givenParsed.value : null;
	const original = receivedParsed.status === "ok" && receivedParsed.value > 0 ? receivedParsed.value : null;
	const valid = amount !== null && original !== null && currency !== "" && from.confirmed && to.confirmed;

	const save = () =>
		saveTripExpense({
			id,
			tripId: trip.id,
			kind: "cambio",
			date: sameDayInstant(date),
			payerId: me,
			payeeId: null,
			originalAmount: original ?? 0,
			currency,
			amount: amount ?? 0,
			split: null,
			shares: [],
			accountId: from.accountId,
			toAccountId: to.accountId,
			categoryId: null,
			notes: exchange?.notes ?? null,
		});

	return (
		<StepSheet
			onClose={onClose}
			title={exchange ? t.trips.cash.editTitle : t.trips.cash.newTitle}
			subtitle={t.trips.cash.subtitle}
			carrierRef={carrierRef}
		>
			{() => (
				<>
					<StepBody>
						<div className="flex flex-col gap-4">
							<Field
								label={t.trips.cash.given}
								inputMode={amountInputMode(home)}
								placeholder="0"
								value={given}
								onChange={(e) => setGiven(e.target.value)}
								leading={currencySymbol(home, locale)}
								hint={t.trips.cash.givenHint}
								error={amountErrorMessage(givenParsed, t, locale, home) ?? undefined}
							/>
							<TripAccountField label={t.trips.expense.account} state={from} />
							<Field
								label={t.trips.cash.received}
								inputMode={amountInputMode(currency || home)}
								placeholder="0"
								value={received}
								onChange={(e) => setReceived(e.target.value)}
								leading={currency || undefined}
								error={(currency && amountErrorMessage(receivedParsed, t, locale, currency)) || undefined}
							/>
							<SelectField
								label={t.trips.cash.currency}
								options={tripCurrencyOptions(locale).filter((o) => o.value !== home)}
								selected={currency}
								onChange={setCurrency}
							/>
							<TripAccountField label={t.trips.cash.where} state={to} hint={noCashAccount ? t.trips.cash.noAccount : t.trips.cash.whereHint} />
							{amount !== null && original !== null && currency !== "" && (
								<div aria-live="polite" className="py-1 text-center">
									<p className="text-note text-muted">{t.trips.cash.rate}</p>
									<p className="text-title tabular-nums">{formatRate(amount, original, currency, home, locale)}</p>
									<p className="mt-0.5 text-note text-muted">{t.trips.cash.rateHint}</p>
								</div>
							)}
							<TripDateField label={t.trips.expense.date} value={date} onChange={setDate} />
						</div>
					</StepBody>
					<EntryFooter
						editing={exchange !== null}
						valid={valid}
						save={save}
						remove={() => deleteTripExpense(id)}
						labels={{
							save: exchange ? t.trips.expense.saveChanges : t.trips.cash.save,
							delete: t.trips.cash.delete,
							saved: t.trips.announce.cashSaved,
							deleted: t.trips.announce.cashDeleted,
						}}
						onClose={onClose}
					/>
				</>
			)}
		</StepSheet>
	);
}
