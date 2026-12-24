"use client";

import { ArrowLeftRight, ChevronDown } from "lucide-react";
import Chip, { ChipRow } from "@/components/UI/Chip";
import ChoiceMenu from "@/components/UI/ChoiceMenu";
import { fill } from "@/lib/i18n/format";
import { currencyPlural, tripCurrencyOptions } from "@/lib/trip-money";
import { useI18n } from "./I18nProvider";

/**
 * Le valute sotto l'importo che si scrive (#307): un chip per quelle a portata di tocco, e
 * «Altra valuta» per tutte. Nel pannello della spesa e in quello senza rete (#309).
 */
export default function CurrencyChips({
	currencies,
	menu,
	onMenu,
	onSwitch,
}: {
	/** Davanti c'è quella in cui si scrive, che è già la cifra: i chip sono delle altre. */
	currencies: readonly string[];
	/** Il chip che ha aperto l'elenco, o `null` da chiuso. Lo tiene chi scrive l'importo: a elenco aperto la tastiera fisica non deve scriverci. */
	menu: HTMLElement | null;
	onMenu: (chip: HTMLElement | null) => void;
	onSwitch: (currency: string) => void;
}) {
	const { t, locale } = useI18n();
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
					aria-haspopup="listbox"
					aria-expanded={menu !== null}
					onClick={(e) => onMenu(menu ? null : e.currentTarget)}
					trailing={<ChevronDown size={16} strokeWidth={1.75} aria-hidden />}
				>
					{t.trips.expense.otherCurrency}
				</Chip>
			</ChipRow>
			{menu && (
				<ChoiceMenu
					anchor={menu}
					label={t.trips.expense.otherCurrency}
					options={tripCurrencyOptions(locale)}
					selected={currencies[0]}
					onSelect={onSwitch}
					onClose={(refocus) => {
						onMenu(null);
						if (refocus) menu.focus();
					}}
				/>
			)}
		</>
	);
}
