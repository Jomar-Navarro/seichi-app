"use client";

import { Fragment, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Check } from "lucide-react";
import MenuSurface from "./MenuSurface";
import { useDismissLayer } from "./useDialog";
import { layoutRect, layoutViewport } from "@/lib/app-zoom";

/**
 * La tendina di un filtro (Fase 30c): un elenco di scelte che si apre sotto il
 * comando che l'ha aperto, un chip o una riga di un gruppo.
 *
 * ⚠️ `position: fixed`, con le coordinate prese all'apertura, e non `absolute`:
 * i chip stanno in una riga che scorre in orizzontale e le righe in un gruppo
 * con `overflow-hidden`, e tutti e due ritaglierebbero un menu `absolute`
 * (`stili.md`). È la scelta di `RowMenu`, per la stessa ragione; il menu si
 * chiude a ogni scorrimento, anche di un contenitore interno (la lista di
 * Movimenti scorre dentro la pagina, non nella finestra), o resterebbe
 * sospeso mentre il comando se ne va.
 *
 * Si monta aperto e si smonta chiuso: lo decide il chiamante, che tiene il
 * riferimento al comando per riportarci il fuoco.
 */

export interface ChoiceMenuOption {
	value: string;
	label: string;
	/** La didascalia sopra la voce: si stampa quando cambia rispetto a quella prima. */
	group?: string;
	/** Un segno davanti al nome. */
	icon?: ReactNode;
	/** Un filetto prima della voce. */
	divider?: boolean;
}

/** Lo spazio della `BottomNav` in fondo alla finestra, come in `RowMenu`. */
const NAV_CLEARANCE = 112;
const OPTION_HEIGHT = 44;
const MENU_PADDING = 16;
/** Oltre, le voci scorrono dentro il menu: le categorie possono essere decine. */
const MAX_HEIGHT = 320;
/** Sotto queste voci l'elenco non si stringe, anche dove il posto non c'è. */
const MIN_OPTIONS = 3;
const CAPTION_HEIGHT = 28;
const DIVIDER_HEIGHT = 9;
/** La larghezza minima, per un chip più stretto delle sue voci. */
const MIN_WIDTH = 224;
const EDGE = 16;
/** Lo spazio che si riserva a una frase in cima (`note`): tre o quattro righe da 20 e i margini. */
const NOTE_HEIGHT = 120;

interface ChoiceMenuProps {
	/** Il comando che ha aperto il menu: decide dove si apre, e riprende il fuoco. */
	anchor: HTMLElement;
	/** `anchor`: largo quanto il comando (una riga); `auto`: almeno `MIN_WIDTH` (un chip). */
	width?: "anchor" | "auto";
	/** Il nome dell'elenco per i lettori di schermo: «Periodo». */
	label: string;
	options: ChoiceMenuOption[];
	/**
	 * Una frase in cima, prima delle voci: un avviso su cosa succede scegliendo
	 * (la valuta non converte, 30f). Si legge nel momento in cui si sceglie;
	 * l'elenco la porta come descrizione.
	 */
	note?: string;
	selected: string;
	onSelect: (value: string) => void;
	/** Chiude il menu; `refocus` se il fuoco deve tornare al comando. */
	onClose: (refocus: boolean) => void;
}

