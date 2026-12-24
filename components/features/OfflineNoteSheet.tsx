"use client";

import { useEffect, useRef, useState } from "react";
import { AmountKeypad, AmountTyped } from "@/components/UI/AmountPad";
import { announce } from "@/components/UI/Announcer";
import Field from "@/components/UI/Field";
import NotesCounter from "@/components/UI/NotesCounter";
import SaveButton, { SAVE_CHECK_MS, type SaveStage } from "@/components/UI/SaveButton";
import StepSheet, { useSteps, WizardFooter } from "@/components/UI/StepSheet";
import { amountErrorMessage, applyAmountKey, carryAmount, parseAmountInput } from "@/lib/amount";
import { currencySymbol } from "@/lib/i18n/format";
import { limitNotesInput } from "@/lib/notes";
import { addOfflineNote, noteTime, type OfflineBookmark } from "@/lib/offline-notes";
import { pickCurrency } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import CurrencyChips from "./CurrencyChips";
import { useI18n } from "./I18nProvider";

/**
 * «Annota una spesa» (#309, scheda `viaggi.md` § 3): alla cassa e senza rete bastano quanto e
 * una nota. Il cambio, con cosa si è pagato e per chi si dicono alla conferma, quando c'è il viaggio.
 *
 * ⚠️ Chi lo usa lo monta e lo smonta: montare è l'azzeramento (`react.md`).
 */
export default function OfflineNoteSheet({ bookmark, onClose }: { bookmark: OfflineBookmark; onClose: () => void }) {
	const { t, locale } = useI18n();
	const { carrierRef } = useSteps("amount");
	// Uno per pannello: è anche l'id della spesa, e un secondo tocco riscrive la stessa.
	const [id] = useState(newUuid);
	// ⚠️ La valuta del profilo dal segnalibro, non da `useI18n()`: la pagina senza rete porta quella di quando è stata scaricata.
	const [currencies, setCurrencies] = useState(() => [...new Set<string>([bookmark.trip, bookmark.home])]);
	const currency = currencies[0];
	const [currencyMenu, setCurrencyMenu] = useState<HTMLElement | null>(null);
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

	const onKey = (key: string) => {
		// Con l'elenco delle valute aperto la tastiera fisica non scrive nell'importo dietro.
		if (currencyMenu) return;
		setAmount((prev) => applyAmountKey(prev, key, locale, currency));
	};

	async function save() {
		if (value === null || stage !== "idle") return;
		// ⚠️ Mai «annotata» se non lo è: il telefono può rifiutare, e il pannello resta aperto con ciò che si è scritto.
		if (!addOfflineNote(bookmark.account, { id, amount: value, currency, notes: notes.trim(), at: noteTime(new Date()) })) {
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
						<div className="flex-1 flex flex-col items-center justify-center gap-4">
							<AmountTyped amount={amount} symbol={currency === bookmark.home ? currencySymbol(currency, locale) : currency} />
							{problem && (
								<p role="alert" className="px-4 text-center text-note text-aka-ink">
									{problem}
								</p>
							)}
							<CurrencyChips
								currencies={currencies}
								menu={currencyMenu}
								onMenu={setCurrencyMenu}
								onSwitch={(next) => {
									setAmount((prev) => carryAmount(prev, locale, next));
									setCurrencies((prev) => pickCurrency(prev, next));
								}}
							/>
						</div>
						<div className="shrink-0 pb-5">
							<Field
								label={t.trips.expense.note}
								placeholder={t.trips.expense.notePlaceholder}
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
