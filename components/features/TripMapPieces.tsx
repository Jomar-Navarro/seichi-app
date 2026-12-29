"use client";

import { Check, CloudOff, X } from "lucide-react";
import Image, { type StaticImageData } from "next/image";
import type { ReactNode, Ref } from "react";
import Button from "@/components/UI/Button";
import { MAP_CHROME_ATTR, MAP_DOT_ATTR, MAP_OVER_ATTR, MAP_STOP_ATTR, mapPart } from "@/components/UI/trip-map-stage";
import { fill } from "@/lib/i18n/format";
import { MAP_KINDS, type MapKind } from "@/lib/map-style";
import { DOT_STEP, type Route } from "@/lib/trip-map";
import { useI18n } from "./I18nProvider";
import mappaDark from "./map-kinds/mappa-dark.webp";
import mappaLight from "./map-kinds/mappa-light.webp";
import rilievoDark from "./map-kinds/rilievo-dark.webp";
import rilievoLight from "./map-kinds/rilievo-light.webp";
import satellite from "./map-kinds/satellite.webp";
import trasportiDark from "./map-kinds/trasporti-dark.webp";
import trasportiLight from "./map-kinds/trasporti-light.webp";
import { ModeIcon } from "./TripStopPieces";

/** I pezzi della mappa delle tappe (#320): ciò che le sta sopra. Dove sta ogni numero lo dice `trip-map-stage.ts`. */

/** Il nome accanto a un numero o a un cerchietto. È muto: lo dicono già il bottone, o l'elenco. */
export function PinName({ strong = false, children }: { strong?: boolean; children: string }) {
	return (
		<span
			{...mapPart("label")}
			aria-hidden
			data-side="none"
			className={`map-name absolute max-w-44 truncate px-2 py-px rounded-full text-note bg-map-note text-map-ink ${strong ? "font-semibold" : "font-medium"}`}
		>
			{children}
		</span>
	);
}

/**
 * La strada, l'anello e i numeri. Nascono nascosti: li mostra la scena quando sa dove vanno.
 *
 * Il disco cresce quando la tappa è scelta (`data-chosen`, lo scrive la scena) e la cifra no. I posti dei
 * voli che non sono tappe (#340) sono cerchietti, sotto i numeri: non si toccano e non hanno voce.
 */
export function TripMapPins({
	route,
	today,
	chosen,
	onPick,
	onReach,
	children,
}: {
	route: Route;
	today: string | null;
	chosen: string | null;
	onPick: (id: string) => void;
	/** Il fuoco della tastiera arriva su un numero, che può essere fuori dallo schermo. */
	onReach: (id: string) => void;
	/** I posti da vedere (#378): sopra la strada, sotto i numeri. */
	children?: ReactNode;
}) {
	const { t } = useI18n();
	const modes = [...new Set(route.legs.flatMap((leg) => leg.mode ?? []))];
	const dots = { fill: "none", strokeLinecap: "round", strokeDasharray: `0.1 ${DOT_STEP}` } as const;
	return (
		<>
			<svg {...mapPart("road")} aria-hidden className="absolute inset-0 w-full h-full">
				<path {...dots} stroke="var(--map-edge)" strokeWidth={5} opacity={0.9} />
				<path {...dots} stroke="var(--map-road)" strokeWidth={3} />
			</svg>
			<span {...mapPart("ring")} aria-hidden className="absolute left-0 top-0 invisible">
				<span className="absolute -left-4.5 -top-4.5 w-9 h-9 rounded-full shadow-[0_0_0_3px_var(--map-road),0_0_0_5px_var(--map-edge),0_4px_12px_rgb(0_0_0/0.35)]" />
			</span>
			{children}
			{route.stops.map(
				(stop) =>
					stop.n === null && (
						<span
							key={stop.id}
							{...{ [MAP_DOT_ATTR]: stop.id }}
							aria-hidden
							className="absolute -left-1.5 -top-1.5 w-3 h-3 flex items-center justify-center invisible transition-opacity duration-200 motion-reduce:transition-none data-behind:opacity-0"
						>
							<span {...mapPart("disc")} className="absolute inset-0 rounded-full bg-map-pin shadow-[inset_0_0_0_2px_var(--map-rim),0_0_0_2px_var(--map-edge)]" />
							<PinName>{stop.place}</PinName>
						</span>
					),
			)}
			{route.stops.map((stop) => {
				if (stop.n === null) return null;
				const isToday = stop.id === today;
				return (
					<button
						key={stop.id}
						type="button"
						{...{ [MAP_STOP_ATTR]: stop.id }}
						aria-label={fill(isToday ? t.trips.stops.map.pinToday : t.trips.stops.map.pin, { n: stop.n, place: stop.place })}
						aria-pressed={stop.id === chosen}
						onClick={() => onPick(stop.id)}
						onFocus={(event) => event.currentTarget.matches(":focus-visible") && onReach(stop.id)}
						className={`group absolute -left-5.5 -top-5.5 w-11 h-11 flex items-center justify-center invisible pointer-events-auto cursor-pointer outline-none data-chosen:z-2 transition-opacity duration-200 motion-reduce:transition-none data-behind:opacity-0 data-behind:pointer-events-none ${
							isToday ? "z-1" : ""
						}`}
					>
						<span
							{...mapPart("disc")}
							className={`relative isolate w-7 h-7 flex items-center justify-center rounded-full text-note font-semibold tabular-nums group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-map-road ${
								isToday ? "text-cta-text" : "text-map-ink"
							}`}
						>
							<span
								className={`absolute inset-0 -z-1 rounded-full transition-[scale] duration-200 motion-reduce:transition-none group-data-chosen:scale-[1.286] group-data-chosen:shadow-none ${
									isToday
										? "bg-cta shadow-[0_0_0_2px_var(--map-edge),0_4px_12px_rgb(0_0_0/0.35)]"
										: "bg-map-pin shadow-[inset_0_0_0_1.5px_var(--map-rim),0_0_0_2px_var(--map-edge),0_4px_12px_rgb(0_0_0/0.35)]"
								}`}
							/>
							{stop.n}
						</span>
						<PinName strong={isToday}>{stop.place}</PinName>
					</button>
				);
			})}
			{/* Il mezzo che corre copia la sua icona da qui. */}
			<span hidden>
				{modes.map((mode) => (
					<span key={mode} {...mapPart("mode")} data-mode={mode}>
						<ModeIcon mode={mode} size={18} />
					</span>
				))}
			</span>
		</>
	);
}

