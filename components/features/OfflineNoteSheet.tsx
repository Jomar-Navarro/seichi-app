"use client";

import { useEffect, useRef, useState } from "react";
import { AmountKeypad, AmountTyped } from "@/components/UI/AmountPad";
import { announce } from "@/components/UI/Announcer";
import Field from "@/components/UI/Field";
import NotesCounter from "@/components/UI/NotesCounter";
import SaveButton, { SAVE_CHECK_MS, type SaveStage } from "@/components/UI/SaveButton";
import SegmentedControl from "@/components/UI/SegmentedControl";
import StepSheet, { useSteps, WizardFooter } from "@/components/UI/StepSheet";
import { amountErrorMessage, applyAmountKey, carryAmount, parseAmountInput } from "@/lib/amount";
import { todayLocalISO } from "@/lib/dates";
import { currencySymbol } from "@/lib/i18n/format";
import { limitNotesInput } from "@/lib/notes";
import { addOfflineNote, isUnderWay, noteTime, type OfflineBookmark } from "@/lib/offline-notes";
import { HomeIcon, PlaneIcon } from "@/lib/seichi-icons";
import { pickCurrency } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import CurrencyChips from "./CurrencyChips";
import { useI18n } from "./I18nProvider";

/** Sotto quest'altezza il selettore spingerebbe lo zero sotto il bottone: si stringe ciò che non è un tasto. */
const LOW_SCREEN = "(max-height: 740px)";

/**
 * «Annota una spesa» (#309, #351, scheda `viaggi.md` § 3): alla cassa e senza rete bastano quanto
 * e una nota. Il resto si dice alla conferma. Con un viaggio aperto si dice anche dove va: fuori
 * dal viaggio c'è solo la valuta dei conti, perché Seichi non converte.
 *
 * ⚠️ Chi lo usa lo monta e lo smonta: montare è l'azzeramento (`react.md`).
 */
export default function OfflineNoteSheet({ bookmark, onClose }: { bookmark: OfflineBookmark; onClose: () => void }) {
	const { t, locale } = useI18n();
	const { carrierRef } = useSteps("amount");
	// Uno per pannello: è anche l'id della spesa, e un secondo tocco riscrive la stessa.
	const [id] = useState(newUuid);
	// ⚠️ La valuta del profilo dal segnalibro, non da `useI18n()`: la pagina senza rete porta quella di quando è stata scaricata.
	const { home, trip } = bookmark;
	const [currencies, setCurrencies] = useState(() => [...new Set<string>([trip?.currency ?? home, home])]);
	// Nei giorni del viaggio si paga quasi sempre per lui; prima e dopo, quasi mai.
	const [inTrip, setInTrip] = useState(() => trip !== null && isUnderWay(trip, todayLocalISO()));
	const currency = inTrip ? currencies[0] : home;
	// Letto all'apertura e non seguito: con la tastiera del telefono aperta lo schermo si abbassa, e il campo si sposterebbe sotto il dito.
	const [low] = useState(() => trip !== null && window.matchMedia(LOW_SCREEN).matches);
	const [amount, setAmount] = useState("");
	const [notes, setNotes] = useState("");
	const [stage, setStage] = useState<SaveStage>("idle");
	const [refused, setRefused] = useState(false);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	const typed = parseAmountInput(amount, locale, currency);
	const value = typed.status === "ok" && typed.value > 0 ? typed.value : null;
	const problem = amountErrorMessage(typed, t, locale, currency);

	const onKey = (key: string) => setAmount((prev) => applyAmountKey(prev, key, locale, currency));

	async function save() {
		if (value === null || stage !== "idle") return;
		// ⚠️ Mai «annotata» se non lo è: il telefono può rifiutare, e il pannello resta aperto con ciò che si è scritto.
		const note = { id, amount: value, currency, notes: notes.trim(), at: noteTime(new Date()), ...(trip && inTrip ? { trip: trip.id } : { outside: true as const }) };
		if (!addOfflineNote(bookmark.account, note)) {
			setRefused(true);
			return;
		}
		setRefused(false);
		announce(t.trips.offline.announce);
		setStage("done");
		// La spunta si vede, poi il foglio scende (29c).
		await new Promise<void>((resolve) => setTimeout(resolve, SAVE_CHECK_MS));
		if (mounted.current) onClose();
	}

	return (
		<StepSheet onClose={onClose} title={t.trips.offline.title} subtitle={t.trips.offline.subtitle} carrierRef={carrierRef}>
			{() => (
				<>
					<div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none flex flex-col px-5 lg:px-7">
						{trip && (
							<div className={low ? "shrink-0" : "shrink-0 pt-3"}>
								<SegmentedControl
									label={t.trips.offline.where}
									options={[
										{ value: "trip", label: t.trips.offline.inTrip, icon: <PlaneIcon size={18} strokeWidth={1.5} aria-hidden /> },
										{ value: "outside", label: t.trips.offline.outsideTrip, icon: <HomeIcon size={18} strokeWidth={1.5} aria-hidden /> },
									]}
									value={inTrip ? "trip" : "outside"}
									onChange={(where) => {
										const next = where === "trip";
										setInTrip(next);
										setAmount((prev) => carryAmount(prev, locale, next ? currencies[0] : home));
									}}
								/>
							</div>
						)}
						<div className={`flex-1 flex flex-col items-center justify-center ${low ? "gap-1" : "gap-4"}`}>
							<AmountTyped amount={amount} symbol={currency === home ? currencySymbol(currency, locale) : currency} />
							{problem && (
								<p role="alert" className="px-4 text-center text-note text-aka-ink">
									{problem}
								</p>
							)}
							{inTrip && (
								<CurrencyChips
									currencies={currencies}
									home={home}
									onSwitch={(next) => {
										setAmount((prev) => carryAmount(prev, locale, next));
										setCurrencies((prev) => pickCurrency(prev, next));
									}}
								/>
							)}
						</div>
						<div className={low ? "shrink-0 pb-2" : "shrink-0 pb-5"}>
							<Field
								label={t.trips.expense.note}
								hideLabel={low}
								placeholder={low ? t.trips.offline.notePlaceholder : t.trips.expense.notePlaceholder}
								value={notes}
								onChange={(e) => setNotes(limitNotesInput(notes, e.target.value))}
								enterKeyHint="done"
								autoComplete="off"
							/>
							<NotesCounter value={notes} />
						</div>
						<AmountKeypad currency={currency} onKey={onKey} squeeze />
					</div>
					<WizardFooter>
						{refused && (
							<p role="alert" className="text-note text-center text-aka-ink">
								{t.trips.offline.refused}
							</p>
						)}
						<SaveButton
							stage={stage}
							label={t.trips.offline.save}
							savingLabel={t.common.saving}
							onClick={save}
							disabled={value === null}
							className="w-full"
						/>
					</WizardFooter>
				</>
			)}
		</StepSheet>
	);
}
