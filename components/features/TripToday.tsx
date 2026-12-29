"use client";

import { useRouter } from "next/navigation";
import { useId, useOptimistic, useState, type ReactNode } from "react";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import { whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { fill } from "@/lib/i18n/format";
import { applySightChange, sightsAt, sightsToday, type TripSight } from "@/lib/trip-sights";
import type { Trip } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import { sightMapHref, SightRow, sightsHref, useFocusBack, useSightActions } from "./TripSightPieces";
import TripSightSheet from "./TripSightSheet";
import { TaskProblems } from "./TripTaskRows";

/**
 * I posti di oggi nella pagina del viaggio (#378): «Oggi a Tokyo», e il giorno in cui si cambia città
 * anche quelli dell'altra. Senza posti oggi non c'è niente da dire, e non c'è nemmeno la sezione.
 *
 * Il pannello di un posto e ciò che non si è salvato stanno qui e non nella sezione: spostando a domani
 * l'ultimo la sezione se ne va, e loro devono restare.
 */
export default function TripToday({ trip, today }: { trip: Trip; today: string }) {
	const { t } = useI18n();
	const router = useRouter();
	const [sights, change] = useOptimistic(trip.sights, applySightChange);
	const actions = useSightActions(trip, today, change);
	const [opened, setOpened] = useState<string | null>(null);
	// Mandato a domani non è più qui: resta un altro di oggi, o le tappe che seguono.
	useFocusBack(opened, `[data-sight], a[href^="/viaggi/${trip.id}/tappe"]`);
	if (trip.closed) return null;

	/** Qui la mappa non c'è: è nella pagina della sua città, che si apre già su di lui. */
	async function showOnMap(sight: TripSight) {
		useUIStore.getState().setTripPreview(trip);
		setOpened(null);
		await whenModalEntryGone();
		router.push(sightMapHref(trip.id, sight));
	}

	const shown = sights.find(({ id }) => id === opened);
	const stop = shown && trip.stops.find(({ id }) => id === shown.stop_id);
	const here = sightsToday(trip.stops, sights, today);
	const problems = !shown && <TaskProblems actions={actions} className={here.length > 0 ? "mt-3" : ""} />;
	return (
		<>
			{here.length === 0 && problems}
			{here.map(({ stop, sights }, i) => (
				<Today key={stop.id} trip={trip} title={fill(t.trips.sights.today, { place: stop.place })} href={sightsHref(trip.id, stop.id)}>
					<StoneGroup divider="number" className="py-1">
						{sights.map((sight) => (
							<SightRow
								key={sight.id}
								sight={sight}
								today={today}
								closed={false}
								onToggle={() => actions.toggle(sight)}
								onOpen={() => setOpened(sight.id)}
							/>
						))}
					</StoneGroup>
					{i === 0 && problems}
				</Today>
			))}
			{shown && stop && (
				<TripSightSheet
					key={shown.id}
					trip={trip}
					stop={stop}
					sights={sightsAt(sights, stop)}
					sight={shown}
					today={today}
					actions={actions}
					onMap={() => void showOnMap(shown)}
					onClose={() => setOpened(null)}
				/>
			)}
		</>
	);
}

function Today({ trip, title, href, children }: { trip: Trip; title: string; href: string; children: ReactNode }) {
	const { t } = useI18n();
	const id = useId();
	return (
		<section
			aria-labelledby={id}
			// «Vedi tutto»: lo scheletro della città sa già come si chiama.
			onClickCapture={(event) => {
				if ((event.target as Element).closest("a")) useUIStore.getState().setTripPreview(trip);
			}}
		>
			<SectionTitle
				id={id}
				action={
					<TextAction href={href} className="-my-3">
						{t.trips.flights.seeAll}
					</TextAction>
				}
			>
				{title}
			</SectionTitle>
			{children}
		</section>
	);
}
