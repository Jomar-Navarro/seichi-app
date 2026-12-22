"use client";

import { Plus, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState } from "react";
import { saveTrip } from "@/app/(main)/viaggi/actions";
import { announce } from "@/components/UI/Announcer";
import BottomSheetShell from "@/components/UI/BottomSheetShell";
import Button from "@/components/UI/Button";
import { CheckMark } from "@/components/UI/Checkbox";
import Chip from "@/components/UI/Chip";
import CommandRow from "@/components/UI/CommandRow";
import DatePicker from "@/components/UI/DatePicker";
import Field from "@/components/UI/Field";
import LoadError from "@/components/UI/LoadError";
import SelectField from "@/components/UI/SelectField";
import { StoneGroup } from "@/components/UI/Surface";
import { whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { rowsOf, useAccountRows } from "@/components/UI/useClientRows";
import { logClientError } from "@/lib/client-errors";
import { todayLocalISO } from "@/lib/dates";
import { fill } from "@/lib/i18n/format";
import { isTripCurrency, tripCurrencyOptions } from "@/lib/trip-money";
import type { Trip } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import { useI18n } from "./I18nProvider";
import TripDelete from "./TripDelete";

interface TripSheetProps {
	/** `null` = un viaggio nuovo. */
	trip: Trip | null;
	onClose: () => void;
}

/** La voce «Un conto nuovo» fra i conti da cui si paga. */
const NEW_ACCOUNT = "new";

/**
 * Il pannello del viaggio (#305): nuovo, o modifica. Lo monta e lo smonta il chiamante.
 *
 * ⚠️ Gli id nascono qui, una volta per apertura: un secondo tocco su «Crea viaggio» rimanda
 * gli stessi, e il viaggio, le persone e il conto nuovo restano uno.
 */
export default function TripSheet({ trip, onClose }: TripSheetProps) {
	const { t, locale, currency: home } = useI18n();
	const titleId = useId();
	const ids = useId();
	const router = useRouter();

	const [id] = useState(() => trip?.id ?? newUuid());
	const [newAccountId] = useState(newUuid);
	const [name, setName] = useState(trip?.name ?? "");
	const [start, setStart] = useState(() => trip?.start_date ?? todayLocalISO());
	const [end, setEnd] = useState(trip?.end_date ?? "");
	const [currency, setCurrency] = useState(() => trip?.currency ?? (isTripCurrency(home) ? home : "EUR"));
	const [people, setPeople] = useState(() =>
		(trip?.people ?? []).filter((p) => !p.is_me).map((p) => ({ id: p.person_id, name: p.name ?? "" })),
	);
	/** Il nome che si sta aggiungendo; `null` a campo chiuso. */
	const [adding, setAdding] = useState<string | null>(null);
	const [personError, setPersonError] = useState<string | null>(null);
	const [payFrom, setPayFrom] = useState<string | null>(trip?.pay_account_id ?? null);
	const [accountName, setAccountName] = useState(t.trips.form.newAccountDefault);
	const accounts = useAccountRows((rows) =>
		setPayFrom((current) => current ?? rows.find((a) => !a.archived)?.id ?? NEW_ACCOUNT),
	);

	const [submitted, setSubmitted] = useState(false);
	const [loading, setLoading] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [confirming, setConfirming] = useState(false);
	/** Chiuso mentre salva, non deve più chiudere né portare altrove: sotto può esserci un altro pannello. */
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
		};
	}, []);

	const datesError = end !== "" && end < start ? t.trips.errors.datesOrder : null;
	const usingNew = payFrom === NEW_ACCOUNT;

	/** Un nome scritto e non ancora aggiunto vale: chi tocca «Crea viaggio» lo dà per messo. */
	const withPending = () => {
		const pending = adding?.trim();
		return pending ? [...people, { id: newUuid(), name: pending }] : people;
	};
	function addPerson() {
		setPeople(withPending());
		setAdding(adding?.trim() ? "" : null);
	}

	/**
	 * ⚠️ Chi ha già una voce non si toglie, e lo si dice qui: aspettare il rifiuto del server
	 * avrebbe già tolto il suo id, e riscriverne il nome farebbe un'altra persona.
	 */
	function removePerson(personId: string) {
		const used = trip?.expenses.some(
			(e) => e.payer_id === personId || e.payee_id === personId || e.trip_shares.some((s) => s.person_id === personId),
		);
		setPersonError(used ? t.trips.errors.personHasExpenses : null);
		if (!used) setPeople((prev) => prev.filter((p) => p.id !== personId));
	}

	async function handleSubmit() {
		setSubmitted(true);
		if (!name.trim() || datesError || payFrom === null || (usingNew && !accountName.trim())) return;
		const everyone = withPending();
		setPeople(everyone);
		setAdding(null);
		setLoading(true);
		setError(null);
		try {
			const result = await saveTrip({
				id,
				name: name.trim(),
				startDate: start,
				endDate: end || null,
				currency,
				people: everyone,
				payAccountId: usingNew ? null : payFrom,
				newAccount: usingNew ? { id: newAccountId, name: accountName.trim() } : null,
			});
			if (result.error) {
				setError(result.error);
				return;
			}
			announce(t.trips.announce.tripSaved);
			if (!mounted.current) return;
			onClose();
			if (!trip) {
				// Dopo che la voce del pannello è uscita dalla cronologia, o il ritorno la annulla (#122).
				await whenModalEntryGone();
				router.push(`/viaggi/${id}`);
			}
		} catch (e) {
			logClientError("[viaggio] salva il viaggio:", e);
			setError(t.trips.errors.saveFailed);
		} finally {
			setLoading(false);
		}
	}

	// In modifica il conto di prima resta fra le scelte anche se nel frattempo è archiviato.
	const choices = rowsOf(accounts.load).filter((a) => !a.archived || a.id === trip?.pay_account_id);

	return (
		<BottomSheetShell onClose={onClose} titleId={titleId} material="v2">
			<div className="flex items-center gap-1 shrink-0">
				<h2 id={titleId} className="flex-1 min-w-0 text-section">
					{trip ? t.trips.editTitle : t.trips.newTitle}
				</h2>
				<button
					type="button"
					onClick={onClose}
					aria-label={t.common.close}
					className="w-11 h-11 -mr-3 shrink-0 flex items-center justify-center rounded-full text-foreground cursor-pointer press-small active:opacity-70 focus-visible:outline-2 focus-visible:outline-foreground"
				>
					<X size={20} strokeWidth={1.75} />
				</button>
			</div>

			<div className="mt-3 flex flex-col gap-6">
				<Field
					label={t.trips.form.name}
					placeholder={t.trips.form.nameHint}
					value={name}
					maxLength={50}
					onChange={(e) => setName(e.target.value)}
					error={submitted && !name.trim() ? t.trips.errors.nameRequired : undefined}
				/>

				<div className="flex flex-col gap-2">
					<div className="flex flex-col gap-6">
						<div className="flex flex-col gap-2">
							<p id={`${ids}-from`} className="text-note font-medium text-foreground">
								{t.trips.form.from}
							</p>
							<DatePicker variant="field" labelledBy={`${ids}-from`} value={start} onChange={setStart} />
						</div>
						<div className="flex flex-col gap-2">
							<p id={`${ids}-to`} className="text-note font-medium text-foreground">
								{t.trips.form.to}
							</p>
							<DatePicker
								variant="field"
								labelledBy={`${ids}-to`}
								value={end}
								min={start}
								onChange={setEnd}
								placeholder={t.trips.form.noEnd}
								clearLabel={t.trips.form.clearEnd}
							/>
						</div>
					</div>
					{datesError && (
						<p role="alert" className="text-note text-aka-ink">
							{datesError}
						</p>
					)}
				</div>

				<SelectField label={t.trips.form.currency} options={tripCurrencyOptions(locale)} selected={currency} onChange={setCurrency} />

				<div role="group" aria-labelledby={`${ids}-people`} className="flex flex-col gap-1">
					<p id={`${ids}-people`} className="text-note font-medium text-foreground">
						{t.trips.form.people}
					</p>
					<div className="flex flex-wrap gap-x-2">
						<span className="shrink-0 inline-flex items-center h-9 my-1 px-3.5 rounded-full text-note font-medium text-foreground surface-selected">
							{t.trips.me}
						</span>
						{people.map((p) => (
							<Chip key={p.id} onClick={() => removePerson(p.id)} aria-label={fill(t.trips.form.removePerson, { name: p.name })}>
								{p.name}
								<X size={14} strokeWidth={1.75} aria-hidden />
							</Chip>
						))}
						{adding === null && (
							<Chip onClick={() => setAdding("")}>
								<Plus size={14} strokeWidth={1.75} aria-hidden />
								{t.trips.form.addPerson}
							</Chip>
						)}
					</div>
					{adding !== null && (
						<div className="flex items-end gap-3">
							<div className="flex-1 min-w-0">
								<Field
									label={t.trips.form.personName}
									value={adding}
									maxLength={50}
									autoFocus
									onChange={(e) => setAdding(e.target.value)}
									onKeyDown={(e) => {
										if (e.key !== "Enter") return;
										e.preventDefault();
										addPerson();
									}}
								/>
							</div>
							<Button variant="secondary" onClick={addPerson} className="shrink-0">
								{t.trips.form.addPerson}
							</Button>
						</div>
					)}
					{personError && (
						<p role="alert" className="text-note text-aka-ink">
							{personError}
						</p>
					)}
				</div>

				<div className="flex flex-col gap-2">
					<p id={`${ids}-pay`} className="text-note font-medium text-foreground">
						{t.trips.form.payFrom}
					</p>
					{accounts.load.status === "failed" ? (
						<LoadError variant="inline" message={t.accounts.loadError} onRetry={accounts.retry} />
					) : accounts.load.status === "loading" ? (
						<p role="status" className="text-note text-muted">
							{t.common.loading}
						</p>
					) : (
						<div role="group" aria-labelledby={`${ids}-pay`}>
							<StoneGroup>
								{[
									...choices.map((a) => ({ id: a.id, name: a.name })),
									// Il conto nuovo solo creando: dopo, un conto si apre da Conti.
									...(trip ? [] : [{ id: NEW_ACCOUNT, name: t.trips.form.newAccount }]),
								].map((a) => (
									<button
										key={a.id}
										type="button"
										aria-pressed={payFrom === a.id}
										onClick={() => setPayFrom(a.id)}
										className="flex items-center gap-3 w-full min-h-14 px-5 py-3 text-left cursor-pointer hover:bg-selected active:bg-selected focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-foreground"
									>
										<CheckMark checked={payFrom === a.id} />
										<span className="flex-1 min-w-0 truncate text-body font-medium">{a.name}</span>
									</button>
								))}
							</StoneGroup>
						</div>
					)}
				</div>

				{usingNew && (
					<Field
						label={t.trips.form.newAccountName}
						value={accountName}
						maxLength={50}
						onChange={(e) => setAccountName(e.target.value)}
						hint={t.trips.form.newAccountHint}
						error={submitted && !accountName.trim() ? t.trips.errors.nameRequired : undefined}
					/>
				)}
			</div>

			{confirming && trip ? (
				<div className="mt-6">
					<TripDelete trip={trip} onCancel={() => setConfirming(false)} onClose={onClose} />
				</div>
			) : (
				<div className="mt-6 flex flex-col gap-3">
					{error && (
						<p role="alert" className="text-note text-aka-ink">
							{error}
						</p>
					)}
					<Button onClick={handleSubmit} disabled={loading || payFrom === null} className="w-full">
						{loading ? t.common.saving : trip ? t.trips.form.save : t.trips.form.create}
					</Button>
				</div>
			)}

			{trip && !confirming && (
				// Il `div`: figlio diretto del pannello, un gruppo che ritaglia si stringe a zero.
				<div className="mt-6 shrink-0">
					<StoneGroup>
						<CommandRow
							icon={<Trash2 size={22} strokeWidth={1.5} />}
							label={t.trips.form.delete}
							subtitle={t.trips.form.deleteHint}
							trailing="none"
							tone="danger"
							disabled={loading}
							onClick={() => setConfirming(true)}
						/>
					</StoneGroup>
				</div>
			)}
		</BottomSheetShell>
	);
}
