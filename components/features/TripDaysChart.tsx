"use client";

import { useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { Bar, BarChart, ReferenceLine, ResponsiveContainer, XAxis, YAxis, type BarShapeProps } from "recharts";
import { chartScale } from "@/lib/chart-scale";
import { fill, formatDate, formatMoney } from "@/lib/i18n/format";
import type { SpendingColumn } from "@/lib/plan";
import { useI18n } from "./I18nProvider";

/** Più di tanti nomi sotto le colonne si toccano: se ne scrive uno ogni due, ogni tre… */
const MAX_NAMES = 8;

/**
 * La mia parte giorno per giorno (#312): una colonna per giorno, e una linea tratteggiata a
 * quanto posso spendere al giorno. Sopra la linea si è speso più del passo.
 *
 * In cima la riga che dice quanto vale la colonna letta: all'apertura oggi, o l'ultimo giorno
 * con una spesa. Si legge un altro giorno toccando o scorrendo col dito.
 *
 * ⚠️ Le colonne sono troppo strette per essere bottoni (trentuno su un telefono): il comando
 * è uno solo, uno `slider`, con le frecce da tastiera e il giorno letto come valore.
 *
 * Fermo sempre: Recharts non anima (`movimento.md` 3), e i dati non cambiano per un gesto
 * fatto qui.
 */
export default function TripDaysChart({ columns, limit, today }: { columns: SpendingColumn[]; limit: number | null; today: string }) {
	const { t, locale, currency } = useI18n();
	const [chosen, setChosen] = useState<number | null>(null);
	const areaRef = useRef<HTMLDivElement>(null);

	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });
	const current = columns.findIndex((c) => c.from <= today && today <= c.to);
	const opening = current >= 0 ? current : Math.max(0, columns.findLastIndex((c) => c.spent > 0));
	// Una spesa eliminata può accorciare il grafico di un viaggio senza ritorno.
	const shown = Math.min(chosen ?? opening, columns.length - 1);
	const column = columns[shown];

	const nameOf = (c: SpendingColumn) => {
		if (c.from !== c.to) return `${formatDate(c.from, locale, { day: "numeric", month: "short" })} – ${formatDate(c.to, locale, { day: "numeric", month: "short" })}`;
		const date = formatDate(c.from, locale);
		return c.from === today ? fill(t.trips.spending.today, { date }) : date;
	};

	const every = Math.ceil(columns.length / MAX_NAMES);
	// Un quinto in più sopra la linea: la sua scritta ci deve stare.
	const { top } = chartScale(Math.max((limit ?? 0) * 1.2, ...columns.map((c) => c.spent)));

	function readAt(e: PointerEvent<HTMLDivElement>) {
		const rect = areaRef.current?.getBoundingClientRect();
		if (!rect || rect.width <= 0) return;
		const at = Math.floor(((e.clientX - rect.left) / rect.width) * columns.length);
		setChosen(Math.min(columns.length - 1, Math.max(0, at)));
	}
	function onKeyDown(e: KeyboardEvent) {
		const step = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
		const next = e.key === "Home" ? 0 : e.key === "End" ? columns.length - 1 : step === undefined ? null : shown + step;
		if (next === null) return;
		e.preventDefault();
		setChosen(Math.min(columns.length - 1, Math.max(0, next)));
	}

	return (
		<div>
			<p className="flex items-baseline justify-between gap-3" aria-hidden>
				<span className="text-note text-muted">{nameOf(column)}</span>
				<span className="text-body font-medium tabular-nums">{money(column.spent)}</span>
			</p>
			<div
				ref={areaRef}
				role="slider"
				tabIndex={0}
				aria-label={t.trips.spending.chart}
				aria-valuemin={0}
				aria-valuemax={columns.length - 1}
				aria-valuenow={shown}
				aria-valuetext={`${nameOf(column)}: ${money(column.spent)}`}
				onKeyDown={onKeyDown}
				onPointerDown={(e) => {
					if (e.button !== 0) return;
					e.currentTarget.setPointerCapture(e.pointerId);
					readAt(e);
				}}
				onPointerMove={(e) => {
					// Il dito che scorre, o un mouse che passa sopra senza premere.
					if ((e.buttons & 1) !== 0 || (e.pointerType === "mouse" && e.pressure === 0)) readAt(e);
				}}
				className="relative mt-3 h-36 lg:h-44 touch-pan-y select-none cursor-pointer rounded-inner focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-foreground"
			>
				{/* Il fondo della colonna letta sta dietro il disegno. */}
				<span
					aria-hidden
					className="absolute top-0 bottom-6 rounded-inner bg-selected"
					style={{ left: `${(shown / columns.length) * 100}%`, width: `${100 / columns.length}%` }}
				/>
				<div aria-hidden className="absolute inset-0 bottom-6 pointer-events-none">
					<ResponsiveContainer width="100%" height="100%">
						<BarChart data={columns} margin={{ top: 0, right: 0, bottom: 0, left: 0 }} barCategoryGap={0} accessibilityLayer={false}>
							<XAxis dataKey="from" hide />
							<YAxis hide domain={[0, top]} />
							<ReferenceLine y={0} stroke="var(--line-strong)" />
							<Bar dataKey="spent" minPointSize={2} isAnimationActive={false} shape={(props: BarShapeProps) => <Column {...props} />} />
							{limit !== null && <ReferenceLine y={limit} stroke="var(--text-muted)" strokeDasharray="3 4" />}
						</BarChart>
					</ResponsiveContainer>
				</div>
				{limit !== null && top > 0 && (
					// Accanto alla linea, non in una frase sotto: si legge dove si guarda.
					<div aria-hidden className="absolute inset-0 bottom-6 pointer-events-none">
						<span className="absolute right-0 pb-0.5 text-caption text-muted tabular-nums" style={{ bottom: `${(limit / top) * 100}%` }}>
							{fill(t.trips.limit.each, { amount: money(limit) })}
						</span>
					</div>
				)}
				<div aria-hidden className="absolute inset-x-0 bottom-0 h-5 flex">
					{columns.map((c, i) => (
						<span key={c.from} className="flex-1 min-w-0 flex justify-center overflow-visible">
							{i % every === 0 && (
								<span className={`text-caption whitespace-nowrap tabular-nums ${i === shown ? "font-medium text-foreground" : "text-muted"}`}>
									{Number(c.from.slice(8))}
								</span>
							)}
						</span>
					))}
				</div>
			</div>
		</div>
	);
}

/** Una colonna, o la stanghetta neutra di un giorno senza spese. */
function Column({ x, y, width, height, value }: BarShapeProps) {
	const amount = Array.isArray(value) ? value[1] - value[0] : Number(value);
	const size = Math.min(18, Math.max(3, Math.floor(width * 0.6)));
	const left = x + (width - size) / 2;
	if (amount === 0) return <rect x={left} y={y} width={size} height={height} fill="var(--line-strong)" />;
	const r = Math.min(4, size / 2, height);
	return (
		<path
			fill="var(--color-aka)"
			d={`M${left},${y + height} v${-(height - r)} q0,${-r} ${r},${-r} h${size - 2 * r} q${r},0 ${r},${r} v${height - r} z`}
		/>
	);
}
