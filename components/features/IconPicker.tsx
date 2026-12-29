"use client";

import { useDeferredValue, useId, useLayoutEffect, useRef, useState } from "react";
import { Search, X } from "lucide-react";
import BottomSheetShell from "@/components/UI/BottomSheetShell";
import Button from "@/components/UI/Button";
import CategoryIcon from "@/components/UI/CategoryIcon";
import Field from "@/components/UI/Field";
import { fill, plural } from "@/lib/i18n/format";
import { ICON_WORDS } from "@/lib/i18n/dictionaries/icons";
import {
	canonicalIcon,
	ICON_THEME_IDS,
	ICON_THEMES,
	isRetiredIcon,
	searchIcons,
	SUGGESTED_ICONS,
	type IconContext,
	type IconId,
} from "@/lib/icon-library";
import { useI18n } from "./I18nProvider";

/**
 * La scelta dell'icona di una categoria o di un obiettivo (#147), una per tutti
 * e due i pannelli: scritta due volte divergerebbe alla prima modifica.
 *
 * Nel modulo stanno le proposte per il tipo, così il caso comune resta a un
 * tocco; «Tutte le icone» apre la libreria in un pannello suo, con la ricerca e
 * i temi. Duecento icone dentro il modulo avrebbero spinto «Salva» in fondo a
 * uno scorrimento di duemila pixel.
 *
 * L'icona scelta fuori dalle proposte (o ritirata, o di un altro tipo) sta per
 * prima nel modulo: ciò che si salva si vede sempre.
 */
interface IconPickerProps {
	label: string;
	/** Da quali proposte partire: il tipo della categoria, o «obiettivo». */
	context: IconContext;
	/** L'id scritto nel database, anche vecchio o ritirato. */
	value: string;
	onChange: (icon: IconId) => void;
}

/** Tante colonne quante ne entrano da 52: sei su un telefono, otto sul computer. */
const GRID = "grid grid-cols-[repeat(auto-fill,minmax(3.25rem,1fr))] gap-2";

export default function IconPicker({ label, context, value, onChange }: IconPickerProps) {
	const { t } = useI18n();
	const labelId = useId();
	const [open, setOpen] = useState(false);

	const chosen = canonicalIcon(value);
	const suggested: readonly IconId[] = SUGGESTED_ICONS[context];
	const outside = chosen !== null && !suggested.includes(chosen);
	/*
	 * ⚠️ La casella scelta si disegna con l'id SCRITTO, e toccarla non fa niente.
	 * Un'icona ritirata sta al posto della sua gemella, ma ha un disegno suo, ed è
	 * quello che si vede nelle liste: mostrare la gemella voleva dire segnare come
	 * scelto un disegno mai scelto, e scriverlo al primo tocco. «Ristoranti»
	 * nasce così.
	 */
	const tile = (id: IconId) =>
		id === chosen ? (
			<IconTile key={id} id={id} drawing={value} chosen onChoose={() => {}} />
		) : (
			<IconTile key={id} id={id} chosen={false} onChoose={onChange} />
		);

	return (
		<div className="flex flex-col gap-2">
			<p id={labelId} className="text-note font-medium text-foreground">
				{label}
			</p>
			<div role="group" aria-labelledby={labelId} className={GRID}>
				{outside && tile(chosen)}
				{suggested.map(tile)}
			</div>
			<Button variant="secondary" size="compact" onClick={() => setOpen(true)} className="mt-1 w-full">
				{t.icons.all}
			</Button>

			{open && (
				<IconLibrary
					// Una ritirata lì non c'è: nessuna casella è la scelta.
					chosen={isRetiredIcon(value) ? null : chosen}
					onChoose={(id) => {
						onChange(id);
						setOpen(false);
					}}
					onClose={() => setOpen(false)}
				/>
			)}
		</div>
	);
}

