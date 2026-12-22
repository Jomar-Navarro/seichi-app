"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { announce } from "@/components/UI/Announcer";
import Button from "@/components/UI/Button";
import SaveButton, { SAVE_CHECK_MS, type SaveStage } from "@/components/UI/SaveButton";
import SelectField from "@/components/UI/SelectField";
import { WizardFooter } from "@/components/UI/StepSheet";
import { optionsLoad, rowsOf, useAccountRows } from "@/components/UI/useClientRows";
import { ACCOUNT_ICON_FALLBACK, ACCOUNT_TYPE_ICON, accountColor } from "@/lib/accounts";
import { logClientError } from "@/lib/client-errors";
import { fill } from "@/lib/i18n/format";
import { tripDates } from "@/lib/trip-money";
import type { TripPerson } from "@/lib/trips";
import { useUIStore } from "@/store/useUIStore";
import type { Account } from "@/types";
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

/**
 * Il conto da cui si paga o in cui si riceve. Parte da quello proposto, se si può ancora
 * usare; se no dal primo attivo. `original` è quello già scritto sulla voce: resta anche se
 * nel frattempo è stato archiviato, o modificarla lo sposterebbe in silenzio. `fallback` dice
 * quale prendere quando il proposto non va, se non il primo attivo.
 */
export function useTripAccount(
	proposed: string | null,
	original: string | null,
	fallback: (rows: Account[]) => string | null = (rows) => rows.find((a) => !a.archived)?.id ?? null,
) {
	const [accountId, setAccountId] = useState<string | null>(original ?? proposed);
	const accounts = useAccountRows((rows) => {
		const usable = (id: string | null) => rows.some((a) => a.id === id && (!a.archived || a.id === original));
		setAccountId((current) => (usable(current) ? current : fallback(rows)));
	});
	/*
	 * ⚠️ Il conto proposto vale solo quando le righe lo confermano (#150): può essere stato
	 * archiviato, e prima che arrivino si salverebbe su un conto che nessuno ha visto.
	 */
	const confirmed = accountId !== null && (accountId === original || accounts.load.status === "ready");
	return { accountId, setAccountId, accounts, original, confirmed };
}

export function TripAccountField({ label, state, hint }: { label: string; state: ReturnType<typeof useTripAccount>; hint?: string }) {
	const { t } = useI18n();
	return (
		<SelectField
			label={label}
			options={rowsOf(state.accounts.load)
				.filter((a) => !a.archived || a.id === state.original)
				.map((a) => {
					const Icon = (a.type && ACCOUNT_TYPE_ICON[a.type]) || ACCOUNT_ICON_FALLBACK;
					return {
						value: a.id,
						label: a.name,
						// D16: l'icona di un conto ha il colore del conto.
						icon: <Icon size={18} strokeWidth={1.5} style={{ color: accountColor(a.type, a.color) }} />,
					};
				})}
			selected={state.accountId ?? ""}
			onChange={state.setAccountId}
			load={optionsLoad(state.accounts, t.accounts.loadError)}
			hint={hint}
		/>
	);
}

interface EntryFooterProps {
	/** La voce esiste: si può eliminare. */
	editing: boolean;
	/** Tutto ciò che serve c'è, e torna. */
	valid: boolean;
	save: () => Promise<{ error?: string }>;
	remove: () => Promise<{ error?: string }>;
	labels: { save: string; delete: string; saved: string; deleted: string };
	onClose: () => void;
	/** Una frase sopra il bottone. */
	children?: ReactNode;
}

/**
 * Il fondo del pannello di una voce, spesa o rimborso: salva, elimina con la conferma nello
 * stesso posto, e il rifiuto del server accanto al bottone. Un salvataggio fallito lascia
 * aperto il pannello con tutto ciò che si è scritto.
 */
export function EntryFooter({ editing, valid, save, remove, labels, onClose, children }: EntryFooterProps) {
	const { t } = useI18n();
	const notifyTransactionSaved = useUIStore((s) => s.notifyTransactionSaved);
	const [stage, setStage] = useState<SaveStage>("idle");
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

	async function handleSave() {
		if (!valid || stage !== "idle") return;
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
			if (mounted.current) onClose();
		} catch (e) {
			logClientError("[viaggio] salva:", e);
			setError(t.trips.errors.saveFailed);
			setStage("idle");
		}
	}

	async function handleDelete() {
		setDeleting(true);
		setError(null);
		try {
			const result = await remove();
			if (result.error) {
				setError(result.error);
				return;
			}
			notifyTransactionSaved();
			announce(labels.deleted);
			if (mounted.current) onClose();
		} catch (e) {
			logClientError("[viaggio] elimina:", e);
			setError(t.trips.errors.deleteFailed);
		} finally {
			setDeleting(false);
		}
	}

	return (
		<WizardFooter>
			{children}
			{error && (
				<p role="alert" className="text-note text-center text-aka-ink">
					{error}
				</p>
			)}
			{confirming ? (
				<div className="flex gap-3">
					<Button variant="secondary" onClick={() => setConfirming(false)} disabled={deleting} className="flex-1 whitespace-nowrap">
						{t.common.cancel}
					</Button>
					<Button variant="danger" onClick={handleDelete} disabled={deleting} className="flex-1 whitespace-nowrap">
						{deleting ? t.common.deleting : labels.delete}
					</Button>
				</div>
			) : (
				<div className="flex items-center gap-3">
					{editing && (
						<button
							type="button"
							onClick={() => setConfirming(true)}
							disabled={stage !== "idle"}
							className="h-13 lg:h-11 px-3 -ml-3 rounded-full text-body font-medium text-aka-ink cursor-pointer disabled:opacity-50 active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
						>
							{t.common.delete}
						</button>
					)}
					<SaveButton
						stage={stage}
						label={labels.save}
						savingLabel={t.common.saving}
						onClick={handleSave}
						disabled={!valid}
						className="flex-1"
					/>
				</div>
			)}
		</WizardFooter>
	);
}
