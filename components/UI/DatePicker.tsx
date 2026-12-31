"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Calendar, ChevronDown, ChevronLeft, ChevronRight, X } from "lucide-react";
import { useI18n } from "@/components/features/I18nProvider";
import { fill, formatDate, weekdayInitials } from "@/lib/i18n/format";
import { scrollBehavior } from "@/lib/motion";
import MenuSurface from "./MenuSurface";
import { roomInSheet } from "./sheet-motion";
import { useDismissLayer } from "./useDialog";

/**
 * Selettore di data custom.
 *
 * ⚠️ ESISTE PER CHIUDERE UN DEBITO DELLA FASE 18, non per gusto estetico.
 * `<input type="date">` rende la data secondo la lingua del BROWSER, non quella
 * della pagina: con Chrome in inglese e l'app in italiano mostrava `mm/dd/yyyy`,
 * e `lang="it"` su `<html>` non ci poteva niente. È l'unico pezzo di interfaccia
 * che la Fase 19 non poteva tradurre, perché il testo non è nostro — lo disegna
 * il browser. L'unica chiusura possibile è non usare quel controllo.
 *
 * Il calendario viveva già dentro `TransactionForm`, dove era stato scritto per
 * il design del modale. Qui è lo stesso, estratto: `GoalSheet` e
 * `RecurringSheet` usavano ancora il controllo nativo, quindi nella stessa app
 * convivevano due modi di scegliere una data, uno dei quali in una lingua a caso.
 *
 * I nomi di mesi e giorni vengono da `Intl`, quindi il picker parla la lingua
 * dell'app in entrambe le direzioni: quella che mostra e quella che nomina.
 */

function daysInMonth(year: number, month: number) {
	return new Date(year, month + 1, 0).getDate();
}

/** Indice del primo giorno del mese, con la settimana che parte da LUNEDÌ. */
function firstWeekdayMondayFirst(year: number, month: number) {
	const day = new Date(year, month, 1).getDay();
	return day === 0 ? 6 : day - 1;
}

/** Fra il campo e il calendario (`mt-2`), una settimana (`h-11` e il suo spazio), e il respiro sotto. */
const GAP = 8;
const WEEK = 46;
const BELOW = 20;

interface DatePickerProps {
	/** Data selezionata, in formato ISO "YYYY-MM-DD" — vuota se non scelta. */
	value: string;
	onChange: (isoDate: string) => void;
	/** Data minima selezionabile, ISO. I giorni prima restano visibili ma spenti. */
	min?: string;
	/**
	 * Testo quando `value` è vuoto, e etichetta del comando che la svuota.
	 *
	 * ⚠️ Valorizzarlo è ciò che rende la data OPZIONALE, e senza il comando il
	 * picker era una trappola: `<input type="date">` si poteva cancellare, questo
	 * emetteva solo giorni concreti. Chi metteva una scadenza a un obiettivo non
	 * poteva più tornare a "nessuna scadenza" — uno stato raggiungibile dalla UI
	 * solo in una direzione.
	 */
	placeholder?: string;
	className?: string;
	/**
	 * `field`: la casella dei campi della v2 (30d), alta 52 col testo da 16 e
	 * il calendario su `surface-float-solid`. Il default resta la forma di prima per
	 * le schermate non ancora passate (`RecurringSheet`).
	 *
	 * Il segno in fondo è «⌄» e non «›» (D17): il calendario si apre sotto il
	 * campo, come una tendina, non porta a una pagina.
	 */
	variant?: "legacy" | "field";
	/** Con `field`: l'id dell'etichetta visibile, che nomina il comando. */
	labelledBy?: string;
	/**
	 * Con `field`: il nome della «×» che svuota una data facoltativa (30h),
	 * «Togli la scadenza». Prende il posto della «⌄» quando una data c'è, e
	 * allora il calendario non ripete il comando in fondo.
	 */
	clearLabel?: string;
	/**
	 * Con `field`: due date affiancate a 12 di distanza (#312). La casella è mezza, quindi
	 * perde le icone e l'anno di quest'anno; il calendario resta largo quanto tutte e due.
	 * `day`: accanto c'è un'ora, in due colonne 1,6 e 1 (#340).
	 */
	half?: "left" | "right" | "day";
	/** Il giorno da cui si apre il calendario finché non c'è una data; di norma oggi. */
	openAt?: string;
	/** Giorni già pronti, sopra il mese: «Il giorno prima di partire» (#394). */
	ready?: { label: string; date: string }[];
	/** Giorni ombreggiati, quelli di un viaggio; `label` è il loro nome per chi ascolta: «{date}, in viaggio». */
	range?: { start: string; end: string; label: string };
}

