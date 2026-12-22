"use client";

import { Coins, Lock, LockOpen, Plus, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { setTripClosed } from "@/app/(main)/viaggi/actions";
import { announce } from "@/components/UI/Announcer";
import Button from "@/components/UI/Button";
import CategoryIcon from "@/components/UI/CategoryIcon";
import CommandRow from "@/components/UI/CommandRow";
import { ExplainLabel, HeroAmount } from "@/components/UI/HeroFigure";
import { ListDay, ListRow, ListSheet } from "@/components/UI/List";
import PageHeader from "@/components/UI/PageHeader";
import SectionTitle from "@/components/UI/SectionTitle";
import { GlassCard, StoneGroup } from "@/components/UI/Surface";
import { useHydrated } from "@/components/UI/SheetLayer";
import TextAction from "@/components/UI/TextAction";
import { whenModalEntryGone } from "@/components/UI/useCloseOnBack";
import { useInkDrop } from "@/components/UI/useInkDrop";
import { logClientError } from "@/lib/client-errors";
import { capitalize, fill, formatDate, formatMoney, plural, relativeDayLabel } from "@/lib/i18n/format";
import { ArrowLeftRightIcon, BanknoteIcon } from "@/lib/seichi-icons";
import { DIRECTION_ARROW } from "@/lib/transaction-utils";
import { formatOriginal, formatRate } from "@/lib/trip-money";
import { cashByCurrency, cashLeft, EXPENSE_PARAM, NEW_EXPENSE, settleUp, type Payment, type Trip, type TripExpense } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import TripCashSheet from "./TripCashSheet";
import TripDelete from "./TripDelete";
import TripExpenseSheet from "./TripExpenseSheet";
import { usePersonName, useTripDates } from "./TripPieces";
import TripRefundSheet from "./TripRefundSheet";
import TripSheet from "./TripSheet";
import { useClientToday } from "./useClientNow";

type Panel =
	| { kind: "trip" }
	| { kind: "expense"; expense: TripExpense | null }
	| { kind: "refund"; refund: TripExpense | Payment }
	| { kind: "cash"; exchange: TripExpense | null };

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
	return entry ? panelFor(entry) : null;
}

/**
 * Un viaggio (#305, scheda `viaggi.md` § 2). Nessun numero nasce qui: la mia posizione è il
 * saldo del conto collegato, quella degli altri viene da `trip_positions`.
 */
