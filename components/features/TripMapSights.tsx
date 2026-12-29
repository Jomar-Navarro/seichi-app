"use client";

import { Binoculars } from "lucide-react";
import { useCallback } from "react";
import CommandRow from "@/components/UI/CommandRow";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { useCloseOnBack } from "@/components/UI/useCloseOnBack";
import { useDismissLayer } from "@/components/UI/useDialog";
import { MAP_SIGHT_ATTR, mapPart, type MapSight } from "@/components/UI/trip-map-stage";
import { capitalize, fill, listNames, parseDate, plural, weekdayInitials } from "@/lib/i18n/format";
import { DOT_STEP } from "@/lib/trip-map";
import { sightsOn, stopDays, type TripSight } from "@/lib/trip-sights";
import { missingSights, placedSights } from "@/lib/trip-sights-map";
import { nightsOf, type TripStop } from "@/lib/trip-stops";
import { useI18n } from "./I18nProvider";
import { PinName } from "./TripMapPieces";
import { useSightWords } from "./TripSightPieces";

/** I pezzi dei posti da vedere sulla mappa (#378). Dove sta ogni cerchietto lo dice `trip-map-stage.ts`. */

export interface SightPin extends MapSight {
	name: string;
	day: string | null;
	seen: boolean;
}

/**
 * La strada di un giorno e i cerchietti: lo stesso segno dell'elenco, più piccolo del numero di una tappa.
 * `idle`: mentre si cerca si scelgono solo quelli trovati.
 */
export function TripMapSightPins({ pins, idle, onPick, onReach }: { pins: readonly SightPin[]; idle: boolean; onPick: (id: string) => void; onReach: (id: string) => void }) {
	const { t } = useI18n();
	const words = useSightWords();
	const dots = { fill: "none", strokeLinecap: "round", strokeDasharray: `0.1 ${DOT_STEP}` } as const;
	return (
		<div {...mapPart("sights")} className="absolute inset-0">
			<svg {...mapPart("day")} aria-hidden className="absolute inset-0 w-full h-full">
				<path {...dots} stroke="var(--map-edge)" strokeWidth={5} opacity={0.9} />
				<path {...dots} stroke="var(--map-road)" strokeWidth={3} />
			</svg>
			{pins.map((pin) => (
				<button
					key={pin.id}
					type="button"
					{...{ [MAP_SIGHT_ATTR]: pin.id }}
					data-chosen={pin.chosen || undefined}
					disabled={idle && pin.stop !== null}
					aria-label={[pin.name, pin.day && words.date(pin.day), pin.seen && t.trips.sights.seen].filter(Boolean).join(", ")}
					aria-pressed={pin.chosen}
					onClick={() => onPick(pin.id)}
					onFocus={(event) => event.currentTarget.matches(":focus-visible") && onReach(pin.id)}
					className="group absolute -left-5.5 -top-5.5 w-11 h-11 flex items-center justify-center pointer-events-auto cursor-pointer outline-none data-chosen:z-1 disabled:pointer-events-none"
				>
					<span {...mapPart("disc")} className={`flex rounded-full ${pin.faint ? "opacity-60" : ""} group-focus-visible:outline-2 group-focus-visible:outline-offset-4 group-focus-visible:outline-map-road`}>
						<span
							className={`w-3.75 h-3.75 rounded-full transition-[scale] duration-200 motion-reduce:transition-none ${
								pin.chosen
									? "scale-150 bg-map-road shadow-[0_0_0_2px_var(--map-edge),0_3px_8px_rgb(0_0_0/0.3)]"
									: pin.seen
										? "bg-map-seen shadow-[0_0_0_2px_var(--map-edge),0_3px_8px_rgb(0_0_0/0.3)]"
										: "bg-map-pin shadow-[inset_0_0_0_2.5px_var(--map-road),0_0_0_2px_var(--map-edge),0_3px_8px_rgb(0_0_0/0.3)]"
							}`}
						/>
					</span>
					<PinName strong={pin.chosen}>{pin.name}</PinName>
				</button>
			))}
		</div>
	);
}

/** Il segno di un posto scelto, nel pannello. */
export const SightMark = () => <span aria-hidden className="w-3.75 h-3.75 mx-0.75 shrink-0 rounded-full bg-foreground" />;

/** Nel pannello di una tappa: i suoi posti, se la mappa ne ha almeno uno. Il conto è quello dell'elenco accanto, e quanti siano sulla mappa lo dice la città. */
export function StopSights({ sights, onOpen }: { sights: readonly TripSight[]; onOpen: () => void }) {
	const { t } = useI18n();
	const words = useSightWords();
	if (placedSights(sights).length === 0) return null;
	return (
		<div className="mt-4">
			<StoneGroup>
				<CommandRow icon={<Binoculars size={22} strokeWidth={1.5} />} label={t.trips.sights.title} value={words.count(sights)} trailing="page" onClick={onOpen} />
			</StoneGroup>
		</div>
	);
}

