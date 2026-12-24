import type { Locale } from "@/lib/i18n/config";
import type { Dictionary } from "@/lib/i18n/dictionaries/it";
import { fill, formatMoney } from "@/lib/i18n/format";
import { DIRECTION_ARROW } from "@/lib/transaction-utils";
import { tripDates } from "@/lib/trip-money";
import { settleUp, type Trip, type TripExpense, type TripPerson } from "@/lib/trips";

/** Quanto ha speso il gruppo: la stessa cifra nel pannello «Con il gruppo» e nel riepilogo. */
export function groupTotal(people: readonly Pick<TripPerson, "paid">[]): number {
	return people.reduce((sum, p) => sum + Math.round(p.paid * 100), 0) / 100;
}

/** Un viaggio, quanto basta a raccontarlo. `expenses` dalla più recente. */
export type SummaryTrip = Pick<Trip, "name" | "start_date" | "end_date" | "people"> & {
	expenses: readonly Pick<TripExpense, "kind" | "payer_id" | "payee_id" | "amount">[];
};

/**
 * Il riepilogo di un viaggio da mandare in chat (#308), per chi non usa Seichi: testo semplice,
 * con i numeri del pannello «Con il gruppo».
 *
 * Chi scrive compare col nome del profilo, perché in una chat «Tu» è chi legge. È «Io» senza un
 * nome (`myName` a `null`), o se un altro del gruppo ha lo stesso: «Marco → Marco» non direbbe
 * chi paga. Sta in fondo, e i pagamenti seguono l'ordine dei nomi.
 *
 * ⚠️ I rimborsi si elencano, o i conti di chi legge non tornano: «Per pareggiare» ne tiene
 * conto, parte e pagato no.
 */
export function tripSummary(
	trip: SummaryTrip,
	{ myName, today, t, locale, currency }: { myName: string | null; today: string | null; t: Dictionary; locale: Locale; currency: string },
): string {
	const words = t.trips.summary;
	const money = (value: number) => formatMoney(value, { locale, currency, decimals: 2 });
	const people = [...trip.people].sort((a, b) => Number(a.is_me) - Number(b.is_me));
	const plain = (name: string | null) => name?.trim().toLowerCase();
	const signature = people.some((p) => !p.is_me && plain(p.name) === plain(myName)) ? null : myName;
	const place = (id: string) => people.findIndex((p) => p.person_id === id);
	const who = (id: string | null, me: string) => {
		const person = people.find((p) => p.person_id === id);
		return person?.is_me ? (signature ?? me) : (person?.name ?? "");
	};
	const transfer = (from: string, to: string | null, amount: number) =>
		`${who(from, words.meFrom)} ${DIRECTION_ARROW} ${who(to, words.meTo)} ${money(amount)}`;

	const dates = tripDates(trip.start_date, trip.end_date, locale, today);
	const shares = people.map((p) => {
		const amounts = { share: money(p.owed), paid: money(p.paid) };
		return p.is_me && signature === null ? fill(words.me, amounts) : fill(words.person, { name: who(p.person_id, ""), ...amounts });
	});
	const refunds = trip.expenses.filter((e) => e.kind === "rimborso").reverse();
	const payments = settleUp(trip.people.map((p) => ({ id: p.person_id, balance: p.balance }))).sort((a, b) => place(a.from) - place(b.from));

	return [
		[`${trip.name}, ${trip.end_date ? dates : fill(words.since, { date: dates })}`, `${t.trips.groupTotal} ${money(groupTotal(people))}`],
		[words.shares, ...shares],
		...(refunds.length > 0 ? [[words.refunds, ...refunds.map((r) => transfer(r.payer_id, r.payee_id, r.amount))]] : []),
		payments.length > 0 ? [t.trips.settleTitle, ...payments.map((p) => transfer(p.from, p.to, p.amount))] : [words.even],
	]
		.map((lines) => lines.join("\n"))
		.join("\n\n");
}
