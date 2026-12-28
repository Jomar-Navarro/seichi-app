"use client";

import { Bed, Binoculars, MapPin, Receipt, Route, TextAlignStart } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import { deleteTripStop, saveTripStop } from "@/app/(main)/viaggi/actions";
import CommandRow from "@/components/UI/CommandRow";
import DatePicker from "@/components/UI/DatePicker";
import Field from "@/components/UI/Field";
import { StoneGroup } from "@/components/UI/Surface";
import TextAction from "@/components/UI/TextAction";
import TextArea from "@/components/UI/TextArea";
import { fill } from "@/lib/i18n/format";
import { notesLength } from "@/lib/notes";
import { countryName } from "@/lib/places";
import { sightsAt } from "@/lib/trip-sights";
import { directionsFrom, mapsHref, nightsOf, proposeStop, STOP_NOTES_MAX, STOP_PLACE_MAX, STOP_TEXT_MAX, type TripStop } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import { EntryFooter, TripPanel, useTripDates } from "./TripPieces";
import TripDirections from "./TripDirections";
import TripPlaceField, { type Spot } from "./TripPlaceField";
import { useSightWords } from "./TripSightPieces";
import { ModeIcon, ModePicker, useStopWords } from "./TripStopPieces";

interface TripStopSheetProps {
	trip: Trip;
	/** `null` = una tappa nuova, che si apre già da scrivere. */
	stop: TripStop | null;
	onRecordLodging: (stop: TripStop) => void;
	/** Apre la pagina dei suoi posti da vedere (#378). */
	onOpenSights: (stop: TripStop) => void;
	onClose: () => void;
}

/**
 * Una tappa (#319): prima si legge, perché in viaggio serve l'indirizzo e non un modulo;
 * «Modifica» la rende da scrivere nello stesso pannello.
 *
 * ⚠️ Chi lo usa lo monta e lo smonta: montare è l'azzeramento (`react.md`).
 */
export default function TripStopSheet({ trip, stop, onRecordLodging, onOpenSights, onClose }: TripStopSheetProps) {
	const { t, locale } = useI18n();
	const dates = useTripDates();
	const words = useStopWords();
	const sightWords = useSightWords();
	const [editing, setEditing] = useState(false);

	if (stop === null || editing) return <StopForm trip={trip} stop={stop} focusOnMount={editing} onClose={onClose} />;

	/** «Kyoto, Giappone»: due città con lo stesso nome non si confondono, qui e in Google Maps. */
	const place = [stop.place, countryName(stop.country, locale)].filter(Boolean).join(", ");
	const sights = sightWords.count(sightsAt(trip.sights, stop));
	const from = directionsFrom(trip.stops, trip.stops.findIndex((other) => other.id === stop.id));

	return (
		<TripPanel
			title={stop.place}
			subtitle={`${dates(stop)} · ${words.nights(stop)}`}
			action={
				!trip.closed && (
					<TextAction size="body" onClick={() => setEditing(true)} className="px-1">
						{t.common.edit}
					</TextAction>
				)
			}
			onClose={onClose}
		>
			{/* I `div`: figlio diretto del pannello, un gruppo che ritaglia si stringe a zero. */}
			<div className="mt-3 shrink-0 flex flex-col gap-5">
				{(!trip.closed || sights) && (
					<StoneGroup>
						<CommandRow
							icon={<Binoculars size={22} strokeWidth={1.5} />}
							label={t.trips.sights.title}
							subtitle={sights ? undefined : t.trips.sights.hint}
							value={sights}
							trailing="page"
							onClick={() => onOpenSights(stop)}
						/>
					</StoneGroup>
				)}
				<StoneGroup>
					<CommandRow
						wrap
						icon={<MapPin size={22} strokeWidth={1.5} />}
						label={place}
						subtitle={t.trips.stops.maps}
						trailing="external"
						href={mapsHref(place)}
					/>
					{stop.lodging && (
						<CommandRow wrap icon={<Bed size={22} strokeWidth={1.5} />} label={stop.lodging} subtitle={t.trips.stops.lodging} trailing="none" />
					)}
					{words.arrival(stop) && (
						<CommandRow
							wrap
							icon={stop.arrival_mode ? <ModeIcon mode={stop.arrival_mode} size={22} /> : <Route size={22} strokeWidth={1.5} />}
							label={words.arrival(stop)}
							subtitle={t.trips.stops.arrival}
							trailing="none"
						/>
					)}
					{stop.notes && (
						<CommandRow
							wrap
							icon={<TextAlignStart size={22} strokeWidth={1.5} />}
							label={stop.notes}
							subtitle={t.trips.stops.notes}
							trailing="none"
						/>
					)}
				</StoneGroup>
				{from && <TripDirections from={from} to={stop} />}
				{/* Una gita in giornata non ha un alloggio da pagare, a meno che non sia scritto. */}
				{!trip.closed && (nightsOf(stop) > 0 || stop.lodging) && (
					<StoneGroup>
						<CommandRow
							icon={<Receipt size={22} strokeWidth={1.5} />}
							label={t.trips.stops.expense}
							subtitle={t.trips.stops.expenseHint}
							trailing="page"
							onClick={() => onRecordLodging(stop)}
						/>
					</StoneGroup>
				)}
			</div>
		</TripPanel>
	);
}

