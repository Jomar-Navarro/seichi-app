"use client";

import { Trash2, X } from "lucide-react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { announce } from "@/components/UI/Announcer";
import BottomSheetShell from "@/components/UI/BottomSheetShell";
import Button from "@/components/UI/Button";
import ConfirmActions from "@/components/UI/ConfirmActions";
import CommandRow from "@/components/UI/CommandRow";
import SaveButton, { SAVE_CHECK_MS, type SaveStage } from "@/components/UI/SaveButton";
import { WizardFooter } from "@/components/UI/StepSheet";
import { StoneGroup } from "@/components/UI/Surface";
import { logClientError } from "@/lib/client-errors";
import { fill } from "@/lib/i18n/format";
import { tripDates } from "@/lib/trip-money";
import type { TripPerson } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import { useI18n } from "./I18nProvider";
import { useClientToday } from "./useClientNow";

/** Il nome di chi partecipa: «Tu» per me, che nel database non ho un nome. */
export function usePersonName(people: readonly TripPerson[]) {
	const { t } = useI18n();
	const names = new Map(people.map((p) => [p.person_id, p.is_me ? t.trips.me : (p.name ?? "")]));
	return (id: string | null) => (id ? (names.get(id) ?? "") : "");
}

/** Quando si va: «3–16 novembre», o «Dal 3 novembre» se il ritorno non si sa. */
export function useTripDates() {
	const { t, locale } = useI18n();
	const today = useClientToday();
	return (trip: { start_date: string; end_date: string | null }) => {
		const dates = tripDates(trip.start_date, trip.end_date, locale, today);
		return trip.end_date ? dates : fill(t.trips.since, { date: dates });
	};
}

/** Il guscio di un pannello breve del viaggio: il titolo, al più un comando, la X, e sotto i suoi campi. */
export function TripPanel({
	title,
	subtitle,
	action,
	onClose,
	children,
}: {
	title: string;
	subtitle?: string;
	action?: ReactNode;
	onClose: () => void;
	children: ReactNode;
}) {
	const { t } = useI18n();
	const titleId = useId();
	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			<div className="flex items-center gap-1 shrink-0">
				<div className="flex-1 min-w-0">
					<h2 id={titleId} className="text-section wrap-break-word">
						{title}
					</h2>
					{subtitle && <p className="text-note text-muted line-clamp-2 wrap-break-word">{subtitle}</p>}
				</div>
				{action}
				<button
					type="button"
					onClick={onClose}
					aria-label={t.common.close}
					className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={20} strokeWidth={1.75} />
				</button>
			</div>
			{children}
		</BottomSheetShell>
	);
}

interface EntryFooterProps {
	/** La voce esiste: si può eliminare. */
	editing?: boolean;
	/** Tutto ciò che serve c'è, e torna. */
	valid: boolean;
	save: () => Promise<{ error?: string }>;
	/** Manca dove si salva soltanto: l'ordine delle tappe (#345). */
	remove?: () => Promise<{ error?: string }>;
	/** Con `deleteHint` eliminare è una riga sotto «Salva», che dice cosa resta (#319). */
	labels: { save: string; delete?: string; deleteHint?: string; saved: string; deleted?: string };
	/** Eliminare sta sotto «Salva» con le parole intere: ciò che se ne va non è ancora una spesa (#309). */
	deleteBelow?: boolean;
	onClose: () => void;
	/** Dopo aver eliminato, se non si chiude soltanto: di nuovo all'elenco (#309). */
	onDeleted?: () => void;
	/** Dentro un `TripPanel`: il fondo scorre con i campi invece di restare fermo. */
	inline?: boolean;
	/** Salva e, invece di chiudere, passa alla voce dopo (il secondo volo di una coincidenza, #340). */
	next?: { label: string; onSaved: () => void };
}

/**
 * Il fondo del pannello di una voce, spesa, rimborso, limite o promemoria: salva, elimina con la conferma nello
 * stesso posto, e il rifiuto del server accanto al bottone. Un salvataggio fallito lascia
 * aperto il pannello con tutto ciò che si è scritto.
 */