const SOURCES = {
	OpenFreeMap: "https://openfreemap.org",
	Mapterhorn: "https://mapterhorn.com/attribution",
	OpenMapTiles: "https://www.openmaptiles.org",
	OpenStreetMap: "https://www.openstreetmap.org/copyright",
};

/**
 * Di chi sono le mappe: è la condizione per usarle, e sta sempre in vista. Dove la mappa si usa sono
 * link; nella card no, perché tutta la card è un comando solo.
 */
export function MapCredits({ kind, links, stacked = false, className }: { kind: MapKind; links: boolean; stacked?: boolean; className: string }) {
	const { t } = useI18n();
	const words = t.trips.stops.map;
	const by = (name: keyof typeof SOURCES) =>
		links ? (
			<a href={SOURCES[name]} target="_blank" rel="noopener noreferrer" className="hover:underline focus-visible:underline">
				{name}
			</a>
		) : (
			name
		);
	const plain = kind === "mappa" || kind === "trasporti";
	// Se non ci sta va a capo fra una fonte e l'altra, non dentro un nome.
	const line = stacked ? "block" : "whitespace-nowrap";
	return (
		<p {...{ [MAP_OVER_ATTR]: "" }} className={`px-2 py-0.5 text-caption font-normal rounded-inner bg-map-note text-map-ink ${stacked ? "text-right whitespace-nowrap" : "w-fit"} ${kind === "satellite" ? "map-over-photo" : ""} ${className}`}>
			<span className={line}>
				{plain ? null : `${kind === "satellite" ? words.photos : words.relief} `}
				{by(plain ? "OpenFreeMap" : "Mapterhorn")}
			</span>
			{stacked ? null : plain ? " " : " · "}
			<span className={line}>© {by("OpenMapTiles")}</span>
			{stacked ? null : plain ? " · " : " "}
			<span className={line}>
				{plain ? `${words.data} ` : null}© {by("OpenStreetMap")}
			</span>
		</p>
	);
}

/** Di chi sono i posti trovati, dove la mappa che lo dice non è arrivata. */
export function SightCredits({ className }: { className: string }) {
	const { t } = useI18n();
	return (
		<p className={`text-caption text-muted ${className}`}>
			{`${t.trips.stops.map.data} © `}
			<a href={SOURCES.OpenStreetMap} target="_blank" rel="noopener noreferrer" className="hover:underline focus-visible:underline">
				OpenStreetMap
			</a>
		</p>
	);
}

