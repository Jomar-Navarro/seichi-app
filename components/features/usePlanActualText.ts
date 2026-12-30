import { useI18n } from "./I18nProvider";
import { fill, formatMoney } from "@/lib/i18n/format";
import type { PlanRow } from "@/lib/plan";
import { rowActual, type SideActual } from "@/lib/plan-actuals";

export interface PlanActualText {
	/** «—» per una riga libera: non si sa quali movimenti siano suoi. */
	amount: string;
	/** La distanza dal previsto, o perché la cifra non c'è. */
	note: string | null;
	warn: boolean;
	trip: string | null;
	/** La parte del previsto; `null` per una riga libera. */
	share: number | null;
}

/** L'effettivo di una riga in parole, le stesse nella tabella, nell'elenco e nel pannello. */
export function usePlanActualText() {
	const { t, locale, currency } = useI18n();
	// Nella colonna stretta va a capo: il simbolo non si stacca dalla cifra.
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 }).replace(" ", "\u00a0");
	return (row: PlanRow, side: SideActual): PlanActualText => {
		const actual = rowActual(row, side);
		if (!actual) return { amount: "—", note: t.plan.noCategory, warn: false, trip: null, share: null };
		return {
			amount: money(actual.amount),
			note: actual.gap && fill(t.plan.gaps[actual.gap.kind], { amount: money(actual.gap.amount) }),
			warn: actual.gap?.warn ?? false,
			trip: actual.trip !== 0 ? fill(t.plan.ofWhichTrip, { amount: money(actual.trip) }) : null,
			share: actual.share,
		};
	};
}
