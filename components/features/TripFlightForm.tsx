"use client";

import { useEffect, useId, useRef, useState } from "react";
import { deleteTripFlight, saveTripFlight } from "@/app/(main)/viaggi/actions";
import DatePicker from "@/components/UI/DatePicker";
import Field from "@/components/UI/Field";
import TextArea from "@/components/UI/TextArea";
import { finishTime, parseTime, typeTime } from "@/lib/clock-input";
import { addDaysISO, daysBetweenISO } from "@/lib/dates";
import { fill } from "@/lib/i18n/format";
import { notesLength } from "@/lib/notes";
import {
	arrivalDay,
	cleanFlightNumber,
	dayOf,
	FLIGHT_NUMBER_MAX,
	flightPlaces,
	flightsAround,
	flightTimesError,
	isStorableFlight,
	landingPlaces,
	layover,
	missesConnection,
	orderFlights,
	proposeFlight,
	sameChoice,
	samePlace,
	timeOf,
	type ProposedFlight,
	type TripFlight,
} from "@/lib/trip-flights";
import { STOP_NOTES_MAX, STOP_PLACE_MAX } from "@/lib/trip-stops";
import type { Trip } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import { useFlightWords } from "./TripFlightPieces";
import { EntryFooter } from "./TripPieces";
import TripPlaceField, { type Spot } from "./TripPlaceField";

const NOWHERE: Spot = { place: "", latitude: null, longitude: null, country: null };
const clockOf = (day: string, time: string | null) => (day && time ? `${day}T${time}` : null);

/**
 * Un volo da scrivere (#340), con le ore del biglietto. Il giorno di arrivo si propone quando si è
 * scritta l'ora, e lo scalo si legge mentre si scrive la partenza: non è un campo.
 */