/** Un comando tondo sopra la mappa. `expanded` se apre un pannello, `pressed` se resta acceso. */
export function MapRound({
	label,
	icon,
	expanded,
	pressed,
	onClick,
	className = "",
	ref,
}: {
	label: string;
	icon: ReactNode;
	expanded?: boolean;
	pressed?: boolean;
	onClick: () => void;
	className?: string;
	ref?: Ref<HTMLButtonElement>;
}) {
	return (
		<button
			ref={ref}
			type="button"
			{...{ [MAP_OVER_ATTR]: "", [MAP_CHROME_ATTR]: "" }}
			aria-label={label}
			aria-expanded={expanded}
			aria-pressed={pressed}
			onClick={onClick}
			className={`w-12 h-12 flex items-center justify-center rounded-full cursor-pointer press-small focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-foreground ${
				expanded || pressed ? "bg-cta text-cta-text shadow-[var(--shadow-float)]" : "surface-float text-foreground"
			} ${className}`}
		>
			{icon}
		</button>
	);
}

const PREVIEW: Record<MapKind, { light: StaticImageData; dark: StaticImageData }> = {
	mappa: { light: mappaLight, dark: mappaDark },
	satellite: { light: satellite, dark: satellite },
	rilievo: { light: rilievoLight, dark: rilievoDark },
	trasporti: { light: trasportiLight, dark: trasportiDark },
};

/** Quale mappa: quattro figure, e quella scelta resta per la prossima volta. `failed` è quella che non risponde. */
export function MapKindPicker({ value, failed, dark, onChange, onClose }: { value: MapKind; failed: boolean; dark: boolean; onChange: (kind: MapKind) => void; onClose: () => void }) {
	const { t } = useI18n();
	const words = t.trips.stops.map;
	return (
		<>
			<div className="flex items-center">
				<h2 className="flex-1 text-section">{words.kind}</h2>
				<button
					type="button"
					onClick={onClose}
					aria-label={t.common.close}
					className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={20} strokeWidth={1.75} />
				</button>
			</div>
			<div role="group" aria-label={words.kind} className="mt-3 grid grid-cols-4 gap-3">
				{MAP_KINDS.map((kind) => {
					const selected = kind === value;
					return (
						<button
							key={kind}
							type="button"
							aria-pressed={selected}
							onClick={() => onChange(kind)}
							className="group flex flex-col items-center gap-2 cursor-pointer outline-none"
						>
							<span
								className={`relative block w-full aspect-[84/72] rounded-inner group-focus-visible:outline-2 group-focus-visible:outline-offset-6 group-focus-visible:outline-foreground ${
									selected ? "shadow-[0_0_0_2px_var(--sheet),0_0_0_4px_var(--text-primary)]" : "shadow-[0_0_0_1px_var(--line)]"
								}`}
							>
								<Image src={PREVIEW[kind][dark ? "dark" : "light"]} alt="" unoptimized draggable={false} className="w-full h-full rounded-inner object-cover" />
								{selected && (
									<span aria-hidden className="absolute right-1.5 bottom-1.5 w-5.5 h-5.5 flex items-center justify-center rounded-full bg-cta text-cta-text">
										<Check size={14} strokeWidth={2.25} />
									</span>
								)}
							</span>
							<span className={`text-note ${selected ? "font-semibold text-foreground" : "text-muted"}`}>{words.kinds[kind]}</span>
						</button>
					);
				})}
			</div>
			<p role="status" className="mt-3 text-note text-muted text-balance">
				{failed ? fill(words.kindFailed, { kind: words.kinds[value] }) : value === "trasporti" ? `${words.linesNear} ${words.kindKept}` : words.kindKept}
			</p>
		</>
	);
}

/** Al posto della mappa, quando non c'è: l'elenco dice già tutto, e lo si dice. */
export function MapNote({ title, hint, icon = <CloudOff size={22} strokeWidth={1.5} />, onRetry }: { title: string; hint: string; icon?: ReactNode; onRetry?: () => void }) {
	const { t } = useI18n();
	return (
		<div role="status" className="surface-stone rounded-card p-5 flex items-center gap-3.5">
			<span aria-hidden className="shrink-0 text-muted">
				{icon}
			</span>
			<span className="flex-1 min-w-0">
				<span className="block text-body font-medium">{title}</span>
				<span className="block text-note text-muted">{hint}</span>
			</span>
			{onRetry && (
				<Button variant="secondary" size="compact" onClick={onRetry}>
					{t.common.retry}
				</Button>
			)}
		</div>
	);
}