/** ISO locale "YYYY-MM-DD" — `toISOString()` slitterebbe di fuso. */
function toISO(d: Date): string {
	return d.toLocaleDateString("sv-SE");
}

export default function DatePicker({
	value,
	onChange,
	min,
	placeholder,
	className = "rounded-2xl px-4 py-3 bg-card ring-border",
	variant = "legacy",
	labelledBy,
	clearLabel,
	half,
	openAt,
	ready = [],
	range,
}: DatePickerProps) {
	const isField = variant === "field";
	const { locale, t } = useI18n();
	const selected = value ? new Date(`${value}T12:00:00`) : null;
	const clearable = isField && clearLabel !== undefined && selected !== null;
	const [open, setOpen] = useState(false);
	// Una data finita prima di `min` aprirebbe un mese con tutti i giorni spenti.
	const firstDay = value !== "" && min !== undefined && value < min ? min : value || openAt;
	const firstView = () => (firstDay ? new Date(`${firstDay}T12:00:00`) : new Date());
	const [viewDate, setViewDate] = useState(firstView);
	const year = viewDate.getFullYear();
	const month = viewDate.getMonth();
	const totalDays = daysInMonth(year, month);
	const firstWeekday = firstWeekdayMondayFirst(year, month);
	const triggerRef = useRef<HTMLButtonElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);

	// #165 — Esc chiude il calendario e basta (il foglio o il wizard sotto
	// restano), e il fuoco torna al campo.
	useDismissLayer(open, () => {
		setOpen(false);
		triggerRef.current?.focus();
	});

	// In un foglio basso il calendario si apre su uno spazio che non c'è: il foglio glielo fa (#394).
	useLayoutEffect(() => {
		if (!open || !triggerRef.current || !panelRef.current) return;
		// Il posto è per sei settimane, o cambiando mese il foglio si muoverebbe sotto il dito.
		const weeks = Math.ceil((firstWeekday + totalDays) / 7);
		return roomInSheet(triggerRef.current, GAP + panelRef.current.offsetHeight + (6 - weeks) * WEEK + BELOW) ?? undefined;
		// Si misura all'apertura; dopo, il posto basta per ogni mese.
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [open]);

	// Il calendario si apre sotto il campo, e in un pannello le ultime settimane
	// finivano oltre il bordo, senza un segno che si potesse scorrere.
	useEffect(() => {
		if (open) panelRef.current?.scrollIntoView({ block: "nearest", behavior: scrollBehavior() });
	}, [open]);

	const today = new Date();
	const weekdays = weekdayInitials(locale);

	function navigateMonth(delta: number) {
		setViewDate((prev) => {
			const d = new Date(prev);
			d.setMonth(d.getMonth() + delta);
			return d;
		});
	}

	function selectDay(day: number) {
		// Mezzogiorno, non mezzanotte: attorno al cambio ora legale una data
		// costruita a mezzanotte può ricadere nel giorno precedente.
		onChange(toISO(new Date(year, month, day, 12)));
		setOpen(false);
	}

	return (
		<div className="relative">
			<button
				ref={triggerRef}
				type="button"
				aria-expanded={open}
				aria-labelledby={labelledBy ? `${labelledBy} ${labelledBy}-value` : undefined}
				onClick={() => {
					setViewDate(firstView());
					setOpen((p) => !p);
				}}
				className={
					isField
						? "w-full flex items-center gap-3 field-ring h-13 px-4 rounded-inner bg-field text-foreground cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground"
						: `w-full flex items-center gap-3 ${className}`
				}
			>
				{!half && <Calendar size={isField ? 18 : 14} strokeWidth={isField ? 1.5 : 2} className="text-muted shrink-0" />}
				<span
					id={labelledBy ? `${labelledBy}-value` : undefined}
					className={`${isField ? "text-body" : "text-sm"} flex-1 text-left ${half ? "truncate" : ""} ${selected ? "" : "text-muted"}`}
				>
					{selected
						? half && selected.getFullYear() === today.getFullYear()
							? formatDate(selected, locale)
							: formatDate(selected, locale, { day: "numeric", month: half ? "short" : "long", year: "numeric" })
						: (placeholder ?? "—")}
				</span>
				{isField ? (
					!clearable && !half && <ChevronDown size={18} strokeWidth={1.75} aria-hidden className="text-muted shrink-0" />
				) : (
					<ChevronRight size={14} className="text-muted" />
				)}
			</button>

			{/* Accanto al comando e non dentro: un bottone in un bottone non è markup
			    valido. 44 di bersaglio nei 52 della casella. */}
			{clearable && (
				<button
					type="button"
					aria-label={clearLabel}
					onClick={() => {
						onChange("");
						setOpen(false);
						triggerRef.current?.focus();
					}}
					className="absolute top-1 right-1 w-11 h-11 flex items-center justify-center rounded-inner text-muted cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={18} strokeWidth={1.75} aria-hidden />
				</button>
			)}

			{open && (
				<MenuSurface
					anchor={triggerRef}
					panelRef={panelRef}
					className={`absolute top-full z-20 ${half === "left" ? "left-0 w-[calc(200%+12px)]" : half === "right" ? "right-0 w-[calc(200%+12px)]" : half === "day" ? "left-0 w-[calc(162.5%+12px)]" : "left-0 right-0"} ${isField ? "mt-2" : "mt-1"}`}
					radius={isField ? "rounded-card" : "rounded-2xl"}
					surface={isField ? "surface-float-solid" : "bg-deep ring-border"}
					contentClassName="p-3"
				>
					{ready.length > 0 && (
						<div className="-mt-1 mb-3 pb-1 border-b border-subtle">
							{ready.map(({ label, date }) => (
								<button
									key={label}
									type="button"
									onClick={() => {
										onChange(date);
										setOpen(false);
									}}
									className="w-full min-h-11 flex items-center justify-between gap-3 px-2 rounded-inner text-note text-left text-foreground cursor-pointer active:bg-selected focus-visible:outline-2 focus-visible:outline-foreground"
								>
									{label}
									<span className="shrink-0 text-muted">{formatDate(date, locale, { day: "numeric", month: "short" })}</span>
								</button>
							))}
						</div>
					)}
					<div className="flex items-center justify-between mb-2">
						{/*
							issue #69 — w-11 h-11 -m-2: 44px di area toccabile senza
							cambiare la dimensione visiva della pastiglia (12px di
							padding del pannello assorbono l'estensione).
						*/}
						<button
							type="button"
							onClick={() => navigateMonth(-1)}
							aria-label={t.common.previousMonth}
							className="w-11 h-11 -m-2 flex items-center justify-center rounded-xl bg-card ring-border"
						>
							<ChevronLeft size={14} />
						</button>
						<span className="text-sm font-medium capitalize">
							{formatDate(viewDate, locale, { month: "long", year: "numeric" })}
						</span>
						<button
							type="button"
							onClick={() => navigateMonth(1)}
							aria-label={t.common.nextMonth}
							className="w-11 h-11 -m-2 flex items-center justify-center rounded-xl bg-card ring-border"
						>
							<ChevronRight size={14} />
						</button>
					</div>

					<div className="grid grid-cols-7 mb-1">
						{weekdays.map((d) => (
							<span key={d} className="text-center text-[10px] text-muted py-1">
								{d}
							</span>
						))}
					</div>

					<div className="grid grid-cols-7 gap-0.5">
						{Array.from({ length: firstWeekday }).map((_, i) => (
							<div key={`e${i}`} />
						))}
						{Array.from({ length: totalDays }).map((_, i) => {
							const day = i + 1;
							const iso = toISO(new Date(year, month, day, 12));
							const disabled = min !== undefined && iso < min;
							const isSelected = selected !== null && iso === value;
							const inRange = range !== undefined && range.start <= iso && iso <= range.end;
							const isToday =
								today.getDate() === day &&
								today.getMonth() === month &&
								today.getFullYear() === year;
							return (
								<button
									key={day}
									type="button"
									disabled={disabled}
									aria-label={inRange ? fill(range.label, { date: formatDate(iso, locale) }) : undefined}
									onClick={() => selectDay(day)}
									// issue #69 — h-11: la larghezza la decide la griglia 7
									// colonne (già vicina o oltre i 44px sulla maggior parte
									// dei contenitori), qui si porta a soglia l'altezza. Non
									// forzo la larghezza: farebbe uscire la griglia dal
									// pannello su schermi stretti.
									className={`h-11 w-full rounded-xl text-xs flex items-center justify-center transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${
										isSelected
											? "btn-primary font-semibold"
											: inRange
												? `bg-track ${isToday ? "ring-border font-medium" : ""}`
											: isToday
												? "ring-border font-medium"
												: "hover:bg-card"
									}`}
								>
									{day}
								</button>
							);
						})}
					</div>

					{/* Il comando che riporta la data a "non impostata". Compare solo
					    quando `placeholder` dice che la data è opzionale. */}
					{placeholder !== undefined && value !== "" && !clearable && (
						<button
							type="button"
							onClick={() => {
								onChange("");
								setOpen(false);
							}}
							// issue #69 — pt-3.5 pb-3.5 invece di pt-2: ~44px, bottone
							// largo quanto il pannello, solo l'altezza era corta.
							className="w-full mt-2 pt-3.5 pb-3.5 border-t border-subtle text-[11px] text-muted active:opacity-70"
						>
							{placeholder}
						</button>
					)}
				</MenuSurface>
			)}
		</div>
	);
}
