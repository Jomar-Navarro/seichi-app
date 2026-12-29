"use client";

import { useDeferredValue, useId, useLayoutEffect, useRef, useState } from "react";
import { Check, Search, X } from "lucide-react";
import { useI18n } from "@/components/features/I18nProvider";
import BottomSheetShell from "@/components/UI/BottomSheetShell";
import Field from "@/components/UI/Field";
import { SelectTrigger } from "@/components/UI/SelectField";
import { StoneGroup } from "@/components/UI/Surface";
import { currencyBook, currencyRows, searchCurrencies, type CurrencyRow } from "@/lib/currency-search";
import { CURRENCY_WORDS } from "@/lib/i18n/dictionaries/currency-words";
import { fill, plural } from "@/lib/i18n/format";
import { currencyName, currencyPlural } from "@/lib/trip-money";

/**
 * «Scegli la valuta» (#344): si trova dal paese, dal nome o dalla sigla. Serve in viaggio,
 * anche senza rete: import statici, niente `next/dynamic` e nessuna richiesta.
 */

interface TripCurrencyPickerProps {
	/** Le valute già usate nel viaggio, nell'ordine in cui arrivano; `[]` per uno nuovo. */
	inPlay: readonly string[];
	selected: string;
	/** La valuta dei propri conti, dove non si può scegliere: chi la cerca legge perché. */
	without?: string;
	/** La valuta dei propri conti, dove `useI18n()` non la sa: la pagina senza rete (#309). */
	home?: string;
	onSelect: (code: string) => void;
	onClose: () => void;
}