/**
 * La città che si guarda: quanti posti ha sulla mappa, e i suoi giorni. Un giorno mostra la sua strada, con i
 * posti nell'ordine in cui si vedono. `onSeek` manca se non si può cercare: a viaggio chiuso, o senza sapere dov'è la città.
 */
export function CityPanel({
	stop,
	sights,
	day,
	today,
	closed,
	onDay,
	onSeek,
}: {
	stop: TripStop;
	/** Quelli di questa città, coi loro punti o senza. */
	sights: readonly TripSight[];
	day: string | null;
	today: string;
	closed: boolean;
	onDay: (day: string | null) => void;
	onSeek?: (ids: string[]) => void;
}) {
	const { t, locale } = useI18n();
	const words = t.trips.sights.map;
	const sightWords = useSightWords();
	const placed = placedSights(sights);
	const lost = closed ? [] : missingSights(stop, sights);

	const off = day === null ? [] : missingSights(stop, sightsOn(sights, day));
	const sub =
		day === null
			? lost.length > 0
				? fill(plural(words.countOf, placed.length, locale), { total: sights.length })
				: plural(words.count, placed.length, locale)
			: [
					sightsOn(placed, day)
						.map(({ name }) => name)
						.join(words.then),
					off.length > 0 && fill(plural(words.off, off.length, locale), { names: listNames(off.map(({ name }) => name), locale) }),
				]
					.filter(Boolean)
					.join(". ");
	const seek = placed.length === 0 ? words.find : words.findRest;
	return (
		<>
			<div className="flex items-start gap-3">
				<div role="status" className="flex-1 min-w-0">
					<h2 className="text-section wrap-break-word">{day === null ? stop.place : capitalize(sightWords.date(day))}</h2>
					<p className="text-note text-muted tabular-nums wrap-break-word">{sub}</p>
				</div>
				{day !== null ? (
					<TextAction onClick={() => onDay(null)} className="shrink-0 -my-2.5">
						{words.allDays}
					</TextAction>
				) : (
					onSeek &&
					lost.length > 0 && (
						<TextAction onClick={() => onSeek(lost.map(({ id }) => id))} className="shrink-0 -my-2.5">
							{plural(seek, lost.length, locale)}
						</TextAction>
					)
				)}
			</div>
			{nightsOf(stop) > 0 && <DayRoads stop={stop} on={placed} day={day} today={today} onDay={onDay} />}
		</>
	);
}

/** Il calendario del pannello di un posto su una riga sola: si tocca solo un giorno che ha qualcosa da mostrare. */
function DayRoads({ stop, on, day, today, onDay }: { stop: TripStop; on: readonly TripSight[]; day: string | null; today: string; onDay: (day: string | null) => void }) {
	const { t, locale } = useI18n();
	const words = useSightWords();
	const initials = weekdayInitials(locale);
	// In una città di due settimane il giorno da cui si comincia può stare oltre il bordo.
	const show = useCallback((row: HTMLDivElement | null) => {
		const now = row?.querySelector<HTMLElement>("[aria-pressed='true'], [aria-current]");
		if (row && now) row.scrollLeft = now.offsetLeft - row.offsetLeft - (row.clientWidth - now.offsetWidth) / 2;
	}, []);
	return (
		<div ref={show} role="group" aria-label={t.trips.sights.map.days} className="mt-3 -mx-2 -mb-2 flex overflow-x-auto overscroll-x-contain scrollbar-none tabular-nums">
			{stopDays(stop).map((other) => {
				const chosen = other === day;
				return (
					<button
						key={other}
						type="button"
						disabled={sightsOn(on, other).length === 0}
						aria-pressed={chosen}
						aria-label={words.date(other)}
						aria-current={other === today ? "date" : undefined}
						onClick={() => onDay(chosen ? null : other)}
						className="group flex-[1_0_46px] flex flex-col items-center gap-0.5 enabled:cursor-pointer press-small outline-none"
					>
						<span aria-hidden className="text-caption font-medium text-muted">
							{initials[(parseDate(other).getDay() + 6) % 7]}
						</span>
						<span
							className={`w-10 h-10 flex items-center justify-center rounded-full text-body group-focus-visible:outline-2 group-focus-visible:-outline-offset-2 group-focus-visible:outline-foreground ${
								chosen
									? "bg-cta text-cta-text font-semibold group-focus-visible:outline-offset-2"
									: `text-foreground group-disabled:text-muted group-enabled:group-hover:bg-selected ${other === today ? "shadow-[inset_0_0_0_1.5px_var(--line-strong)]" : ""}`
							}`}
						>
							{parseDate(other).getDate()}
						</span>
					</button>
				);
			})}
		</div>
	);
}

/** Un passo dentro la mappa a tutto schermo: Indietro ed Esc riportano a quello di prima, e la mappa resta. */
export function MapStep({ onBack }: { onBack: () => void }) {
	useCloseOnBack(onBack);
	useDismissLayer(true, onBack);
	return null;
}