export default function TripFlightForm({
	trip,
	flight,
	written,
	focusOnMount,
	onNext,
	onClose,
}: {
	trip: Trip;
	/** `null` = un volo nuovo. */
	flight: TripFlight | null;
	/** I voli salvati un momento fa da questo pannello: `trip` può non averli ancora. */
	written: readonly TripFlight[];
	focusOnMount: boolean;
	onNext: (saved: TripFlight) => void;
	onClose: () => void;
}) {
	const { t } = useI18n();
	const words = useFlightWords();
	const labels = t.trips.flights;
	const ids = useId();
	const { stops } = trip;
	/** Uno per volo: un secondo tocco, o la rete che cade dopo aver salvato, riscrive la stessa riga. */
	const [id] = useState(() => flight?.id ?? newUuid());
	const others = [...trip.flights.filter((f) => f.id !== id && !written.some((w) => w.id === f.id)), ...written];
	const [proposal] = useState((): ProposedFlight => {
		const last = written.at(-1);
		if (last) return { from: last.to, day: dayOf(last.arrives_at), why: "continues" };
		return flight ? { from: null, day: null, why: null } : proposeFlight(stops, others);
	});

	const [from, setFrom] = useState<Spot>(flight?.from ?? proposal.from ?? NOWHERE);
	const [to, setTo] = useState<Spot>(flight?.to ?? NOWHERE);
	const [leavesOn, setLeavesOn] = useState(flight ? dayOf(flight.departs_at) : (proposal.day ?? ""));
	const [leavesAt, setLeavesAt] = useState(flight ? timeOf(flight.departs_at) : "");
	/**
	 * Il giorno di arrivo scelto a mano; `null` finché vale quello proposto. Modificando un volo è
	 * scelto solo se è diverso dalla proposta: se no, con un ritardo oltre la mezzanotte, resterebbe ieri.
	 */
	const [landsOn, setLandsOn] = useState(() => {
		if (!flight) return null;
		const day = dayOf(flight.arrives_at);
		return day === arrivalDay(flight.from, flight.to, flight.departs_at, timeOf(flight.arrives_at)) ? null : day;
	});
	const [landsAt, setLandsAt] = useState(flight ? timeOf(flight.arrives_at) : "");
	const [number, setNumber] = useState(flight?.flight_number ?? "");
	const [notes, setNotes] = useState(flight?.notes ?? "");

	// Il pannello è lo stesso e i campi sono altri: il fuoco ci passa, dall'alto, senza aprire la tastiera.
	const fieldsRef = useRef<HTMLDivElement>(null);
	useEffect(() => {
		if (!focusOnMount || !fieldsRef.current) return;
		fieldsRef.current.focus({ preventScroll: true });
		fieldsRef.current.parentElement?.scrollTo({ top: 0 });
	}, [focusOnMount]);

	const departs = clockOf(leavesOn, finishTime(leavesAt));
	const landingDay = (time: string | null) => landsOn ?? (departs && time ? arrivalDay(from, to, departs, time) : "");
	const arrives = clockOf(landingDay(finishTime(landsAt)), finishTime(landsAt));
	const fields = {
		id,
		from: { ...from, place: from.place.trim() },
		to: { ...to, place: to.place.trim() },
		flight_number: cleanFlightNumber(number),
		notes: notes.trim() || null,
	};

	// Mentre si scrive l'ora conta solo se è finita, o le frasi cambierebbero a ogni cifra.
	const at = clockOf(leavesOn, parseTime(leavesAt));
	const draft = at === null ? null : { ...fields, departs_at: at, arrives_at: arrives ?? at };
	const { before, after } = draft ? flightsAround(stops, [...others, draft], id) : { before: null, after: null };
	/** Sotto la partenza: lo scalo dal volo di prima, o da dove viene la proposta finché è lei. */
	const leavingHint = () => {
		if (draft && before) {
			if (missesConnection(before, draft)) return `${labels.misses}.`;
			const wait = layover(before, draft);
			if (wait !== null) return `${words.layover(wait)}.`;
		}
		if (!proposal.from || from.place !== proposal.from.place || leavesOn !== proposal.day) return null;
		return fill(proposal.why === "return" ? labels.proposedReturn : labels.proposedNext, { place: proposal.from.place });
	};
	const leaving = leavingHint();
	const landed = draft !== null && arrives !== null && parseTime(landsAt) !== null;
	const timesError = landed ? flightTimesError(draft) : null;
	const missesNext = landed && after !== null && missesConnection(draft, after);

	const tooLong = (place: string) => (notesLength(place) > STOP_PLACE_MAX ? fill(t.trips.stops.placeInvalid, { max: STOP_PLACE_MAX }) : undefined);
	const fromError = tooLong(fields.from.place);
	const toError = tooLong(fields.to.place);
	const numberError = notesLength(fields.flight_number ?? "") > FLIGHT_NUMBER_MAX ? fill(t.trips.stops.tooLong, { max: FLIGHT_NUMBER_MAX }) : undefined;
	const complete = departs && arrives ? { ...fields, departs_at: departs, arrives_at: arrives } : null;
	const valid = complete !== null && complete.from.place !== "" && complete.to.place !== "" && !fromError && !toError && !numberError && isStorableFlight(complete);

	/** Si è arrivati: a una tappa, o a casa, da cui è partito il primo volo. Se no ce n'è un altro da prendere. */
	const home = orderFlights(others)[0]?.from ?? fields.from;
	const arrived = [...stops, home].some((place) => samePlace(place, fields.to));

	const title = flight ? labels.editTitle : labels.newTitle;
	return (
		<>
			<div ref={fieldsRef} tabIndex={-1} role="group" aria-label={title} className="mt-3 flex flex-col gap-5 outline-none">
				<TripPlaceField
					label={labels.from}
					value={from}
					onChange={setFrom}
					error={fromError}
					known={flightPlaces(stops, others).filter((place) => !sameChoice(place, fields.to))}
				/>
				<div className="flex flex-col gap-2">
					<div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-3">
						<DayField
							id={`${ids}-leaves`}
							label={labels.leaves}
							value={leavesOn}
							openAt={trip.start_date}
							onChange={(iso) => {
								// Il giorno di arrivo scelto si sposta con la partenza: il volo dura quanto prima.
								if (landsOn && leavesOn) setLandsOn(addDaysISO(landsOn, daysBetweenISO(leavesOn, iso)));
								setLeavesOn(iso);
							}}
						/>
						<TimeField name={labels.leavesAt} hint={labels.leavesHint} value={leavesAt} onChange={setLeavesAt} />
					</div>
					{leaving && <p className="text-note text-muted tabular-nums">{leaving}</p>}
				</div>
				<TripPlaceField label={labels.to} value={to} onChange={setTo} error={toError} known={landingPlaces(stops, others, fields.from)} />
				<div className="flex flex-col gap-2">
					<div className="grid grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)] gap-3">
						<DayField
							id={`${ids}-lands`}
							label={labels.lands}
							value={landingDay(parseTime(landsAt))}
							openAt={leavesOn || trip.start_date}
							onChange={setLandsOn}
						/>
						<TimeField name={labels.landsAt} hint={labels.landsHint} value={landsAt} onChange={setLandsAt} />
					</div>
					{timesError ? (
						<p role="alert" className="text-note text-aka-ink">
							{timesError === "early" ? labels.tooEarly : labels.tooLate}
						</p>
					) : (
						<p className="text-note text-muted">{missesNext ? `${labels.missesNext}.` : labels.localTimes}</p>
					)}
				</div>
				<Field
					label={labels.number}
					placeholder={t.trips.stops.optional}
					value={number}
					onChange={(e) => setNumber(e.target.value)}
					onBlur={() => setNumber(fields.flight_number ?? "")}
					error={numberError}
					autoCapitalize="characters"
					autoComplete="off"
					autoCorrect="off"
					spellCheck={false}
				/>
				<TextArea label={t.trips.stops.notes} placeholder={t.trips.stops.optional} value={notes} onChange={setNotes} max={STOP_NOTES_MAX} />
			</div>
			<EntryFooter
				inline
				editing={flight !== null}
				valid={valid}
				save={() => (complete ? saveTripFlight({ ...complete, tripId: trip.id }) : Promise.resolve({}))}
				remove={() => deleteTripFlight(id)}
				labels={{ save: labels.save, delete: labels.delete, deleteHint: labels.deleteHint, saved: labels.saved, deleted: labels.deleted }}
				next={!flight && !arrived ? { label: labels.saveAndNext, onSaved: () => complete && onNext(complete) } : undefined}
				onClose={onClose}
			/>
		</>
	);
}

