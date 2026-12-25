"use client";

import { ArrowLeftRight, ChevronDown } from "lucide-react";
import { useState } from "react";
import Chip, { ChipRow } from "@/components/UI/Chip";
import { fill } from "@/lib/i18n/format";
import { currencyPlural } from "@/lib/trip-money";
import { useI18n } from "./I18nProvider";
import { TripCurrencyPicker } from "./TripCurrencyPicker";

/**
 * Le valute sotto l'importo che si scrive (#307): un chip per quelle a portata di tocco, e
 * «Altra valuta» per tutte (#344). Nel pannello della spesa e in quello senza rete (#309).
 */
export default function CurrencyChips({
	currencies,
	home,
	onSwitch,
}: {
	/** Davanti c'è quella in cui si scrive, che è già la cifra: i chip sono delle altre. */
	currencies: readonly string[];
	/** La valuta dei propri conti, dove `useI18n()` non la sa: la pagina senza rete. */
	home?: string;
	onSwitch: (currency: string) => void;
}) {
	const { t, locale } = useI18n();
	const [picking, setPicking] = useState(false);
	return (
		<>
			{/* Una riga che scorre (v2 §8): una in più spingerebbe il tastierino sotto il bottone in fondo. Dal computer
			    va a capo: lì il posto c'è, e col mouse la riga non si scorre. */}
			<ChipRow className="max-w-full lg:flex-wrap lg:justify-center">
				{/* La chiave è il posto e non la valuta: il fuoco resta sul chip toccato. */}
				{currencies.slice(1).map((code, place) => (
					<Chip key={place} onClick={() => onSwitch(code)}>
						<ArrowLeftRight size={14} strokeWidth={1.75} aria-hidden />
						{fill(t.trips.expense.writeIn, { currency: currencyPlural(code, locale) })}
					</Chip>
				))}
				<Chip
					aria-haspopup="dialog"
					aria-expanded={picking}
					onClick={() => setPicking(true)}
					trailing={<ChevronDown size={16} strokeWidth={1.75} aria-hidden />}
				>
					{t.trips.expense.otherCurrency}
				</Chip>
			</ChipRow>
			{picking && (
				<TripCurrencyPicker
					inPlay={currencies}
					selected={currencies[0]}
					home={home}
					onSelect={onSwitch}
					onClose={() => setPicking(false)}
				/>
			)}
		</>
	);
}