export function EntryFooter({
	editing = false,
	valid,
	save,
	remove,
	labels,
	deleteBelow = false,
	onClose,
	onDeleted = onClose,
	inline = false,
	next,
}: EntryFooterProps) {
	const { t } = useI18n();
	const { delete: deleteLabel = t.common.delete } = labels;
	const notifyTransactionSaved = useUIStore((s) => s.notifyTransactionSaved);
	const [stage, setStage] = useState<SaveStage>("idle");
	/** Quale dei due bottoni sta salvando: il cerchio gira in quello toccato. */
	const [onward, setOnward] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [confirming, setConfirming] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	async function handleSave(then: () => void) {
		if (!valid || stage !== "idle") return;
		setOnward(then !== onClose);
		setStage("saving");
		setError(null);
		try {
			const result = await save();
			if (result.error) {
				setError(result.error);
				setStage("idle");
				return;
			}
			// Movimenti ricorda la sua lista (#148), e una spesa ne scrive due righe.
			notifyTransactionSaved();
			announce(labels.saved);
			setStage("done");
			// La spunta si vede, poi il foglio scende (29c).
			await new Promise<void>((resolve) => setTimeout(resolve, SAVE_CHECK_MS));
			if (mounted.current) then();
		} catch (e) {
			logClientError("[viaggio] salva:", e);
			setError(t.trips.errors.saveFailed);
			setStage("idle");
		}
	}

	async function handleDelete() {
		if (!remove) return;
		setDeleting(true);
		setError(null);
		try {
			const result = await remove();
			if (result.error) {
				setError(result.error);
				return;
			}
			notifyTransactionSaved();
			if (labels.deleted) announce(labels.deleted);
			if (mounted.current) onDeleted();
		} catch (e) {
			logClientError("[viaggio] elimina:", e);
			setError(t.trips.errors.deleteFailed);
		} finally {
			setDeleting(false);
		}
	}

	const askDelete = (label: string, place: string) => (
		<button
			type="button"
			onClick={() => setConfirming(true)}
			disabled={stage !== "idle"}
			className={`${place} px-3 rounded-full text-body font-medium text-aka-ink cursor-pointer disabled:opacity-50 active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground`}
		>
			{label}
		</button>
	);

	const content = (
		<>
			{error && (
				<p role="alert" className="text-note text-center text-aka-ink">
					{error}
				</p>
			)}
			{confirming ? (
				<ConfirmActions>
					<Button variant="secondary" onClick={() => setConfirming(false)} disabled={deleting} className="flex-1 whitespace-nowrap">
						{t.common.cancel}
					</Button>
					<Button variant="danger" onClick={handleDelete} disabled={deleting} className="flex-1 whitespace-nowrap">
						{deleting ? t.common.deleting : deleteLabel}
					</Button>
				</ConfirmActions>
			) : (
				<div className="flex items-center gap-3">
					{editing && !labels.deleteHint && !deleteBelow && askDelete(t.common.delete, "h-13 lg:h-11 -ml-3")}
					<SaveButton
						stage={onward ? "idle" : stage}
						label={labels.save}
						savingLabel={t.common.saving}
						onClick={() => void handleSave(onClose)}
						disabled={!valid || (onward && stage !== "idle")}
						className="flex-1"
					/>
				</div>
			)}
			{next && !confirming && (
				<SaveButton
					stage={onward ? stage : "idle"}
					label={next.label}
					savingLabel={t.common.saving}
					onClick={() => void handleSave(next.onSaved)}
					disabled={!valid || (!onward && stage !== "idle")}
					variant="secondary"
					className="w-full"
				/>
			)}
			{editing && deleteBelow && !confirming && askDelete(deleteLabel, "self-center min-h-11 -mt-1")}
			{editing && labels.deleteHint && !confirming && (
				<div className="mt-3 shrink-0">
					<StoneGroup>
						<CommandRow
							icon={<Trash2 size={22} strokeWidth={1.5} />}
							label={deleteLabel}
							subtitle={labels.deleteHint}
							trailing="none"
							tone="danger"
							disabled={stage !== "idle"}
							onClick={() => setConfirming(true)}
						/>
					</StoneGroup>
				</div>
			)}
		</>
	);
	return inline ? <div className="mt-6 flex flex-col gap-3">{content}</div> : <WizardFooter>{content}</WizardFooter>;
}
