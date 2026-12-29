"use client";

import { Map as MapIcon, Route } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useOptimistic, useState, type ReactNode } from "react";
import CommandRow from "@/components/UI/CommandRow";
import PageHeader from "@/components/UI/PageHeader";
import SectionTitle from "@/components/UI/SectionTitle";
import { useHydrated } from "@/components/UI/SheetLayer";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { beforeNextPanel, whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { capitalize, fill, plural } from "@/lib/i18n/format";
import { dayOf, hereNow } from "@/lib/trip-flights";
import { hasPoint } from "@/lib/trip-map";
import { applySightChange, dayEvent, sightsAt, sightsOn, stopAfter, stopDays, type TripSight } from "@/lib/trip-sights";
import { missingSights, placedSights } from "@/lib/trip-sights-map";
import { nightsOf, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import TripMap from "./TripMap";
import { useTripDates } from "./TripPieces";
import TripSightDay from "./TripSightDay";
import { AddSight, SIGHT_MAP_PARAM, SIGHT_PRESS, sightMark, SightRoad, SightRow, sightsHref, useFocusBack, useSightActions, useSightWords } from "./TripSightPieces";
import TripSightSheet from "./TripSightSheet";
import TripSightsOrder from "./TripSightsOrder";
import { ModeIcon, StopNumber, TripStopsFrame, useStopWords } from "./TripStopPieces";
import { TaskProblems } from "./TripTaskRows";
import { useClientClock } from "./useClientNow";
import { useTripMap } from "./useTripMap";

type Panel = { kind: "day"; day: string } | { kind: "sight"; id: string } | { kind: "order" };

/**
 * `/viaggi/[id]/tappe/[stop]` (#378, scheda `viaggi.md`): i posti da vedere in una città. Sono la
 * stessa strada delle tappe, un giorno alla volta: i sassi sono i giorni, e i cerchietti i posti.
 *
 * Prima di partire si scrive e si decide, e «Da decidere» sta in cima; in viaggio conta la giornata,
 * e scende sotto i giorni. Una gita ha un giorno solo, e niente da decidere.
 *
 * In cima, appena uno ha un punto, la loro mappa: sul computer sta accanto, e una riga sceglie lì.
 * Con `?mappa=` la pagina nasce aperta sulla mappa di quel posto.
 */
export default function TripSightsClient({ trip, stopId, serverToday }: { trip: Trip; stopId: string; serverToday: string }) {
	const { t, locale } = useI18n();
	const router = useRouter();
	const words = useSightWords();
	const dates = useTripDates();
	const [all, change] = useOptimistic(trip.sights, applySightChange);
	const clock = useClientClock() ?? `${serverToday}T00:00`;
	const today = dayOf(clock);
	const actions = useSightActions(trip, today, change);
	const [panel, setPanel] = useState<Panel | null>(null);
	const close = () => setPanel(null);
	useFocusBack(panel?.kind === "sight" ? panel.id : null);
	useEffect(() => useUIStore.getState().consumeTripPreview(trip.id), [trip.id]);

	const index = trip.stops.findIndex(({ id }) => id === stopId);
	const stop = trip.stops[index];
	const sights = sightsAt(all, stop);
	const outing = nightsOf(stop) === 0;
	const undecided = sightsOn(sights, null);

	const onMap = placedSights(sights).length > 0;
	const map = useTripMap(onMap, stopId);
	/** Senza un punto: si cercano uno alla volta, nell'ordine in cui si leggono. */
	const lost = trip.closed ? [] : missingSights(stop, sights);
	const located = hasPoint(stop);
	const toMap = (sight: TripSight) => {
		if (hasPoint(sight)) map.see(sight.id);
		else if (!trip.closed && located) map.seek([sight.id], stopId);
	};
	// Il parametro si toglie prima di aprire la mappa, o ricaricando la pagina tornerebbe. Mai chiudendola: per Next è
	// un ritorno, e scarterebbe la pagina che si sta aprendo o il punto che si sta salvando.
	const inUrl = useSearchParams().get(SIGHT_MAP_PARAM);
	useEffect(() => {
		if (inUrl !== null) window.history.replaceState(null, "", window.location.pathname);
	}, [inUrl]);
	const hydrated = useHydrated();
	const [wanted, setWanted] = useState(inUrl);
	if (wanted !== null && inUrl === null && hydrated) {
		setWanted(null);
		const sight = sights.find(({ id }) => id === wanted);
		if (sight) toMap(sight);
	}

	// Dalla mappa si apre anche un posto di un'altra città. Tolto da un altro dispositivo, o un giorno che la
	// tappa non ha più: il pannello non ha più di chi parlare.
	const shown = panel?.kind === "sight" ? all.find(({ id }) => id === panel.id) : undefined;
	const home = shown && trip.stops.find(({ id }) => id === shown.stop_id);
	if ((panel?.kind === "sight" && !home) || (panel?.kind === "day" && !stopDays(stop).includes(panel.day))) close();

	const row = (sight: TripSight) => {
		const picks = map.picks && hasPoint(sight);
		return (
			<SightRow
				sight={sight}
				today={today}
				closed={trip.closed}
				chosen={picks ? map.chosen === sight.id : undefined}
				onToggle={() => actions.toggle(sight)}
				onOpen={() => (picks ? map.see(sight.id) : setPanel({ kind: "sight", id: sight.id }))}
			/>
		);
	};

	/** Dal pannello di un giorno a quello di un posto. */
	async function swap(next: Panel) {
		close();
		await beforeNextPanel();
		setPanel(next);
	}

	/** Dal pannello di un posto alla mappa. */
	async function showOnMap(sight: TripSight) {
		close();
		await beforeNextPanel();
		toMap(sight);
	}

	/** Dalla mappa alla pagina di un'altra città: a tutto schermo ha la sua voce nella cronologia. */
	async function goTo(other: TripStop) {
		useUIStore.getState().setTripPreview(trip);
		map.close();
		await whenModalEntryGone();
		router.push(sightsHref(trip.id, other.id));
	}

	const undecidedPart = !outing && (!trip.closed || undecided.length > 0) && (
		<Part key="undecided" title={trip.closed ? t.trips.sights.noDay : t.trips.sights.undecided} hint={!trip.closed && sights.length === 0 ? t.trips.sights.startHint : null}>
			<StoneGroup divider="number" className="py-1">
				{undecided.map((sight) => (
					<div key={sight.id}>{row(sight)}</div>
				))}
				{!trip.closed && <AddSight key="add" onAdd={(text) => actions.add(text, stop, null)} />}
			</StoneGroup>
		</Part>
	);
	const dated = undecided.length < sights.length;
	const daysPart = (!trip.closed || dated) && (
		<Part
			key="days"
			title={outing ? null : t.trips.sights.byDay}
			hint={!trip.closed && !outing && sights.length > 0 && !dated ? t.trips.sights.dayHint : null}
		>
			<Days trip={trip} index={index} sights={sights} today={today} row={row} onOpen={(day) => setPanel({ kind: "day", day })}>
				{outing && !trip.closed && <AddSight onAdd={(text) => actions.add(text, stop, stop.start_date)} />}
			</Days>
		</Part>
	);
	/** Finché nessun posto ha un giorno la giornata è vuota: anche in viaggio si comincia da ciò che c'è da decidere. */
	const deciding = !trip.closed && (today < trip.start_date || !dated);

	const seekLost = () => map.seek(lost.map(({ id }) => id), stopId);
	const mapPart = (map.present || lost.length > 0) && (
		<>
			{map.present && (
				<TripMap
					trip={trip}
					today={hereNow(trip, clock)}
					map={map}
					city={stopId}
					sights={{ all, date: today, actions, onOpen: (sight) => setPanel({ kind: "sight", id: sight.id }) }}
					covered={panel !== null}
					onOpenStop={(other) => void goTo(other)}
				/>
			)}
			{lost.length > 0 &&
				(!located ? (
					<p className={`text-note text-muted wrap-break-word ${onMap ? "mt-3" : ""}`}>{fill(onMap ? t.trips.sights.map.cityOffSome : t.trips.sights.map.cityOff, { place: stop.place })}</p>
				) : onMap ? (
					// Sul computer lo dice il pannello della mappa, se la mappa è arrivata.
					<div className={`${map.broken && !map.hunt ? "" : "xl:hidden"} mt-2 -mb-2 min-h-11 flex items-center justify-between gap-3`}>
						<p className="min-w-0 text-note text-muted wrap-break-word">{fill(plural(t.trips.sights.map.missing, lost.length, locale), { name: lost[0].name })}</p>
						<TextAction onClick={seekLost} className="shrink-0">
							{plural(t.trips.sights.map.find, lost.length, locale)}
						</TextAction>
					</div>
				) : (
					!(map.wide && map.hunt) && (
						<StoneGroup>
							<CommandRow
								icon={<MapIcon size={22} strokeWidth={1.5} />}
								label={t.trips.sights.map.none}
								subtitle={t.trips.sights.map.noneHint}
								trailing="page"
								onClick={seekLost}
							/>
						</StoneGroup>
					)
				))}
		</>
	);

	return (
		<>
			<PageHeader
				title={stop.place}
				wrap
				backHref={`/viaggi/${trip.id}/tappe`}
				action={
					!trip.closed &&
					// In una gita, che ha un giorno solo, uno solo non ha dove andare.
					sights.length > (outing ? 1 : 0) && (
						<TextAction size="body" onClick={() => setPanel({ kind: "order" })} className="ml-2 -mr-1 px-1">
							{t.trips.sights.order.open}
						</TextAction>
					)
				}
			/>
			<p className="mt-1 text-note text-muted tabular-nums">{[dates(stop), words.count(sights)].filter(Boolean).join(" · ")}</p>
			{!panel && <TaskProblems actions={actions} className="mt-3" />}
			{trip.closed && sights.length === 0 && <p className="mt-6 text-body text-muted">{`${t.trips.sights.none}.`}</p>}
			<TripStopsFrame gap="gap-8">
				<div className="flex flex-col gap-8">{deciding ? [undecidedPart, daysPart] : [daysPart, undecidedPart]}</div>
				{mapPart}
			</TripStopsFrame>

			{panel?.kind === "day" && (
				<TripSightDay
					trip={trip}
					index={index}
					sights={sights}
					day={panel.day}
					today={today}
					actions={actions}
					row={(sight) => (
						<SightRow
							sight={sight}
							today={today}
							closed={trip.closed}
							onToggle={() => actions.toggle(sight)}
							onOpen={() => void swap({ kind: "sight", id: sight.id })}
						/>
					)}
					onClose={close}
				/>
			)}
			{shown && home && (
				<TripSightSheet
					key={shown.id}
					trip={trip}
					stop={home}
					sights={sightsAt(all, home)}
					sight={shown}
					today={today}
					actions={actions}
					onMap={map.chosen === shown.id && hasPoint(shown) ? undefined : () => void showOnMap(shown)}
					onClose={close}
				/>
			)}
			{panel?.kind === "order" && <TripSightsOrder stop={stop} sights={sights} actions={actions} onClose={close} />}
		</>
	);
}

function Part({ title, hint, children }: { title: string | null; hint: string | null; children: ReactNode }) {
	const id = useId();
	return (
		<section aria-labelledby={title ? id : undefined}>
			{title && (
				<SectionTitle id={id} note={hint ?? undefined}>
					{title}
				</SectionTitle>
			)}
			{children}
		</section>
	);
}

/** I giorni con i loro posti, e in fondo la città dopo. A viaggio chiuso solo i giorni in cui c'è qualcosa da ricordare. */
function Days({
	trip,
	index,
	sights,
	today,
	row,
	onOpen,
	children,
}: {
	trip: Trip;
	index: number;
	sights: readonly TripSight[];
	today: string;
	row: (sight: TripSight) => ReactNode;
	onOpen: (day: string) => void;
	children: ReactNode;
}) {
	const stop = trip.stops[index];
	const next = stopAfter(trip.stops, index);
	const outing = nightsOf(stop) === 0;
	const days = stopDays(stop).flatMap((day, i) => {
		const here = sightsOn(sights, day);
		return trip.closed && here.length === 0 ? [] : [{ day, n: i + 1, here }];
	});
	return (
		<div className="surface-stone rounded-card overflow-hidden">
			<ol className="py-2">
				{days.map(({ day, n, here }, i) => {
					const follows = i + 1 < days.length || next !== null;
					const marks = here.map((sight) => sightMark(sight, today, trip.closed));
					return (
						<li key={day} className={i > 0 && days[i - 1].here.length > 0 ? "pt-2" : ""}>
							<div className="relative">
								<DayRow
									n={n}
									day={day}
									event={dayEvent(trip, index, day, trip.closed ? null : today)}
									outing={outing}
									state={trip.closed || day > today ? null : day === today ? "today" : "past"}
									onOpen={trip.closed || outing ? undefined : () => onOpen(day)}
								/>
								{!outing && (marks.length > 0 || follows) && <SightRoad from="day" to={marks[0] ?? "day"} />}
							</div>
							{here.length > 0 && (
								<ul>
									{here.map((sight, j) => (
										<li key={sight.id} className="relative">
											{row(sight)}
											{!outing && (j + 1 < here.length || follows) && <SightRoad from={marks[j]} to={marks[j + 1] ?? "day"} gap={j + 1 === here.length} />}
										</li>
									))}
								</ul>
							)}
						</li>
					);
				})}
				{next && (
					<li key="next" className={days.at(-1)?.here.length ? "pt-2" : ""}>
						<NextStop trip={trip} stop={next} />
					</li>
				)}
			</ol>
			{children}
		</div>
	);
}

/** Un giorno: il suo numero in questa città, il giorno della settimana, la data, e sotto cosa succede. */
function DayRow({
	n,
	day,
	event,
	outing,
	state,
	onOpen,
}: {
	n: number;
	day: string;
	event: ReturnType<typeof dayEvent>;
	outing: boolean;
	state: "today" | "past" | null;
	onOpen?: () => void;
}) {
	const { t } = useI18n();
	const words = useSightWords();
	const what = event && words.event(event);
	const muted = state === "past" ? "text-muted" : "";
	const content = (
		<>
			<span className="sr-only">{[outing ? capitalize(t.trips.stops.dayTrip) : fill(t.trips.sights.day, { n }), words.date(day), what].filter(Boolean).join(", ")}</span>
			<span aria-hidden className="mt-2">
				<StopNumber n={n} today={state === "today"} />
			</span>
			<span aria-hidden className="flex-1 min-w-0 py-2.75 flex flex-col">
				<span className="flex items-baseline justify-between gap-3 text-body">
					<span className={`min-w-0 wrap-break-word ${state === "today" ? "font-semibold" : "font-medium"} ${muted}`}>{words.weekday(day)}</span>
					<span className={`shrink-0 tabular-nums ${muted}`}>{words.short(day)}</span>
				</span>
				{what && <span className="text-note text-muted wrap-break-word">{capitalize(what)}</span>}
			</span>
		</>
	);
	const classes = "flex items-start gap-3.5 w-full min-h-11 px-5 text-left text-foreground";
	return (
		<h3 aria-current={state === "today" ? "date" : undefined}>
			{onOpen ? (
				<button type="button" onClick={onOpen} className={`${classes} ${SIGHT_PRESS}`}>
					{content}
				</button>
			) : (
				<span className={classes}>{content}</span>
			)}
		</h3>
	);
}

/** Dove porta la strada: la città dopo, col mezzo con cui ci si arriva. */
function NextStop({ trip, stop }: { trip: Trip; stop: TripStop }) {
	const words = useStopWords();
	const arrival = words.arrival(stop);
	return (
		<Link
			href={sightsHref(trip.id, stop.id)}
			// Lo scheletro della città sa già ciò che questa riga dice.
			onClick={() => useUIStore.getState().setTripPreview(trip)}
			className={`flex items-start gap-3.5 w-full min-h-11 px-5 text-left text-foreground ${SIGHT_PRESS}`}
		>
			<span aria-hidden className="mt-2 w-7 h-7 shrink-0 flex items-center justify-center text-muted">
				{stop.arrival_mode ? <ModeIcon mode={stop.arrival_mode} size={18} /> : <Route size={18} strokeWidth={1.5} />}
			</span>
			<span className="flex-1 min-w-0 py-2.75 flex flex-col">
				<span className="flex items-baseline justify-between gap-3 text-body">
					<span className="min-w-0 font-medium wrap-break-word">{stop.place}</span>
					<span className="shrink-0 tabular-nums">{words.short(stop)}</span>
				</span>
				{arrival && <span className="text-note text-muted wrap-break-word">{arrival}</span>}
			</span>
		</Link>
	);
}