/** Tutta la libreria: la ricerca, e sotto le icone per tema o i risultati. */
function IconLibrary({
	chosen,
	onChoose,
	onClose,
}: {
	chosen: IconId | null;
	onChoose: (icon: IconId) => void;
	onClose: () => void;
}) {
	const { locale, t } = useI18n();
	const titleId = useId();
	const headingId = useId();
	const words = ICON_WORDS[locale];

	const [query, setQuery] = useState("");
	// Il campo risponde subito, la griglia un attimo dopo: su un telefono lento
	// ridisegnare duecento icone a ogni lettera farebbe aspettare la tastiera.
	const wanted = useDeferredValue(query.trim());
	const results = wanted ? searchIcons(wanted, words) : null;

	// Una ricerca nuova si legge dall'inizio: i nomi trovati stanno per primi, e
	// da metà elenco restavano sopra il bordo. Di colpo: il contenuto è un altro.
	const headerRef = useRef<HTMLDivElement>(null);
	useLayoutEffect(() => {
		const scroller = headerRef.current?.parentElement;
		if (scroller) scroller.scrollTop = 0;
	}, [wanted]);

	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			{/* Titolo, «Chiudi» e ricerca restano in cima mentre le icone scorrono.
			    ⚠️ `sticky` conta dal bordo INTERNO del margine del pannello: con
			    `top-0` restava scoperta la fascia del margine (24 sul computer), e le
			    icone ricomparivano sopra la ricerca. La testata si incolla al bordo
			    vero, e da `lg:` il margine se lo porta dentro. */}
			<div ref={headerRef} className="sticky -top-2 lg:-top-6 lg:-mt-6 lg:pt-6 z-10 shrink-0 bg-sheet -mx-5 px-5 lg:-mx-7 lg:px-7 pb-3">
				<div data-sheet-title="" className="flex items-center gap-1 shrink-0">
					<h2 id={titleId} className="flex-1 min-w-0 text-section">
						{t.icons.title}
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
						placeholder={t.icons.searchPlaceholder}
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

			{/* Chi non vede la griglia sente quante ne sono rimaste. Sempre montata: una regione che
			    nasce col suo testo può non essere letta. */}
			<p role="status" className="sr-only">
				{results && (results.length > 0 ? plural(t.icons.results, results.length, locale) : fill(t.icons.noResults, { query: wanted }))}
			</p>

			{/* Riempie l'altezza che il guscio concede (90dvh, 85 sul computer) meno
			    intestazione e ricerca, anche con due risultati: il pannello non si
			    accorcia sotto le dita mentre si scrive. Lo `scroll-mt` è l'altezza della
			    testata: col Tab all'indietro il fuoco non le finisce sotto. */}
			<div className="[&_button]:scroll-mt-44 min-h-[calc(90dvh-12rem)] lg:min-h-[calc(85dvh/var(--app-zoom,1)-12rem)] shrink-0">
				{results === null ? (
					<div className="flex flex-col gap-6">
						{ICON_THEME_IDS.map((theme) => (
							<section key={theme} aria-labelledby={`${headingId}-${theme}`} className="flex flex-col gap-2">
								<h3 id={`${headingId}-${theme}`} className="text-note font-medium text-muted">
									{words.themes[theme]}
								</h3>
								<IconGrid icons={ICON_THEMES[theme]} chosen={chosen} onChoose={onChoose} />
							</section>
						))}
					</div>
				) : results.length > 0 ? (
					<IconGrid icons={results} chosen={chosen} onChoose={onChoose} />
				) : (
					<p className="text-body text-muted text-center py-8 wrap-break-word">
						{fill(t.icons.noResults, { query: wanted })}
					</p>
				)}
			</div>
		</BottomSheetShell>
	);
}

function IconGrid({
	icons,
	chosen,
	onChoose,
}: {
	icons: readonly IconId[];
	chosen: IconId | null;
	onChoose: (icon: IconId) => void;
}) {
	return (
		<div className={GRID}>
			{icons.map((id) => (
				<IconTile key={id} id={id} chosen={id === chosen} onChoose={onChoose} />
			))}
		</div>
	);
}

/**
 * Una casella della griglia: senza scritta, quindi il nome lo dice l'`aria-label`
 * e, col mouse, il `title`. La scelta la dicono il fondo e l'anello, come in un
 * chip, non il colore del tipo.
 */
function IconTile({
	id,
	drawing = id,
	chosen,
	onChoose,
}: {
	id: IconId;
	drawing?: string;
	chosen: boolean;
	onChoose: (icon: IconId) => void;
}) {
	const { locale } = useI18n();
	const { label } = ICON_WORDS[locale].icons[id];
	return (
		<button
			type="button"
			onClick={() => onChoose(id)}
			aria-label={label}
			title={label}
			aria-pressed={chosen}
			className={`h-13 rounded-inner flex items-center justify-center cursor-pointer press-small focus-visible:outline-2 focus-visible:outline-foreground ${
				chosen ? "surface-selected text-foreground" : "field-ring bg-field text-muted"
			}`}
		>
			<CategoryIcon name={drawing} />
		</button>
	);
}