export function TripCurrencyPicker({ inPlay, selected, without, home, onSelect, onClose }: TripCurrencyPickerProps) {
	const { locale, t, currency } = useI18n();
	const words = t.trips.currencies;
	const titleId = useId();
	const headingId = useId();
	const book = currencyBook(locale, CURRENCY_WORDS[locale]);
	const offered = (rows: readonly CurrencyRow[]) => rows.filter((row) => row.code !== without);

	const [query, setQuery] = useState("");
	const wanted = useDeferredValue(query.trim());
	const search = wanted ? searchCurrencies(book, wanted) : null;
	const rows = search?.kind === "rows" ? search.rows : [];
	const found = offered(rows);
	const used = offered(currencyRows(book, inPlay));
	/** La valuta c'è, ma qui non si può scegliere: quale, e perché. */
	const reason =
		search === null || found.length > 0
			? null
			: rows.length > 0
				? { title: rows[0].name, hint: words.own }
				: search.kind === "missing"
					? {
							title: fill(words.missing, { country: search.country, currency: search.currency }),
							hint: fill(without ? words.missingCash : words.missingHint, { currency: currencyPlural(home ?? currency, locale) }),
						}
					: null;
	const nothing = search !== null && found.length === 0 && !reason && [fill(words.noResults, { query: wanted }), words.noResultsHint];

	// Una ricerca nuova si legge dall'inizio, come nella libreria delle icone.
	const headerRef = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const scroller = headerRef.current?.parentElement;
		if (scroller) scroller.scrollTop = 0;
	}, [wanted]);

	const list = (rows: readonly CurrencyRow[]) => (
		<StoneGroup divider="text">
			{rows.map(({ code, name, countries }) => (
				<button
					key={code}
					type="button"
					aria-pressed={code === selected}
					onClick={() => {
						// Ritoccare quella scelta è uscire: chi apre ricomincia l'importo a ogni valuta nuova.
						if (code !== selected) onSelect(code);
						onClose();
					}}
					className="w-full min-h-16 px-5 py-2 flex items-center gap-4 text-left text-foreground cursor-pointer hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
				>
					<span className="flex-1 min-w-0 flex flex-col">
						<span className="text-body font-medium">{name}</span>
						<span className="text-note text-muted truncate">{countries}</span>
					</span>
					{code === selected && <Check size={20} strokeWidth={1.75} aria-hidden className="shrink-0" />}
					<span className="shrink-0 text-note text-muted tabular-nums">{code}</span>
				</button>
			))}
		</StoneGroup>
	);

	const section = (id: string, title: string, rows: readonly CurrencyRow[]) => (
		<section aria-labelledby={`${headingId}-${id}`} className="flex flex-col gap-2">
			<h3 id={`${headingId}-${id}`} className="text-note font-medium text-muted">
				{title}
			</h3>
			{list(rows)}
		</section>
	);

	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			{/* La testata di `IconLibrary` (`IconPicker.tsx`): `-top-2`, non `top-0`. */}
			<div ref={headerRef} className="sticky -top-2 lg:-top-6 lg:-mt-6 lg:pt-6 z-10 shrink-0 bg-sheet -mx-5 px-5 lg:-mx-7 lg:px-7 pb-5">
				<div data-sheet-title="" className="flex items-center gap-1 shrink-0">
					<h2 id={titleId} className="flex-1 min-w-0 text-section">
						{words.title}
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

				<div className="pt-2">
					<Field
						label={t.icons.search}
						placeholder={words.searchPlaceholder}
						value={query}
						onChange={(e) => setQuery(e.target.value)}
						autoComplete="off"
						autoCorrect="off"
						spellCheck={false}
						enterKeyHint="search"
						leading={<Search size={18} strokeWidth={1.75} aria-hidden />}
						trailing={
							query ? (
								<button
									type="button"
									onClick={(e) => {
										// Il bottone sparisce con le lettere: il fuoco torna al campo.
										e.currentTarget.parentElement?.querySelector("input")?.focus();
										setQuery("");
									}}
									aria-label={t.icons.clearSearch}
									className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center rounded-full text-muted cursor-pointer press-small focus-visible:outline-2 focus-visible:outline-foreground"
								>
									<X size={18} strokeWidth={1.75} />
								</button>
							) : undefined
						}
					/>
				</div>
			</div>

			{/* Sempre montata: una regione che nasce col suo testo può non essere letta. */}
			<p role="status" className="sr-only">
				{found.length > 0 ? plural(words.results, found.length, locale) : reason ? `${reason.title}. ${reason.hint}` : nothing ? nothing.join(". ") : ""}
			</p>

			{/* L'altezza non cambia coi risultati: il pannello non si accorcia mentre si scrive. */}
			<div className="[&_button]:scroll-mt-44 min-h-[calc(90dvh-12rem)] lg:min-h-[calc(85dvh/var(--app-zoom,1)-12rem)] shrink-0">
				{search === null ? (
					used.length > 0 ? (
						<div className="flex flex-col gap-5">
							{section("viaggio", words.inTrip, used)}
							{section("tutte", words.all, offered(book.all))}
						</div>
					) : (
						list(offered(book.all))
					)
				) : found.length > 0 ? (
					list(found)
				) : reason ? (
					<div className="flex flex-col items-center text-center py-3">
						<p className="text-body font-medium">{reason.title}</p>
						<p className="mt-1 max-w-75 text-note text-muted text-balance">{reason.hint}</p>
					</div>
				) : (
					nothing && (
						<div className="text-body text-muted text-center py-8 wrap-break-word">
							{nothing.map((line) => (
								<p key={line}>{line}</p>
							))}
						</div>
					)
				)}
			</div>
		</BottomSheetShell>
	);
}

interface CurrencyFieldProps {
	label: string;
	/** Il codice scelto, o `""` finché non si è scelto. */
	value: string;
	inPlay: readonly string[];
	without?: string;
	onChange: (code: string) => void;
}

/** Il campo di un modulo: la casella di `SelectField`, che apre il pannello. */
export function CurrencyField({ label, value, inPlay, without, onChange }: CurrencyFieldProps) {
	const { locale, t } = useI18n();
	const [open, setOpen] = useState(false);

	return (
		<div className="flex flex-col gap-2">
			<SelectTrigger
				label={label}
				value={value ? `${currencyName(value, locale)} · ${value}` : fill(t.common.selectPlaceholder, { field: label.toLowerCase() })}
				muted={!value}
				aria-haspopup="dialog"
				aria-expanded={open}
				onClick={() => setOpen(true)}
			/>
			{open && (
				<TripCurrencyPicker
					inPlay={inPlay}
					selected={value}
					without={without}
					onSelect={onChange}
					onClose={() => setOpen(false)}
				/>
			)}
		</div>
	);
}