export default function TripDetailClient({ trip, openExpense }: { trip: Trip; openExpense?: string }) {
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
	const sheetRef = useRef<HTMLDivElement>(null);
	useInkDrop(trip.expenses, sheetRef);

	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });
	const payments = settleUp(trip.people.map((p) => ({ id: p.person_id, balance: p.balance })));
	const toSettle = payments.reduce((cents, p) => cents + Math.round(p.amount * 100), 0) / 100;
	const groupSpent = trip.people.reduce((cents, p) => cents + Math.round(p.paid * 100), 0) / 100;
	const myShare = trip.people.find((p) => p.is_me)?.owed ?? 0;
	const cash = cashByCurrency(cashLeft(trip.expenses));
	const position =
		trip.balance < 0 ? t.trips.owe : trip.balance > 0 ? t.trips.owed : payments.length === 0 ? t.trips.even : t.trips.meEven;

	/** ⚠️ `?spesa=` si toglie alla chiusura, o ricaricando il pannello tornerebbe (#222). */
	async function closePanel() {
		setPanel(null);
		if (!new URL(window.location.href).searchParams.has(EXPENSE_PARAM)) return;
		await whenModalEntryGone();
		router.replace(window.location.pathname, { scroll: false });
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

	/** «Pagato da te · in 3», «Pagato da Anna · solo per te». */
	const detail = (e: TripExpense) => {
		const mine = trip.people.find((p) => p.person_id === e.payer_id)?.is_me;
		const only = e.trip_shares.length === 1 ? trip.people.find((p) => p.person_id === e.trip_shares[0].person_id) : null;
		const shared = only
			? only.is_me
				? t.trips.onlyMe
				: fill(t.trips.onlyFor, { name: only.name ?? "" })
			: plural(t.trips.sharedBy, e.trip_shares.length, locale);
		return `${mine ? t.trips.paidByMe : fill(t.trips.paidBy, { name: name(e.payer_id) })} · ${shared}`;
	};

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

	return (
		<>
			<PageHeader
				title={trip.name}
				wrap
				backHref="/viaggi"
				backHiddenOnSplit
				action={
					!trip.closed && (
						<TextAction size="body" onClick={() => setPanel({ kind: "trip" })} className="ml-2 -mr-1 px-1">
							{t.common.edit}
						</TextAction>
					)
				}
			/>
			<p className="mt-1 text-note text-muted">
				{dates(trip)} · {trip.people.map((p) => name(p.person_id)).join(", ")}
			</p>
			{trip.closed && <p className="mt-1 text-note text-muted">{t.trips.closedNote}</p>}

			{/*
				Due colonne quando la pagina accanto all'elenco è larga almeno 640 (dai 1440 di
				finestra). L'ordine del DOM resta quello del telefono.
			*/}
			<div className="@container mt-6">
				<div className="flex flex-col gap-8 xl:@min-[40rem]:grid xl:@min-[40rem]:grid-cols-2 xl:@min-[40rem]:grid-rows-[auto_1fr] xl:@min-[40rem]:gap-x-6">
					<div>
						<GlassCard aria-label={position}>
							<ExplainLabel label={position} note={t.trips.positionNote} />
							<HeroAmount amount={Math.abs(trip.balance)} className="mt-1.5" />
						</GlassCard>
						<dl className="mt-5 px-5 grid grid-cols-2 gap-4">
							{[
								[t.trips.groupSpent, groupSpent],
								[t.trips.myShare, myShare],
							].map(([label, value]) => (
								<div key={label} className="flex flex-col gap-0.5">
									<dt className="text-note text-muted">{label}</dt>
									<dd className="text-section tabular-nums">{money(Number(value))}</dd>
								</div>
							))}
						</dl>
						{!trip.closed && (
							<>
								{/* Sul computer il pieno è «Nuovo movimento», nella barra laterale. */}
								<div className="mt-6 lg:hidden">{addExpense("primary")}</div>
								<div className="mt-6 hidden lg:block">{addExpense("secondary")}</div>
							</>
						)}
					</div>

					<div className="flex flex-col gap-8 xl:@min-[40rem]:col-start-2 xl:@min-[40rem]:row-start-1 xl:@min-[40rem]:row-span-2">
						{cash.length > 0 && (
							<section aria-labelledby="trip-cash-title">
								<SectionTitle id="trip-cash-title">{t.trips.cash.leftTitle}</SectionTitle>
								<StoneGroup>
									{cash.map((c) => {
										const known = c.original > 0 && c.amount > 0;
										return (
											<ListRow
												key={c.currency}
												tone="neutral"
												icon={
													<span className="flex text-midori">
														<BanknoteIcon size={22} strokeWidth={1.5} />
													</span>
												}
												title={formatOriginal(c.original, c.currency, locale)}
												subtitle={
													known
														? formatRate(c.amount, c.original, c.currency, currency, locale)
														: c.original < 0
															? t.trips.cash.overspent
															: t.trips.cash.costSpent
												}
												amount={known ? money(c.amount) : ""}
											/>
										);
									})}
								</StoneGroup>
							</section>
						)}

						{payments.length > 0 && (
							<section aria-labelledby="trip-settle-title">
								<SectionTitle id="trip-settle-title">{t.trips.settleTitle}</SectionTitle>
								<p className="-mt-2 mb-3 text-note text-muted">{t.trips.settleHint}</p>
								<StoneGroup divider="text">
									{payments.map((p) => (
										<ListRow
											key={`${p.from}-${p.to}`}
											tone="neutral"
											title={`${name(p.from)} ${DIRECTION_ARROW} ${name(p.to)}`}
											amount={money(p.amount)}
											onClick={() => setPanel({ kind: "refund", refund: p })}
										/>
									))}
								</StoneGroup>
							</section>
						)}

						<section aria-labelledby="trip-expenses-title">
							<SectionTitle id="trip-expenses-title">{t.trips.groupExpenses}</SectionTitle>
							{days.length === 0 ? (
								<p className="surface-stone rounded-card px-6 py-8 text-center text-body text-muted">{t.trips.noExpenses}</p>
							) : (
								<ListSheet containerRef={sheetRef}>
									{days.map(({ day, entries }) => (
										<ListDay key={day} label={dayLabel(day)} rowKey={`day:${day}`}>
											{entries.map((e) => (
												<ListRow
													key={e.id}
													rowKey={e.id}
													// L'importo intero della spesa, neutro: non è ciò che è uscito dai miei conti.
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
													amount={money(e.amount)}
													amountNote={e.currency === currency ? undefined : formatOriginal(e.original_amount, e.currency, locale)}
													onClick={trip.closed ? undefined : () => setPanel(panelFor(e))}
												/>
											))}
										</ListDay>
									))}
								</ListSheet>
							)}
						</section>
					</div>

					<section aria-labelledby="trip-more-title" className="xl:@min-[40rem]:col-start-1 xl:@min-[40rem]:row-start-2">
						<SectionTitle id="trip-more-title">{t.trips.moreTitle}</SectionTitle>
						{deleting ? (
							<TripDelete trip={trip} onCancel={() => setDeleting(false)} />
						) : (
							<StoneGroup>
								{!trip.closed && (
									<CommandRow
										icon={<Coins size={22} strokeWidth={1.5} />}
										label={t.trips.cash.command}
										subtitle={t.trips.cash.commandHint}
										trailing="none"
										onClick={() => setPanel({ kind: "cash", exchange: null })}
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
									<CommandRow
										icon={<Lock size={22} strokeWidth={1.5} />}
										label={t.trips.close}
										subtitle={payments.length === 0 ? t.trips.closeReady : fill(t.trips.closeMissing, { amount: money(toSettle) })}
										trailing="none"
										disabled={busy || payments.length > 0}
										onClick={() => void setClosed(true)}
									/>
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
				</div>
			</div>

			{hydrated && panel?.kind === "trip" && <TripSheet trip={trip} onClose={closePanel} />}
			{hydrated && panel?.kind === "expense" && <TripExpenseSheet trip={trip} expense={panel.expense} onClose={closePanel} />}
			{hydrated && panel?.kind === "cash" && <TripCashSheet trip={trip} exchange={panel.exchange} onClose={closePanel} />}
			{hydrated && panel?.kind === "refund" && <TripRefundSheet trip={trip} refund={panel.refund} onClose={closePanel} />}
		</>
	);
}
