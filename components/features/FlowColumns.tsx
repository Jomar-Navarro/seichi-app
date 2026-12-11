"use client";

import { useState } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, XAxis, YAxis, type BarShapeProps } from "recharts";
import type { TrendLabels } from "@/lib/analytics";
import { chartScale } from "@/lib/chart-scale";
import { fill, formatMoney, formatNumber } from "@/lib/i18n/format";
import { useI18n } from "./I18nProvider";

/** Un periodo del grafico, coi nomi già scritti dal server nella sua lingua. */
export interface FlowColumn extends TrendLabels {
	entrate: number;
	uscite: number;
}

/** Sopra questo numero di colonne, su uno schermo stretto, il nome si accorcia («N», «26»). */
const SHORT_NAMES_MAX = 8;

/** Lo spazio sotto la linea dello zero, per i nomi dei periodi (`h-7`). */
const NAMES_HEIGHT = 28;

/**
 * Entrate e uscite nel tempo (30j, v2 §9, D26): due colonne sottili per periodo,
 * una scala con due valori tondi e, in cima, la riga che dice quanto valgono.
 *
 * ⚠️ Il colore non basta: per chi non distingue il rosso dal verde i due accenti
 * sono quasi lo stesso. L'ordine è fisso, entrate a sinistra e uscite a destra,
 * qui e nella riga di lettura; e uno zero tiene il suo posto con una stanghetta
 * neutra, o una colonna sola non direbbe che cos'è.
 *
 * Niente riquadro che galleggia sul grafico: copriva proprio ciò che si guarda.
 * Il periodo si sceglie toccandolo (con un mouse basta passarci sopra), e lo
 * descrive la riga in cima, che all'apertura è già scritta: il periodo in corso.
 *
 * Recharts disegna la scala e le colonne, ed è un disegno (`aria-hidden`). I
 * comandi stanno sotto di lui, uno per periodo e larghi quanto lui: veri
 * `<button>`, con il nome e le due cifre.
 *
 * @param printable il report: senza comandi né riga di lettura, con la legenda,
 *   e senza animazione, o chi stampa subito cattura le colonne a metà (23b).
 */