function DayField({ id, label, value, openAt, onChange }: { id: string; label: string; value: string; openAt: string; onChange: (iso: string) => void }) {
	const { t } = useI18n();
	return (
		<div className="flex flex-col gap-2 min-w-0">
			<p id={id} className="text-note font-medium text-foreground">
				{label}
			</p>
			<DatePicker
				variant="field"
				half="day"
				labelledBy={id}
				value={value}
				openAt={openAt}
				placeholder={value === "" ? t.trips.stops.pickDate : undefined}
				onChange={onChange}
			/>
		</div>
	);
}

/** L'ora, a 24 ore. Sullo schermo tutte e due si chiamano «alle»: `name` dice quale. */
function TimeField({ name, hint, value, onChange }: { name: string; hint: string; value: string; onChange: (text: string) => void }) {
	const { t } = useI18n();
	/** L'errore aspetta che si esca dal campo: a metà, «10:5» non è uno sbaglio. */
	const [left, setLeft] = useState(false);
	return (
		<Field
			label={t.trips.flights.time}
			aria-label={name}
			placeholder={hint}
			inputMode="numeric"
			autoComplete="off"
			value={value}
			onChange={(e) => {
				setLeft(false);
				onChange(typeTime(e.target.value));
			}}
			onBlur={() => {
				setLeft(true);
				onChange(finishTime(value) ?? value);
			}}
			error={left && value !== "" && finishTime(value) === null ? t.trips.flights.timeInvalid : undefined}
		/>
	);
}
