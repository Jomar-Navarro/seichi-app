"use client";

import { useLayoutEffect, useRef, useState, type PointerEvent } from "react";
import { Bar, BarChart, CartesianGrid, ReferenceLine, ResponsiveContainer, XAxis, YAxis, type BarShapeProps } from "recharts";
import type { TrendLabels } from "@/lib/analytics";
import { bandFrame, bandNow, columnsMemory, moveBand, settleColumn, type BandRun, type ColumnsMemory } from "@/components/UI/column-motion";
import { chartScale } from "@/lib/chart-scale";
import { EASE_OUT, prefersReducedMotion } from "@/lib/motion";
import { fill, formatMoney, formatNumber } from "@/lib/i18n/format";
import { useI18n } from "./I18nProvider";

/** Un periodo del grafico, coi nomi già scritti dal server nella sua lingua. */
export interface FlowColumn extends TrendLabels {
	entrate: number;
	uscite: number;
}

/** Sopra questo numero di colonne, su uno schermo stretto, il nome si accorcia («N», «26»). */
const SHORT_NAMES_MAX = 8;

/** Quanto il dito si sposta di lato prima che il grafico lo segua. */
const SCRUB_START_PX = 6;

/** Entro quanto dal rilascio arriva il suo clic: oltre è un altro clic. */
const RELEASE_CLICK_MS = 500;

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
 * Il movimento (29e, #283, scheda del movimento §4.6, `column-motion.ts`):
 * - le colonne sono FERME all'apertura: si vogliono leggere, non guardarle
 *   crescere. Passano dall'altezza vecchia alla nuova solo quando cambia
 *   `scope` (il periodo), ognuna da quella che il grafico aveva
 *   sotto di lei;
 * - la fascia del periodo letto è una sola, e scivola con la molla; tenendo il
 *   dito sul grafico e scorrendo di lato, lo segue. I valori in cima cambiano di
 *   colpo: si stanno leggendo.
 * Con il movimento ridotto tutto passa di colpo.
 *
 * @param printable il report: senza comandi né riga di lettura, con la legenda,
 *   e senza alcun movimento, o chi stampa subito cattura le colonne a metà (23b).
 */
export default function FlowColumns({
	columns,
	current = columns.length - 1,
	label,
	scope = "",
	printable = false,
}: {
	columns: FlowColumn[];
	/** Il periodo in corso: quello che si legge all'apertura. */
	current?: number;
	/** Il nome del gruppo per uno screen reader: «Entrate e uscite, ultimi sei mesi». */
	label: string;
	/**
	 * Che cosa mostra il grafico (in Analisi, il periodo). Se cambia, le colonne si
	 * muovono e la lettura torna al periodo in corso; i dati che cambiano dentro
	 * lo stesso `scope` (un movimento salvato) passano di colpo.
	 */
	scope?: string;
	printable?: boolean;
}) {
	const { t, locale, currency } = useI18n();
	const [chosen, setChosen] = useState(current);
	const [hovered, setHovered] = useState<number | null>(null);
	// Un altro periodo si legge da quello in corso, come all'apertura. Era la
	// `key` del grafico; tenerlo montato è ciò che gli permette di muoversi.
	const [seenScope, setSeenScope] = useState(scope);
	if (seenScope !== scope) {
		setSeenScope(scope);
		setChosen(current);
		setHovered(null);
	}
	// Le altezze di ogni colonna, per partire da lì al prossimo cambio.
	const [memory] = useState<ColumnsMemory>(columnsMemory);

	// Salvando un movimento la pagina si aggiorna da sola, e le colonne possono
	// diventare di meno (cancellato l'unico movimento di un anno passato).
	const shown = Math.min(hovered ?? chosen, columns.length - 1);
	const reading = columns[shown];
	const money = (v: number) => formatMoney(v, { locale, currency, decimals: 2 });

	// Con un periodo solo non c'è una scelta: né comandi né fondo sotto la colonna.
	const choosable = !printable && columns.length > 1;

	const commandsRef = useRef<HTMLDivElement>(null);
	const bandRef = useRef<HTMLSpanElement>(null);
	const band = useRef<{ at: number; scope: string; run: BandRun | null }>({ at: shown, scope, run: null });

	/*
	 * La fascia va al periodo letto. Allo stesso grafico scivola, ripartendo da
	 * dove si trova e con la velocità che ha; con un altro periodo le colonne
	 * sono altre, e la fascia ricompare al suo posto, sfumando.
	 */
	useLayoutEffect(() => {
		const el = bandRef.current;
		const last = band.current;
		const now = bandNow(last.run, last.at);
		last.run?.animation.cancel();
		band.current = { at: shown, scope, run: null };
		if (!el || (last.at === shown && last.scope === scope)) return;
		if (last.scope !== scope) {
			// La comparsa di un cambio di prima si ferma, PRIMA di leggere l'opacità:
			// ancora nel suo ritardo varrebbe 0, e la fascia resterebbe spenta.
			for (const running of el.getAnimations()) running.cancel();
			if (!prefersReducedMotion()) {
				el.animate({ opacity: [0, Number(getComputedStyle(el).opacity)] }, { duration: 240, delay: 120, easing: EASE_OUT, fill: "backwards" });
			}
			return;
		}
		band.current.run = moveBand(el, now, shown);
	}, [shown, scope]);

	// Con un altro periodo i nomi sotto le colonne sono altri: compaiono sfumando.
	const namesScope = useRef(scope);
	useLayoutEffect(() => {
		if (namesScope.current === scope) return;
		namesScope.current = scope;
		if (prefersReducedMotion()) return;
		commandsRef.current
			?.querySelectorAll("[data-flow-name]")
			.forEach((name) => name.animate({ opacity: [0, 1] }, { duration: 200, easing: EASE_OUT }));
	}, [scope]);

	/*
	 * Il dito che scorre sul grafico. Un tocco sceglie con il clic, come prima; il
	 * dito che si sposta di lato diventa una lettura che lo segue. In verticale la
	 * pagina scorre (`touch-action: pan-y`), e il browser annulla il gesto.
	 */
	const scrub = useRef<{ id: number; x: number; on: boolean } | null>(null);
	// ⚠️ Al rilascio il browser manda il clic al bottone da cui il dito era
	// partito, che riporterebbe la lettura lì: dopo uno scorrimento si scarta.
	// Solo il clic del rilascio, cioè subito dopo: rilasciato fuori dal grafico
	// non arriva, e il flag scarterebbe il prossimo clic, anche da tastiera.
	const scrubbed = useRef(0);
	function columnAt(clientX: number): number {
		const rect = commandsRef.current?.getBoundingClientRect();
		if (!rect || rect.width <= 0) return shown;
		const at = Math.floor(((clientX - rect.left) / rect.width) * columns.length);
		return Math.min(columns.length - 1, Math.max(0, at));
	}
	function onPointerDown(e: PointerEvent<HTMLDivElement>) {
		scrubbed.current = 0;
		if (!choosable || e.button !== 0) return;
		scrub.current = { id: e.pointerId, x: e.clientX, on: false };
	}
	function onPointerMove(e: PointerEvent<HTMLDivElement>) {
		const gesture = scrub.current;
		if (!gesture || gesture.id !== e.pointerId || (e.buttons & 1) === 0) return;
		// Qualche pixel prima di cominciare: un tocco che trema resta un tocco.
		if (!gesture.on && Math.abs(e.clientX - gesture.x) < SCRUB_START_PX) return;
		gesture.on = true;
		setHovered(null);
		setChosen(columnAt(e.clientX));
	}
	function onPointerEnd(e: PointerEvent<HTMLDivElement>) {
		if (scrub.current?.id !== e.pointerId) return;
		// Annullato dal sistema non arriva nessun clic: niente da scartare.
		scrubbed.current = e.type === "pointerup" && scrub.current.on ? e.timeStamp : 0;
		scrub.current = null;
	}

	const { ticks, top } = chartScale(Math.max(...columns.flatMap((c) => [c.entrate, c.uscite])));
	/*
	 * Che cosa sa una colonna del suo movimento. `fresh`: disegna il dato di
	 * QUESTO periodo. Recharts riceve i dati in un effetto, e nel primo commit di
	 * un periodo nuovo disegna ancora quelli di prima (`column-motion.ts`).
	 */
	const track = (props: BarShapeProps): ColumnTrack | null =>
		printable ? null : { memory, scope, count: columns.length, fresh: props.payload === columns[props.index] };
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
				className={`relative mt-5 ${printable ? "h-55" : "h-55 xl:h-[max(320px,calc(45dvh/var(--app-zoom,1)))] touch-pan-y select-none"}`}
				onPointerLeave={() => setHovered(null)}
				onPointerDown={onPointerDown}
				onPointerMove={onPointerMove}
				onPointerUp={onPointerEnd}
				onPointerCancel={onPointerEnd}
				onClickCapture={(e) => {
					const at = scrubbed.current;
					scrubbed.current = 0;
					if (at && e.timeStamp - at < RELEASE_CLICK_MS) e.stopPropagation();
				}}
			>
				{/* I comandi prima del grafico: il fondo del periodo letto sta dietro le colonne. */}
				<div ref={commandsRef} className="absolute inset-y-0 right-0 flex" style={{ left: axisWidth }}>
					{/* La fascia: una colonna di larghezza, e `translate` in percentuale è la sua misura. */}
					{choosable && (
						<span
							ref={bandRef}
							aria-hidden
							data-flow-band
							className="absolute inset-y-0 left-0 rounded-inner bg-selected opacity-70 pointer-events-none"
							style={{ width: `${100 / columns.length}%`, transform: bandFrame(shown) }}
						/>
					)}
					{columns.map((column, i) => {
						const read = choosable && i === shown;
						const name = (
							<span
								aria-hidden
								data-flow-name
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
								{name}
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
								// Mai l'animazione di Recharts: cresce all'apertura (sopra, e 29e).
								isAnimationActive={false}
								shape={(props: BarShapeProps) => <Column {...props} side="left" track={track(props)} />}
							/>
							<Bar
								dataKey="uscite"
								fill="var(--color-aka)"
								minPointSize={2}
								isAnimationActive={false}
								shape={(props: BarShapeProps) => <Column {...props} side="right" track={track(props)} />}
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
interface ColumnTrack {
	memory: ColumnsMemory;
	scope: string;
	count: number;
	fresh: boolean;
}

/** Cresce dal basso: la base della colonna resta sulla linea dello zero. */
const FROM_BASE = { transformBox: "fill-box", transformOrigin: "50% 100%" } as const;

function Column({
	x,
	y,
	width,
	height,
	fill: color,
	value,
	index,
	side,
	track,
}: BarShapeProps & { side: "left" | "right"; track: ColumnTrack | null }) {
	const ref = useRef<SVGPathElement & SVGRectElement>(null);
	const size = width >= 32 ? 18 : width >= 17 ? 11 : Math.max(3, Math.floor(width * 0.6));
	const gap = size === 18 ? 4 : size === 11 ? 3 : 2;
	const left = side === "left" ? x + width - gap / 2 - size : x + gap / 2;
	const amount = Array.isArray(value) ? value[1] - value[0] : Number(value);

	// A ogni commit: `settleColumn` non fa niente se l'altezza è la stessa.
	useLayoutEffect(() => {
		if (!track?.fresh || !ref.current) return;
		settleColumn(track.memory, { scope: track.scope, count: track.count, index, side, height, el: ref.current });
	});

	if (amount === 0) return <rect ref={ref} x={left} y={y} width={size} height={height} fill="var(--line-strong)" style={FROM_BASE} />;
	const r = Math.min(4, size / 2, height);
	return (
		<path
			ref={ref}
			fill={color}
			d={`M${left},${y + height} v${-(height - r)} q0,${-r} ${r},${-r} h${size - 2 * r} q${r},0 ${r},${r} v${height - r} z`}
			style={FROM_BASE}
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