export default function FlowColumns({
	columns,
	current = columns.length - 1,
	label,
	printable = false,
}: {
	columns: FlowColumn[];
	/** Il periodo in corso: quello che si legge all'apertura. */
	current?: number;
	/** Il nome del gruppo per uno screen reader: «Entrate e uscite, ultimi sei mesi». */
	label: string;
	printable?: boolean;
}) {
	const { t, locale, currency } = useI18n();
	const [chosen, setChosen] = useState(current);
	const [hovered, setHovered] = useState<number | null>(null);

	// Salvando un movimento la pagina si aggiorna da sola, e le colonne possono
	// diventare di meno (cancellato l'unico movimento di un anno passato).
	const shown = Math.min(hovered ?? chosen, columns.length - 1);
	const reading = columns[shown];
	const money = (v: number) => formatMoney(v, { locale, currency, decimals: 2 });

	// Con un periodo solo non c'è una scelta: né comandi né fondo sotto la colonna.
	const choosable = !printable && columns.length > 1;

	const { ticks, top } = chartScale(Math.max(...columns.flatMap((c) => [c.entrate, c.uscite])));
	const tickLabel = (v: number) => formatNumber(v, locale, { maximumFractionDigits: 0 });
	const axisWidth = scaleWidth(tickLabel(ticks[2]));

	return (
		<div className="surface-stone rounded-card p-5">
			{printable ? (
				<div className="flex gap-6 text-note text-muted">
					<Legend dot="bg-midori" name={t.analytics.legendIncome} />
					<Legend dot="bg-aka" name={t.analytics.legendExpenses} />
				</div>
			) : (
				<div role="status" className="flex flex-col gap-1 lg:flex-row lg:items-baseline lg:justify-between lg:gap-6">
					<p className="text-body font-medium">{reading.long}</p>
					<p className="flex flex-wrap gap-x-4 lg:gap-x-6 text-note text-muted">
						<Legend dot="bg-midori" name={t.analytics.legendIncome} value={money(reading.entrate)} />
						<Legend dot="bg-aka" name={t.analytics.legendExpenses} value={money(reading.uscite)} />
					</p>
				</div>
			)}

			{/*
				220 sul telefono; da `xl:` il 45% della finestra, mai meno di 320 (#261).
				Diviso per `--app-zoom`, perché lo zoom ingrandisce anche le unità della
				finestra (`globals.css`, `.app-scale`).
			*/}
			<div
				role={printable ? undefined : "group"}
				aria-label={printable ? undefined : label}
				className={`relative mt-5 ${printable ? "h-55" : "h-55 xl:h-[max(320px,calc(45dvh/var(--app-zoom,1)))]"}`}
				onPointerLeave={() => setHovered(null)}
			>
				{/* I comandi prima del grafico: il fondo del periodo letto sta dietro le colonne. */}
				<div className="absolute inset-y-0 right-0 flex" style={{ left: axisWidth }}>
					{columns.map((column, i) => {
						const read = choosable && i === shown;
						const name = (
							<span
								aria-hidden
								className={`h-7 flex items-center text-caption whitespace-nowrap ${
									read || columns.length === 1 ? "font-medium text-foreground" : "font-normal text-muted"
								}`}
							>
								{columns.length > SHORT_NAMES_MAX ? (
									<>
										<span className="sm:hidden">{column.mini}</span>
										<span className="max-sm:hidden">{column.short}</span>
									</>
								) : (
									column.short
								)}
							</span>
						);
						const cell = "relative flex-1 min-w-0 flex flex-col items-center justify-end";

						if (!choosable) {
							return (
								<div key={i} className={cell}>
									{name}
								</div>
							);
						}
						return (
							<button
								key={i}
								type="button"
								aria-pressed={i === chosen}
								aria-label={fill(t.analytics.columnLabel, {
									name: column.long,
									income: money(column.entrate),
									expenses: money(column.uscite),
								})}
								onClick={() => setChosen(i)}
								// Solo un mouse «passa sopra»: un tocco emette lo stesso evento, e poi il click.
								onPointerEnter={(e) => {
									if (e.pointerType === "mouse" && e.pressure === 0) setHovered(i);
								}}
								className={`${cell} rounded-inner cursor-pointer focus-visible:outline-2 focus-visible:outline-foreground`}
							>
								{read && <span aria-hidden className="absolute inset-0 rounded-inner bg-selected opacity-70" />}
								<span className="relative">{name}</span>
							</button>
						);
					})}
				</div>

				<div aria-hidden className="absolute inset-0 pointer-events-none">
					<ResponsiveContainer width="100%" height="100%">
						<BarChart
							data={columns}
							margin={{ top: 0, right: 0, bottom: NAMES_HEIGHT, left: 0 }}
							// Ogni serie riceve metà dello spazio di un periodo, e `Column` ci
							// disegna la sua colonna contro la metà: la distanza fra le due è nostra.
							barGap={0}
							barCategoryGap={0}
							// I comandi sono i bottoni qui sopra: due strade per lo stesso gesto
							// darebbero due giri di Tab.
							accessibilityLayer={false}
						>
							{/* Solo sui valori della scala: da solo ne disegna una anche in cima. */}
							<CartesianGrid vertical={false} syncWithTicks stroke="var(--line)" />
							<XAxis dataKey="long" hide />
							<YAxis
								width={axisWidth}
								ticks={ticks}
								domain={[0, top]}
								interval={0}
								axisLine={false}
								tickLine={false}
								// ⚠️ `tickSize` conta anche senza il trattino: senza azzerarlo il
								// valore slitta di 6 e «2,000» esce tagliato a sinistra.
								tickSize={0}
								tickMargin={10}
								tickFormatter={tickLabel}
								tick={{ fill: "var(--text-muted)", fontSize: 12 }}
								className="tabular-nums"
							/>
							<ReferenceLine y={0} stroke="var(--line-strong)" />
							<Bar
								dataKey="entrate"
								fill="var(--color-midori)"
								minPointSize={2}
								isAnimationActive={printable ? false : "auto"}
								shape={(props: BarShapeProps) => <Column {...props} side="left" />}
							/>
							<Bar
								dataKey="uscite"
								fill="var(--color-aka)"
								minPointSize={2}
								isAnimationActive={printable ? false : "auto"}
								shape={(props: BarShapeProps) => <Column {...props} side="right" />}
							/>
						</BarChart>
					</ResponsiveContainer>
				</div>
			</div>
		</div>
	);
}

/** Il pallino, il nome e la cifra: nell'ordine delle colonne. */
function Legend({ dot, name, value }: { dot: string; name: string; value?: string }) {
	return (
		<span className="flex items-center gap-1.5 whitespace-nowrap">
			<span aria-hidden className={`w-2 h-2 rounded-full shrink-0 ${dot}`} />
			{name}
			{value !== undefined && <span className="font-medium text-foreground tabular-nums">{value}</span>}
		</span>
	);
}

/**
 * Una colonna, o la stanghetta neutra dello zero.
 *
 * Recharts dà a ogni serie metà dello spazio del periodo: le entrate si
 * appoggiano alla metà da sinistra, le uscite da destra. La larghezza è quella
 * del canvas (11 sul telefono, 18 sul computer) finché c'è posto; con dodici
 * mesi su un telefono si stringe.
 */
function Column({ x, y, width, height, fill: color, value, side }: BarShapeProps & { side: "left" | "right" }) {
	const size = width >= 32 ? 18 : width >= 17 ? 11 : Math.max(3, Math.floor(width * 0.6));
	const gap = size === 18 ? 4 : size === 11 ? 3 : 2;
	const left = side === "left" ? x + width - gap / 2 - size : x + gap / 2;
	const amount = Array.isArray(value) ? value[1] - value[0] : Number(value);

	if (amount === 0) return <rect x={left} y={y} width={size} height={height} fill="var(--line-strong)" />;
	const r = Math.min(4, size / 2, height);
	return (
		<path
			fill={color}
			d={`M${left},${y + height} v${-(height - r)} q0,${-r} ${r},${-r} h${size - 2 * r} q${r},0 ${r},${r} v${height - r} z`}
		/>
	);
}

/**
 * Quanto spazio prende la scala: il valore più lungo a 12, e 10 fino alla prima
 * colonna. Serve in pixel anche fuori da Recharts, per i comandi.
 */
function scaleWidth(longest: string): number {
	const digits = longest.replace(/\D/g, "").length;
	return Math.max(34, Math.ceil(digits * 7.5 + (longest.length - digits) * 3.5)) + 10;
}