export default function ChoiceMenu({
	anchor,
	width = "auto",
	label,
	options,
	note,
	selected,
	onSelect,
	onClose,
}: ChoiceMenuProps) {
	const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
	const menuRef = useRef<HTMLDivElement>(null);
	const noteId = useId();

	// La posizione si prende una volta, all'apertura: il menu si chiude se il
	// comando si sposta.
	const [place] = useState<{
		left: number;
		width: number;
		maxHeight: number;
		top?: number;
		bottom?: number;
		/** Dov'era il comando all'apertura: se si sposta, il menu si chiude. */
		anchorTop: number;
		anchorLeft: number;
	}>(() => {
		// Nelle misure del layout, non della finestra: sugli schermi grandi l'app
		// è ingrandita (#261, `lib/app-zoom.ts`).
		const rect = layoutRect(anchor);
		const view = layoutViewport(anchor);
		const menuWidth = Math.min(
			view.width - EDGE * 2,
			width === "anchor" ? rect.width : Math.max(rect.width, MIN_WIDTH),
		);
		const left = Math.min(Math.max(EDGE, rect.left), view.width - EDGE - menuWidth);
		const captions = options.filter((o, i) => o.group && o.group !== options[i - 1]?.group).length;
		const listHeight =
			options.length * OPTION_HEIGHT + captions * CAPTION_HEIGHT + options.filter((o) => o.divider).length * DIVIDER_HEIGHT + MENU_PADDING;
		const needed = Math.min(MAX_HEIGHT, listHeight) + (note ? NOTE_HEIGHT : 0);
		const below = view.height - rect.bottom - NAV_CLEARANCE;
		const above = rect.top - 8;
		const at = { anchorTop: rect.top, anchorLeft: rect.left };
		const up = below < needed && above > below;
		/*
		 * L'elenco non è più alto del posto sul lato scelto, o le prime voci escono dallo schermo e
		 * non si raggiungono scorrendo (#307). Il posto si conta come per scegliere il lato: sotto, sopra
		 * la barra di navigazione anche dove non c'è.
		 */
		const room = (up ? above - EDGE : below) - (note ? NOTE_HEIGHT : 0);
		const maxHeight = Math.max(MIN_OPTIONS * OPTION_HEIGHT + MENU_PADDING, Math.min(MAX_HEIGHT, room));
		return up
			? { ...at, left, width: menuWidth, maxHeight, bottom: view.height - rect.top + 8 }
			: { ...at, left, width: menuWidth, maxHeight, top: rect.bottom + 8 };
	});

	// #165 — Esc chiude il menu e riporta il fuoco al comando.
	useDismissLayer(true, () => onClose(true));

	useEffect(() => {
		// All'apertura il fuoco va sulla scelta attuale: da tastiera si parte da lì.
		const current = Math.max(0, options.findIndex((o) => o.value === selected));
		optionRefs.current[current]?.focus();

		/*
		 * In cattura: lo scorrimento di un contenitore non risale fino alla
		 * finestra. Quello del menu stesso (le categorie) non lo chiude.
		 *
		 * ⚠️ Si chiude solo se il COMANDO si è spostato, non a ogni evento: un
		 * evento di scorrimento arriva al fotogramma dopo, e uno scorrimento
		 * finito mentre il menu si apriva (il fuoco portato in vista da
		 * tastiera, un tocco a fine inerzia) lo richiudeva appena aperto.
		 * Trovato nella review, riaprendo la tendina dopo un Tab.
		 */
		const onScroll = (e: Event) => {
			if (e.target instanceof Node && menuRef.current?.contains(e.target)) return;
			const now = layoutRect(anchor);
			if (Math.abs(now.top - place.anchorTop) < 1 && Math.abs(now.left - place.anchorLeft) < 1) return;
			onClose(false);
		};
		const onResize = () => onClose(false);
		document.addEventListener("scroll", onScroll, { capture: true, passive: true });
		window.addEventListener("resize", onResize);
		return () => {
			document.removeEventListener("scroll", onScroll, { capture: true });
			window.removeEventListener("resize", onResize);
		};
		// Solo al montaggio: il menu si apre su una scelta, e non la insegue.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);

	function onOptionKey(e: React.KeyboardEvent, index: number) {
		const last = options.length - 1;
		const to =
			e.key === "ArrowDown" ? Math.min(last, index + 1)
			: e.key === "ArrowUp" ? Math.max(0, index - 1)
			: e.key === "Home" ? 0
			: e.key === "End" ? last
			: null;
		if (to === null) return;
		e.preventDefault();
		optionRefs.current[to]?.focus();
	}

	const segments: { group?: string; items: { option: ChoiceMenuOption; i: number }[] }[] = [];
	options.forEach((option, i) => {
		const last = segments.at(-1);
		if (last && last.group === option.group) last.items.push({ option, i });
		else segments.push({ group: option.group, items: [{ option, i }] });
	});

	return (
		<MenuSurface
			anchor={anchor}
			panelRef={menuRef}
			// Il tocco fuori chiude il menu, senza velo: la lista resta leggibile
			// sotto, ed è lei che il filtro sta per cambiare.
			veil={{ className: "fixed inset-0 z-45", onClose: () => onClose(false) }}
			className="fixed z-46"
			style={{ left: place.left, width: place.width, top: place.top, bottom: place.bottom }}
			radius="rounded-card"
			surface="surface-float"
			glass="backdrop-blur-xl"
		>
				{note && (
					<p id={noteId} className="px-5 pt-4 pb-2 text-note text-muted">
						{note}
					</p>
				)}
				<div
					role="listbox"
					aria-label={label}
					aria-describedby={note ? noteId : undefined}
					/*
					 * Il fuoco che esce dal menu (Tab) lo chiude: un menu aperto senza
					 * il fuoco resterebbe sopra la pagina mentre la tastiera è altrove.
					 * Chiude solo se il fuoco va su un ALTRO elemento. ⚠️ Un
					 * `relatedTarget` nullo non basta: Safari, iOS compreso, non dà il
					 * fuoco a un bottone toccato, e il tocco su una voce arriverebbe
					 * come un fuoco perso nel nulla, chiudendo il menu prima del clic.
					 */
					onBlur={(e) => {
						const to = e.relatedTarget;
						if (!(to instanceof Node) || menuRef.current?.contains(to)) return;
						onClose(false);
					}}
					className="relative p-2 overflow-y-auto overscroll-contain scrollbar-none"
					style={{ maxHeight: place.maxHeight }}
				>
					{segments.map((segment) => {
						const items = segment.items.map(({ option, i }) => {
							const isSelected = option.value === selected;
							return (
								<Fragment key={option.value}>
									{option.divider && <div aria-hidden className="h-px mx-3 my-1 bg-line" />}
									<button
										ref={(el) => {
											optionRefs.current[i] = el;
										}}
										type="button"
										role="option"
										aria-selected={isSelected}
										// Fuori dal giro del Tab (pattern listbox): fra le voci si va con
										// le frecce, e Tab esce dal menu, che si chiude.
										tabIndex={-1}
										onKeyDown={(e) => onOptionKey(e, i)}
										onClick={() => {
											onClose(true);
											if (!isSelected) onSelect(option.value);
										}}
										className={`w-full min-h-11 flex items-center justify-between gap-3 px-3 rounded-inner text-body text-left text-foreground cursor-pointer active:bg-selected focus-visible:bg-selected outline-none ${
											isSelected ? "font-medium" : "font-normal"
										}`}
									>
										{option.icon ? (
											<span className="flex items-center gap-3 min-w-0">
												{option.icon}
												<span className="truncate">{option.label}</span>
											</span>
										) : (
											<span className="truncate">{option.label}</span>
										)}
										{/* La spunta nell'inchiostro principale: un comando, non un tipo (v2 §6). */}
										{isSelected && <Check size={18} strokeWidth={1.75} aria-hidden className="shrink-0" />}
									</button>
								</Fragment>
							);
						});
						return segment.group ? (
							<div key={segment.items[0].option.value} role="group" aria-label={segment.group}>
								<p aria-hidden className="px-3 pt-2 pb-1 text-caption text-muted">
									{segment.group}
								</p>
								{items}
							</div>
						) : (
							<Fragment key={segment.items[0].option.value}>{items}</Fragment>
						);
					})}
				</div>
		</MenuSurface>
	);
}
