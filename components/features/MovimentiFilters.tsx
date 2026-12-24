"use client";

import { useEffect, useId, useRef, useState } from "react";
import { ChevronDown, Search, X } from "lucide-react";
import Chip, { ChipRow } from "@/components/UI/Chip";
import ChoiceMenu, { type ChoiceMenuOption } from "@/components/UI/ChoiceMenu";
import SectionTitle from "@/components/UI/SectionTitle";
import TextAction from "@/components/UI/TextAction";
import { isOwnAccount } from "@/lib/accounts";
import { TRANSACTION_PERIODS, categoryTypeFor } from "@/lib/transaction-utils";
import { fill } from "@/lib/i18n/format";
import { useUIStore } from "@/store/useUIStore";
import { TRANSACTION_TYPES, type Account, type Category } from "@/types";
import { useI18n } from "./I18nProvider";

/**
 * Ricerca e filtri di Movimenti, sul modello approvato (Fase 30c, scheda
 * `docs/design/schede/movimenti.md` §2 e §4). Fino alla 30c erano un pezzo
 * solo (`Filterbar`), con chip che andavano a capo su due righe.
 */

/* ------------------------------------------------------------------ ricerca */

/**
 * Il campo di ricerca: la casella della v2 (§8, alta 52, testo da 16 o iOS
 * ingrandisce), con la lente a sinistra e la «×» per svuotarlo quando c'è del
 * testo. Non ha un'etichetta visibile: la dice la lente, e il segnaposto è
 * anche il suo nome accessibile.
 */
export function TransactionSearch({
	value,
	onChange,
	className = "",
}: {
	value: string;
	onChange: (v: string) => void;
	className?: string;
}) {
	const { t } = useI18n();
	const inputRef = useRef<HTMLInputElement>(null);
	const asked = useUIStore((s) => s.searchAsked);
	const consumeSearch = useUIStore((s) => s.consumeSearch);

	// «/» da tastiera (#172): da questa pagina o da un'altra. Il testo di prima si
	// seleziona, così scrivere lo sostituisce.
	useEffect(() => {
		if (!asked) return;
		inputRef.current?.focus();
		inputRef.current?.select();
		consumeSearch();
	}, [asked, consumeSearch]);

	return (
		<div
			// Tutta la casella è il bersaglio, come in `Field`.
			onClick={(e) => {
				if ((e.target as HTMLElement).closest("button, input")) return;
				inputRef.current?.focus();
			}}
			className={`field-ring flex items-center gap-2.5 h-13 ps-4 pe-1 rounded-inner bg-field text-foreground cursor-text ${className}`}
		>
			<Search size={20} strokeWidth={1.5} aria-hidden className="shrink-0 text-muted" />
			<input
				ref={inputRef}
				type="search"
				aria-label={t.transactions.searchPlaceholder}
				placeholder={t.transactions.searchPlaceholder}
				value={value}
				onChange={(e) => onChange(e.target.value)}
				// `[&::-webkit-search-cancel-button]:hidden`: la «×» è la nostra, una.
				className="flex-1 min-w-0 h-full bg-transparent text-body text-foreground placeholder:text-muted outline-none [&::-webkit-search-cancel-button]:hidden"
			/>
			{value && (
				<button
					type="button"
					aria-label={t.transactions.clearSearch}
					onClick={() => {
						onChange("");
						inputRef.current?.focus();
					}}
					className="shrink-0 w-11 h-11 flex items-center justify-center rounded-full text-muted cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={18} strokeWidth={1.75} aria-hidden />
				</button>
			)}
		</div>
	);
}

/* ------------------------------------------------------------------- filtri */

type FilterKey = "periodo" | "conto" | "tipo" | "categoria";

