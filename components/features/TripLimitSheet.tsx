"use client";

import { useState } from "react";
import { deleteTripLimit, saveTripLimit } from "@/app/(main)/viaggi/actions";
import Field from "@/components/UI/Field";
import SegmentedControl from "@/components/UI/SegmentedControl";
import SelectField from "@/components/UI/SelectField";
import { optionsLoad, rowsOf, useCategoryRows } from "@/components/UI/useClientRows";
import { amountErrorMessage, amountInputMode, formatAmountInput, parseAmountInput } from "@/lib/amount";
import { buildCategoryOptions } from "@/lib/category-options";
import { currencySymbol, fill, formatMoney } from "@/lib/i18n/format";
import { limitTotal, tripLength } from "@/lib/plan";
import type { Trip } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import { EntryFooter, TripPanel } from "./TripPieces";

/** Il limite di una categoria nel viaggio (#312). `categoryId` è la riga toccata; `null` = da scegliere. */
export default function TripLimitSheet({ trip, categoryId, onClose }: { trip: Trip; categoryId: string | null; onClose: () => void }) {
	const { t, locale, currency } = useI18n();
	const limit = trip.limits.find((l) => l.category_id === categoryId) ?? null;
	const length = tripLength(trip.start_date, trip.end_date);

	const [id] = useState(() => limit?.id ?? newUuid());
	const [category, setCategory] = useState(categoryId ?? "");
	const [amount, setAmount] = useState(() => (limit ? formatAmountInput(limit.amount, locale) : ""));
	const [perDay, setPerDay] = useState(limit?.per_day ?? false);
	const categories = useCategoryRows("spesa");

	// Una categoria sta nel piano una volta sola: chi ha già un limite si apre dalla sua riga.
	const free = rowsOf(categories.load).filter((c) => c.id === categoryId || !trip.limits.some((l) => l.category_id === c.id));
	const parsed = parseAmountInput(amount, locale, currency);
	const value = parsed.status === "ok" && parsed.value > 0 ? parsed.value : null;
	const total = value !== null && perDay ? limitTotal({ id, category_id: category, amount: value, per_day: true, categories: null }, length) : null;

	return (
		<TripPanel title={limit ? t.trips.limit.editTitle : t.trips.limit.newTitle} onClose={onClose}>
			<div className="mt-3 flex flex-col gap-6">
				<SelectField
					label={t.trips.limit.category}
					options={buildCategoryOptions(free, undefined, 18)}
					selected={category}
					onChange={setCategory}
					load={optionsLoad(categories, t.categories.loadError)}
				/>
				<Field
					label={t.trips.limit.amount}
					inputMode={amountInputMode(currency)}
					placeholder="0"
					value={amount}
					onChange={(e) => setAmount(e.target.value)}
					leading={currencySymbol(currency, locale)}
					hint={total === null ? t.trips.limit.hint : fill(t.trips.limit.total, { amount: formatMoney(total, { locale, currency, decimals: 2 }) })}
					error={amountErrorMessage(parsed, t, locale, currency) ?? undefined}
				/>
				{/* Senza una data di ritorno i giorni non si sanno contare. */}
				{(length !== null || perDay) && (
					<SegmentedControl
						label={t.trips.limit.how}
						options={[
							{ value: "whole", label: t.trips.limit.whole },
							{ value: "day", label: t.trips.limit.perDay },
						]}
						value={perDay ? "day" : "whole"}
						onChange={(next) => setPerDay(next === "day")}
					/>
				)}
			</div>
			<EntryFooter
				inline
				editing={limit !== null}
				valid={value !== null && category !== ""}
				save={() => saveTripLimit({ id, tripId: trip.id, categoryId: category, amount: value ?? 0, perDay })}
				remove={() => deleteTripLimit(id)}
				labels={{
					save: t.trips.limit.save,
					delete: t.trips.limit.delete,
					saved: t.trips.limit.saved,
					deleted: t.trips.limit.deleted,
				}}
				onClose={onClose}
			/>
		</TripPanel>
	);
}
