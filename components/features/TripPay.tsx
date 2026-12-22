"use client";

import { CreditCard } from "lucide-react";
import { useId, useState } from "react";
import LoadError from "@/components/UI/LoadError";
import SegmentedControl from "@/components/UI/SegmentedControl";
import SelectField from "@/components/UI/SelectField";
import TextAction from "@/components/UI/TextAction";
import { rowsOf, useAccountRows } from "@/components/UI/useClientRows";
import { ACCOUNT_ICON_FALLBACK, ACCOUNT_TYPE_ICON, accountColor } from "@/lib/accounts";
import { fill } from "@/lib/i18n/format";
import { BanknoteIcon } from "@/lib/seichi-icons";
import type { Trip } from "@/lib/trips";
import { newUuid } from "@/lib/uuid";
import type { Account } from "@/types";
import { useI18n } from "./I18nProvider";

/**
 * Con cosa si è pagato (#312): **carta o contanti**, e il conto lo sceglie Seichi.
 *
 * Prima si chiedeva «Da quale conto», e per i contanti bisognava averne creato uno: chi è
 * alla cassa pensa alla carta che ha in mano, non ai conti di un'app. Il conto resta scritto
 * sotto, con «Cambia», perché i soldi escono davvero da lì.
 */
type Method = "card" | "cash";

const isCash = (a: Account) => a.type === "contanti";

/**
 * `original` è il conto già scritto sulla voce: resta anche se nel frattempo è stato
 * archiviato, o modificarla lo sposterebbe in silenzio. `prefer` decide da dove si parte: la
 * stessa cosa dell'ultima spesa, oppure sempre la carta o sempre i contanti.
 */
export function useTripPay(trip: Trip, original: string | null, prefer: "last" | Method) {
	const accounts = useAccountRows();
	const [chosen, setChosen] = useState<string | null>(null);
	/** Il conto «Contanti» che nascerebbe salvando: un id solo per apertura del pannello. */
	const [newCashId] = useState(newUuid);

	const usable = rowsOf(accounts.load).filter((a) => !a.archived || a.id === original);
	const ready = accounts.load.status === "ready";

	/** I conti già usati nel viaggio, dal più recente. */
	const used = trip.expenses.flatMap((e) => [e.to_account_id, e.account_id]).filter((id) => id !== null);
	const lastSpent = trip.expenses.find((e) => e.kind === "spesa" && e.account_id)?.account_id ?? null;
	const pick = (rows: Account[], order: (string | null)[]) =>
		order.find((id) => rows.some((a) => a.id === id)) ?? rows.find((a) => a.id !== original)?.id ?? rows[0]?.id ?? null;
	const cards = usable.filter((a) => !isCash(a));
	const cashes = usable.filter(isCash);
	const defaults: Record<Method, string | null> = {
		card: pick(cards, [...used, trip.pay_account_id]),
		cash: pick(cashes, used) ?? newCashId,
	};

	/*
	 * ⚠️ Prima che i conti arrivino si parte da quello dell'ultima volta, ma non si salva
	 * (`confirmed`): può essere stato archiviato, e si scriverebbe su un conto che nessuno ha
	 * visto (#150). `lastSpent` e non `used`: un cambio finisce nei contanti.
	 */
	const provisional = original ?? (prefer === "last" ? (lastSpent ?? trip.pay_account_id) : null);
	const isUsable = (id: string | null) => id === newCashId || usable.some((a) => a.id === id);
	const start = isUsable(provisional) ? provisional : prefer === "cash" ? defaults.cash : (defaults.card ?? defaults.cash);
	const accountId = !ready ? provisional : chosen !== null && isUsable(chosen) ? chosen : start;

	const isNew = accountId === newCashId;
	const account = usable.find((a) => a.id === accountId) ?? null;
	const method: Method | null = isNew ? "cash" : account ? (isCash(account) ? "cash" : "card") : null;

	return {
		accountId,
		setAccountId: setChosen,
		method,
		setMethod: (next: Method) => setChosen(next === method ? accountId : defaults[next]),
		hasCard: cards.length > 0,
		account,
		choices: method === "cash" ? cashes : cards,
		isNew,
		newCashId: isNew ? newCashId : null,
		confirmed: accountId !== null && (accountId === original || ready),
		load: accounts.load,
		retry: accounts.retry,
	};
}

export type TripPay = ReturnType<typeof useTripPay>;

export function TripPayField({
	label,
	cardLabel,
	pay,
	hint,
}: {
	label: string;
	/** «Carta» per una spesa, «Sul conto» per un rimborso. */
	cardLabel?: string;
	pay: TripPay;
	hint?: string;
}) {
	const { t } = useI18n();
	const id = useId();
	return (
		<div className="flex flex-col gap-2">
			<p id={id} className="text-note font-medium text-foreground">
				{label}
			</p>
			<SegmentedControl<Method | "">
				label={label}
				options={[
					{ value: "card", label: cardLabel ?? t.trips.pay.card, icon: <CreditCard size={18} strokeWidth={1.5} aria-hidden /> },
					{ value: "cash", label: t.trips.pay.cash, icon: <BanknoteIcon size={18} strokeWidth={1.5} aria-hidden /> },
				]}
				value={pay.method ?? ""}
				onChange={(next) => next !== "" && pay.setMethod(next)}
				disabled={pay.load.status !== "ready" || !pay.hasCard}
			/>
			<TripAccountLine pay={pay} hint={hint} />
		</div>
	);
}

/** Il conto da cui passano i soldi, in una riga; «Cambia» c'è solo se ce n'è più di uno. */
export function TripAccountLine({ pay, hint }: { pay: TripPay; hint?: string }) {
	const { t } = useI18n();
	const [changing, setChanging] = useState(false);

	if (pay.load.status === "failed") return <LoadError variant="inline" message={t.accounts.loadError} onRetry={pay.retry} />;
	if (pay.load.status === "loading") {
		return (
			<p role="status" className="min-h-11 flex items-center text-note text-muted">
				{t.common.loading}
			</p>
		);
	}
	return (
		<div className="flex flex-col">
			{changing ? (
				<SelectField
					label={t.trips.pay.account}
					options={pay.choices.map((a) => {
						const Icon = (a.type && ACCOUNT_TYPE_ICON[a.type]) || ACCOUNT_ICON_FALLBACK;
						// D16: l'icona di un conto ha il colore del conto.
						return { value: a.id, label: a.name, icon: <Icon size={18} strokeWidth={1.5} style={{ color: accountColor(a.type, a.color) }} /> };
					})}
					selected={pay.accountId ?? ""}
					onChange={pay.setAccountId}
				/>
			) : (
				<div className="min-h-11 flex items-center justify-between gap-3">
					<p className="min-w-0 text-note text-muted">
						{pay.isNew ? t.trips.pay.newCash : pay.account ? fill(t.trips.pay.on, { name: pay.account.name }) : t.trips.pay.noCard}
					</p>
					{pay.choices.length > 1 && !pay.isNew && (
						<TextAction onClick={() => setChanging(true)} className="shrink-0">
							{t.trips.pay.change}
						</TextAction>
					)}
				</div>
			)}
			{hint && <p className="text-note text-muted">{hint}</p>}
		</div>
	);
}
