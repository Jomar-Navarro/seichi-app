"use client";

import { ListRow } from "@/components/UI/List";
import SectionTitle from "@/components/UI/SectionTitle";
import { StoneGroup } from "@/components/UI/Surface";
import { formatMoney } from "@/lib/i18n/format";
import { DIRECTION_ARROW } from "@/lib/transaction-utils";
import { groupTotal } from "@/lib/trip-summary";
import { settleUp, type Payment, type Trip } from "@/lib/trips";
import { useI18n } from "./I18nProvider";
import { TripPanel, usePersonName } from "./TripPieces";
import TripSummaryButton from "./TripSummaryButton";

const cents = (value: number) => Math.round(value * 100);

interface TripGroupSheetProps {
	trip: Trip;
	/** Il nome nel profilo, per il riepilogo da mandare. */
	myName: string | null;
	onSettle: (payment: Payment) => void;
	onClose: () => void;
}

/**
 * «Con il gruppo» (#312): da dove viene ciò che devo, e i pagamenti che pareggiano. Sta in un
 * pannello e non nella pagina: serve quando si fanno i conti, non ogni volta che si apre. In
 * fondo il riepilogo da mandare a chi non usa Seichi (#308), anche a viaggio chiuso.
 *
 * ⚠️ La posizione resta il saldo del conto collegato. I rimborsi sono la differenza fra lei e
 * «pagato − mia parte»: così la somma delle righe torna sempre.
 */
export default function TripGroupSheet({ trip, myName, onSettle, onClose }: TripGroupSheetProps) {
	const { t, locale, currency } = useI18n();
	const name = usePersonName(trip.people);
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });
	const me = trip.people.find((p) => p.is_me);
	const payments = settleUp(trip.people.map((p) => ({ id: p.person_id, balance: p.balance })));

	const paid = me?.paid ?? 0;
	const refunds = (cents(trip.balance) - cents(paid) + cents(trip.spent)) / 100;
	const position = trip.balance === 0 ? (payments.length === 0 ? t.trips.even : t.trips.meEven) : trip.balance < 0 ? t.trips.owe : t.trips.owed;

	const lines = [
		{ label: t.trips.groupTotal, amount: groupTotal(trip.people) },
		{ label: t.trips.myShare, amount: trip.spent },
		{ label: t.trips.groupPaid, amount: paid },
		...(refunds === 0 ? [] : [{ label: refunds > 0 ? t.trips.groupGaveBack : t.trips.groupGotBack, amount: Math.abs(refunds) }]),
	];

	return (
		<TripPanel title={t.trips.group} subtitle={trip.name} onClose={onClose}>
			<dl className="mt-3">
				{lines.map((l) => (
					<div key={l.label} className="py-2 flex items-baseline justify-between gap-3">
						<dt className="text-body text-muted">{l.label}</dt>
						<dd className="text-body font-medium tabular-nums">{money(l.amount)}</dd>
					</div>
				))}
				<div className="mt-2 pt-4 pb-1 flex items-baseline justify-between gap-3 text-section shadow-[inset_0_1px_0_var(--line)]">
					<dt>{position}</dt>
					<dd className="tabular-nums">{money(Math.abs(trip.balance))}</dd>
				</div>
			</dl>
			{payments.length > 0 && (
				<section aria-labelledby="trip-settle-title" className="mt-6">
					<SectionTitle id="trip-settle-title">{t.trips.settleTitle}</SectionTitle>
					<p className="-mt-2 mb-3 text-note text-muted">{t.trips.settleHint}</p>
					<StoneGroup divider="text">
						{payments.map((p) => (
							<ListRow
								key={`${p.from}-${p.to}`}
								tone="neutral"
								title={`${name(p.from)} ${DIRECTION_ARROW} ${name(p.to)}`}
								amount={money(p.amount)}
								onClick={() => onSettle(p)}
							/>
						))}
					</StoneGroup>
				</section>
			)}
			<TripSummaryButton trip={trip} myName={myName} />
		</TripPanel>
	);
}
