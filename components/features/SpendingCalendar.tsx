"use client";

import { useRef, useState, type KeyboardEvent } from "react";
import SectionTitle from "@/components/UI/SectionTitle";
import { heatLevel, type DaySpending, type HeatLevel } from "@/lib/analytics";
import { capitalize, fill, formatDate, formatMoney, parseDate, weekdayInitials } from "@/lib/i18n/format";
import { useI18n } from "./I18nProvider";

// Classi per intero: lo scanner di Tailwind legge il testo, non il codice.
const HEAT: Record<HeatLevel, string> = {
	0: "",
	1: "bg-heat-1",
	2: "bg-heat-2",
	3: "bg-heat-3",
	4: "bg-heat-4",
};

const LEGEND = [1, 2, 3, 4] as const;

/** Di quanti giorni sposta ogni tasto: di lato un giorno, in verticale una settimana. */
const STEPS: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };

/**
 * Quando si è speso (#168): il mese come un calendario, ogni giorno più intenso
 * quanto più si è speso, e in cima la riga che dice il giorno e la cifra.
 *
 * ⚠️ Solo le SPESE: la somma dei giorni è la parte «Spese» del vetro, e quella
 * delle categorie qui sopra. Gli abbonamenti non ci sono.
 *
 * ⚠️ Il colore non basta, come per le colonne: quanto vale un giorno lo dicono la
 * riga in cima e il nome di ogni bottone. I gradini sono relativi al giorno più
 * caro del mese, quindi non si confrontano fra un mese e l'altro: per questo la
 * legenda dice «Meno» e «Più», e non delle cifre.
 *
 * Da tastiera il calendario è UNA fermata, non trentuno: Tab arriva al giorno
 * letto, e le frecce passano agli altri.
 *
 * Fermo: i colori si vogliono leggere, e non c'è un gesto che li cambi.
 */
export default function SpendingCalendar({ days, today }: { days: DaySpending[]; today: string }) {
	const { t, locale, currency } = useI18n();
	const [chosen, setChosen] = useState(today);
	const gridRef = useRef<HTMLDivElement>(null);

	// A mese cambiato con la pagina aperta, il giorno scelto non c'è più: si torna a oggi.
	const found = days.findIndex((d) => d.date === chosen);
	const shown = found >= 0 ? found : Math.max(0, days.findIndex((d) => d.date === today));
	const max = Math.max(...days.map((d) => d.total));

	const money = (v: number) => formatMoney(v, { locale, currency, decimals: 2 });
	const nameOf = (date: string) => capitalize(formatDate(date, locale, { weekday: "long", day: "numeric", month: "long" }));
	// Da lunedì, come le iniziali qui sopra: la domenica è la settima colonna.
	const firstColumn = ((parseDate(days[0].date).getDay() + 6) % 7) + 1;

	function onKeyDown(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const next = e.key === "Home" ? 0 : e.key === "End" ? days.length - 1 : e.key in STEPS ? shown + STEPS[e.key] : null;
		if (next === null) return;
		e.preventDefault();
		// Oltre i bordi del mese non ci si sposta: la settimana prima non c'è.
		if (next < 0 || next >= days.length) return;
		setChosen(days[next].date);
		gridRef.current?.querySelectorAll("button")[next]?.focus();
	}

	return (
		<section aria-labelledby="analytics-calendar-title">
			<SectionTitle id="analytics-calendar-title">{t.analytics.dailySpending}</SectionTitle>
			<div className="surface-stone rounded-card px-4 py-5">
				<p role="status" className="px-1 flex items-baseline justify-between gap-3 text-body font-medium">
					<span>{nameOf(days[shown].date)}</span>{" "}
					<span className="shrink-0 tabular-nums">{money(days[shown].total)}</span>
				</p>

				<div aria-hidden className="mt-4 grid grid-cols-7 gap-1 text-center text-caption text-muted">
					{weekdayInitials(locale).map((name) => (
						<span key={name}>{name}</span>
					))}
				</div>

				<div
					ref={gridRef}
					role="group"
					aria-labelledby="analytics-calendar-title"
					onKeyDown={onKeyDown}
					className="mt-2 grid grid-cols-7 gap-1"
				>
					{days.map((day, i) => {
						const level = heatLevel(day.total, max);
						// Un giorno che deve ancora venire è spento, se non c'è già una spesa.
						const ahead = day.date > today && level === 0;
						return (
							<button
								key={day.date}
								type="button"
								data-heat={level}
								tabIndex={i === shown ? 0 : -1}
								aria-pressed={i === shown}
								aria-current={day.date === today ? "date" : undefined}
								aria-label={fill(t.analytics.dayLabel, { day: nameOf(day.date), amount: money(day.total) })}
								onClick={() => setChosen(day.date)}
								style={i === 0 ? { gridColumnStart: firstColumn } : undefined}
								className={`h-11 min-w-0 rounded-inner text-note tabular-nums cursor-pointer active:opacity-70 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground ${HEAT[level]} ${
									ahead ? "text-muted" : "text-foreground"
								} ${day.date === today ? "font-semibold" : ""} ${i === shown ? "inset-ring-2 inset-ring-foreground" : ""}`}
							>
								{i + 1}
							</button>
						);
					})}
				</div>

				<div aria-hidden className="mt-4 px-1 flex items-center justify-end gap-1.5 text-caption text-muted">
					<span>{t.analytics.heatLess}</span>
					{LEGEND.map((level) => (
						<span key={level} className={`w-3 h-3 rounded-full ${HEAT[level]}`} />
					))}
					<span>{t.analytics.heatMore}</span>
				</div>
			</div>
		</section>
	);
}
