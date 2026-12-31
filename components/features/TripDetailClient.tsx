"use client";

import { Coins, Gift, ListChecks, Lock, LockOpen, NotebookPen, Plus, Trash2, Users } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { setTripClosed } from "@/app/(main)/viaggi/actions";
import { announce } from "@/components/UI/Announcer";
import Button from "@/components/UI/Button";
import CategoryIcon from "@/components/UI/CategoryIcon";
import CommandRow from "@/components/UI/CommandRow";
import { ListDay, ListRow, ListRows, ListSheet } from "@/components/UI/List";
import PageHeader from "@/components/UI/PageHeader";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import { useHydrated } from "@/components/UI/SheetLayer";
import TextAction from "@/components/UI/TextAction";
import { beforeNextPanel, whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { useInkDrop } from "@/components/UI/useInkDrop";
import { logClientError } from "@/lib/client-errors";
import { myPart } from "@/lib/plan";
import { capitalize, fill, formatDate, formatMoney, plural, relativeDayLabel } from "@/lib/i18n/format";
import { ArrowLeftRightIcon, BanknoteIcon } from "@/lib/seichi-icons";
import { daysBetweenISO } from "@/lib/dates";
import { noteTrip, removeOfflineNotes, type OfflineNote } from "@/lib/offline-notes";
import { dayOf, isFlightDay, leavesToday, leavingDay } from "@/lib/trip-flights";
import { DIRECTION_ARROW } from "@/lib/transaction-utils";
import { formatOriginal, formatRate } from "@/lib/trip-money";
import {
	cashByCurrency,
	cashLeft,
	EXPENSE_PARAM,
	NEW_EXPENSE,
	settleUp,
	TASK_LISTS,
	taskList,
	type Payment,
	type Trip,
	type TripExpense,
	type TripLeg,
	type TripTask,
} from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import GiftPeopleSheet from "./GiftPeopleSheet";
import NotedSheet from "./NotedSheet";
import TripBudgetCard from "./TripBudgetCard";
import TripCashSheet from "./TripCashSheet";
import TripDelete from "./TripDelete";
import TripExpenseSheet from "./TripExpenseSheet";
import TripGroupSheet from "./TripGroupSheet";
import TripLimitSheet from "./TripLimitSheet";
import { usePersonName, useTripDates } from "./TripPieces";
import TripRefundSheet from "./TripRefundSheet";
import TripSheet from "./TripSheet";
import TripSpending from "./TripSpending";
import TripStopsSection from "./TripStopsSection";
import TripGiftAlertSheet from "./TripGiftAlertSheet";
import TripTasks from "./TripTasks";
import TripTaskSheet from "./TripTaskSheet";
import TripToday from "./TripToday";
import { useClientClock, useClientToday } from "./useClientNow";
import { usePendingNotes } from "./useOfflineNotes";

type Panel =
	| { kind: "trip"; budget?: boolean }
	| { kind: "expense"; expense: TripExpense | null }
	| { kind: "toConfirm" }
	/** Un id dall'indirizzo che non è di una voce: un'annotazione, che si legge solo dal telefono. */
	| { kind: "asked"; id: string }
	/** L'annotazione intera: tolta dal telefono appena è salva, il pannello resta fino alla spunta. */
	| { kind: "note"; note: OfflineNote; fromList: boolean }
	| { kind: "refund"; refund: TripExpense | Payment }
	| { kind: "cash"; exchange: TripExpense | null }
	| { kind: "group" }
	| { kind: "limit"; categoryId: string | null }
	| { kind: "task"; task: TripTask }
	/** A chi si fanno i regali (#372). */
	| { kind: "people" }
	/** L'avviso di un elenco di regali (#394). */
	| { kind: "giftAlert"; leg: TripLeg };

const CASH_ICON = (
	<span className="flex text-midori">
		<BanknoteIcon size={22} strokeWidth={1.5} />
	</span>
);

/** Quante voci si vedono subito: le altre dietro «Vedi tutte». */
const FIRST_ENTRIES = 3;

function panelFor(entry: TripExpense): Panel {
	if (entry.kind === "rimborso") return { kind: "refund", refund: entry };
	if (entry.kind === "cambio") return { kind: "cash", exchange: entry };
	return { kind: "expense", expense: entry };
}

/** Il pannello con cui la pagina nasce aperta, da `?spesa=`. Chiuso, un viaggio si legge soltanto. */
function initialPanel(trip: Trip, param: string | undefined): Panel | null {
	if (!param || trip.closed) return null;
	if (param === NEW_EXPENSE) return { kind: "expense", expense: null };
	const entry = trip.expenses.find((e) => e.id === param);
	return entry ? panelFor(entry) : { kind: "asked", id: param };
}

/**
 * Un viaggio (#305, #312, scheda `viaggi.md` § 2): quanto posso ancora spendere, i contanti,
 * il gruppo, dove si dorme stasera (#319), le spese, i promemoria. In cima, le spese annotate
 * senza rete che aspettano di essere salvate (#309).
 *
 * ⚠️ Nessun numero nasce qui: la mia posizione è il saldo del conto collegato, lo speso e la
 * posizione degli altri vengono da `trip_positions`, il resto da `lib/plan.ts`.
 */
export default function TripDetailClient({
	trip,
	account,
	openTrips,
	myName,
	openExpense,
	serverToday,
}: {
	trip: Trip;
	/** L'id di chi è entrato: le annotazioni sul telefono sono le sue. */
	account: string;
	/** Gli id dei viaggi aperti. */
	openTrips: string[];
	myName: string | null;
	openExpense?: string;
	serverToday: string;
}) {
	const { t, locale, currency } = useI18n();
	const router = useRouter();
	const today = useClientToday();
	const name = usePersonName(trip.people);
	const dates = useTripDates();
	const [panel, setPanel] = useState<Panel | null>(() => initialPanel(trip, openExpense));
	const hydrated = useHydrated();
	const [busy, setBusy] = useState(false);
	const [closeError, setCloseError] = useState<string | null>(null);
	const [deleting, setDeleting] = useState(false);
	const [showAll, setShowAll] = useState(false);
	const sheetRef = useRef<HTMLDivElement>(null);
	useInkDrop(trip.expenses, sheetRef);

	// Fuori restano quelle che in home diventano un movimento (#351): annotate fuori, o di un viaggio che si è chiuso.
	const notes = usePendingNotes(account, trip.expenses.map((e) => e.id)).filter((note) => noteTrip(note, openTrips, trip.id) !== null);
	if (panel?.kind === "asked" && hydrated) {
		const note = notes.find((n) => n.id === panel.id);
		setPanel(note ? { kind: "note", note, fromList: false } : null);
	}
	// L'elenco rimasto vuoto si chiude: l'ultima l'ha eliminata chi lo guarda, o un'altra scheda.
	if (panel?.kind === "toConfirm" && notes.length === 0) setPanel(null);

	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });
	const payments = settleUp(trip.people.map((p) => ({ id: p.person_id, balance: p.balance })));
	const toSettle = payments.reduce((cents, p) => cents + Math.round(p.amount * 100), 0) / 100;
	const me = trip.people.find((p) => p.is_me)?.person_id ?? "";
	const alone = trip.people.length === 1;
	const cash = cashByCurrency(cashLeft(trip.expenses));
	// Dove si paga nella mia valuta non c'è un cambio da segnare.
	const abroad = trip.currency !== currency;

	/*
	 * Prima di partire contano le cose da ricordare, in viaggio i soldi: cambia l'ordine sul
	 * telefono. Finché il browser non dice il suo giorno vale quello del server: sbaglia solo
	 * intorno a mezzanotte, e la pagina non si riordina a ogni apertura.
	 */
	const clock = useClientClock() ?? `${serverToday}T00:00`;
	const day = dayOf(clock);
	const before = !trip.closed && day < trip.start_date;
	/** Nei giorni di volo le tappe salgono: in aeroporto si cercano loro (#340). */
	const flying = !trip.closed && isFlightDay(trip.flights, day);
	/** Si parte da casa col primo volo, che può essere il giorno prima del viaggio. */
	const leaving = leavingDay(trip.start_date, trip.flights);
	const when =
		!trip.closed && day < leaving
			? plural(t.trips.daysLeft, daysBetweenISO(day, leaving), locale)
			: !trip.closed && leavesToday(trip.start_date, trip.flights, clock)
				? t.trips.flights.leavingToday
				: dates(trip);
	/** Come li divide la loro pagina: vuoto si legge solo dove si può ancora scrivere, e «da smistare» lì non si scrive. */
	const reminders = TASK_LISTS.map((list) => ({ list, tasks: trip.tasks.filter((task) => taskList(task) === list) })).filter(
		({ list, tasks }) => tasks.length > 0 || (!trip.closed && list !== "smistare"),
	);

	/** ⚠️ `?spesa=` si toglie alla chiusura, o ricaricando il pannello tornerebbe (#222). */
	async function closePanel() {
		setPanel(null);
		if (!new URL(window.location.href).searchParams.has(EXPENSE_PARAM)) return;
		await whenModalEntryGone();
		router.replace(window.location.pathname, { scroll: false });
	}

	/** Da un pannello a un altro. */
	async function swapPanel(next: Panel) {
		setPanel(null);
		await beforeNextPanel();
		setPanel(next);
	}

	async function setClosed(closed: boolean) {
		setBusy(true);
		setCloseError(null);
		try {
			const result = await setTripClosed(trip.id, closed);
			if (result.error) setCloseError(result.error);
			else announce(closed ? t.trips.announce.tripClosed : t.trips.announce.tripReopened);
		} catch (e) {
			logClientError("[viaggio] chiusura:", e);
			setCloseError(t.trips.errors.saveFailed);
		} finally {
			setBusy(false);
		}
	}

	const days: { day: string; entries: TripExpense[] }[] = [];
	for (const entry of trip.expenses) {
		const day = entry.date.slice(0, 10);
		const group = days.at(-1);
		if (group?.day === day) group.entries.push(entry);
		else days.push({ day, entries: [entry] });
	}
	const dayLabel = (day: string) => {
		const sameYear = today === null || day.slice(0, 4) === today.slice(0, 4);
		const date = formatDate(day, locale, { day: "numeric", month: "long", ...(sameYear ? {} : { year: "numeric" as const }) });
		return day === today ? `${capitalize(relativeDayLabel(0, locale))}, ${date}` : date;
	};

	/** «Pagato da te · in 3», «Pagato da Anna · solo per te»; senza compagnia, solo la categoria. */
	const detail = (e: TripExpense) => {
		const inCash = e.paid_from?.type === "contanti" ? t.trips.cashTitle : null;
		if (alone) return [e.notes && e.categories?.name, inCash].filter(Boolean).join(" · ") || undefined;
		const mine = trip.people.find((p) => p.person_id === e.payer_id)?.is_me;
		const only = e.trip_shares.length === 1 ? trip.people.find((p) => p.person_id === e.trip_shares[0].person_id) : null;
		const shared = only
			? only.is_me
				? t.trips.onlyMe
				: fill(t.trips.onlyFor, { name: only.name ?? "" })
			: plural(t.trips.sharedBy, e.trip_shares.length, locale);
		// Una spesa solo mia l'ho pagata io: al posto di ripeterlo, con cosa.
		if (mine && only?.is_me) return [capitalize(t.trips.onlyMe), inCash].filter(Boolean).join(" · ");
		return `${mine ? t.trips.paidByMe : fill(t.trips.paidBy, { name: name(e.payer_id) })} · ${shared}`;
	};

	/** Sotto la mia parte, l'importo di cui è una parte: quello dello scontrino, se è in un'altra valuta. */
	const wholeOf = (e: TripExpense) => {
		const whole = e.currency === currency ? money(e.amount) : formatOriginal(e.original_amount, e.currency, locale);
		if (e.kind === "spesa" && myPart(e, me) !== e.amount) return fill(t.trips.partOf, { amount: whole });
		return e.currency === currency ? undefined : whole;
	};

	const entryRow = (e: TripExpense) => (
		<ListRow
			key={e.id}
			rowKey={e.id}
			tone="neutral"
			{...(e.kind === "rimborso"
				? {
						icon: <ArrowLeftRightIcon size={22} strokeWidth={1.5} />,
						title: `${name(e.payer_id)} ${DIRECTION_ARROW} ${name(e.payee_id)}`,
						subtitle: e.notes ? `${t.trips.refund} · ${e.notes}` : t.trips.refund,
					}
				: e.kind === "cambio"
					? {
							icon: <Coins size={22} strokeWidth={1.5} />,
							title: t.trips.cash.entry,
							subtitle: formatRate(e.amount, e.original_amount, e.currency, currency, locale),
						}
					: {
							icon: (
								<span className="flex text-aka">
									<CategoryIcon name={e.categories?.icon} />
								</span>
							),
							title: e.notes || e.categories?.name || t.common.uncategorized,
							subtitle: detail(e),
						})}
			amount={money(e.kind === "spesa" ? myPart(e, me) : e.amount)}
			amountNote={wholeOf(e)}
			onClick={trip.closed ? undefined : () => setPanel(panelFor(e))}
		/>
	);

	const addExpense = (variant: "primary" | "secondary") => (
		<Button
			variant={variant}
			icon={<Plus size={20} strokeWidth={1.75} aria-hidden />}
			onClick={() => setPanel({ kind: "expense", expense: null })}
			className="w-full"
		>
			{t.trips.addExpense}
		</Button>
	);

	const tasks = (className: string) => (
		<TripTasks trip={trip} onEdit={(task) => setPanel({ kind: "task", task })} onPeople={() => setPanel({ kind: "people" })} onAlert={(leg) => setPanel({ kind: "giftAlert", leg })} className={className} />
	);
	const openCash = () => setPanel({ kind: "cash", exchange: null });
	/** La riga dei contanti è anche il posto dove si segna un cambio. */
	const cashRow = cash.length > 0 || (abroad && !trip.closed);
	/** Prima di partire non c'è niente da chiudere: senza nemmeno il cambio, «Altro» non c'è. */
	const more = !before || !cashRow;
	const collapsed = !showAll && trip.expenses.length > FIRST_ENTRIES;

	return (
		<>
			{/* Sul telefono a 12 dalla cima, come gli avvisi di `PwaStatus`, e il titolo 20 sotto. */}
			{!trip.closed && notes.length > 0 && (
				<StoneGroup className="-mt-5 mb-5 lg:mt-0 lg:mb-6">
					<CommandRow
						icon={<NotebookPen size={22} strokeWidth={1.5} />}
						label={plural(t.trips.offline.toConfirm, notes.length, locale)}
						subtitle={plural(t.trips.offline.toConfirmHint, notes.length, locale)}
						trailing="page"
						onClick={() => setPanel(notes.length === 1 ? { kind: "note", note: notes[0], fromList: false } : { kind: "toConfirm" })}
					/>
				</StoneGroup>
			)}
			<PageHeader
				title={trip.name}
				wrap
				backHref="/viaggi"
				action={
					!trip.closed && (
						<TextAction size="body" onClick={() => setPanel({ kind: "trip" })} className="ml-2 -mr-1 px-1">
							{t.common.edit}
						</TextAction>
					)
				}
			/>
			<p className="mt-1 text-note text-muted">
				{[
					when,
					...(alone ? [] : [trip.people.map((p) => name(p.person_id)).join(", ")]),
				].join(" · ")}
			</p>
			{trip.closed && <p className="mt-1 text-note text-muted">{t.trips.closedNote}</p>}

			{/*
				Dal computer due colonne, e la pagina è larga tutta: a sinistra i soldi e le cose da
				ricordare, a destra dove sono andati. I promemoria sul telefono cambiano posto, quindi
				si montano due volte, uno per larghezza (`stili.md`).
			*/}
			<div className="mt-6 flex flex-col gap-8 lg:grid lg:grid-cols-2 lg:items-start">
				<div className="flex flex-col gap-8">
					<div className="flex flex-col gap-3">
						<TripBudgetCard trip={trip} clock={clock} onSetBudget={() => setPanel({ kind: "trip", budget: true })} />
						{(flying || before) && (
							<div className={`my-5 flex flex-col gap-8 ${flying ? "" : "lg:hidden"}`}>
								{flying && (
									<>
										<TripToday trip={trip} today={day} />
										<TripStopsSection trip={trip} clock={clock} />
									</>
								)}
								{before && tasks("flex lg:hidden")}
							</div>
						)}
						{(cashRow || !alone) && (
							<StoneGroup>
								{cash.length === 0 && cashRow && (
									<ListRow tone="neutral" icon={CASH_ICON} title={t.trips.cashTitle} subtitle={t.trips.cashNone} amount="" onClick={openCash} />
								)}
								{cash.map((c) => (
									<ListRow
										key={c.currency}
										tone="neutral"
										icon={CASH_ICON}
										title={t.trips.cashTitle}
										subtitle={
											c.original < 0
												? t.trips.cash.overspent
												: c.amount > 0
													? fill(t.trips.cashCost, { amount: money(c.amount) })
													: t.trips.cash.costSpent
										}
										amount={formatOriginal(c.original, c.currency, locale)}
										onClick={trip.closed ? undefined : openCash}
									/>
								))}
								{!alone && (
									<ListRow
										tone="neutral"
										icon={<Users size={22} strokeWidth={1.5} />}
										title={t.trips.group}
										subtitle={payments.length > 0 ? t.trips.groupHint : t.trips.groupEvenHint}
										amount={
											trip.balance !== 0 ? (
												money(Math.abs(trip.balance))
											) : (
												<span className="text-note font-normal text-muted">{payments.length === 0 ? t.trips.even : t.trips.meEven}</span>
											)
										}
										amountNote={trip.balance === 0 ? undefined : trip.balance < 0 ? t.trips.groupOwe : t.trips.groupOwed}
										onClick={() => setPanel({ kind: "group" })}
									/>
								)}
							</StoneGroup>
						)}
						{!trip.closed && (
							<>
								{/* Sul computer il pieno è «Nuovo movimento», nella barra laterale. */}
								<div className="mt-1 lg:hidden">{addExpense("primary")}</div>
								<div className="mt-1 hidden lg:block">{addExpense("secondary")}</div>
							</>
						)}
					</div>
					{!flying && (
						<>
							<TripToday trip={trip} today={day} />
							<TripStopsSection trip={trip} clock={clock} />
						</>
					)}
					{tasks("hidden lg:flex")}
				</div>

				<div className="flex flex-col gap-8">
					<TripSpending trip={trip} onLimit={(categoryId) => setPanel({ kind: "limit", categoryId })} />
					{!before && (!trip.closed || trip.tasks.length > 0) && (
						<section aria-labelledby="trip-reminders-title" className="lg:hidden">
							<SectionTitle id="trip-reminders-title">{t.trips.tasks.titleAll}</SectionTitle>
							<StoneGroup>
								{reminders.map(({ list, tasks }) => {
									const Icon = list === "ricordare" ? ListChecks : Gift;
									return (
										<CommandRow
											key={list}
											icon={<Icon size={22} strokeWidth={1.5} />}
											label={t.trips.tasks.lists[list]}
											value={tasks.length === 0 ? undefined : fill(t.trips.tasks.progress, { done: tasks.filter((task) => task.done).length, total: tasks.length })}
											trailing="page"
											href={`/viaggi/${trip.id}/promemoria`}
										/>
									);
								})}
							</StoneGroup>
						</section>
					)}
					{trip.expenses.length > 0 && (
						<section aria-labelledby="trip-expenses-title">
							<SectionTitle
								id="trip-expenses-title"
								action={
									collapsed && (
										<TextAction onClick={() => setShowAll(true)} className="-my-3">
											{fill(t.trips.showAll, { n: trip.expenses.length })}
										</TextAction>
									)
								}
							>
								{showAll ? t.trips.allTitle : t.trips.entriesTitle}
							</SectionTitle>
							<ListSheet containerRef={sheetRef}>
								{showAll ? (
									days.map(({ day, entries }) => (
										<ListDay key={day} label={dayLabel(day)} rowKey={`day:${day}`}>
											{entries.map(entryRow)}
										</ListDay>
									))
								) : (
									<ListRows>{trip.expenses.slice(0, FIRST_ENTRIES).map(entryRow)}</ListRows>
								)}
							</ListSheet>
						</section>
					)}
					{more && (
						<section aria-labelledby="trip-more-title">
							<SectionTitle id="trip-more-title">{t.trips.moreTitle}</SectionTitle>
							{deleting ? (
								<TripDelete trip={trip} onCancel={() => setDeleting(false)} />
							) : (
								<StoneGroup>
									{/* Dove si paga nella mia valuta la riga dei contanti non c'è, e un cambio può servire lo stesso. */}
									{!trip.closed && !cashRow && (
										<CommandRow
											icon={<Coins size={22} strokeWidth={1.5} />}
											label={t.trips.cash.command}
											subtitle={t.trips.cash.commandHint}
											trailing="none"
											onClick={openCash}
										/>
									)}
									{trip.closed ? (
										<CommandRow
											icon={<LockOpen size={22} strokeWidth={1.5} />}
											label={t.trips.reopen}
											subtitle={t.trips.reopenHint}
											trailing="none"
											disabled={busy}
											onClick={() => void setClosed(false)}
										/>
									) : (
										!before && (
											<CommandRow
												icon={<Lock size={22} strokeWidth={1.5} />}
												label={t.trips.close}
												subtitle={
													alone ? t.trips.closeAlone : payments.length === 0 ? t.trips.closeReady : fill(t.trips.closeMissing, { amount: money(toSettle) })
												}
												trailing="none"
												disabled={busy || payments.length > 0}
												onClick={() => void setClosed(true)}
											/>
										)
									)}
									{trip.closed && (
										<CommandRow
											icon={<Trash2 size={22} strokeWidth={1.5} />}
											label={t.trips.form.delete}
											subtitle={t.trips.form.deleteHint}
											trailing="none"
											tone="danger"
											disabled={busy}
											onClick={() => setDeleting(true)}
										/>
									)}
								</StoneGroup>
							)}
							{closeError && (
								<p role="alert" className="mt-3 text-note text-aka-ink">
									{closeError}
								</p>
							)}
						</section>
					)}
				</div>
			</div>

			{hydrated && panel?.kind === "trip" && <TripSheet trip={trip} focusBudget={panel.budget} onClose={closePanel} />}
			{hydrated && panel?.kind === "expense" && <TripExpenseSheet trip={trip} expense={panel.expense} onClose={closePanel} />}
			{hydrated && panel?.kind === "toConfirm" && (
				<NotedSheet notes={notes} onPick={(note) => void swapPanel({ kind: "note", note, fromList: true })} onClose={closePanel} />
			)}
			{hydrated && panel?.kind === "note" && (
				<TripExpenseSheet
					trip={trip}
					expense={null}
					draft={{
						notes: panel.note.notes,
						date: panel.note.at,
						noted: {
							id: panel.note.id,
							amount: panel.note.amount,
							currency: panel.note.currency,
							forget: () => removeOfflineNotes(account, [panel.note.id]),
							toList: panel.fromList ? () => void swapPanel({ kind: "toConfirm" }) : undefined,
						},
					}}
					onClose={closePanel}
				/>
			)}
			{hydrated && panel?.kind === "cash" && <TripCashSheet trip={trip} exchange={panel.exchange} onClose={closePanel} />}
			{hydrated && panel?.kind === "refund" && <TripRefundSheet trip={trip} refund={panel.refund} onClose={closePanel} />}
			{hydrated && panel?.kind === "group" && <TripGroupSheet trip={trip} myName={myName} onSettle={(p) => void swapPanel({ kind: "refund", refund: p })} onClose={closePanel} />}
			{hydrated && panel?.kind === "limit" && <TripLimitSheet trip={trip} categoryId={panel.categoryId} onClose={closePanel} />}
			{hydrated && panel?.kind === "task" && <TripTaskSheet trip={trip} task={panel.task} onClose={closePanel} />}
			{hydrated && panel?.kind === "giftAlert" && <TripGiftAlertSheet trip={trip} leg={panel.leg} onClose={closePanel} />}
			{hydrated && panel?.kind === "people" && <GiftPeopleSheet saved={trip.giftPeople} onClose={closePanel} />}
		</>
	);
}