interface TransactionFiltersProps {
	/**
	 * `row` sul telefono e fino a `xl:`: chip in una riga sola che scorre in
	 * orizzontale (v2 §8). `column` sul computer: righe di un gruppo di pietra,
	 * tutte a vista mentre la lista scorre (scheda §4, **[cambia cosa fa]**).
	 * Sono gli stessi quattro filtri con le stesse tendine; la pagina li monta
	 * una volta per forma, e la copia nascosta è `display: none` (`stili.md`).
	 */
	layout: "row" | "column";
	periodo: string;
	/** Il periodo con cui la pagina si apre: diverso da lui, il chip è «scelto». */
	defaultPeriodo: string;
	/** "" = tutti i conti. */
	conto: string;
	/** "" = tutti i tipi. */
	tipo: string;
	/** "" = tutte le categorie (#9). */
	categoria: string;
	accounts: Pick<Account, "id" | "name" | "archived" | "trip_id">[];
	categories: Pick<Category, "id" | "name" | "type">[];
	onPeriodoChange: (v: string) => void;
	onContoChange: (v: string) => void;
	onTipoChange: (v: string) => void;
	onCategoriaChange: (v: string) => void;
	/**
	 * Presente solo quando c'è qualcosa da azzerare: lo decide la pagina, che
	 * conosce i valori di partenza. ⚠️ Un comando sempre presente ma inerte per
	 * metà del tempo insegna a ignorarlo.
	 */
	onReset?: () => void;
	className?: string;
}

interface FilterSpec {
	key: FilterKey;
	name: string;
	/** La scelta, come la mostra il chip. */
	value: string;
	/** La scelta, come la conosce la pagina: il valore della tendina. */
	selected: string;
	options: ChoiceMenuOption[];
	/** Diverso dal valore iniziale: il chip lo dice (scheda §2). */
	active: boolean;
	onChange: (v: string) => void;
}