function StopForm({ trip, stop, focusOnMount, onClose }: { trip: Trip; stop: TripStop | null; focusOnMount: boolean; onClose: () => void }) {
	const { t } = useI18n();
	const ids = useId();
	/** Uno per apertura: un secondo tocco, o la rete che cade dopo aver salvato, riscrive la stessa riga. */
	const [id] = useState(() => stop?.id ?? newUuid());
	const [proposal] = useState(() => (stop ? null : proposeStop(trip.stops, trip)));
	const [spot, setSpot] = useState<Spot>({
		place: stop?.place ?? "",
		latitude: stop?.latitude ?? null,
		longitude: stop?.longitude ?? null,
		country: stop?.country ?? null,
	});
	const [from, setFrom] = useState(stop?.start_date ?? proposal?.from ?? "");
	const [to, setTo] = useState(stop?.end_date ?? proposal?.to ?? "");
	const [lodging, setLodging] = useState(stop?.lodging ?? "");
	const [mode, setMode] = useState(stop?.arrival_mode ?? null);
	const [arrival, setArrival] = useState(stop?.arrival ?? "");
	const [notes, setNotes] = useState(stop?.notes ?? "");

	// «Modifica» sparisce col tocco, e il fuoco con lui: passa ai campi, senza aprire la tastiera.
	const fieldsRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (focusOnMount) fieldsRef.current?.focus();
	}, [focusOnMount]);

	const tooLong = (text: string, max: number, message: string) => (notesLength(text.trim()) > max ? fill(message, { max }) : undefined);
	const placeError = tooLong(spot.place, STOP_PLACE_MAX, t.trips.stops.placeInvalid);
	const lodgingError = tooLong(lodging, STOP_TEXT_MAX, t.trips.stops.tooLong);
	const arrivalError = tooLong(arrival, STOP_TEXT_MAX, t.trips.stops.tooLong);
	const datesError = from !== "" && to !== "" && to < from;

	/** Da dove vengono le date, finché sono quelle proposte: cambiate, la frase direbbe il falso. */
	const datesHint = stop
		? null
		: proposal === null
			? from === "" && to === ""
				? t.trips.stops.covered
				: null
			: from !== proposal.from || to !== proposal.to
				? null
				: !proposal.toEnd
					? t.trips.stops.proposedFree
					: proposal.after === null
						? t.trips.stops.proposedTrip
						: fill(t.trips.stops.proposedAfter, { place: trip.stops[proposal.after].place });

	return (
		<TripPanel title={stop ? t.trips.stops.editTitle : t.trips.stops.newTitle} subtitle={trip.name} onClose={onClose}>
			<div
				ref={fieldsRef}
				tabIndex={-1}
				role="group"
				aria-label={stop ? t.trips.stops.editTitle : t.trips.stops.newTitle}
				className="mt-3 flex flex-col gap-5 outline-none"
			>
				<TripPlaceField value={spot} onChange={setSpot} error={placeError} />
				<div className="flex flex-col gap-2">
					<div className="grid grid-cols-2 gap-3">
						<div className="flex flex-col gap-2 min-w-0">
							<p id={`${ids}-from`} className="text-note font-medium text-foreground">
								{t.trips.form.from}
							</p>
							<DatePicker
								variant="field"
								half="left"
								labelledBy={`${ids}-from`}
								value={from}
								openAt={trip.start_date}
								placeholder={from === "" ? t.trips.stops.pickDate : undefined}
								onChange={(iso) => {
									setFrom(iso);
									// Senza una fine, si parte da una gita in giornata: è ciò che manca a un viaggio già coperto.
									if (to === "") setTo(iso);
								}}
							/>
						</div>
						<div className="flex flex-col gap-2 min-w-0">
							<p id={`${ids}-to`} className="text-note font-medium text-foreground">
								{t.trips.form.to}
							</p>
							<DatePicker
								variant="field"
								half="right"
								labelledBy={`${ids}-to`}
								value={to}
								min={from || undefined}
								openAt={from || trip.start_date}
								placeholder={to === "" ? t.trips.stops.pickDate : undefined}
								onChange={setTo}
							/>
						</div>
					</div>
					{datesError ? (
						<p role="alert" className="text-note text-aka-ink">
							{t.trips.stops.datesOrder}
						</p>
					) : (
						datesHint && <p className="text-note text-muted">{datesHint}</p>
					)}
				</div>
				<Field
					label={t.trips.stops.lodging}
					placeholder={t.trips.stops.optional}
					value={lodging}
					onChange={(e) => setLodging(e.target.value)}
					error={lodgingError}
				/>
				<Field
					label={t.trips.stops.arrival}
					above={<ModePicker value={mode} onChange={setMode} />}
					placeholder={t.trips.stops.optional}
					value={arrival}
					onChange={(e) => setArrival(e.target.value)}
					error={arrivalError}
				/>
				<TextArea label={t.trips.stops.notes} placeholder={t.trips.stops.optional} value={notes} onChange={setNotes} max={STOP_NOTES_MAX} />
			</div>
			<EntryFooter
				inline
				editing={stop !== null}
				valid={spot.place.trim() !== "" && from !== "" && to !== "" && !datesError && !placeError && !lodgingError && !arrivalError}
				save={() => saveTripStop({ id, tripId: trip.id, ...spot, start_date: from, end_date: to, lodging, arrival_mode: mode, arrival, notes })}
				remove={() => deleteTripStop(id)}
				labels={{
					save: t.trips.stops.save,
					delete: t.trips.stops.delete,
					deleteHint: trip.sights.some((sight) => sight.stop_id === id) ? t.trips.stops.deleteHintSights : t.trips.stops.deleteHint,
					saved: t.trips.stops.saved,
					deleted: t.trips.stops.deleted,
				}}
				onClose={onClose}
			/>
		</TripPanel>
	);
}