export function TransactionFilters({
	layout,
	periodo,
	defaultPeriodo,
	conto,
	tipo,
	categoria,
	accounts,
	categories,
	onPeriodoChange,
	onContoChange,
	onTipoChange,
	onCategoriaChange,
	onReset,
	className = "",
}: TransactionFiltersProps) {
	const { t } = useI18n();
	/*
	 * Il filtro aperto, col comando che l'ha aperto: il menu si apre sotto di
	 * lui e gli riporta il fuoco. Preso dall'evento del tocco, non da un ref
	 * letto durante il render.
	 */
	const [open, setOpen] = useState<{ key: FilterKey; anchor: HTMLElement } | null>(null);
	const titleId = useId();

	const periodoOptions = TRANSACTION_PERIODS.map((id) => ({ value: id, label: t.transactions.periods[id] }));

	/*
	 * ⚠️ Sceglibili solo gli attivi, ma il conto SELEZIONATO resta nell'elenco
	 * anche se archiviato: senza, archiviare il conto su cui si è filtrati
	 * faceva dire al chip "Tutti i conti" sopra una lista filtrata e, con un
	 * solo conto attivo rimasto, toglieva il filtro, impossibile da azzerare.
	 */
	const selectableAccounts = accounts.filter((a) => (!a.archived && isOwnAccount(a)) || a.id === conto);
	const contoOptions = [
		{ value: "", label: t.accounts.all },
		...selectableAccounts.map((a) => ({ value: a.id, label: a.name })),
	];

	const tipoOptions = [
		{ value: "", label: t.transactions.filterAll },
		...TRANSACTION_TYPES.map((type) => ({ value: type.id, label: t.types[type.id as keyof typeof t.types] })),
	];

	/*
	 * ⚠️ Le categorie seguono il TIPO scelto, e la categoria scelta resta
	 * comunque nell'elenco (la stessa correzione dei conti archiviati). Con
	 * `categoryTypeFor` e non `tipo` nudo: i disinvestimenti usano le categorie
	 * degli investimenti (#52), e la tendina si svuoterebbe.
	 */
	const selectableCats = categories.filter(
		(c) => !tipo || c.type === categoryTypeFor(tipo) || c.id === categoria,
	);
	const categoriaOptions = [
		{ value: "", label: t.transactions.filterAllCategories },
		...selectableCats.map((c) => ({ value: c.id, label: c.name })),
	];

	const labelOf = (options: ChoiceMenuOption[], value: string) =>
		options.find((o) => o.value === value)?.label ?? options[0].label;

	const filters: FilterSpec[] = [
		{
			key: "periodo",
			name: t.transactions.filterNames.period,
			value: labelOf(periodoOptions, periodo),
			selected: periodo,
			options: periodoOptions,
			active: periodo !== defaultPeriodo,
			onChange: onPeriodoChange,
		},
		/*
			Il conto si nasconde con un conto solo: un comando che non può cambiare
			niente è rumore. ⚠️ Ma resta se un filtro È attivo (`|| conto`), o
			archiviando l'unico altro conto la lista resterebbe filtrata senza
			modo di azzerarla.
		*/
		...(selectableAccounts.length > 1 || conto
			? [
					{
						key: "conto" as const,
						name: t.transactions.filterNames.account,
						value: labelOf(contoOptions, conto),
						selected: conto,
						options: contoOptions,
						active: conto !== "",
						onChange: onContoChange,
					},
				]
			: []),
		{
			key: "tipo",
			name: t.transactions.filterNames.type,
			value: labelOf(tipoOptions, tipo),
			selected: tipo,
			options: tipoOptions,
			active: tipo !== "",
			onChange: onTipoChange,
		},
		// Nascosta senza categorie proponibili, per la stessa ragione del conto.
		...(selectableCats.length > 0 || categoria
			? [
					{
						key: "categoria" as const,
						name: t.transactions.filterNames.category,
						value: labelOf(categoriaOptions, categoria),
						selected: categoria,
						options: categoriaOptions,
						active: categoria !== "",
						onChange: onCategoriaChange,
					},
				]
			: []),
	];

	const openFilter = open ? filters.find((f) => f.key === open.key) : undefined;

	const menu = open && openFilter && (
		<ChoiceMenu
			anchor={open.anchor}
			width={layout === "column" ? "anchor" : "auto"}
			label={openFilter.name}
			options={openFilter.options}
			selected={openFilter.selected}
			onSelect={openFilter.onChange}
			onClose={(refocus) => {
				setOpen(null);
				if (refocus) open.anchor.focus();
			}}
		/>
	);

	const toggle = (key: FilterKey, anchor: HTMLElement) =>
		setOpen((o) => (o?.key === key ? null : { key, anchor }));

	if (layout === "column") {
		return (
			<section aria-labelledby={titleId} className={className}>
				<SectionTitle id={titleId}>{t.transactions.filtersTitle}</SectionTitle>
				<div className="surface-stone rounded-card overflow-hidden">
					{filters.map((f, i) => (
						<button
							key={f.key}
							type="button"
							aria-haspopup="listbox"
							aria-expanded={open?.key === f.key}
							// Lo stesso nome del chip: due span affiancati si leggerebbero «Periodo30 giorni».
							aria-label={fill(t.transactions.filterChipLabel, { name: f.name, value: f.value })}
							onClick={(e) => toggle(f.key, e.currentTarget)}
							className={`w-full min-h-13 flex items-center justify-between gap-3 px-5 text-note text-foreground text-left cursor-pointer active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground ${
								i > 0 ? "shadow-[inset_0_1px_0_var(--line)]" : ""
							}`}
						>
							<span className="text-muted">{f.name}</span>
							<span className={`flex items-center gap-1.5 min-w-0 ${f.active ? "font-semibold" : "font-medium"}`}>
								<span className="truncate">{f.value}</span>
								<ChevronDown size={16} strokeWidth={1.75} aria-hidden className="shrink-0" />
							</span>
						</button>
					))}
				</div>
				{onReset && (
					<TextAction onClick={onReset} className="mt-1">
						{t.transactions.resetFilters}
					</TextAction>
				)}
				{menu}
			</section>
		);
	}

	return (
		<div className={className}>
			{/* Una riga sola che scorre (v2 §8), fino al bordo dello schermo (`bleed`). */}
			<ChipRow bleed aria-label={t.transactions.filtersTitle} className="items-center">
				{filters.map((f) => (
					<Chip
						key={f.key}
						selected={f.active}
						aria-haspopup="listbox"
						aria-expanded={open?.key === f.key}
						aria-label={fill(t.transactions.filterChipLabel, { name: f.name, value: f.value })}
						onClick={(e) => toggle(f.key, e.currentTarget)}
						trailing={<ChevronDown size={16} strokeWidth={1.75} aria-hidden />}
						className="max-w-56"
					>
						<span className="truncate">{f.value}</span>
					</Chip>
				))}
				{onReset && (
					<TextAction onClick={onReset} className="shrink-0 px-1.5 whitespace-nowrap">
						{t.transactions.resetFilters}
					</TextAction>
				)}
			</ChipRow>
			{menu}
		</div>
	);
}
